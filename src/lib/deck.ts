import { CONFIG } from './config';
import { compareDistance, type Comparison } from './distance';
import { bigDuration, capitalise, clock, hourLabel, km, list, money, MONTHS, num, plural, WEEKDAYS, words } from './format';
import { passengerType, type PassengerType } from './passenger';
import type { YearStats } from './stats';

export type Colour = 'blue' | 'green' | 'white' | 'tar' | 'yellow' | 'brown' | 'red' | 'sky';

export const COLOURS = {
  blue: '#0B4DA2',
  green: '#00593A',
  yellow: '#FFC425',
  brown: '#6A3A1B',
  red: '#C4261D',
  tar: '#2B2F36',
  text: '#25282D',
  sky: '#CFE0EC',
  grey: '#545B64',
  white: '#FFFFFF',
} as const;

/** Background and foreground of each card colour. */
export const THEME: Record<Colour, { bg: string; fg: string }> = {
  blue: { bg: COLOURS.blue, fg: COLOURS.white },
  green: { bg: COLOURS.green, fg: COLOURS.white },
  white: { bg: COLOURS.white, fg: COLOURS.text },
  tar: { bg: COLOURS.tar, fg: COLOURS.white },
  yellow: { bg: COLOURS.yellow, fg: COLOURS.text },
  brown: { bg: COLOURS.brown, fg: COLOURS.white },
  red: { bg: COLOURS.red, fg: COLOURS.white },
  sky: { bg: COLOURS.sky, fg: COLOURS.text },
};

export type Row = [label: string, value: string];

interface Base {
  id: string;
  colour: Colour;
  /** Text alternative for the sign or chart. */
  alt: string;
}

export type CardModel =
  | (Base & { kind: 'trips'; title: string; value: string; unit: string; rows: Row[] })
  | (Base & { kind: 'distance'; title: [string, string]; body: string; comparison: Comparison })
  | (Base & { kind: 'time'; title: string; value: string; unit: string; body: string })
  | (Base & { kind: 'hours'; title: string; body: string; hours: number[]; highlight: number[]; rows: Row[] })
  | (Base & { kind: 'late'; title: string; value: string; under: [string, string]; body: string })
  | (Base & { kind: 'places'; title: string; items: Array<{ name: string; count: number }>; body: string })
  | (Base & { kind: 'waiting'; title: string; value: string; unit: string; body: string; rows: Row[] })
  | (Base & { kind: 'spending'; title: string; eyebrow: string; value: string; body: string; rows: Row[] })
  | (Base & { kind: 'summary'; eyebrow: string; title: string; body: string; tiles: Tile[]; passenger: PassengerType });

export interface Tile {
  value: string;
  label: string;
  colour: Colour;
  /** Wider tiles take 3 parts of a row, narrow ones 2, as in the design. */
  wide: boolean;
  /** Tile that depends on place names; hidden in images unless places are shown. */
  place?: boolean;
}

export interface DeckOptions {
  /** Names the person typed on the Check screen, by place id. */
  names: Record<string, string>;
  /** Use the typed names. In the app this is on; in images it follows "Show my places". */
  revealNames: boolean;
}

const COMMON_NOUNS = /^(work|home|gym|school|office|the office|campus|varsity|church|class|mall|the gym|my place|the club)$/i;

/** Name as it reads mid-sentence: "rides to work", "rides to Mom’s". */
function inSentence(name: string): string {
  return COMMON_NOUNS.test(name.trim()) ? name.trim().toLowerCase() : name.trim();
}

export function stopLetter(rank: number): string {
  return `Stop ${String.fromCharCode(65 + rank)}`;
}

function placeNamer(stats: YearStats, opts: DeckOptions) {
  const rank = new Map(stats.places.map((p, i) => [p.id, i]));
  return {
    /** Name shown in lists: the typed name, or "Stop A" by rank. */
    label(id: string): string {
      const typed = opts.revealNames ? opts.names[id]?.trim() : '';
      if (typed) return typed;
      const r = rank.get(id);
      return r === undefined ? 'a stop' : stopLetter(r);
    },
    /** Only a name the person typed, and only when names may be shown. */
    typed(id: string | undefined): string | undefined {
      if (!id || !opts.revealNames) return undefined;
      return opts.names[id]?.trim() || undefined;
    },
  };
}

