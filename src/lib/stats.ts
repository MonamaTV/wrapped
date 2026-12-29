import { CONFIG } from './config';
import { buildPlaces, type PlaceIndex } from './places';
import type { ImportData, LocalTime, Trip } from './types';

export const isRide = (t: Trip) => t.status === 'completed' && t.kind === 'ride';

export function isPeak(l: LocalTime): boolean {
  if (l.weekday === 0 || l.weekday === 6) return false;
  return CONFIG.peakWindows.some(([a, b]) => l.hour >= a && l.hour < b);
}

export function isLateNight(l: LocalTime): boolean {
  return l.hour >= CONFIG.lateStartHour || l.hour < CONFIG.lateEndHour;
}

/** Minutes after 22:00, so the trip closest to 04:00 scores highest. */
export function lateness(l: LocalTime): number {
  return (l.hour * 60 + l.minute - CONFIG.lateStartHour * 60 + 1440) % 1440;
}

export type Validity = 'ok' | 'duration' | 'speed' | 'missing';

export function validity(t: Trip): Validity {
  if (t.durationSec === undefined) return 'missing';
  if (t.durationSec < CONFIG.minDurationSec || t.durationSec > CONFIG.maxDurationSec) return 'duration';
  if (t.distanceKm !== undefined) {
    const kmh = t.distanceKm / (t.durationSec / 3600);
    if (kmh < CONFIG.minSpeedKmh || kmh > CONFIG.maxSpeedKmh) return 'speed';
  }
  return 'ok';
}

export function validWaitSec(t: Trip): number | undefined {
  if (t.scheduled || t.waitSec === undefined) return undefined;
  if (t.waitSec < 0 || t.waitSec > CONFIG.maxWaitMin * 60) return undefined;
  return t.waitSec;
}

export interface YearCheck {
  year: number;
  rides: number;
  youCancelled: number;
  driverCancelled: number;
  cancelledOther: number;
  noDriver: number;
  deliveries: number;
  eats: number;
}

/** Years with any row, newest first, with the counts shown on the Check screen. */
export function yearChecks(data: Pick<ImportData, 'trips' | 'eatsByYear'>): YearCheck[] {
  const by = new Map<number, YearCheck>();
  const get = (year: number) => {
    let c = by.get(year);
    if (!c) by.set(year, (c = { year, rides: 0, youCancelled: 0, driverCancelled: 0, cancelledOther: 0, noDriver: 0, deliveries: 0, eats: 0 }));
    return c;
  };
  for (const t of data.trips) {
    const c = get(t.local.year);
    if (t.kind === 'eats') c.eats++;
    else if (t.kind === 'delivery') c.deliveries++;
    else if (t.status === 'completed') c.rides++;
    else if (t.status === 'rider_cancelled') c.youCancelled++;
    else if (t.status === 'driver_cancelled') c.driverCancelled++;
    else if (t.status === 'cancelled_unknown') c.cancelledOther++;
    else if (t.status === 'unfulfilled') c.noDriver++;
  }
  for (const [y, n] of Object.entries(data.eatsByYear)) get(Number(y)).eats += n;
  return [...by.values()].sort((a, b) => b.year - a.year);
}

export interface PlaceCount {
  id: string;
  label: string;
  count: number;
}

export interface TripRecord {
  value: number;
  local: LocalTime;
  from?: string;
  to?: string;
}

export interface FareSummary {
  currency: string;
  spent: number;
  saved: number;
  rides: number;
  surged: number;
  ridesWithSurgeInfo: number;
}

export interface YearStats {
  year: number;
  trips: number;
  previous: Array<{ year: number; trips: number }>;
  distanceKm: number;
  ridingSec: number;
  avgRideMin: number;
  avgSpeedKmh: number;
  avgKm: number;
  hours: number[];
  peakTrips: number;
  weekdays: number[];
  busiest: { weekdays: number[]; count: number };
  weekendTrips: number;
  lateNights: number;
  latest?: { local: LocalTime; from?: string };
  waitingSec: number;
  waitedTrips: number;
  avgWaitMin: number;
  youCancelled: number;
  driverCancelled: number;
  noDriver: number;
  driverCancelsKnown: boolean;
  places: PlaceCount[];
  months: number[];
  records: { longest?: TripRecord; shortest?: TripRecord; slowest?: TripRecord; longestWait?: TripRecord };
  fares: FareSummary[];
  excluded: { duration: number; speed: number; missing: number; wait: number };
  airportTrips: number;
}

