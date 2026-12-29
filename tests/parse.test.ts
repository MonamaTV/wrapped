import { describe, expect, it } from 'vitest';
import { parseTrips, readCsv, normaliseStatus, productKind } from '../src/lib/parse';
import { fakeRow, toCsv, TRIP_HEADERS } from '../src/lib/sample';
import { localFromInstant, utcInstant } from '../src/lib/time';
import { isTripsHeader, mapColumns } from '../src/lib/headers';

const parse = (csv: string) => parseTrips(readCsv(csv));

describe('time zones', () => {
  it('uses the local column when present, crossing midnight', () => {
    // 23:30 UTC on 31 Dec is 01:30 local on 1 Jan in Johannesburg.
    const { trips } = parse(toCsv([fakeRow({ start: '2026-01-01 01:30' })]));
    expect(trips[0]!.local).toMatchObject({ year: 2026, month: 1, day: 1, hour: 1, minute: 30, weekday: 4 });
  });

  it('converts UTC with the timezone column when there are no local columns, across New Year', () => {
    const row = fakeRow({ start: '2026-01-01 01:30' });
    const headers = TRIP_HEADERS.filter((h) => !h.endsWith('_local') || h.includes('fare') || h.includes('promotion'));
    const { trips, warnings } = parse(toCsv([row], headers));
    expect(warnings.timezoneAssumed).toBe(false);
    expect(trips[0]!.local).toMatchObject({ year: 2026, month: 1, day: 1, hour: 1, minute: 30 });
    // The UTC instant is still in the old year.
    expect(new Date(trips[0]!.beginAt!).getUTCFullYear()).toBe(2025);
  });

  it('handles another zone and a written offset', () => {
    expect(utcInstant('2026-06-01 10:00:00 +0000 UTC')).toBe(Date.UTC(2026, 5, 1, 10));
    expect(utcInstant('2026-06-01T12:00:00+02:00')).toBe(Date.UTC(2026, 5, 1, 10));
    expect(localFromInstant(Date.UTC(2026, 5, 1, 10), 'Europe/London').hour).toBe(11);
    expect(localFromInstant(Date.UTC(2026, 0, 1, 10), 'Europe/London').hour).toBe(10);
  });

  it('flags when it has to assume the device zone', () => {
    const headers = TRIP_HEADERS.filter((h) => (!h.endsWith('_local') || h.includes('fare') || h.includes('promotion')) && h !== 'timezone');
    const { warnings } = parse(toCsv([fakeRow({ start: '2026-03-03 08:00' })], headers));
    expect(warnings.timezoneAssumed).toBe(true);
  });
});

describe('distance units', () => {
  it('converts miles to km', () => {
    const { trips, warnings } = parse(toCsv([fakeRow({ start: '2026-03-03 08:00', miles: 10 })]));
    expect(trips[0]!.distanceKm).toBeCloseTo(16.09, 2);
    expect(warnings.distanceUnit).toBe('miles');
  });

  it('keeps km when the header says km', () => {
    const csv = toCsv([fakeRow({ start: '2026-03-03 08:00', miles: 10 })]).replace('trip_distance_miles', 'trip_distance_km');
    const { trips, warnings } = parse(csv);
    expect(trips[0]!.distanceKm).toBe(10);
    expect(warnings.distanceUnit).toBe('km');
  });

  it('infers the unit from speed when the header has none', () => {
    // 8 units in 30 minutes: 16/h. As miles that is about 26 km/h, a city speed.
    const csv = toCsv([fakeRow({ start: '2026-03-03 08:00', miles: 8, minutes: 30 })]).replace('trip_distance_miles', 'Distance');
    const { trips, warnings } = parse(csv);
    expect(warnings.distanceUnit).toBe('inferred-miles');
    expect(trips[0]!.distanceKm).toBeCloseTo(12.87, 1);
  });
});

