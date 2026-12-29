import { buildDeck, type CardModel } from '../lib/deck';
import { importFiles } from '../lib/import';
import { buildPlaces, type PlaceIndex } from '../lib/places';
import { sampleCsv, sampleNames } from '../lib/sample';
import { computeYear, yearChecks, type YearCheck, type YearStats } from '../lib/stats';
import type { ImportData } from '../lib/types';

export interface Session {
  data: ImportData;
  index: PlaceIndex;
  checks: YearCheck[];
  sample: boolean;
  names: Record<string, string>;
  year: number;
  kept: boolean;
}

export function createSession(data: ImportData, opts: { sample?: boolean; names?: Record<string, string>; year?: number; kept?: boolean } = {}): Session {
  const index = buildPlaces(data.trips);
  const checks = yearChecks(data);
  const newestWithRides = checks.find((c) => c.rides > 0)?.year ?? checks[0]?.year ?? new Date().getFullYear();
  const year = opts.year && checks.some((c) => c.year === opts.year) ? opts.year : newestWithRides;
  return { data, index, checks, sample: !!opts.sample, names: opts.names ?? {}, year, kept: !!opts.kept };
}

let sampleCache: Session | undefined;

/** The invented sample year, read through the same importer as a real file. */
export function sampleSession(): Session {
  if (!sampleCache) {
    const bytes = new TextEncoder().encode(sampleCsv());
    const r = importFiles([{ name: 'sample.csv', bytes }]);
    if (!r.ok) throw new Error('sample failed to import');
    const s = createSession(r.data, { sample: true });
    s.names = sampleNames(s.index.places);
    sampleCache = s;
  }
  return { ...sampleCache, names: { ...sampleCache.names } };
}

export function statsFor(s: Session, year = s.year): YearStats {
  return computeYear(s.data, year, s.index);
}

export function deckFor(s: Session, stats: YearStats, revealNames: boolean): CardModel[] {
  return buildDeck(stats, { names: s.names, revealNames });
}

export function headingFor(s: Session): string {
  return `Backseat ${s.year}`;
}
