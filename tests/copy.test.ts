import { describe, expect, it } from 'vitest';
import { compareDistance } from '../src/lib/distance';
import { buildDeck, type CardModel } from '../src/lib/deck';
import { num } from '../src/lib/format';
import { passengerType, RULES } from '../src/lib/passenger';
import { parseTrips, readCsv } from '../src/lib/parse';
import { fakeRow, sampleCsv, sampleNames, toCsv, type FakeTrip } from '../src/lib/sample';
import { computeYear, type YearStats } from '../src/lib/stats';
import { buildPlaces } from '../src/lib/places';

const statsOf = (list: FakeTrip[], y = 2026) => computeYear({ trips: parseTrips(readCsv(toCsv(list.map(fakeRow)))).trips }, y);
const days = (n: number, hour = 8): FakeTrip[] =>
  Array.from({ length: n }, (_, i) => ({ start: `2026-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')} ${String(hour).padStart(2, '0')}:00` }));

describe('numbers', () => {
  it('uses a space for thousands', () => {
    expect(num(2386).replace(/\u00A0/g, ' ')).toBe('2 386');
    expect(num(1204000).replace(/\u00A0/g, ' ')).toBe('1 204 000');
    expect(num(5)).toBe('5');
  });
});

describe('distance comparison', () => {
  it('matches the design for 2 386 km', () => {
    const c = compareDistance(2386);
    expect(c.sentence).toBe('That’s Joburg to Cape Town, and most of the way home.');
    expect(c.marker[1]).toContain('414');
  });

  it('reads true from 20 to 20 000 km', () => {
    for (let km = 20; km <= 20000; km = Math.ceil(km * 1.07)) {
      const c = compareDistance(km);
      expect(c.sentence).toMatch(/^That’s .+\.$/);
      expect(c.sentence).not.toMatch(/\b1 times\b|\bback 0\b|-\d/);
      // The chosen route must be within reach: never claim more than 2.2 legs except as "N times".
      if (!c.laps) expect(c.legs).toBeLessThan(3.3);
      else expect(Math.abs(c.laps * 2 * c.route.km - km) / km).toBeLessThan(0.25);
    }
  });

  it('handles very short totals', () => {
    expect(compareDistance(5).sentence).toContain('OR Tambo');
    expect(compareDistance(0.8).sentence).toContain('it all adds up');
  });
});

describe('passenger type', () => {
  it('has 6 to 8 types including the design’s', () => {
    expect(RULES.length).toBeGreaterThanOrEqual(6);
    expect(RULES.length).toBeLessThanOrEqual(8);
    expect(RULES.map((r) => r.name)).toContain('The Peak Hour Regular');
  });

  it('is deterministic and always has a fallback', () => {
    const s = statsOf(days(30, 7));
    expect(passengerType(s)).toEqual(passengerType(s));
    expect(passengerType(s).id).toBe('peak-hour');
    const empty = statsOf([]);
    expect(passengerType(empty).id).toBe('occasional');
    const flat = statsOf(Array.from({ length: 24 }, (_, h) => ({ start: `2026-03-${String(2 + (h % 5)).padStart(2, '0')} ${String(h).padStart(2, '0')}:00`, miles: 5 })));
    expect(passengerType({ ...flat, lateNights: 0, peakTrips: 0, weekendTrips: 0, places: [] } as YearStats).id).toBe('easy-rider');
  });
});

const texts = (c: CardModel) => JSON.stringify(c);

describe('deck', () => {
  it('drops cards the data cannot support and plays a short set for small years', () => {
    const one = buildDeck(statsOf([{ start: '2026-03-02 08:00' }]), { names: {}, revealNames: true });
    expect(one.map((c) => c.kind)).toEqual(['trips', 'distance', 'time', 'spending', 'summary']);
    const trips = one[0]!;
    expect(trips.kind === 'trips' && trips.unit).toBe('time');
    expect(texts(one[2]!)).toContain('Your ride took');
  });

  it('copy holds for 5, 214 and 1 204 trips', () => {
    for (const n of [5, 214, 1204]) {
      const deck = buildDeck(statsOf(days(n)), { names: {}, revealNames: true });
      const first = deck[0]!;
      expect(first.kind === 'trips' && first.value.replace(/\u00A0/g, ' ')).toBe(num(n).replace(/\u00A0/g, ' '));
      for (const c of deck) expect(texts(c)).not.toMatch(/NaN|undefined|Infinity/);
    }
  });

  it('never puts an address on a card, and hides names unless allowed', () => {
    const r = sampleCsv();
    const trips = parseTrips(readCsv(r)).trips;
    const index = buildPlaces(trips);
    const s = computeYear({ trips }, 2026, index);
    const names = sampleNames(index.places);
    const shown = buildDeck(s, { names, revealNames: true }).map(texts).join(' ');
    const hidden = buildDeck(s, { names, revealNames: false }).map(texts).join(' ');
    for (const p of index.places) {
      expect(shown).not.toContain(p.label);
      expect(hidden).not.toContain(p.label);
    }
    for (const t of trips) if (t.dropoffAddress) expect(shown).not.toContain(t.dropoffAddress.split(',')[1]!.trim());
    expect(shown).toContain('Work');
    expect(hidden).not.toContain('Friday spot');
    expect(hidden).toContain('Stop A');
  });

  it('builds the full sample deck', () => {
    const trips = parseTrips(readCsv(sampleCsv())).trips;
    const index = buildPlaces(trips);
    const s = computeYear({ trips }, 2026, index);
    const deck = buildDeck(s, { names: sampleNames(index.places), revealNames: true });
    expect(deck.map((c) => c.kind)).toEqual(['trips', 'distance', 'time', 'hours', 'late', 'places', 'waiting', 'spending', 'summary']);
    expect(s.trips).toBe(214);
  });
});