export function isShortYear(stats: YearStats): boolean {
  return stats.trips < CONFIG.shortSetBelow;
}

function tripsCard(s: YearStats): CardModel {
  const rows: Row[] = s.previous.map((p, i) => [i === 0 ? 'Last year' : 'The year before', num(p.trips)]);
  return {
    id: 'trips',
    kind: 'trips',
    colour: 'blue',
    title: 'This year you got in',
    value: num(s.trips),
    unit: plural(s.trips, 'time'),
    rows,
    alt: `${num(s.trips)} ${plural(s.trips, 'trip')} this year` + rows.map(([l, v]) => `. ${l}: ${v}`).join(''),
  };
}

function distanceCard(s: YearStats): CardModel | undefined {
  if (s.distanceKm <= 0) return undefined;
  const comparison = compareDistance(s.distanceKm);
  return {
    id: 'distance',
    kind: 'distance',
    colour: 'green',
    title: ['You covered', `${km(s.distanceKm)} km`],
    body: comparison.sentence,
    comparison,
    alt: comparison.alt,
  };
}

function daysPhrase(hours: number): string {
  if (hours >= 24) {
    const d = hours / 24;
    const whole = Math.floor(d);
    const frac = d - whole;
    if (frac < 0.2) return `Just over ${words(whole)} full ${plural(whole, 'day')}.`;
    if (frac > 0.8) return `Nearly ${words(whole + 1)} full days.`;
    return `More than ${words(whole)} full ${plural(whole, 'day')}.`;
  }
  if (hours >= 8) return 'More than a full working day.';
  if (hours >= 1) {
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    return `${capitalise(words(h))} ${plural(h, 'hour')}${m ? ` and ${m} ${plural(m, 'minute')}` : ''} in all.`;
  }
  return 'Not even an hour in all.';
}

function timeCard(s: YearStats): CardModel | undefined {
  if (s.ridingSec <= 0) return undefined;
  const big = bigDuration(s.ridingSec);
  const avg = Math.max(1, Math.round(s.avgRideMin));
  const speed = s.avgSpeedKmh > 0 ? ` at about ${num(Math.round(s.avgSpeedKmh))}\u00A0km/h` : '';
  const avgLine = s.trips === 1 ? `Your ride took ${avg} ${plural(avg, 'minute')}${speed}.` : `Your average ride was ${avg} ${plural(avg, 'minute')}${speed}.`;
  return {
    id: 'time',
    kind: 'time',
    colour: 'white',
    title: 'Time spent looking out the window',
    value: big.value,
    unit: big.unit,
    body: `${big.unit === 'hour' || big.unit === 'hours' ? daysPhrase(s.ridingSec / 3600) + ' ' : ''}${avgLine}`,
    alt: `${big.value} ${big.unit} riding`,
  };
}

function hoursCard(s: YearStats): CardModel {
  const ranked = s.hours.map((n, h) => ({ h, n })).sort((a, b) => b.n - a.n || a.h - b.h);
  const top = ranked[0]!;
  const mean = s.trips / 24;
  const highlight: number[] = [];
  let title: string;
  if (top.n < 2 || top.n < CONFIG.peakOverMean * mean) {
    title = 'You keep your own hours';
  } else {
    highlight.push(top.h);
    const second = ranked.find((r) => Math.abs(r.h - top.h) > 1 && Math.abs(r.h - top.h) < 23 && r.n >= CONFIG.secondPeakRatio * top.n);
    if (second) highlight.push(second.h);
    highlight.sort((a, b) => a - b);
    title = `You run on ${list(highlight.map(hourLabel))}`;
  }
  let body: string;
  if (s.peakTrips === 0) body = `None of your ${num(s.trips)} trips were in peak traffic.`;
  else if (s.peakTrips === s.trips) body = `Every one of your ${num(s.trips)} trips was in peak traffic.`;
  else body = `${num(s.peakTrips)} of your ${num(s.trips)} trips ${s.peakTrips === 1 ? 'was' : 'were'} in peak traffic.`;

  const days = s.busiest.weekdays;
  let busiest: string;
  if (days.length === 1) busiest = `${WEEKDAYS[days[0]!]}, ${num(s.busiest.count)} ${plural(s.busiest.count, 'trip')}`;
  else if (days.length === 2) busiest = `${days.map((d) => WEEKDAYS[d]!.slice(0, 3)).join(' and ')}, ${num(s.busiest.count)} each`;
  else busiest = `A tie, ${num(s.busiest.count)} ${plural(s.busiest.count, 'trip')} each`;

  const peaks = highlight.map((h) => `${num(s.hours[h]!)} at ${hourLabel(h)}`);
  return {
    id: 'hours',
    kind: 'hours',
    colour: 'tar',
    title,
    body,
    hours: s.hours,
    highlight,
    rows: [['Busiest day', busiest]],
    alt: `Trips by hour of day.${peaks.length ? ` Peaks are ${list(peaks)}.` : ' No single peak hour.'}`,
  };
}

