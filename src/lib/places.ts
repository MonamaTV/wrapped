import { CONFIG } from './config';
import type { LatLng, Trip } from './types';

export function distanceM(a: LatLng, b: LatLng): number {
  const R = 6_371_000;
  const toR = Math.PI / 180;
  const x =
    Math.sin(((b.lat - a.lat) * toR) / 2) ** 2 +
    Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(((b.lng - a.lng) * toR) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

export interface Place {
  /** Stable for the same file: "p0", "p1", ... in order of first visit. */
  id: string;
  centre: LatLng;
  /** Short "street, suburb" label for the Check screen only. Never on a card or image. */
  label: string;
}

const ABBREV: Array<[RegExp, string]> = [
  [/\bRoad$/i, 'Rd'],
  [/\bStreet$/i, 'St'],
  [/\bAvenue$/i, 'Ave'],
  [/\bDrive$/i, 'Dr'],
  [/\bBoulevard$/i, 'Blvd'],
];

/** "12 Some Road, Suburb, City, 2000, Country" -> "Some Rd, Suburb". Grouping text without postcodes or numbers. */
export function shortLabel(address: string | undefined): string {
  if (!address) return 'A regular stop';
  const parts = address
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p && !/^\d+$/.test(p) && !/^\d{4,}/.test(p));
  if (!parts.length) return 'A regular stop';
  let street = parts[0]!.replace(/^\d+[a-z]?\s+/i, '').replace(/^(unit|shop|no\.?)\s*\d+\w*\s*/i, '');
  for (const [re, short] of ABBREV) street = street.replace(re, short);
  const suburb = parts[1];
  const label = suburb && suburb.toLowerCase() !== street.toLowerCase() ? `${street}, ${suburb}` : street;
  return label.length > 40 ? label.slice(0, 39).trimEnd() + '…' : label;
}

export interface PlaceIndex {
  places: Place[];
  /** Index of each trip in the input array -> place id of its drop-off. */
  dropoffPlace: Map<number, string>;
  pickupPlace: Map<number, string>;
}

/**
 * Groups completed-ride drop-offs: a drop-off within the radius of an existing
 * place joins it; otherwise it starts a new place. Pickups are matched to the
 * nearest place within the same radius, so records can say "Work to Gym".
 */
export function buildPlaces(trips: Trip[], radiusM = CONFIG.placeRadiusM): PlaceIndex {
  const centres: Array<{ sumLat: number; sumLng: number; n: number; centre: LatLng; addresses: Map<string, number> }> = [];
  const dropoffPlace = new Map<number, string>();
  const order = trips
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => t.status === 'completed' && t.kind === 'ride' && t.dropoff)
    .sort((a, b) => (a.t.beginAt ?? 0) - (b.t.beginAt ?? 0));

  for (const { t, i } of order) {
    const p = t.dropoff!;
    let best = -1;
    let bestD = Infinity;
    centres.forEach((c, idx) => {
      const d = distanceM(c.centre, p);
      if (d <= radiusM && d < bestD) {
        best = idx;
        bestD = d;
      }
    });
    if (best < 0) {
      centres.push({ sumLat: 0, sumLng: 0, n: 0, centre: p, addresses: new Map() });
      best = centres.length - 1;
    }
    const c = centres[best]!;
    c.sumLat += p.lat;
    c.sumLng += p.lng;
    c.n++;
    c.centre = { lat: c.sumLat / c.n, lng: c.sumLng / c.n };
    if (t.dropoffAddress) {
      const key = shortLabel(t.dropoffAddress);
      c.addresses.set(key, (c.addresses.get(key) ?? 0) + 1);
    }
    dropoffPlace.set(i, `p${best}`);
  }

  const places: Place[] = centres.map((c, idx) => {
    const label = [...c.addresses.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'A regular stop';
    return { id: `p${idx}`, centre: c.centre, label };
  });

  const pickupPlace = new Map<number, string>();
  trips.forEach((t, i) => {
    if (t.status !== 'completed' || t.kind !== 'ride' || !t.pickup) return;
    let best: Place | undefined;
    let bestD = Infinity;
    for (const pl of places) {
      const d = distanceM(pl.centre, t.pickup);
      if (d <= radiusM && d < bestD) {
        best = pl;
        bestD = d;
      }
    }
    if (best) pickupPlace.set(i, best.id);
  });

  return { places, dropoffPlace, pickupPlace };
}
