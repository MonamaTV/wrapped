/** Invented files for the browser tests. Nothing here comes from a real export. */
import { strToU8, zipSync } from 'fflate';
import { fakeRow, sampleCsv, toCsv, type FakeTrip } from '../src/lib/sample';

export function sampleZip(): Buffer {
  const zip = zipSync({
    'Uber Data/Rider/rider_lifetime_trips-0.csv': strToU8(sampleCsv()),
    'Uber Data/Rider/rider_lifetime_ratings_received-0.csv': strToU8('five_star_rating\n5\n5\n4\n'),
    'Uber Data/Account and Profile/profile_data.csv': strToU8('first_name,email\nA,b\n'),
  });
  return Buffer.from(zip);
}

/** n completed trips in 2026, with one regular stop that has a very long name. */
export function tripsCsv(n: number): string {
  const home = { lat: -26.1, lng: 28.0, address: '1 Invented Rd, Sampleton, Johannesburg, 2001, South Africa' };
  const far = {
    lat: -26.05,
    lng: 28.05,
    address: '77 The Extraordinarily Long Imaginary Boulevard Of Testing, Neverwhere Gardens Extension Seventeen, Johannesburg, 2196, South Africa',
  };
  const trips: FakeTrip[] = Array.from({ length: n }, (_, i) => ({
    start: `2026-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')} ${String([7, 8, 17, 23, 13][i % 5]).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}`,
    miles: 3 + (i % 7),
    minutes: 12 + (i % 20),
    from: i % 2 ? far : home,
    to: i % 2 ? home : far,
  }));
  return toCsv(trips.map(fakeRow));
}
