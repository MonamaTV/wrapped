import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { importFiles } from '../src/lib/import';
import { fakeRow, sampleCsv, toCsv } from '../src/lib/sample';

const tripsCsv = toCsv([fakeRow({ start: '2026-03-03 08:00' }), fakeRow({ start: '2026-03-04 08:00' })]);
const file = (name: string, text: string) => ({ name, bytes: strToU8(text) });

describe('importFiles', () => {
  it('reads a single trips CSV', () => {
    const r = importFiles([file('trips.csv', tripsCsv)]);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.trips).toHaveLength(2);
  });

  it('finds the trips file in a ZIP by its headers, whatever its name', () => {
    const zip = zipSync({
      'Uber Data/Account and Profile/profile_data.csv': strToU8('first_name,email\nA,b\n'),
      'Uber Data/Rider/some_renamed_file.csv': strToU8(tripsCsv),
      'Uber Data/Rider/rider_lifetime_ratings_received-0.csv': strToU8('five_star_rating\n5\n4\n'),
    });
    const r = importFiles([{ name: 'uber.zip', bytes: zip }]);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.sourceName).toBe('some_renamed_file.csv');
      expect(r.data.ratings).toEqual({ count: 2, average: 4.5 });
    }
  });

  it('never decompresses analytics files', () => {
    // Give the analytics entry an unknown compression method: reading it would throw.
    const name = 'Rider/rider_app_analytics-0.csv';
    const zip = zipSync({ 'Rider/rider_lifetime_trips-0.csv': strToU8(tripsCsv), [name]: strToU8('x'.repeat(1000)) });
    const needle = strToU8(name);
    const hits: number[] = [];
    for (let i = 0; i < zip.length - needle.length; i++) if (needle.every((b, j) => zip[i + j] === b)) hits.push(i);
    expect(hits).toHaveLength(2);
    zip[hits[0]! - 30 + 8] = 99; // local header compression method
    zip[hits[1]! - 46 + 10] = 99; // central directory compression method
    const r = importFiles([{ name: 'uber.zip', bytes: zip }]);
    expect(r.ok).toBe(true);
  });

  it('reads a nested ZIP', () => {
    const inner = zipSync({ 'Rider/trips.csv': strToU8(tripsCsv) });
    const outer = zipSync({ 'Uber Data.zip': inner });
    const r = importFiles([{ name: 'outer.zip', bytes: outer }]);
    expect(r.ok).toBe(true);
  });

  it('accepts several CSVs chosen together and counts Eats orders', () => {
    const eats = 'Restaurant_Name,Order_Time,Order_Status\nA,2026-05-01 12:00:00,completed\nB,2026-06-01 12:00:00,completed\n';
    const r = importFiles([file('eats_order_details.csv', eats), file('rider_lifetime_trips-0.csv', tripsCsv)]);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.eatsByYear).toEqual({ 2026: 2 });
  });

  it('runs the sample through the same path', () => {
    const r = importFiles([file('sample.csv', sampleCsv())]);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.trips.length).toBeGreaterThan(400);
  });
});

describe('import errors', () => {
  it('not a ZIP or CSV', () => {
    const r = importFiles([{ name: 'photo.png', bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]) }]);
    expect(r).toEqual({ ok: false, error: { code: 'unsupported', opened: ['photo.png'] } });
  });

  it('no trips file, naming what was opened', () => {
    const r = importFiles([file('profile_data.csv', 'first_name,email\nA,b\n')]);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe('no-trips');
      expect(r.error.opened).toEqual(['profile_data.csv']);
      expect(r.error.looksLike).toMatch(/account details/);
    }
  });

  it('trips file with no rows', () => {
    const header = tripsCsv.split(/\r?\n/)[0]!;
    const r = importFiles([file('rider_lifetime_trips-0.csv', header + '\n')]);
    expect(r).toEqual({ ok: false, error: { code: 'empty', opened: ['rider_lifetime_trips-0.csv'] } });
  });

  it('damaged ZIP', () => {
    const zip = zipSync({ 'Rider/trips.csv': strToU8(tripsCsv) });
    const r = importFiles([{ name: 'uber.zip', bytes: zip.slice(0, 40) }]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('zip-damaged');
  });

  it('password-protected ZIP', () => {
    const zip = zipSync({ 'Rider/trips.csv': strToU8(tripsCsv) });
    // Set the "encrypted" bit in the local and central headers.
    zip[6] = zip[6]! | 1;
    const cd = zip.findIndex((_, i) => zip[i] === 0x50 && zip[i + 1] === 0x4b && zip[i + 2] === 0x01 && zip[i + 3] === 0x02);
    zip[cd + 8] = zip[cd + 8]! | 1;
    const r = importFiles([{ name: 'uber.zip', bytes: zip }]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('zip-encrypted');
  });
});