describe('headers', () => {
  it('matches tolerantly: case, spaces, underscores', () => {
    const m = mapColumns(['Request Time (UTC)', 'Begin Trip Time', 'Dropoff Time', 'STATUS', 'Trip-Distance (miles)', 'City']);
    expect(m.requestUtc).toBe(0);
    expect(m.beginUtc).toBe(1);
    expect(m.dropoffUtc).toBe(2);
    expect(m.status).toBe(3);
    expect(m.distanceMiles).toBe(4);
    expect(isTripsHeader(['Request Time (UTC)', 'Begin Trip Time', 'Dropoff Time', 'STATUS', 'Trip-Distance (miles)', 'City'])).toBe(true);
  });

  it('works with missing optional columns', () => {
    const csv = 'Request Time,Begin Trip Time,Dropoff Time,Status,Product Type\n2026-02-02 07:00:00 +0000 UTC,2026-02-02 07:05:00 +0000 UTC,2026-02-02 07:25:00 +0000 UTC,COMPLETED,UberX\n';
    const { trips, warnings, hasFares } = parse(csv);
    expect(trips).toHaveLength(1);
    expect(trips[0]!.durationSec).toBe(1200);
    expect(trips[0]!.waitSec).toBe(300);
    expect(trips[0]!.distanceKm).toBeUndefined();
    expect(hasFares).toBe(false);
    expect(warnings.distanceUnit).toBe('none');
  });

  it('rejects analytics headers', () => {
    expect(isTripsHeader(['event_name', 'msg.location.lat', 'msg.location.lng', 'msg.type', 'Event_Time_UTC', 'status', 'city_name'])).toBe(false);
  });
});

describe('statuses and products', () => {
  it('maps statuses', () => {
    expect(normaliseStatus('completed', undefined, undefined)).toBe('completed');
    expect(normaliseStatus('rider_canceled', 'requester_canceled', false)).toBe('rider_cancelled');
    expect(normaliseStatus('driver_canceled', undefined, false)).toBe('driver_cancelled');
    expect(normaliseStatus('CANCELED', undefined, false)).toBe('cancelled_unknown');
    expect(normaliseStatus('unfulfilled', undefined, false)).toBe('unfulfilled');
    expect(normaliseStatus(undefined, undefined, true)).toBe('completed');
  });

  it('recognises Eats and deliveries', () => {
    expect(productKind('UberEATS Marketplace')).toBe('eats');
    expect(productKind('Connect', 'RiderItemDelivery')).toBe('delivery');
    expect(productKind('Uber Go', 'UberX')).toBe('ride');
  });

  it('keeps cancellations without trip times', () => {
    const { trips } = parse(toCsv([fakeRow({ start: '2026-03-03 08:00', status: 'rider_canceled' })]));
    expect(trips[0]!.status).toBe('rider_cancelled');
    expect(trips[0]!.local.year).toBe(2026);
    expect(trips[0]!.durationSec).toBeUndefined();
  });
});

describe('bad rows', () => {
  it('skips and counts rows that cannot be read', () => {
    const good = fakeRow({ start: '2026-03-03 08:00' });
    const noTime = { ...fakeRow({ start: '2026-03-03 09:00' }), begintrip_timestamp_local: 'soon', begintrip_timestamp_utc: 'later', request_timestamp_local: '', request_timestamp_utc: '' };
    let csv = toCsv([good, noTime]);
    csv += '\r\nonly,three,fields';
    const { trips, warnings } = parse(csv);
    expect(trips).toHaveLength(1);
    expect(warnings.badRows).toBe(2);
  });

  it('reads fares as paid = fare + promotion', () => {
    const { trips, currencies } = parse(toCsv([fakeRow({ start: '2026-03-03 08:00', fare: 100, promotion: 15 })]));
    expect(trips[0]!.fare).toEqual({ currency: 'ZAR', paid: 85, saved: 15 });
    expect(currencies).toEqual(['ZAR']);
  });
});