function lateCard(s: YearStats, opts: DeckOptions): CardModel | undefined {
  if (s.lateNights === 0 || !s.latest) return undefined;
  const l = s.latest.local;
  const names = placeNamer(s, opts);
  const from = names.typed(s.latest.from);
  const when = `a ${WEEKDAYS[l.weekday]} in ${MONTHS[l.month - 1]}`;
  const left = `You left ${from ? from + ' ' : ''}at ${clock(l.hour, l.minute)}.`;
  const body = s.lateNights === 1 ? `Just the one, on ${when}. ${left}` : `Your latest was ${when}. ${left}`;
  return {
    id: 'late',
    kind: 'late',
    colour: 'yellow',
    title: s.lateNights === 1 ? 'Caution: a late night' : 'Caution: late nights',
    value: num(s.lateNights),
    under: ['after', '10 pm'],
    body,
    alt: `Warning sign: ${num(s.lateNights)} ${plural(s.lateNights, 'trip')} after 10 pm`,
  };
}

function placesCard(s: YearStats, opts: DeckOptions): CardModel | undefined {
  if (!s.places.length) return undefined;
  const names = placeNamer(s, opts);
  const items = s.places.map((p) => ({ name: names.label(p.id), count: p.count }));
  const [first, second] = items;
  let body = `${num(first!.count)} rides to ${inSentence(first!.name)}.`;
  if (second && second.count >= 0.6 * first!.count) body += ` ${capitalise(inSentence(second.name).replace(/^(work|home|gym|school|office|campus|varsity|church|class|mall)$/, 'the $1'))} is putting up a fight.`;
  else if (second) body += ' Nothing else comes close.';
  return {
    id: 'places',
    kind: 'places',
    colour: 'brown',
    title: items.length === 1 ? 'Drivers could find this one with their eyes closed' : 'Drivers could find these with their eyes closed',
    items,
    body,
    alt: 'Your regular stops: ' + items.map((i) => `${i.name}, ${i.count} rides`).join('; '),
  };
}

function waitingCard(s: YearStats): CardModel | undefined {
  if (s.waitedTrips === 0) return undefined;
  const big = bigDuration(s.waitingSec);
  const m = Math.round(s.avgWaitMin);
  let body: string;
  if (s.avgWaitMin < 2) body = 'Less than two minutes a ride, on average. Quick.';
  else if (m <= 4) body = `${capitalise(words(m))} minutes a ride. Not bad at all.`;
  else if (m <= 8) body = `${capitalise(words(m))} minutes a ride, standing at the gate.`;
  else if (m <= 15) body = `${capitalise(words(m))} minutes a ride. Plenty of time to check your phone.`;
  else body = `${num(m)} minutes a ride, on average. That’s a lot of standing around.`;
  const rows: Row[] = [];
  if (s.driverCancelsKnown) rows.push(['Drivers cancelled on you', num(s.driverCancelled)]);
  if (s.youCancelled > 0 || s.noDriver > 0) {
    rows.push(['You cancelled on them', num(s.youCancelled)]);
    rows.push(['No driver found', num(s.noDriver)]);
  }
  return {
    id: 'waiting',
    kind: 'waiting',
    colour: 'red',
    title: 'Then there’s the waiting',
    value: big.value,
    unit: big.unit,
    body,
    rows,
    alt: `Stop sign: ${big.value} ${big.unit} spent waiting for pickups`,
  };
}

