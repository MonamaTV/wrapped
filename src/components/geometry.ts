/** Shared measurements for the signs, used by both the SVG cards and the canvas images. */

/** Rough advance widths of Overpass Black, in em, for sizing numbers without measuring. */
export function widthEm(text: string, letterSpacingEm = 0): number {
  let w = 0;
  for (const ch of text) {
    if (/[0-9]/.test(ch)) w += 0.66;
    else if (ch === ' ' || ch === '\u00A0') w += 0.26;
    else if (/[.,:]/.test(ch)) w += 0.28;
    else if (/[A-Z]/.test(ch)) w += 0.7;
    else w += 0.56;
  }
  return w + Math.max(0, [...text].length - 1) * letterSpacingEm;
}

/** Largest font size up to max that fits text into width. */
export function fitSize(text: string, max: number, width: number, letterSpacingEm = 0): number {
  return Math.min(max, width / Math.max(0.1, widthEm(text, letterSpacingEm)));
}

/** Route drawing (design viewBox 334 x 420): down the left leg, round the bottom, up the right leg. */
export const ROUTE = {
  leftX: 70,
  rightX: 174,
  top: 48,
  bottom: 312,
  radius: 52,
  get straight() {
    return this.bottom - this.top;
  },
  get arc() {
    return Math.PI * this.radius;
  },
  get length() {
    return 2 * this.straight + this.arc;
  },
  path: 'M70 48 V312 A52 52 0 0 0 174 312 V48',
};

/** Point at a distance along the route. */
export function routePoint(len: number): { x: number; y: number } {
  const r = ROUTE;
  const l = Math.max(0, Math.min(r.length, len));
  if (l <= r.straight) return { x: r.leftX, y: r.top + l };
  if (l <= r.straight + r.arc) {
    const a = Math.PI - (l - r.straight) / r.radius; // from 180° to 0°, below the centre
    const cx = (r.leftX + r.rightX) / 2;
    return { x: cx + r.radius * Math.cos(a), y: r.bottom + r.radius * Math.sin(a) };
  }
  return { x: r.rightX, y: r.bottom - (l - r.straight - r.arc) };
}

/** Bars of the hours chart (design viewBox 334 x 270). */
export const CHART = { step: 13.9, bar: 10.4, base: 230, maxH: 216 };

/** Hours worth labelling under the chart: ends, noon and the peaks, without overlaps. */
export function chartLabels(highlight: number[]): number[] {
  const out = [...highlight];
  for (const h of [0, 12, 23]) if (out.every((x) => Math.abs(x - h) > 2)) out.push(h);
  return out.sort((a, b) => a - b);
}

/** Dash pattern of 16 on 14 off, ending at len, so the centre line stops where the fill stops. */
export function dashPattern(len: number): number[] {
  const parts: number[] = [];
  let at = 12;
  parts.push(0, 12);
  while (at + 16 <= len) {
    parts.push(16, 14);
    at += 30;
  }
  parts.push(Math.max(0, len - at), ROUTE.length * 2);
  return parts;
}

export const dashTo = (len: number) => dashPattern(len).join(' ');