export function computeYear(data: Pick<ImportData, 'trips'>, year: number, index: PlaceIndex = buildPlaces(data.trips)): YearStats {
  const all = data.trips;
  const rides: Array<{ t: Trip; i: number }> = [];
  all.forEach((t, i) => {
    if (isRide(t) && t.local.year === year) rides.push({ t, i });
  });

  const hours = Array<number>(24).fill(0);
  const weekdays = Array<number>(7).fill(0);
  const months = Array<number>(12).fill(0);
  let distanceKm = 0, ridingSec = 0, peakTrips = 0, lateNights = 0, weekendTrips = 0, waitingSec = 0, waitedTrips = 0, airportTrips = 0;
  const excluded = { duration: 0, speed: 0, missing: 0, wait: 0 };
  let latest: YearStats['latest'];
  let latestScore = -1;
  const placeCounts = new Map<string, number>();
  const records: YearStats['records'] = {};
  const fares = new Map<string, FareSummary>();
  const fare = (c: string) => {
    let f = fares.get(c);
    if (!f) fares.set(c, (f = { currency: c, spent: 0, saved: 0, rides: 0, surged: 0, ridesWithSurgeInfo: 0 }));
    return f;
  };

  for (const { t, i } of rides) {
    const l = t.local;
    hours[l.hour]!++;
    weekdays[l.weekday]!++;
    months[l.month - 1]!++;
    if (isPeak(l)) peakTrips++;
    if (l.weekday === 0 || l.weekday === 6) weekendTrips++;
    if (t.airport) airportTrips++;
    const from = index.pickupPlace.get(i);
    const to = index.dropoffPlace.get(i);
    if (to) placeCounts.set(to, (placeCounts.get(to) ?? 0) + 1);
    if (isLateNight(l)) {
      lateNights++;
      const score = lateness(l);
      if (score > latestScore) {
        latestScore = score;
        latest = from ? { local: l, from } : { local: l };
      }
    }

    const v = validity(t);
    if (v === 'ok') {
      ridingSec += t.durationSec!;
      if (t.distanceKm !== undefined) {
        distanceKm += t.distanceKm;
        const rec = (value: number): TripRecord => ({ value, local: l, ...(from ? { from } : {}), ...(to ? { to } : {}) });
        if (!records.longest || t.distanceKm > records.longest.value) records.longest = rec(t.distanceKm);
        if (t.distanceKm > 0 && (!records.shortest || t.distanceKm < records.shortest.value)) records.shortest = rec(t.distanceKm);
        const kmh = t.distanceKm / (t.durationSec! / 3600);
        if (t.distanceKm >= CONFIG.slowestMinKm && (!records.slowest || kmh < records.slowest.value)) records.slowest = rec(kmh);
      }
    } else excluded[v]++;

    const w = validWaitSec(t);
    if (w !== undefined) {
      waitingSec += w;
      waitedTrips++;
      if (!records.longestWait || w > records.longestWait.value) records.longestWait = { value: w, local: l, ...(from ? { from } : {}) };
    } else if (t.waitSec !== undefined && !t.scheduled) excluded.wait++;

    if (t.fare) {
      const f = fare(t.fare.currency);
      f.spent += t.fare.paid;
      f.saved += t.fare.saved;
      f.rides++;
      if (t.surged !== undefined) {
        f.ridesWithSurgeInfo++;
        if (t.surged) f.surged++;
      }
    }
  }

  let youCancelled = 0, driverCancelled = 0, noDriver = 0;
  const feeCurrency = all.find((x) => x.fare)?.fare?.currency;
  for (const t of all) {
    if (t.local.year !== year || t.kind !== 'ride') continue;
    if (t.status === 'rider_cancelled') youCancelled++;
    if (t.status === 'driver_cancelled') driverCancelled++;
    if (t.status === 'unfulfilled') noDriver++;
    if (t.cancellationFee && t.status !== 'completed') {
      // Cancellation fees count as money spent, in the row's currency when we know it.
      if (feeCurrency) fare(feeCurrency).spent += t.cancellationFee;
    }
  }

  const trips = rides.length;
  const validRides = rides.filter(({ t }) => validity(t) === 'ok');
  const validDistanceRides = validRides.filter(({ t }) => t.distanceKm !== undefined).length;
  const maxDay = Math.max(...weekdays);
  const labelOf = new Map(index.places.map((p) => [p.id, p.label]));
  const places = [...placeCounts.entries()]
    .filter(([, n]) => n >= CONFIG.minPlaceVisits)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'en', { numeric: true }))
    .slice(0, CONFIG.maxPlaces)
    .map(([id, count]) => ({ id, count, label: labelOf.get(id) ?? '' }));

  const previous: YearStats['previous'] = [];
  for (const y of [year - 1, year - 2]) {
    const n = all.filter((t) => isRide(t) && t.local.year === y).length;
    if (n > 0) previous.push({ year: y, trips: n });
    else break;
  }

  return {
    year,
    trips,
    previous,
    distanceKm,
    ridingSec,
    avgRideMin: validRides.length ? ridingSec / validRides.length / 60 : 0,
    avgSpeedKmh: ridingSec > 0 ? distanceKm / (ridingSec / 3600) : 0,
    avgKm: validDistanceRides ? distanceKm / validDistanceRides : 0,
    hours,
    peakTrips,
    weekdays,
    busiest: { weekdays: maxDay > 0 ? weekdays.flatMap((n, d) => (n === maxDay ? [d] : [])) : [], count: maxDay },
    weekendTrips,
    lateNights,
    ...(latest ? { latest } : {}),
    waitingSec,
    waitedTrips,
    avgWaitMin: waitedTrips ? waitingSec / waitedTrips / 60 : 0,
    youCancelled,
    driverCancelled,
    noDriver,
    driverCancelsKnown: all.some((t) => t.status === 'driver_cancelled'),
    places,
    months,
    records,
    fares: [...fares.values()].filter((f) => f.rides > 0).sort((a, b) => b.rides - a.rides),
    excluded,
    airportTrips,
  };
}
