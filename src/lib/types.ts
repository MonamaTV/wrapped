/** Wall-clock time where the trip happened. month is 1-12, weekday 0 = Sunday. */
export interface LocalTime {
  year: number;
  month: number;
  day: number;
  weekday: number;
  hour: number;
  minute: number;
}

export type TripStatus =
  | 'completed'
  | 'rider_cancelled'
  | 'driver_cancelled'
  | 'cancelled_unknown'
  | 'unfulfilled'
  | 'other';

export type TripKind = 'ride' | 'delivery' | 'eats';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Fare {
  currency: string;
  /** What the rider paid: fare before promotions + promotion (negative) + tip. */
  paid: number;
  /** Promotions as a positive amount saved. */
  saved: number;
}

/** One normalised row from the trips file. Optional fields may be absent in other exports. */
export interface Trip {
  status: TripStatus;
  kind: TripKind;
  product?: string;
  city?: string;
  /** Epoch ms, true instants. */
  requestAt?: number;
  beginAt?: number;
  dropoffAt?: number;
  /** Local time of the trip start (request time if it never started). Decides year, hour, weekday. */
  local: LocalTime;
  distanceKm?: number;
  durationSec?: number;
  waitSec?: number;
  scheduled?: boolean;
  airport?: boolean;
  surged?: boolean;
  fare?: Fare;
  cancellationFee?: number;
  pickup?: LatLng;
  dropoff?: LatLng;
  /** Raw address strings. Used only to label stops on the Check screen; never on cards or images. */
  pickupAddress?: string;
  dropoffAddress?: string;
}

export type ImportErrorCode =
  | 'unsupported'
  | 'no-trips'
  | 'empty'
  | 'zip-encrypted'
  | 'zip-damaged';

export interface ImportError {
  code: ImportErrorCode;
  /** File names that were opened, for the Wrong file screen. */
  opened: string[];
  /** What the opened file seems to hold, if recognised. */
  looksLike?: string;
}

export interface ImportWarnings {
  /** Rows that could not be read and were skipped. */
  badRows: number;
  /** Local time was computed with the device's timezone because the file had none. */
  timezoneAssumed: boolean;
  /** Distance header had no unit; it was inferred from speeds. */
  distanceUnit: 'miles' | 'km' | 'inferred-miles' | 'inferred-km' | 'none';
}

export interface ImportData {
  trips: Trip[];
  sourceName: string;
  warnings: ImportWarnings;
  /** Uber Eats orders per local year, when an Eats file was included. */
  eatsByYear: Record<number, number>;
  /** Lifetime ratings received, when that file was included. */
  ratings?: { count: number; average: number };
  hasFares: boolean;
  currencies: string[];
}

export type ImportResult = { ok: true; data: ImportData } | { ok: false; error: ImportError };

export interface InputFile {
  name: string;
  bytes: Uint8Array;
}