function spendingCard(s: YearStats): CardModel | undefined {
  const [main, ...others] = s.fares;
  if (!main || main.spent <= 0) return undefined;
  const per = main.spent / main.rides;
  const rows: Row[] = [[`A ride, on average`, money(per, main.currency)]];
  if (main.saved >= 1) rows.push(['Promotions took off', money(main.saved, main.currency)]);
  for (const o of others) rows.push([`Plus, on ${o.rides} ${plural(o.rides, 'ride')}`, money(o.spent, o.currency)]);
  let body: string;
  if (main.ridesWithSurgeInfo === 0) body = 'Fares as Uber recorded them, after promotions.';
  else if (main.surged === 0) body = 'Not a single surge price all year.';
  else {
    const ratio = main.surged / main.ridesWithSurgeInfo;
    body =
      ratio >= 0.5
        ? `${Math.round(ratio * 100)}% of your rides were surge priced.`
        : `1 in ${Math.round(1 / ratio)} rides was surge priced.`;
  }
  return {
    id: 'spending',
    kind: 'spending',
    colour: 'yellow',
    eyebrow: 'About',
    title: 'What the back seat cost',
    value: money(main.spent, main.currency),
    body,
    rows,
    alt: `Toll sign: about ${money(main.spent, main.currency)} spent on rides`,
  };
}

function summaryCard(s: YearStats, opts: DeckOptions): CardModel {
  const passenger = passengerType(s);
  const names = placeNamer(s, opts);
  const riding = bigDuration(s.ridingSec);
  const waiting = bigDuration(s.waitingSec);
  const tiles: Tile[] = [
    { value: num(s.trips), label: plural(s.trips, 'trip'), colour: 'blue', wide: false },
    { value: km(s.distanceKm), label: 'kilometres', colour: 'green', wide: true },
  ];
  if (s.lateNights > 0) tiles.push({ value: num(s.lateNights), label: plural(s.lateNights, 'late night'), colour: 'yellow', wide: true });
  else if (s.peakTrips > 0) tiles.push({ value: num(s.peakTrips), label: 'in peak traffic', colour: 'yellow', wide: true });
  else tiles.push({ value: num(Math.round(s.avgRideMin)), label: 'minute average', colour: 'yellow', wide: true });

  const top = s.places[0];
  if (top) {
    const typed = names.typed(top.id);
    tiles.push({ value: num(top.count), label: typed ? `rides to ${inSentence(typed)}` : 'rides to your top stop', colour: 'brown', wide: true, place: !!typed });
  } else {
    const d = s.busiest.weekdays[0] ?? 5;
    tiles.push({ value: num(s.busiest.count), label: `on ${WEEKDAYS[d]}s`, colour: 'brown', wide: true });
  }
  if (s.waitedTrips > 0) tiles.push({ value: waiting.value, label: `${waiting.unit} waiting`, colour: 'red', wide: true });
  if (s.ridingSec > 0) tiles.push({ value: riding.value, label: `${riding.unit} riding`, colour: 'tar', wide: false });
  return {
    id: 'summary',
    kind: 'summary',
    colour: 'sky',
    eyebrow: 'Your passenger type',
    title: passenger.name,
    body: passenger.tagline,
    tiles,
    passenger,
    alt: `${passenger.name}. ` + tiles.map((t) => `${t.value} ${t.label}`).join(', '),
  };
}

/** The cards for a year, leaving out any the data can't support. */
export function buildDeck(s: YearStats, opts: DeckOptions): CardModel[] {
  const short = isShortYear(s);
  const cards: Array<CardModel | undefined> = short
    ? [tripsCard(s), distanceCard(s), timeCard(s), lateCard(s, opts), spendingCard(s), summaryCard(s, opts)]
    : [
        tripsCard(s),
        distanceCard(s),
        timeCard(s),
        hoursCard(s),
        lateCard(s, opts),
        placesCard(s, opts),
        waitingCard(s),
        spendingCard(s),
        summaryCard(s, opts),
      ];
  return cards.filter((c): c is CardModel => c !== undefined);
}
