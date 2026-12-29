/**
 * Invented trips with the same columns as Uber's rider_lifetime_trips file.
 * Every place, address, coordinate and time here is made up.
 */
import Papa from 'papaparse';

export const TRIP_HEADERS = [
  'city_name', 'profile_type', 'currency_code', 'timezone', 'flow', 'product_type_name', 'global_product_name',
  'request_timestamp_local', 'request_timestamp_utc', 'request_lat', 'request_lng',
  'begintrip_timestamp_local', 'begintrip_timestamp_utc', 'begintrip_lat', 'begintrip_lng',
  'dropoff_timestamp_local', 'dropoff_timestamp_utc', 'dropoff_lat', 'dropoff_lng', 'destination_lat', 'destination_lng',
  'eta', 'surge_multiplier', 'is_surged', 'has_destination', 'begintrip_string', 'destination_string', 'is_pool_matched',
  'request_to_begin_distance_miles', 'request_to_begin_duration_seconds', 'trip_distance_miles', 'trip_duration_seconds',
  'status', 'is_completed', 'is_fare_split', 'is_flat_rate', 'is_cash_trip', 'client_app_version', 'client_device',
  'promotion_local', 'promotion_usd', 'credits_local', 'credits_usd', 'has_client_upfront_fare',
  'client_upfront_fare_local', 'client_upfront_fare_usd', 'original_fare_local', 'original_fare_usd',
  'base_fare_local', 'base_fare_usd', 'surge_fare_local', 'surge_fare_usd', 'minimum_fare_roundup_local', 'minimum_fare_roundup_usd',
  'per_mile_fare_local', 'per_mile_fare_usd', 'per_minute_fare_local', 'per_minute_fare_usd',
  'cancellation_fee_local', 'cancellation_fee_usd', 'rounding_down_amount_local', 'rounding_down_amount_usd',
  'service_fee_local', 'service_fee_usd', 'toll_amount_local', 'toll_amount_usd', 'booking_fee_local', 'booking_fee_usd',
  'tip_amount_local_currency', 'tip_currency_code', 'payment_type', 'card_number', 'fare_distance_miles', 'fare_duration_minutes',
  'concierge_source_type', 'wait_time_fare_local', 'wait_time_fare_usd', 'driver_cancellation_reason', 'is_multidestination',
  'long_distance_surcharge_local', 'long_distance_surcharge_usd', 'ufp_type', 'cancellation_type', 'is_directed_dispatch_trip',
  'wait_duration_minutes', 'is_scheduled_trip', 'is_airport_trip',
] as const;

export type TripRow = Partial<Record<(typeof TRIP_HEADERS)[number], string>>;

const pad = (n: number) => String(n).padStart(2, '0');

