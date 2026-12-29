/** 2386 -> "2 386". Thousands use a space; decimals use a point. */
export function num(n: number, decimals = 0): string {
  const fixed = Math.abs(n).toFixed(decimals);
  const [int, frac] = fixed.split('.');
  const grouped = int!.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  return (n < 0 && Number(fixed) !== 0 ? '-' : '') + grouped + (frac ? '.' + frac : '');
}

/** Distances: one decimal under 10 km, whole numbers above. */
export function km(n: number): string {
  return n < 10 ? num(n, 1).replace(/\.0$/, '') : num(n);
}

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function hourLabel(h: number): string {
  if (h === 0) return '12 am';
  if (h === 12) return '12 pm';
  return h < 12 ? `${h} am` : `${h - 12} pm`;
}

export function clock(hour: number, minute: number): string {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`;
}

export function plural(n: number, one: string, many = one + 's'): string {
  return n === 1 ? one : many;
}

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** Words for 0-10 in running text, digits above. */
export function words(n: number): string {
  return Number.isInteger(n) && n >= 0 && n <= 10 ? WORDS[n]! : num(n);
}

export function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "and"-joined list: "Monday and Friday", "Monday, Tuesday and Friday". */
export function list(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return items.slice(0, -1).join(', ') + ' and ' + items.at(-1);
}

const SYMBOLS: Record<string, string> = { ZAR: 'R', USD: '$', GBP: '£', EUR: '€', NGN: '₦', KES: 'KSh', BWP: 'P', NAD: 'N$' };

export function money(amount: number, currency: string): string {
  const sym = SYMBOLS[currency] ?? currency;
  return `${sym}\u00A0${num(Math.round(amount))}`;
}

/** Hours if at least one, otherwise minutes: the number and unit for a big sign. */
export function bigDuration(sec: number): { value: string; unit: string; n: number } {
  const hours = sec / 3600;
  if (hours >= 1) {
    const n = Math.round(hours);
    return { value: num(n), unit: plural(n, 'hour'), n };
  }
  const n = Math.max(1, Math.round(sec / 60));
  return { value: num(n), unit: plural(n, 'minute'), n };
}
