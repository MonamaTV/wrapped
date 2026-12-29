/**
 * Answers the Phase 1 evidence questions about the trips file.
 * Prints counts, shares and percentiles only: never a row, address,
 * coordinate, ID, exact time or money amount.
 *
 * Usage: npx tsx scripts/analyse-trips.ts [path-to-trips.csv]
 */
import { readFileSync } from 'node:fs';
import Papa from 'papaparse';

const path = process.argv[2] ?? 'data/Rider/rider_lifetime_trips-0.csv';
const text = readFileSync(path, 'utf8').replace(/^﻿/, '');
const { data: rows } = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true });

const ms = (s: string | undefined) => (s ? Date.parse(s.replace(' ', 'T') + 'Z') : NaN);
const num = (s: string | undefined) => (s === undefined || s.trim() === '' ? NaN : Number(s));
const tally = (xs: string[]) => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${v}`).join(', ');
};
const q = (xs: number[], p: number) => {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))]! : NaN;
};
const quart = (xs: number[], dp = 1) => [0, 0.1, 0.5, 0.9, 1].map((p) => q(xs, p).toFixed(dp)).join(' / ');
const v = (r: Record<string, string>, k: string) => (r[k] ?? '').trim() || '(empty)';
const h = (title: string) => console.log(`\n### ${title}`);

console.log(`rows: ${rows.length}`);

h('Status cross-tab');
console.log('status | is_completed | cancellation_type | has begintrip time');
console.log(tally(rows.map((r) => `${v(r, 'status')} | ${v(r, 'is_completed')} | ${v(r, 'cancellation_type')} | ${r.begintrip_timestamp_utc ? 'yes' : 'no'}`)).split(', ').join('\n'));
console.log(`driver_cancellation_reason: ${tally(rows.map((r) => v(r, 'driver_cancellation_reason')))}`);
console.log(`flow: ${tally(rows.map((r) => v(r, 'flow')))}`);
console.log(`ufp_type: ${tally(rows.map((r) => v(r, 'ufp_type')))}`);
console.log(`concierge_source_type: ${tally(rows.map((r) => v(r, 'concierge_source_type')))}`);
console.log(`payment_type: ${tally(rows.map((r) => v(r, 'payment_type')))}`);
console.log(`is_scheduled_trip: ${tally(rows.map((r) => v(r, 'is_scheduled_trip')))}`);
console.log(`is_airport_trip by status: ${tally(rows.filter((r) => r.is_airport_trip === 'true').map((r) => v(r, 'status')))}`);
console.log(`is_multidestination by status: ${tally(rows.filter((r) => r.is_multidestination === 'true').map((r) => v(r, 'status')))}`);

h('Products by status');
console.log(tally(rows.map((r) => `${v(r, 'global_product_name')} / ${v(r, 'product_type_name')} / ${v(r, 'status')}`)).split(', ').join('\n'));

h('Timezone');
console.log(`timezone values: ${tally(rows.map((r) => v(r, 'timezone')))}`);
for (const k of ['request', 'begintrip', 'dropoff']) {
  const offs = rows
    .filter((r) => r[`${k}_timestamp_local`] && r[`${k}_timestamp_utc`])
    .map((r) => ((ms(r[`${k}_timestamp_local`]) - ms(r[`${k}_timestamp_utc`])) / 3600000).toFixed(2));
  console.log(`${k}: local minus utc, hours: ${tally(offs)}`);
}
const crossMidnight = rows.filter((r) => r.request_timestamp_local && r.request_timestamp_utc &&
  r.request_timestamp_local.slice(0, 10) !== r.request_timestamp_utc.slice(0, 10)).length;
console.log(`rows whose local date differs from UTC date: ${crossMidnight}`);
const crossYear = rows.filter((r) => r.request_timestamp_local && r.request_timestamp_utc &&
  r.request_timestamp_local.slice(0, 4) !== r.request_timestamp_utc.slice(0, 4)).length;
console.log(`rows whose local year differs from UTC year: ${crossYear}`);

const done = rows.filter((r) => r.status === 'completed');

