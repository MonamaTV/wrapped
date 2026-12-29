/**
 * Profiles every CSV in data/Rider/ without printing any row.
 *
 * Output is limited to: headers, detected types, share of empty values,
 * masked formats (letters -> a/A runs, digits -> 9), distinct values for
 * status / product / city / currency columns, and per-year counts.
 *
 * Usage: npm run profile [-- --dir data/Rider]
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';
import Papa from 'papaparse';

const args = process.argv.slice(2);
const dirArg = args.indexOf('--dir');
const DIR = dirArg >= 0 ? args[dirArg + 1]! : 'data/Rider';

const KEEP_TOKENS = new Set(['UTC', 'GMT', 'T', 'Z', 'AM', 'PM', 'NaN', 'null', 'true', 'false']);
/** status, product, city and currency columns only: never amounts, fares, fees or tips. */
const DISTINCT_HEADER = /status|product|city|currency/i;
const NEVER_DISTINCT = /amount|fare|fee|tip|lat|lng|string|address|id$/i;
const ANALYTICS_FILE = /analytics/i;

type ColType = 'empty' | 'integer' | 'decimal' | 'datetime' | 'boolean' | 'text';

/** Masks a value: digits become 9, letter runs become a single a/A, known tokens stay. */
export function mask(value: string, collapseLetters: boolean): string {
  let out = value.replace(/[0-9]/g, '9');
  out = out.replace(/[A-Za-zÀ-ɏ]+/g, (word) => {
    if (KEEP_TOKENS.has(word)) return word;
    if (!collapseLetters) return word.replace(/[A-Z]/g, 'A').replace(/[a-zÀ-ɏ]/g, 'a');
    return /^[A-Z]/.test(word) ? 'Aa' : 'a';
  });
  return out.length > 60 ? out.slice(0, 57) + '...' : out;
}

function detectType(values: string[]): ColType {
  const filled = values.filter((v) => v.trim() !== '');
  if (filled.length === 0) return 'empty';
  const all = (re: RegExp) => filled.every((v) => re.test(v.trim()));
  if (all(/^-?\d+$/)) return 'integer';
  if (all(/^-?\d*\.\d+$|^-?\d+(\.\d+)?$/)) return 'decimal';
  if (all(/^(true|false)$/i)) return 'boolean';
  if (all(/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/)) return 'datetime';
  return 'text';
}

function detectEncoding(buf: Buffer): string {
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return 'UTF-8 with BOM';
  if (buf[0] === 0xff && buf[1] === 0xfe) return 'UTF-16 LE';
  if (buf[0] === 0xfe && buf[1] === 0xff) return 'UTF-16 BE';
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(buf);
    return /[\x80-\xff]/.test(buf.toString('latin1')) ? 'UTF-8 (non-ASCII present)' : 'UTF-8 (ASCII only)';
  } catch {
    return 'not valid UTF-8 (probably Windows-1252)';
  }
}

function pct(n: number, d: number): string {
  return d === 0 ? '-' : `${((n / d) * 100).toFixed(1)}%`;
}

function topCounts(values: string[], limit: number): Array<[string, number]> {
  const m = new Map<string, number>();
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
}

function profileFile(path: string): void {
  const buf = readFileSync(path);
  const encoding = detectEncoding(buf);
  const text = buf.toString('utf8').replace(/^﻿/, '');
  const parsed = Papa.parse<string[]>(text, { skipEmptyLines: true });
  const [header = [], ...rows] = parsed.data;
  const isAnalytics = ANALYTICS_FILE.test(basename(path));

  console.log(`\n## ${basename(path)}`);
  console.log(`size: ${(statSync(path).size / 1024).toFixed(1)} KiB`);
  console.log(`rows (excluding header): ${rows.length}`);
  console.log(`delimiter: ${JSON.stringify(parsed.meta.delimiter)}  line break: ${JSON.stringify(parsed.meta.linebreak)}`);
  console.log(`encoding: ${encoding}`);
  console.log(`parse errors: ${parsed.errors.length}`);
  const widths = topCounts(rows.map((r) => String(r.length)), 3);
  console.log(`row widths (field count: rows): ${widths.map(([w, n]) => `${w}: ${n}`).join(', ')} (header has ${header.length})`);
  if (isAnalytics) console.log('note: app analytics file. Not used by the app; only shape is reported.');

  console.log('\n| # | header | type | empty | masked formats (top 3) |');
  console.log('|---|---|---|---|---|');
  header.forEach((h, i) => {
    const values = rows.map((r) => r[i] ?? '');
    const type = detectType(values);
    const empty = values.filter((v) => v.trim() === '').length;
    const collapse = type === 'text';
    const formats = topCounts(values.filter((v) => v.trim() !== '').map((v) => mask(v, collapse)), 3)
      .map(([f, n]) => `\`${f}\` (${pct(n, rows.length)})`)
      .join(', ');
    console.log(`| ${i} | \`${h}\` | ${type} | ${pct(empty, rows.length)} | ${formats} |`);
  });

  if (!isAnalytics) {
    header.forEach((h, i) => {
      if (!DISTINCT_HEADER.test(h) || NEVER_DISTINCT.test(h)) return;
      const values = rows.map((r) => (r[i] ?? '').trim() || '(empty)');
      const counts = topCounts(values, 50);
      console.log(`\ndistinct \`${h}\` (${new Set(values).size} values):`);
      for (const [v, n] of counts) console.log(`  ${v}: ${n}`);
    });
  }

  // Years: use the first datetime column whose header looks like a request/begin time.
  const timeCols = header
    .map((h, i) => ({ h, i }))
    .filter(({ i }) => detectType(rows.map((r) => r[i] ?? '')) === 'datetime');
  const pick = timeCols.find(({ h }) => /request/i.test(h)) ?? timeCols.find(({ h }) => /begin|start/i.test(h)) ?? timeCols[0];
  if (pick) {
    const years = rows.map((r) => (r[pick.i] ?? '').slice(0, 4)).filter((y) => /^\d{4}$/.test(y));
    const counts = topCounts(years, 100).sort((a, b) => a[0].localeCompare(b[0]));
    console.log(`\nyears by \`${pick.h}\` (date as written in the column): earliest ${counts[0]?.[0]}, latest ${counts.at(-1)?.[0]}`);
    console.log(`  rows per year: ${counts.map(([y, n]) => `${y}: ${n}`).join(', ')}`);
  }
}

const files = readdirSync(DIR).filter((f) => f.toLowerCase().endsWith('.csv')).sort();
console.log(`# Data profile of ${DIR} (${files.length} CSV files)`);
for (const f of files) profileFile(join(DIR, f));
