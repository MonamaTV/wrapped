import Papa from 'papaparse';
import { mapColumns, type ColumnMap, type Field } from './headers';
import { isValidTimeZone, localFromInstant, localFromWallClock, utcInstant } from './time';
import type { ImportWarnings, LatLng, Trip, TripKind, TripStatus } from './types';

const MILE_KM = 1.609344;

export interface CsvTable {
  headers: string[];
  rows: string[][];
  /** Rows whose field count did not match the header, already dropped. */
  malformed: number;
}

export function readCsv(text: string): CsvTable {
  const clean = text.replace(/^﻿/, '');
  const firstLine = clean.slice(0, clean.search(/\r?\n|$/));
  const delimiter = [',', ';', '\t', '|'].reduce((best, d) => (firstLine.split(d).length > firstLine.split(best).length ? d : best), ',');
  const parsed = Papa.parse<string[]>(clean, { delimiter, skipEmptyLines: 'greedy' });
  const [headers = [], ...all] = parsed.data;
  const rows: string[][] = [];
  let malformed = 0;
  for (const r of all) {
    if (r.length === headers.length) rows.push(r);
    else if (r.length > headers.length && r.slice(headers.length).every((x) => x.trim() === '')) rows.push(r.slice(0, headers.length));
    else malformed++;
  }
  return { headers: headers.map((h) => h.trim()), rows, malformed };
}

function cell(row: string[], map: ColumnMap, f: Field): string | undefined {
  const i = map[f];
  if (i === undefined) return undefined;
  const v = row[i]?.trim();
  return v === '' || v === undefined || /^(nan|null|none|n\/a)$/i.test(v) ? undefined : v;
}

function numberCell(row: string[], map: ColumnMap, f: Field): number | undefined {
  const v = cell(row, map, f);
  if (v === undefined) return undefined;
  const n = Number(v.replace(/\s/g, '').replace(/,(?=\d{1,2}$)/, '.'));
  return Number.isFinite(n) ? n : undefined;
}

function boolCell(row: string[], map: ColumnMap, f: Field): boolean | undefined {
  const v = cell(row, map, f)?.toLowerCase();
  if (v === undefined) return undefined;
  if (['true', 'yes', '1', 't', 'y'].includes(v)) return true;
  if (['false', 'no', '0', 'f', 'n'].includes(v)) return false;
  return undefined;
}

function latLng(row: string[], map: ColumnMap, lat: Field, lng: Field): LatLng | undefined {
  const a = numberCell(row, map, lat);
  const b = numberCell(row, map, lng);
  if (a === undefined || b === undefined || Math.abs(a) > 90 || Math.abs(b) > 180 || (a === 0 && b === 0)) return undefined;
  return { lat: a, lng: b };
}

export function normaliseStatus(status: string | undefined, cancellationType: string | undefined, isCompleted: boolean | undefined): TripStatus {
  const s = (status ?? '').toLowerCase().replace(/[^a-z]/g, '');
  const c = (cancellationType ?? '').toLowerCase();
  if (s === 'completed' || s === 'complete' || s === 'tripcompleted') return 'completed';
  if (s.includes('cancel')) {
    if (s.includes('driver') || c.includes('driver')) return 'driver_cancelled';
    if (s.includes('rider') || s.includes('requester') || s.includes('client') || c.includes('requester') || c.includes('rider')) return 'rider_cancelled';
    return 'cancelled_unknown';
  }
  if (s.includes('unfulfilled') || s.includes('nodriver') || s.includes('expired')) return 'unfulfilled';
  if (!s && isCompleted !== undefined) return isCompleted ? 'completed' : 'cancelled_unknown';
  return 'other';
}

export function productKind(...names: Array<string | undefined>): TripKind {
  const joined = names.filter(Boolean).join(' ');
  if (/eats/i.test(joined)) return 'eats';
  if (/delivery|connect|courier|package|parcel|itemdelivery/i.test(joined)) return 'delivery';
  return 'ride';
}

export interface ParsedTrips {
  trips: Trip[];
  warnings: ImportWarnings;
  currencies: string[];
  hasFares: boolean;
}

