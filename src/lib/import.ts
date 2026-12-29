import { unzipSync } from 'fflate';
import { CONFIG } from './config';
import { describeOtherFile, isAnalyticsHeader, isEatsHeader, isRatingsHeader, isTripsHeader, normaliseHeader } from './headers';
import { parseTrips, readCsv } from './parse';
import { localFromWallClock } from './time';
import type { ImportError, ImportResult, InputFile } from './types';

export type Progress = (fraction: number, stage: 'unzipping' | 'reading' | 'counting') => void;

class ImportFailure extends Error {
  constructor(public detail: ImportError) {
    super(detail.code);
  }
}

const baseName = (path: string) => path.split(/[\\/]/).pop() ?? path;

export function isZip(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05) && (bytes[3] === 0x04 || bytes[3] === 0x06);
}

interface ZipEntryInfo {
  name: string;
  encrypted: boolean;
}

/** Reads the ZIP central directory without decompressing anything. */
export function listZip(bytes: Uint8Array): ZipEntryInfo[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ImportFailure({ code: 'zip-damaged', opened: [] });
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const entries: ZipEntryInfo[] = [];
  const decoder = new TextDecoder();
  for (let n = 0; n < count; n++) {
    if (p + 46 > bytes.length || view.getUint32(p, true) !== 0x02014b50) throw new ImportFailure({ code: 'zip-damaged', opened: [] });
    const flags = view.getUint16(p + 8, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    entries.push({ name: decoder.decode(bytes.subarray(p + 46, p + 46 + nameLen)), encrypted: (flags & 1) === 1 });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

const wantedEntry = (name: string) => {
  const lower = name.toLowerCase();
  if (lower.startsWith('__macosx/') || baseName(lower).startsWith('._')) return false;
  if (lower.endsWith('.zip')) return true;
  return lower.endsWith('.csv') && !lower.includes('analytics');
};

/** Decompresses only the CSVs (and nested ZIPs) we might need. */
function expandZip(file: InputFile, depth: number): InputFile[] {
  let entries: ZipEntryInfo[];
  try {
    entries = listZip(file.bytes);
  } catch {
    throw new ImportFailure({ code: 'zip-damaged', opened: [baseName(file.name)] });
  }
  if (entries.some((e) => e.encrypted && wantedEntry(e.name))) throw new ImportFailure({ code: 'zip-encrypted', opened: [baseName(file.name)] });
  let out: Record<string, Uint8Array>;
  try {
    out = unzipSync(file.bytes, {
      filter: (f) => wantedEntry(f.name) && f.originalSize <= CONFIG.maxCsvBytes && (depth === 0 || !f.name.toLowerCase().endsWith('.zip')),
    });
  } catch {
    throw new ImportFailure({ code: 'zip-damaged', opened: [baseName(file.name)] });
  }
  const files: InputFile[] = [];
  for (const [name, bytes] of Object.entries(out)) {
    if (name.toLowerCase().endsWith('.zip')) {
      if (isZip(bytes)) files.push(...expandZip({ name, bytes }, depth + 1));
    } else files.push({ name, bytes });
  }
  return files;
}

export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

function looksLikeText(bytes: Uint8Array): boolean {
  const sample = bytes.subarray(0, 4096);
  if (sample.length === 0) return true;
  let zeros = 0;
  for (const b of sample) if (b === 0) zeros++;
  return zeros === 0 || (sample[0] === 0xff && sample[1] === 0xfe) || (sample[0] === 0xfe && sample[1] === 0xff);
}

function headerLine(text: string): string[] {
  const firstChunk = text.slice(0, 8192);
  return readCsv(firstChunk.split(/\r?\n/)[0] ?? '').headers;
}

function eatsOrdersByYear(text: string): Record<number, number> {
  const table = readCsv(text);
  const norm = table.headers.map(normaliseHeader);
  const idx = norm.findIndex((h) => /time|date/.test(h));
  const out: Record<number, number> = {};
  if (idx < 0) return out;
  for (const r of table.rows) {
    const t = localFromWallClock(r[idx]);
    if (t) out[t.year] = (out[t.year] ?? 0) + 1;
  }
  return out;
}

function ratingsSummary(text: string): { count: number; average: number } | undefined {
  const table = readCsv(text);
  const idx = table.headers.map(normaliseHeader).findIndex((h) => h.includes('rating'));
  const values = table.rows.map((r) => Number(r[idx])).filter((n) => Number.isFinite(n) && n >= 1 && n <= 5);
  if (!values.length) return undefined;
  return { count: values.length, average: values.reduce((a, b) => a + b, 0) / values.length };
}

/** Reads what the person chose: a ZIP from Uber, a trips CSV, or several files together. */
export function importFiles(files: InputFile[], progress: Progress = () => {}): ImportResult {
  try {
    progress(0.05, 'unzipping');
    const csvs: InputFile[] = [];
    for (const f of files) {
      if (isZip(f.bytes)) csvs.push(...expandZip(f, 0));
      else if (looksLikeText(f.bytes) && !/\.(json|txt|pdf|html?|xlsx?)$/i.test(f.name)) csvs.push(f);
    }
    if (!csvs.length) throw new ImportFailure({ code: 'unsupported', opened: files.map((f) => baseName(f.name)) });

    progress(0.3, 'reading');
    const opened: string[] = [];
    let tripsText: { name: string; text: string } | undefined;
    let eatsByYear: Record<number, number> = {};
    let ratings: { count: number; average: number } | undefined;
    let looksLike: string | undefined;

    for (const f of csvs) {
      const text = decodeText(f.bytes);
      const headers = headerLine(text);
      opened.push(baseName(f.name));
      if (isTripsHeader(headers)) {
        // Several trips files (for instance two exports): keep the one with the most rows.
        if (!tripsText || text.length > tripsText.text.length) tripsText = { name: baseName(f.name), text };
      } else if (isAnalyticsHeader(headers)) {
        looksLike ??= describeOtherFile(f.name, headers);
      } else if (isEatsHeader(headers)) {
        eatsByYear = eatsOrdersByYear(text);
        looksLike ??= describeOtherFile(f.name, headers);
      } else if (isRatingsHeader(headers)) {
        ratings = ratingsSummary(text);
        looksLike ??= describeOtherFile(f.name, headers);
      } else {
        looksLike ??= describeOtherFile(f.name, headers);
      }
    }

    if (!tripsText) {
      const detail: ImportError = { code: 'no-trips', opened };
      if (looksLike) detail.looksLike = looksLike;
      throw new ImportFailure(detail);
    }

    progress(0.6, 'counting');
    const table = readCsv(tripsText.text);
    if (table.rows.length === 0) throw new ImportFailure({ code: 'empty', opened: [tripsText.name] });
    const parsed = parseTrips(table);
    if (parsed.trips.length === 0) throw new ImportFailure({ code: 'empty', opened: [tripsText.name] });

    progress(1, 'counting');
    const data = {
      trips: parsed.trips,
      sourceName: tripsText.name,
      warnings: parsed.warnings,
      eatsByYear,
      hasFares: parsed.hasFares,
      currencies: parsed.currencies,
      ...(ratings ? { ratings } : {}),
    };
    return { ok: true, data };
  } catch (e) {
    if (e instanceof ImportFailure) return { ok: false, error: e.detail };
    return { ok: false, error: { code: 'unsupported', opened: files.map((f) => baseName(f.name)) } };
  }
}
