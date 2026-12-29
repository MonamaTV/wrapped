/**
 * Imports the real export through the app's own importer (as separate CSVs and
 * as a ZIP made in memory), then recomputes the main totals with a separate,
 * deliberately simple calculation straight from the CSV text. Prints only
 * "match" or "mismatch" per statistic, never a value.
 *
 * Usage: npx tsx scripts/verify-real.ts [data/Rider]
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { zipSync } from 'fflate';
import Papa from 'papaparse';
import { importFiles } from '../src/lib/import';
import { computeYear } from '../src/lib/stats';
import { buildPlaces } from '../src/lib/places';
import type { ImportData } from '../src/lib/types';

const dir = process.argv[2] ?? 'data/Rider';
const names = readdirSync(dir).filter((f) => f.endsWith('.csv'));
const files = names.map((name) => ({ name, bytes: new Uint8Array(readFileSync(join(dir, name))) }));

// --- Independent calculation: plain string handling on the known column names. ---
const tripsName = names.find((n) => /trips/i.test(n))!;
const { data: rows } = Papa.parse<Record<string, string>>(readFileSync(join(dir, tripsName), 'utf8'), { header: true, skipEmptyLines: true });
const asUtc = (s: string) => new Date(s.replace(' ', 'T') + 'Z').getTime();
interface Ref { trips: number; km: number; ridingH: number; waitingH: number; peak: number; late: number; cancelled: number; noDriver: number; spent: number }
const ref = new Map<number, Ref>();
const get = (y: number) => {
  if (!ref.has(y)) ref.set(y, { trips: 0, km: 0, ridingH: 0, waitingH: 0, peak: 0, late: 0, cancelled: 0, noDriver: 0, spent: 0 });
  return ref.get(y)!;
};
for (const r of rows) {
  const delivery = /delivery|connect|eats/i.test(`${r.product_type_name} ${r.global_product_name}`);
  if (delivery) continue;
  if (r.status !== 'completed') {
    const y = Number(r.request_timestamp_local!.slice(0, 4));
    if (r.status === 'rider_canceled') get(y).cancelled++;
    if (r.status === 'unfulfilled') get(y).noDriver++;
    get(y).spent += Number(r.cancellation_fee_local || 0);
    continue;
  }
  const local = r.begintrip_timestamp_local!;
  const y = Number(local.slice(0, 4));
  const hour = Number(local.slice(11, 13));
  const dow = new Date(local.slice(0, 10) + 'T12:00:00Z').getUTCDay();
  const g = get(y);
  g.trips++;
  const seconds = (asUtc(r.dropoff_timestamp_utc!) - asUtc(r.begintrip_timestamp_utc!)) / 1000;
  g.ridingH += seconds / 3600;
  g.km += Number(r.trip_distance_miles) * 1.609344;
  if (r.is_scheduled_trip !== 'true') g.waitingH += (asUtc(r.begintrip_timestamp_utc!) - asUtc(r.request_timestamp_utc!)) / 3600000;
  if (dow >= 1 && dow <= 5 && ((hour >= 6 && hour < 9) || (hour >= 16 && hour < 19))) g.peak++;
  if (hour >= 22 || hour < 4) g.late++;
  g.spent += Number(r.original_fare_local || 0) + Math.min(0, Number(r.promotion_local || 0)) + Number(r.tip_amount_local_currency || 0);
}

function compare(label: string, data: ImportData) {
  console.log(`\n${label}`);
  const index = buildPlaces(data.trips);
  let allMatch = true;
  for (const [year, e] of [...ref.entries()].sort((a, b) => a[0] - b[0])) {
    const s = computeYear(data, year, index);
    const excludedAny = s.excluded.duration + s.excluded.speed + s.excluded.missing;
    const checks: Array<[string, number, number, number]> = [
      ['trips', s.trips, e.trips, 0],
      ['distance km', s.distanceKm, e.km, 0.01],
      ['riding hours', s.ridingSec / 3600, e.ridingH, 0.001],
      ['waiting hours', s.waitingSec / 3600, e.waitingH, 0.001],
      ['peak trips', s.peakTrips, e.peak, 0],
      ['late nights', s.lateNights, e.late, 0],
      ['you cancelled', s.youCancelled, e.cancelled, 0],
      ['no driver found', s.noDriver, e.noDriver, 0],
      ['spent', s.fares.reduce((a, f) => a + f.spent, 0), e.spent, 0.01],
    ];
    const parts = checks.map(([name, got, want, tol]) => {
      const ok = Math.abs(got - want) <= tol;
      if (!ok) allMatch = false;
      return `${name}: ${ok ? 'match' : 'MISMATCH'}`;
    });
    console.log(`  ${year}: ${parts.join(', ')}${excludedAny ? ` (app excluded ${excludedAny} impossible rows)` : ''}`);
  }
  console.log(`  bad rows skipped: ${data.warnings.badRows}; distance unit: ${data.warnings.distanceUnit}; timezone assumed: ${data.warnings.timezoneAssumed}`);
  return allMatch;
}

const separate = importFiles(files);
if (!separate.ok) throw new Error(`separate CSVs failed: ${separate.error.code}`);
const zip = zipSync(Object.fromEntries(files.map((f) => [`Uber Data/Rider/${f.name}`, f.bytes])));
const zipped = importFiles([{ name: 'Uber Data.zip', bytes: zip }]);
if (!zipped.ok) throw new Error(`zip failed: ${zipped.error.code}`);

const a = compare('Separate CSVs', separate.data);
const b = compare('Zipped', zipped.data);
console.log(`\nOverall: ${a && b ? 'all statistics match' : 'some statistics differ'}`);