/** Converts rows of a trips CSV into trips. Bad rows are skipped and counted. */
export function parseTrips(table: CsvTable): ParsedTrips {
  const map = mapColumns(table.headers);
  const trips: Trip[] = [];
  let badRows = table.malformed;
  let timezoneAssumed = false;
  const currencies = new Set<string>();
  const unknownDistance: Array<{ trip: Trip; raw: number }> = [];

  for (const row of table.rows) {
    try {
      const status = normaliseStatus(cell(row, map, 'status'), cell(row, map, 'cancellationType'), boolCell(row, map, 'isCompleted'));
      const tz = cell(row, map, 'timezone');
      const zone = isValidTimeZone(tz) ? tz : undefined;

      const instant = (utcField: Field) => utcInstant(cell(row, map, utcField));
      const requestAt = instant('requestUtc');
      const beginAt = instant('beginUtc');
      let dropoffAt = instant('dropoffUtc');

      // Local time of the start: prefer the column written in local time.
      const localStart =
        localFromWallClock(cell(row, map, 'beginLocal')) ??
        (status === 'completed' ? undefined : localFromWallClock(cell(row, map, 'requestLocal')));
      let local = localStart;
      if (!local) {
        const at = beginAt ?? (status === 'completed' ? undefined : requestAt);
        if (at !== undefined) {
          if (!zone) timezoneAssumed = true;
          local = localFromInstant(at, zone);
        }
      }
      if (!local) {
        badRows++;
        continue;
      }

      let durationSec = numberCell(row, map, 'durationSec');
      if (durationSec === undefined) {
        const min = numberCell(row, map, 'durationMin');
        if (min !== undefined) durationSec = min * 60;
      }
      if (beginAt !== undefined && dropoffAt !== undefined) {
        // Definition: time riding is trip end minus trip start. The duration column is only a fallback.
        durationSec = (dropoffAt - beginAt) / 1000;
      } else if (beginAt !== undefined && durationSec !== undefined) {
        dropoffAt = beginAt + durationSec * 1000;
      }

      const trip: Trip = {
        status,
        kind: productKind(cell(row, map, 'product'), cell(row, map, 'globalProduct')),
        local,
      };
      const product = cell(row, map, 'product');
      if (product) trip.product = product;
      const city = cell(row, map, 'city');
      if (city) trip.city = city;
      if (requestAt !== undefined) trip.requestAt = requestAt;
      if (beginAt !== undefined) trip.beginAt = beginAt;
      if (dropoffAt !== undefined) trip.dropoffAt = dropoffAt;
      if (durationSec !== undefined && status === 'completed') trip.durationSec = durationSec;

      let waitSec = requestAt !== undefined && beginAt !== undefined ? (beginAt - requestAt) / 1000 : undefined;
      if (waitSec === undefined) waitSec = numberCell(row, map, 'waitSec');
      if (waitSec !== undefined && status === 'completed') trip.waitSec = waitSec;

      const miles = numberCell(row, map, 'distanceMiles');
      const km = numberCell(row, map, 'distanceKm');
      if (status !== 'completed') {
        // Cancelled rows carry zero distance and duration; they say nothing about riding.
      } else if (km !== undefined) trip.distanceKm = km;
      else if (miles !== undefined) trip.distanceKm = miles * MILE_KM;
      else {
        const raw = numberCell(row, map, 'distanceUnknown');
        if (raw !== undefined) unknownDistance.push({ trip, raw });
      }

      const scheduled = boolCell(row, map, 'scheduled');
      if (scheduled !== undefined) trip.scheduled = scheduled;
      const airport = boolCell(row, map, 'airport');
      if (airport !== undefined) trip.airport = airport;
      const surged = boolCell(row, map, 'surged');
      if (surged !== undefined) trip.surged = surged;

      const currency = cell(row, map, 'currency')?.toUpperCase();
      const original = numberCell(row, map, 'originalFare');
      const promotion = numberCell(row, map, 'promotion') ?? 0;
      const tip = numberCell(row, map, 'tip') ?? 0;
      const generic = numberCell(row, map, 'fareAmount');
      if (currency && status === 'completed' && (original !== undefined || generic !== undefined)) {
        const paid = original !== undefined ? original + Math.min(0, promotion) + Math.max(0, tip) : generic! + Math.max(0, tip);
        trip.fare = { currency, paid: Math.max(0, paid), saved: Math.max(0, -promotion) };
        currencies.add(currency);
      }
      const fee = numberCell(row, map, 'cancellationFee');
      if (fee && fee > 0 && status !== 'completed') {
        trip.cancellationFee = fee;
        if (currency) currencies.add(currency);
      }

      const pickup = latLng(row, map, 'pickupLat', 'pickupLng');
      if (pickup) trip.pickup = pickup;
      const dropoff = latLng(row, map, 'dropoffLat', 'dropoffLng');
      if (dropoff) trip.dropoff = dropoff;
      const pa = cell(row, map, 'pickupAddress');
      if (pa) trip.pickupAddress = pa;
      const da = cell(row, map, 'dropoffAddress');
      if (da) trip.dropoffAddress = da;

      trips.push(trip);
    } catch {
      badRows++;
    }
  }

  let distanceUnit: ImportWarnings['distanceUnit'] =
    map.distanceKm !== undefined ? 'km' : map.distanceMiles !== undefined ? 'miles' : 'none';
  if (unknownDistance.length) {
    // No unit in the header: choose the unit that gives believable city speeds.
    const speeds = unknownDistance
      .filter(({ trip }) => trip.durationSec && trip.durationSec > 60)
      .map(({ trip, raw }) => raw / (trip.durationSec! / 3600))
      .sort((a, b) => a - b);
    const median = speeds.length ? speeds[Math.floor(speeds.length / 2)]! : 15;
    const asMiles = median * MILE_KM;
    const milesFits = asMiles >= 8 && asMiles <= 70;
    const factor = milesFits ? MILE_KM : 1;
    distanceUnit = milesFits ? 'inferred-miles' : 'inferred-km';
    for (const { trip, raw } of unknownDistance) trip.distanceKm = raw * factor;
  }

  return {
    trips,
    warnings: { badRows, timezoneAssumed, distanceUnit },
    currencies: [...currencies].sort(),
    hasFares: trips.some((t) => t.fare !== undefined),
  };
}
