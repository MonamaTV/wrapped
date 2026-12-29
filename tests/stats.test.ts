import { describe, expect, it } from 'vitest';
import { parseTrips, readCsv } from '../src/lib/parse';
import { fakeRow, toCsv, type FakeTrip } from '../src/lib/sample';
import { computeYear, yearChecks } from '../src/lib/stats';
import { buildPlaces, shortLabel } from '../src/lib/places';

const tripsOf = (list: FakeTrip[]) => parseTrips(readCsv(toCsv(list.map(fakeRow)))).trips;
const year = (list: FakeTrip[], y = 2026) => computeYear({ trips: tripsOf(list) }, y);

const A = { lat: -26.1, lng: 28.0, address: '5 Invented Rd, Sampleton, Johannesburg, 2001, South Africa' };
const B = { lat: -26.05, lng: 28.05, address: '9 Madeup St, Fictionvale, Johannesburg, 2196, South Africa' };

describe('definitions', () => {
  it('counts completed rides only: no cancellations, no deliveries, no Eats', () => {
    const s = year([
      { start: '2026-03-02 08:00' },
      { start: '2026-03-02 09:00', status: 'rider_canceled' },
      { start: '2026-03-02 10:00', status: 'unfulfilled' },
      { start: '2026-03-02 11:00', product: 'Connect', globalProduct: 'RiderItemDelivery' },
      { start: '2026-03-02 12:00', product: 'UberEATS' },
    ]);
    expect(s.trips).toBe(1);
    expect(s.youCancelled).toBe(1);
    expect(s.noDriver).toBe(1);
    expect(s.driverCancelsKnown).toBe(false);
  });

  it('puts a trip in the year of its local start', () => {
    const trips = tripsOf([{ start: '2026-01-01 00:30' }, { start: '2025-12-31 23:30' }]);
    const checks = yearChecks({ trips, eatsByYear: {} });
    expect(checks.map((c) => [c.year, c.rides])).toEqual([[2026, 1], [2025, 1]]);
  });

  it('peak traffic is weekdays 06:00-08:59 and 16:00-18:59', () => {
    const s = year([
      { start: '2026-03-02 06:00' }, // Monday
      { start: '2026-03-02 08:59' },
      { start: '2026-03-02 09:00' },
      { start: '2026-03-02 16:00' },
      { start: '2026-03-02 18:59' },
      { start: '2026-03-02 19:00' },
      { start: '2026-03-07 07:00' }, // Saturday
    ]);
    expect(s.peakTrips).toBe(4);
  });

  it('late night is 22:00-03:59 and the latest is the one closest to 04:00', () => {
    const s = year([
      { start: '2026-03-02 21:59' },
      { start: '2026-03-02 22:00' },
      { start: '2026-03-03 03:59' },
      { start: '2026-03-04 04:00' },
      { start: '2026-03-05 01:10' },
    ]);
    expect(s.lateNights).toBe(3);
    expect(s.latest?.local).toMatchObject({ hour: 3, minute: 59, day: 3 });
  });

  it('riding time and average speed use end minus start; waiting skips scheduled trips', () => {
    const s = year([
      { start: '2026-03-02 08:00', minutes: 30, miles: 12.427, waitMinutes: 4 },
      { start: '2026-03-03 08:00', minutes: 30, miles: 12.427, waitMinutes: 6 },
      { start: '2026-03-04 08:00', minutes: 30, miles: 12.427, waitMinutes: 60, scheduled: true },
    ]);
    expect(s.ridingSec).toBe(3 * 30 * 60);
    expect(s.avgSpeedKmh).toBeCloseTo(40, 0);
    expect(s.waitingSec).toBe(10 * 60);
    expect(s.waitedTrips).toBe(2);
  });

  it('excludes impossible values from totals, averages and records, and reports them', () => {
    const s = year([
      { start: '2026-03-02 08:00', minutes: 20, miles: 6 },
      { start: '2026-03-02 09:00', minutes: 0.5, miles: 6 }, // 30 seconds
      { start: '2026-03-02 10:00', minutes: 10, miles: 120 }, // 1 160 km/h
      { start: '2026-03-02 11:00', minutes: 20, miles: 6, waitMinutes: 500 },
    ]);
    expect(s.trips).toBe(4);
    expect(s.excluded).toMatchObject({ duration: 1, speed: 1, wait: 1 });
    expect(s.records.longest?.value).toBeCloseTo(9.66, 1);
    expect(s.distanceKm).toBeCloseTo(2 * 9.656, 1);
  });

  it('shows previous years only when they have data', () => {
    const s = year([{ start: '2026-03-02 08:00' }, { start: '2024-03-02 08:00' }]);
    expect(s.previous).toEqual([]);
    const t = year([{ start: '2026-03-02 08:00' }, { start: '2025-03-02 08:00' }, { start: '2025-04-02 08:00' }]);
    expect(t.previous).toEqual([{ year: 2025, trips: 2 }]);
  });

  it('sums fares per currency including cancellation fees', () => {
    const s = year([
      { start: '2026-03-02 08:00', fare: 100, promotion: 10, surged: true },
      { start: '2026-03-03 08:00', fare: 50 },
    ]);
    expect(s.fares).toEqual([{ currency: 'ZAR', spent: 140, saved: 10, rides: 2, surged: 1, ridesWithSurgeInfo: 2 }]);
  });
});

describe('places', () => {
  it('groups drop-offs that are a few metres apart and keeps distinct ones apart', () => {
    const nearB = { ...B, lat: B.lat + 0.0005, address: '11 Madeup St, Fictionvale, Johannesburg, 2196, South Africa' };
    const trips = tripsOf([
      { start: '2026-03-02 08:00', from: A, to: B },
      { start: '2026-03-03 08:00', from: A, to: nearB },
      { start: '2026-03-04 08:00', from: A, to: B },
      { start: '2026-03-04 18:00', from: B, to: A },
    ]);
    const index = buildPlaces(trips);
    expect(index.places).toHaveLength(2);
    const s = computeYear({ trips }, 2026, index);
    expect(s.places).toEqual([{ id: 'p0', count: 3, label: 'Madeup St, Fictionvale' }]);
    expect(s.records.longest?.from).toBe('p1');
  });

  it('makes a short label without numbers or postcodes', () => {
    expect(shortLabel('12 Long Street Road, Some Suburb, City, 2000, Country')).toBe('Long Street Rd, Some Suburb');
    expect(shortLabel('Airport Terminal')).toBe('Airport Terminal');
    expect(shortLabel(undefined)).toBe('A regular stop');
  });
});

describe('edge cases', () => {
  it('handles one trip', () => {
    const s = year([{ start: '2026-03-02 08:00' }]);
    expect(s.trips).toBe(1);
    expect(s.busiest).toEqual({ weekdays: [1], count: 1 });
  });

  it('handles no trips in a year', () => {
    const s = year([{ start: '2025-03-02 08:00' }]);
    expect(s.trips).toBe(0);
    expect(s.avgSpeedKmh).toBe(0);
    expect(s.places).toEqual([]);
  });
});