h('Distance unit (completed)');
const miles = done.map((r) => num(r.trip_distance_miles));
const dur = done.map((r) => num(r.trip_duration_seconds));
const durTs = done.map((r) => (ms(r.dropoff_timestamp_utc) - ms(r.begintrip_timestamp_utc)) / 1000);
console.log(`trip_distance_miles p0/p10/p50/p90/p100: ${quart(miles, 2)}`);
console.log(`trip_duration_seconds p0/p10/p50/p90/p100: ${quart(dur, 0)}`);
console.log(`|duration column - (dropoff - begintrip)| seconds p50/p100: ${q(done.map((_, i) => Math.abs(dur[i]! - durTs[i]!)), 0.5)} / ${q(done.map((_, i) => Math.abs(dur[i]! - durTs[i]!)), 1)}`);
const speedIfMiles = done.map((_, i) => (miles[i]! * 1.609344) / (dur[i]! / 3600));
const speedIfKm = done.map((_, i) => miles[i]! / (dur[i]! / 3600));
console.log(`speed km/h if column is miles: ${quart(speedIfMiles)}`);
console.log(`speed km/h if column is km:    ${quart(speedIfKm)}`);
const fareMiles = done.map((r) => num(r.fare_distance_miles));
console.log(`trip_distance / fare_distance ratio p10/p50/p90: ${[0.1, 0.5, 0.9].map((p) => q(done.map((_, i) => miles[i]! / fareMiles[i]!), p).toFixed(2)).join(' / ')}`);
const fareMin = done.map((r) => num(r.fare_duration_minutes));
console.log(`trip_duration / (fare_duration*60) ratio p10/p50/p90: ${[0.1, 0.5, 0.9].map((p) => q(done.map((_, i) => dur[i]! / (fareMin[i]! * 60)), p).toFixed(2)).join(' / ')}`);

h('Data quality (completed)');
const key = (r: Record<string, string>) => `${r.request_timestamp_utc}|${r.begintrip_timestamp_utc}|${r.trip_distance_miles}`;
console.log(`exact duplicate rows (all columns): ${rows.length - new Set(rows.map((r) => JSON.stringify(r))).size}`);
console.log(`duplicate request+begin+distance among completed: ${done.length - new Set(done.map(key)).size}`);
console.log(`duplicate request time among all rows: ${rows.length - new Set(rows.map((r) => r.request_timestamp_utc)).size}`);
console.log(`zero distance: ${miles.filter((m) => m === 0).length}`);
console.log(`under 0.1 mile: ${miles.filter((m) => m < 0.1).length}`);
console.log(`missing begintrip: ${done.filter((r) => !r.begintrip_timestamp_utc).length}, missing dropoff: ${done.filter((r) => !r.dropoff_timestamp_utc).length}`);
console.log(`duration <= 0: ${dur.filter((d) => d <= 0).length}, < 60 s: ${dur.filter((d) => d < 60).length}, > 3 h: ${dur.filter((d) => d > 10800).length}`);
console.log(`speed > 130 km/h: ${speedIfMiles.filter((s) => s > 130).length}, < 3 km/h: ${speedIfMiles.filter((s) => s < 3).length}`);

h('Waiting (completed)');
const waitTs = done.map((r) => (ms(r.begintrip_timestamp_utc) - ms(r.request_timestamp_utc)) / 60000);
const waitCol = done.map((r) => num(r.request_to_begin_duration_seconds) / 60);
console.log(`begintrip - request, minutes: ${quart(waitTs)}`);
console.log(`request_to_begin_duration_seconds/60: ${quart(waitCol)}`);
console.log(`|difference| minutes p50/p90: ${q(done.map((_, i) => Math.abs(waitTs[i]! - waitCol[i]!)), 0.5).toFixed(2)} / ${q(done.map((_, i) => Math.abs(waitTs[i]! - waitCol[i]!)), 0.9).toFixed(2)}`);
console.log(`eta (unit unknown): ${quart(done.map((r) => num(r.eta)))}`);
console.log(`wait_duration_minutes: ${quart(done.map((r) => num(r.wait_duration_minutes)), 2)}`);
console.log(`wait over 60 min: ${waitTs.filter((w) => w > 60).length}, negative: ${waitTs.filter((w) => w < 0).length}`);

h('Fares');
for (const k of ['original_fare_local', 'client_upfront_fare_local', 'base_fare_local', 'cancellation_fee_local', 'service_fee_local', 'promotion_local']) {
  console.log(`${k}: non-zero by status: ${tally(rows.filter((r) => num(r[k]) !== 0 && Number.isFinite(num(r[k]))).map((r) => v(r, 'status')))}; empty: ${rows.filter((r) => !r[k]).length}`);
}
const ratio = done.map((r) => num(r.original_fare_local) / num(r.client_upfront_fare_local));
console.log(`original/upfront (completed) p10/p50/p90: ${[0.1, 0.5, 0.9].map((p) => q(ratio, p).toFixed(2)).join(' / ')}; equal: ${ratio.filter((x) => Math.abs(x - 1) < 0.005).length}/${done.length}`);
const ratioUsd = done.map((r) => num(r.original_fare_local) / num(r.original_fare_usd));
console.log(`local/usd implied rate p10/p50/p90: ${[0.1, 0.5, 0.9].map((p) => q(ratioUsd, p).toFixed(1)).join(' / ')}`);
console.log(`promotion sign: ${tally(rows.filter((r) => r.promotion_local).map((r) => (num(r.promotion_local) < 0 ? 'negative' : num(r.promotion_local) > 0 ? 'positive' : 'zero')))}`);