/** "YYYY-MM-DD HH:MM:SS" of an instant, shifted by offsetHours. */
export function stamp(ms: number, offsetHours = 0): string {
  const d = new Date(ms + offsetHours * 3_600_000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

export interface FakeTrip {
  /** Local wall-clock start, as an ISO-like string "2026-03-02 07:10". */
  start: string;
  miles?: number;
  minutes?: number;
  waitMinutes?: number;
  status?: 'completed' | 'rider_canceled' | 'unfulfilled' | 'driver_canceled';
  product?: string;
  globalProduct?: string;
  from?: { lat: number; lng: number; address: string };
  to?: { lat: number; lng: number; address: string };
  fare?: number;
  promotion?: number;
  surged?: boolean;
  scheduled?: boolean;
  airport?: boolean;
  /** Local offset from UTC in hours. Defaults to +2 (Africa/Johannesburg). */
  offset?: number;
  timezone?: string;
}

/** One row with the real column names from invented values. */
export function fakeRow(t: FakeTrip): TripRow {
  const offset = t.offset ?? 2;
  const [date, time] = t.start.split(' ');
  const localMs = Date.parse(`${date}T${time}:00Z`);
  const beginMs = localMs - offset * 3_600_000;
  const wait = (t.waitMinutes ?? 5) * 60_000;
  const requestMs = beginMs - wait;
  const status = t.status ?? 'completed';
  const done = status === 'completed';
  const durMs = (t.minutes ?? 20) * 60_000;
  const endMs = beginMs + durMs;
  const from = t.from ?? { lat: -26.0, lng: 28.0, address: '1 Invented Rd, Sampleton, Johannesburg, 2000, South Africa' };
  const to = t.to ?? { lat: -26.05, lng: 28.05, address: '2 Madeup St, Fictionvale, Johannesburg, 2001, South Africa' };
  const fare = t.fare ?? 80;
  const promo = t.promotion ?? 0;
  return {
    city_name: 'Johannesburg and Pretoria',
    currency_code: 'ZAR',
    timezone: t.timezone ?? 'Africa/Johannesburg',
    flow: 'UberX',
    product_type_name: t.product ?? 'Uber Go',
    global_product_name: t.globalProduct ?? 'UberX',
    request_timestamp_local: stamp(requestMs, offset),
    request_timestamp_utc: stamp(requestMs),
    request_lat: String(from.lat),
    request_lng: String(from.lng),
    begintrip_timestamp_local: done ? stamp(beginMs, offset) : '',
    begintrip_timestamp_utc: done ? stamp(beginMs) : '',
    begintrip_lat: done ? String(from.lat) : '',
    begintrip_lng: done ? String(from.lng) : '',
    dropoff_timestamp_local: done ? stamp(endMs, offset) : '',
    dropoff_timestamp_utc: done ? stamp(endMs) : '',
    dropoff_lat: done ? String(to.lat) : '',
    dropoff_lng: done ? String(to.lng) : '',
    destination_lat: String(to.lat),
    destination_lng: String(to.lng),
    is_surged: t.surged ? 'true' : 'false',
    has_destination: 'true',
    begintrip_string: from.address,
    destination_string: to.address,
    request_to_begin_duration_seconds: done ? String(wait / 1000) : '',
    trip_distance_miles: done ? String(t.miles ?? 5) : '0.0',
    trip_duration_seconds: done ? String(durMs / 1000) : '0',
    status,
    is_completed: done ? 'true' : 'false',
    is_cash_trip: 'false',
    promotion_local: done && promo ? String(-promo) : '',
    client_upfront_fare_local: String(fare - promo),
    original_fare_local: done ? String(fare) : '0.0',
    cancellation_fee_local: '0.0',
    tip_amount_local_currency: '',
    cancellation_type: status === 'rider_canceled' ? 'requester_canceled' : '',
    is_scheduled_trip: t.scheduled ? 'true' : 'false',
    is_airport_trip: t.airport ? 'true' : 'false',
  };
}

export function toCsv(rows: TripRow[], headers: readonly string[] = TRIP_HEADERS): string {
  return Papa.unparse({ fields: [...headers], data: rows.map((r) => headers.map((h) => (r as Record<string, string>)[h] ?? '')) });
}

/** Small seeded generator so the sample is the same every time. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Invented stops. Coordinates sit on a made-up grid, not real addresses. */
export const SAMPLE_PLACES = {
  home: { lat: -26.1, lng: 28.0, address: '14 Acacia Rd, Hillview, Johannesburg, 2001, South Africa' },
  work: { lat: -26.06, lng: 28.06, address: '90 Commerce Ave, Northgate Park, Johannesburg, 2196, South Africa' },
  gym: { lat: -26.13, lng: 28.04, address: '3 Fitness Lane, Greenside East, Johannesburg, 2193, South Africa' },
  friday: { lat: -26.2, lng: 28.03, address: '7 Lantern St, Old Market, Johannesburg, 2001, South Africa' },
  airport: { lat: -26.13, lng: 28.24, address: 'Airport Terminal Rd, Kempton, 1627, South Africa' },
};

export const SAMPLE_NAMES: Record<keyof typeof SAMPLE_PLACES, string> = {
  home: 'Home',
  work: 'Work',
  gym: 'Gym',
  friday: 'Friday spot',
  airport: 'OR Tambo',
};

/** The invented sample: three years of a peak-hour commuter in Gauteng. */
export function sampleCsv(): string {
  const r = rng(2026);
  const rows: TripRow[] = [];
  const P = SAMPLE_PLACES;
  const jitter = (p: { lat: number; lng: number; address: string }) => ({ ...p, lat: p.lat + (r() - 0.5) * 0.0008, lng: p.lng + (r() - 0.5) * 0.0008 });
  const plan: Record<number, number> = { 2024: 96, 2025: 171, 2026: 214 };
  for (const [yearStr, target] of Object.entries(plan)) {
    const year = Number(yearStr);
    let made = 0;
    let guard = 0;
    while (made < target && guard++ < 5000) {
      const month = Math.floor(r() * 12) + 1;
      const day = Math.floor(r() * 28) + 1;
      const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
      const roll = r();
      let from = P.home, to = P.work, hour = 7, miles = 9 + r() * 3, minutes = 30 + r() * 10;
      if (weekday >= 1 && weekday <= 5 && roll < 0.27) {
        hour = 7;
      } else if (weekday >= 1 && weekday <= 5 && roll < 0.5) {
        from = P.work; to = P.home; hour = 17;
      } else if (roll < 0.66) {
        from = P.work; to = P.gym; hour = weekday === 0 || weekday === 6 ? 8 + Math.floor(r() * 5) : 18; miles = 4 + r(); minutes = 15 + r() * 6;
      } else if (weekday === 5 && roll < 0.84) {
        from = P.home; to = P.friday; hour = 20 + Math.floor(r() * 3); miles = 7 + r(); minutes = 22 + r() * 5;
      } else if (roll < 0.9 && year === 2026) {
        from = P.friday; to = P.home; hour = [23, 0, 1, 2, 3][Math.floor(r() * 5)]!; miles = 7 + r(); minutes = 18 + r() * 4;
      } else if (roll < 0.93) {
        from = P.work; to = P.airport; hour = 9 + Math.floor(r() * 8); miles = 24 + r() * 5; minutes = 40 + r() * 15;
      } else {
        from = P.home; to = { lat: -26.0 + r() * 0.3, lng: 27.9 + r() * 0.3, address: 'Somewhere Rd, Elsewhere, Johannesburg, 2000, South Africa' };
        hour = 9 + Math.floor(r() * 12); miles = 1 + r() * 8; minutes = 8 + miles * 2.5;
      }
      const minute = Math.floor(r() * 60);
      const status = r() < 0.08 ? 'rider_canceled' : r() < 0.03 ? 'unfulfilled' : 'completed';
      const fare = Math.round((25 + miles * 11 + (r() < 0.25 ? 30 : 0)) * 10) / 10;
      rows.push(
        fakeRow({
          start: `${year}-${pad(month)}-${pad(day)} ${pad(hour)}:${pad(minute)}`,
          miles: Math.round(miles * 100) / 100,
          minutes: Math.round(minutes),
          waitMinutes: 2 + r() * 8,
          status,
          from: jitter(from),
          to: jitter(to),
          fare,
          promotion: r() < 0.6 ? Math.round(fare * 0.15) : 0,
          surged: r() < 0.25,
          airport: to === P.airport,
        }),
      );
      if (status === 'completed') made++;
    }
  }
  // A few parcels, so the Check screen shows them being left out.
  for (let i = 0; i < 6; i++) rows.push(fakeRow({ start: `2026-0${1 + i}-10 12:00`, product: 'Connect', globalProduct: 'RiderItemDelivery', miles: 3 }));
  return toCsv(rows);
}

/** Names for the sample's stops, matched to the places found in the sample data. */
export function sampleNames(places: Array<{ id: string; centre: { lat: number; lng: number } }>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, p] of Object.entries(SAMPLE_PLACES) as Array<[keyof typeof SAMPLE_PLACES, (typeof SAMPLE_PLACES)['home']]>) {
    const hit = places.find((pl) => Math.abs(pl.centre.lat - p.lat) < 0.002 && Math.abs(pl.centre.lng - p.lng) < 0.002);
    if (hit) out[hit.id] = SAMPLE_NAMES[key];
  }
  return out;
}
