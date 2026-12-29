import type { LocalTime } from './types';

const STAMP =
  /^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?\s*(UTC|GMT)?$/i;

export interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** Offset written in the string, in minutes, if any. */
  offsetMin?: number;
}

/** Reads "2026-03-01 07:15:00", "2026-03-01T07:15:00Z", "2026-03-01 07:15:00 +0000 UTC". */
export function parseWallClock(raw: string | undefined): WallClock | undefined {
  if (!raw) return undefined;
  const m = STAMP.exec(raw.trim());
  if (!m) return undefined;
  const [, y, mo, d, h, mi, s, off, utc] = m;
  const wc: WallClock = {
    year: Number(y),
    month: Number(mo),
    day: Number(d),
    hour: Number(h),
    minute: Number(mi),
    second: Number(s ?? 0),
  };
  if (wc.month < 1 || wc.month > 12 || wc.day < 1 || wc.day > 31 || wc.hour > 23 || wc.minute > 59) return undefined;
  if (off) {
    if (off.toUpperCase() === 'Z') wc.offsetMin = 0;
    else {
      const sign = off.startsWith('-') ? -1 : 1;
      const digits = off.replace(/[+:-]/g, '');
      wc.offsetMin = sign * (Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2, 4)));
    }
  } else if (utc) {
    wc.offsetMin = 0;
  }
  return wc;
}

/** Instant of a timestamp written in UTC (or with its own offset). */
export function utcInstant(raw: string | undefined): number | undefined {
  const wc = parseWallClock(raw);
  if (!wc) return undefined;
  const ms = Date.UTC(wc.year, wc.month - 1, wc.day, wc.hour, wc.minute, wc.second);
  return ms - (wc.offsetMin ?? 0) * 60_000;
}

function weekdayOf(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/** Local time straight from a column already written in local time. */
export function localFromWallClock(raw: string | undefined): LocalTime | undefined {
  const wc = parseWallClock(raw);
  if (!wc) return undefined;
  return { year: wc.year, month: wc.month, day: wc.day, hour: wc.hour, minute: wc.minute, weekday: weekdayOf(wc.year, wc.month, wc.day) };
}

const formatters = new Map<string, Intl.DateTimeFormat | null>();

function formatterFor(timeZone: string | undefined): Intl.DateTimeFormat | null {
  const key = timeZone ?? '';
  if (!formatters.has(key)) {
    try {
      formatters.set(
        key,
        new Intl.DateTimeFormat('en-GB', {
          timeZone: timeZone || undefined,
          year: 'numeric',
          month: 'numeric',
          day: 'numeric',
          hour: 'numeric',
          minute: 'numeric',
          hourCycle: 'h23',
        }),
      );
    } catch {
      formatters.set(key, null);
    }
  }
  return formatters.get(key) ?? null;
}

export function isValidTimeZone(tz: string | undefined): boolean {
  return !!tz && formatterFor(tz) !== null;
}

/** Local time of an instant in an IANA zone; undefined zone means the device's zone. */
export function localFromInstant(ms: number, timeZone?: string): LocalTime {
  const fmt = formatterFor(timeZone) ?? formatterFor(undefined)!;
  const parts: Record<string, number> = {};
  for (const p of fmt.formatToParts(new Date(ms))) if (p.type !== 'literal') parts[p.type] = Number(p.value);
  const year = parts.year!, month = parts.month!, day = parts.day!;
  return { year, month, day, hour: parts.hour! % 24, minute: parts.minute!, weekday: weekdayOf(year, month, day) };
}