h('Places');
console.log(`completed with dropoff coords: ${done.filter((r) => r.dropoff_lat && r.dropoff_lng).length}, with destination_string: ${done.filter((r) => r.destination_string).length}, with begintrip_string: ${done.filter((r) => r.begintrip_string).length}`);
const hav = (a: number, b: number, c: number, d: number) => {
  const R = 6371, toR = Math.PI / 180;
  const x = Math.sin(((c - a) * toR) / 2) ** 2 + Math.cos(a * toR) * Math.cos(c * toR) * Math.sin(((d - b) * toR) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};
const dd = done.map((r) => hav(num(r.dropoff_lat), num(r.dropoff_lng), num(r.destination_lat), num(r.destination_lng)) * 1000);
console.log(`dropoff vs destination distance, metres p10/p50/p90/p100: ${[0.1, 0.5, 0.9, 1].map((p) => q(dd, p).toFixed(0)).join(' / ')}`);
const straight = done.map((r) => hav(num(r.begintrip_lat), num(r.begintrip_lng), num(r.dropoff_lat), num(r.dropoff_lng)));
console.log(`road km / straight-line km p10/p50/p90: ${[0.1, 0.5, 0.9].map((p) => q(done.map((_, i) => (miles[i]! * 1.609344) / straight[i]!), p).toFixed(2)).join(' / ')}`);
for (const radius of [100, 200, 400]) {
  const centres: Array<{ lat: number; lng: number; n: number }> = [];
  for (const r of done) {
    const lat = num(r.dropoff_lat), lng = num(r.dropoff_lng);
    if (!Number.isFinite(lat)) continue;
    const c = centres.find((c) => hav(c.lat, c.lng, lat, lng) * 1000 <= radius);
    if (c) c.n++; else centres.push({ lat, lng, n: 1 });
  }
  const sizes = centres.map((c) => c.n).sort((a, b) => b - a);
  console.log(`dropoff clusters at ${radius} m: ${centres.length} clusters; top sizes ${sizes.slice(0, 6).join(', ')}; with 3+ trips: ${sizes.filter((n) => n >= 3).length}`);
}
const destStrings = new Set(done.map((r) => r.destination_string?.trim().toLowerCase()));
console.log(`distinct destination_string among completed: ${destStrings.size}`);

h('Completed trips by local year / month / hour');
console.log(`year: ${tally(done.map((r) => r.begintrip_timestamp_local!.slice(0, 4)))}`);
console.log(`month (all years): ${tally(done.map((r) => r.begintrip_timestamp_local!.slice(5, 7)))}`);
const hr = (r: Record<string, string>) => Number(r.begintrip_timestamp_local!.slice(11, 13));
const wd = (r: Record<string, string>) => new Date(r.begintrip_timestamp_local!.slice(0, 10) + 'T00:00:00Z').getUTCDay();
console.log(`peak (weekday 06-08 or 16-18 local): ${done.filter((r) => wd(r) >= 1 && wd(r) <= 5 && ((hr(r) >= 6 && hr(r) <= 8) || (hr(r) >= 16 && hr(r) <= 18))).length}`);
console.log(`late night (22-03 local): ${done.filter((r) => hr(r) >= 22 || hr(r) <= 3).length}`);
console.log(`cancelled (rider_canceled) by local year: ${tally(rows.filter((r) => r.status === 'rider_canceled').map((r) => r.request_timestamp_local!.slice(0, 4)))}`);
console.log(`unfulfilled by local year: ${tally(rows.filter((r) => r.status === 'unfulfilled').map((r) => r.request_timestamp_local!.slice(0, 4)))}`);

h('Ratings file');
const ratings = readFileSync(path.replace(/rider_lifetime_trips-0\.csv$/, 'rider_lifetime_ratings_received-0.csv'), 'utf8').trim().split(/\r?\n/).slice(1);
console.log(`ratings rows: ${ratings.length}; distribution: ${tally(ratings.map((x) => x.trim()))}`);
