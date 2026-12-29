/** Lower case, letters and digits only: "Request Time (UTC)" -> "requesttimeutc". */
export function normaliseHeader(h: string): string {
  return h.replace(/^﻿/, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Each field lists acceptable normalised headers, most specific first. */
export const FIELD_ALIASES = {
  status: ['status', 'tripstatus', 'ridestatus'],
  isCompleted: ['iscompleted', 'completed'],
  cancellationType: ['cancellationtype'],
  product: ['producttypename', 'producttype', 'productname', 'product', 'vehicletype'],
  globalProduct: ['globalproductname'],
  city: ['cityname', 'city'],
  timezone: ['timezone', 'tz', 'triptimezone'],
  requestLocal: ['requesttimestamplocal', 'requesttimelocal', 'requestedatlocal'],
  requestUtc: ['requesttimestamputc', 'requesttimeutc', 'requesttimestamp', 'requesttime', 'requestedat'],
  beginLocal: ['begintriptimestamplocal', 'begintriptimelocal', 'tripstarttimelocal', 'starttimelocal'],
  beginUtc: ['begintriptimestamputc', 'begintriptimeutc', 'begintriptimestamp', 'begintriptime', 'tripstarttime', 'starttime'],
  dropoffLocal: ['dropofftimestamplocal', 'dropofftimelocal', 'tripendtimelocal', 'endtimelocal'],
  dropoffUtc: ['dropofftimestamputc', 'dropofftimeutc', 'dropofftimestamp', 'dropofftime', 'tripendtime', 'endtime'],
  distanceMiles: ['tripdistancemiles', 'distancemiles', 'tripdistancemi', 'distancemi'],
  distanceKm: ['tripdistancekm', 'distancekm', 'tripdistancekilometres', 'tripdistancekilometers', 'distancekilometres', 'distancekilometers'],
  distanceUnknown: ['tripdistance', 'distance'],
  durationSec: ['tripdurationseconds', 'durationseconds', 'tripdurationsec'],
  durationMin: ['tripdurationminutes', 'durationminutes'],
  waitSec: ['requesttobegindurationseconds'],
  scheduled: ['isscheduledtrip', 'isscheduled', 'scheduled', 'scheduledtrip'],
  airport: ['isairporttrip', 'airporttrip'],
  surged: ['issurged', 'surged'],
  currency: ['currencycode', 'currency', 'farecurrency', 'localcurrency'],
  originalFare: ['originalfarelocal', 'originalfare'],
  promotion: ['promotionlocal', 'promotion'],
  tip: ['tipamountlocalcurrency', 'tipamountlocal', 'tipamount', 'tip'],
  fareAmount: ['fareamount', 'farelocal', 'totalfare', 'fare'],
  cancellationFee: ['cancellationfeelocal', 'cancellationfee'],
  pickupLat: ['begintriplat', 'pickuplat', 'pickuplatitude', 'beginlat'],
  pickupLng: ['begintriplng', 'begintriplon', 'pickuplng', 'pickuplon', 'pickuplongitude', 'beginlng'],
  dropoffLat: ['dropofflat', 'dropofflatitude'],
  dropoffLng: ['dropofflng', 'dropofflon', 'dropofflongitude'],
  pickupAddress: ['begintripstring', 'begintripaddress', 'pickupaddress', 'pickuplocation'],
  dropoffAddress: ['destinationstring', 'dropoffaddress', 'destinationaddress', 'dropofflocation', 'destination'],
} as const;

export type Field = keyof typeof FIELD_ALIASES;
export type ColumnMap = Partial<Record<Field, number>>;

/** Finds the column for each field by exact match on the normalised header, trying aliases in order. */
export function mapColumns(headers: string[]): ColumnMap {
  const norm = headers.map(normaliseHeader);
  const map: ColumnMap = {};
  const used = new Set<number>();
  for (const field of Object.keys(FIELD_ALIASES) as Field[]) {
    for (const alias of FIELD_ALIASES[field]) {
      const i = norm.findIndex((h, idx) => !used.has(idx) && h === alias);
      if (i >= 0) {
        map[field] = i;
        used.add(i);
        break;
      }
    }
  }
  return map;
}

export function isTripsHeader(headers: string[]): boolean {
  const m = mapColumns(headers);
  const hasTime = m.requestUtc !== undefined || m.requestLocal !== undefined || m.beginUtc !== undefined || m.beginLocal !== undefined;
  const hasState = m.status !== undefined || m.isCompleted !== undefined || m.dropoffUtc !== undefined || m.dropoffLocal !== undefined;
  const hasTripDetail =
    m.distanceMiles !== undefined || m.distanceKm !== undefined || m.distanceUnknown !== undefined || m.product !== undefined || m.city !== undefined;
  return hasTime && hasState && hasTripDetail && !isAnalyticsHeader(headers);
}

export function isAnalyticsHeader(headers: string[]): boolean {
  const norm = headers.map(normaliseHeader);
  return norm.includes('eventname') || norm.filter((h) => h.startsWith('msg')).length >= 3;
}

export function isEatsHeader(headers: string[]): boolean {
  const norm = headers.map(normaliseHeader);
  return norm.some((h) => /restaurant|storename|eatsorder|orderstatus|ordertime/.test(h));
}

export function isRatingsHeader(headers: string[]): boolean {
  const norm = headers.map(normaliseHeader);
  return norm.length <= 3 && norm.some((h) => /rating/.test(h));
}

/** A plain description of a file that is not the trips file, for the Wrong file screen. */
export function describeOtherFile(name: string, headers: string[]): string | undefined {
  const n = name.toLowerCase();
  if (isAnalyticsHeader(headers) || n.includes('analytics')) return 'It holds app activity, not your rides.';
  if (isRatingsHeader(headers) || n.includes('rating')) return 'It holds your ratings, not your rides.';
  if (isEatsHeader(headers) || n.includes('eats')) return 'It holds Uber Eats orders, not your rides.';
  if (/profile|account|user/.test(n)) return 'It holds your account details, not your rides.';
  if (/payment|card|wallet/.test(n)) return 'It holds payment details, not your rides.';
  if (/driver|partner|earning/.test(n)) return 'It holds driver records, not rides you took.';
  return undefined;
}
