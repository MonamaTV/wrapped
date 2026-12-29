/**
 * Share images, drawn on a canvas from dedicated layouts (never a DOM
 * screenshot). Only text from the card models is drawn, and those models are
 * built without addresses; place names appear only when the person allows it.
 */
import { COLOURS, THEME, type CardModel, type Colour, type Tile } from '../lib/deck';
import { hourLabel } from '../lib/format';
import { CHART, chartLabels, dashPattern, fitSize, ROUTE, routePoint } from '../components/geometry';

export type Format = 'Story' | 'Square' | 'WhatsApp';
export const FORMATS: Record<Format, { w: number; h: number }> = {
  Story: { w: 1080, h: 1920 },
  Square: { w: 1080, h: 1080 },
  WhatsApp: { w: 1080, h: 1440 },
};

const FAMILY = 'Overpass, "Helvetica Neue", Arial, sans-serif';
const BORDER: Record<Colour, string> = {
  blue: '#FFFFFF', green: '#FFFFFF', white: COLOURS.red, tar: '#FFFFFF', yellow: COLOURS.text, brown: '#FFFFFF', red: '#FFFFFF', sky: COLOURS.text,
};

/** Waits until Overpass is ready in every weight we draw with. */
export async function fontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  await Promise.all(['600', '700', '800', '900'].map((w) => document.fonts.load(`${w} 40px Overpass`, 'Backseat 0123456789')));
}

type Ctx = CanvasRenderingContext2D;

function font(ctx: Ctx, weight: number, size: number) {
  ctx.font = `${weight} ${size}px ${FAMILY}`;
}

function wrap(ctx: Ctx, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width <= maxWidth || !line) line = test;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Text drawn with its size reduced until it fits on one line. */
function fitText(ctx: Ctx, text: string, weight: number, max: number, width: number): number {
  let size = max;
  font(ctx, weight, size);
  while (size > 12 && ctx.measureText(text).width > width) {
    size -= 2;
    font(ctx, weight, size);
  }
  return size;
}

interface Block {
  height: number;
  draw: (y: number, height: number) => void;
  /** Takes the remaining height. */
  flex?: boolean;
}

/** Draws a sign that was designed in a viewBox, scaled to fit the box and centred. */
function inBox(ctx: Ctx, vw: number, vh: number, x: number, y: number, w: number, h: number, draw: () => void, align: 'center' | 'left' = 'center') {
  const s = Math.min(w / vw, h / vh);
  const ox = align === 'left' ? x : x + (w - vw * s) / 2;
  const oy = y + (h - vh * s) / 2;
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(s, s);
  draw();
  ctx.restore();
}

function centred(ctx: Ctx, text: string, x: number, y: number) {
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y);
  ctx.textAlign = 'left';
}

const signs = {
  bigCount(ctx: Ctx, value: string, unit: string, fg: string) {
    const size = fitSize(value, 184, 342, -0.04);
    ctx.fillStyle = fg;
    font(ctx, 900, size);
    ctx.fillText(value, -6, 150);
    font(ctx, 800, 44);
    ctx.fillText(unit, 0, 210);
  },
  route(ctx: Ctx, c: Extract<CardModel, { kind: 'distance' }>) {
    const path = new Path2D(ROUTE.path);
    const L = ROUTE.length;
    const filled = c.comparison.fill * L;
    ctx.lineCap = 'round';
    ctx.lineWidth = 30;
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.stroke(path);
    if (filled > 0) {
      ctx.strokeStyle = '#FFFFFF';
      ctx.setLineDash([filled, L * 2]);
      ctx.stroke(path);
    }
    if (filled > 12) {
      ctx.lineCap = 'butt';
      ctx.lineWidth = 4;
      ctx.strokeStyle = COLOURS.green;
      ctx.setLineDash(dashPattern(filled - 8));
      ctx.stroke(path);
    }
    ctx.setLineDash([]);
    const p = routePoint(filled);
    ctx.fillStyle = COLOURS.yellow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    font(ctx, 800, 21);
    centred(ctx, c.comparison.route.from, 122, 20);
    centred(ctx, c.comparison.route.to, 122, 412);
    ctx.fillStyle = COLOURS.yellow;
    font(ctx, 800, 20);
    const my = Math.min(Math.max(p.y, 90), 330);
    ctx.fillText(c.comparison.marker[0], 208, my - 4);
    ctx.fillText(c.comparison.marker[1], 208, my + 22);
  },
  ring(ctx: Ctx, value: string, unit: string) {
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = COLOURS.red;
    ctx.lineWidth = 30;
    ctx.beginPath();
    ctx.arc(152, 152, 137, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const size = fitSize(value, 138, 200, -0.04);
    ctx.fillStyle = COLOURS.text;
    font(ctx, 900, size);
    centred(ctx, value, 152, 152 + size * 0.2);
    font(ctx, 800, 30);
    centred(ctx, unit, 152, 152 + size * 0.2 + 46);
  },
  hours(ctx: Ctx, hours: number[], highlight: number[]) {
    ctx.translate(0, 4);
    const max = Math.max(1, ...hours);
    hours.forEach((n, h) => {
      const height = n === 0 ? 0 : Math.max(4, (n / max) * CHART.maxH);
      ctx.fillStyle = highlight.includes(h) ? COLOURS.yellow : '#8D97A1';
      ctx.beginPath();
      ctx.roundRect(h * CHART.step, CHART.base - height, CHART.bar, height, 2);
      ctx.fill();
    });
    ctx.fillStyle = COLOURS.yellow;
    font(ctx, 900, 22);
    for (const h of highlight) centred(ctx, String(hours[h]), h * CHART.step + 5.2, CHART.base - Math.max(4, (hours[h]! / max) * CHART.maxH) - 6);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 232, 334, 2);
    font(ctx, 700, 15);
    for (const h of chartLabels(highlight)) {
      const t = h === 12 ? '12' : hourLabel(h);
      ctx.textAlign = h === 0 ? 'left' : h === 23 ? 'right' : 'center';
      ctx.fillText(t, h === 0 ? 0 : h === 23 ? 334 : h * CHART.step + 5.2, 255);
    }
    ctx.textAlign = 'left';
  },
  diamond(ctx: Ctx, value: string, under: [string, string]) {
    ctx.save();
    ctx.translate(167, 176);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = COLOURS.text;
    ctx.beginPath();
    ctx.roundRect(-108, -108, 216, 216, 18);
    ctx.fill();
    ctx.fillStyle = COLOURS.yellow;
    ctx.beginPath();
    ctx.roundRect(-97, -97, 194, 194, 10);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = COLOURS.text;
    ctx.fill(new Path2D('M178 66 A24 24 0 1 0 189 104 A20 20 0 0 1 178 66 Z'));
    const size = fitSize(value, 112, 150, -0.045);
    font(ctx, 900, size);
    centred(ctx, value, 167, 206);
    font(ctx, 800, 22);
    centred(ctx, under[0], 167, 234);
    centred(ctx, under[1], 167, 260);
  },
  stop(ctx: Ctx, value: string, unit: string) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fill(new Path2D('M108 8 H226 L310 92 V226 L226 310 H108 L24 226 V92 Z'));
    ctx.fillStyle = COLOURS.red;
    ctx.fill(new Path2D('M113 20 H221 L298 97 V221 L221 298 H113 L36 221 V97 Z'));
    const size = fitSize(value, 142, 220, -0.042);
    ctx.fillStyle = '#FFFFFF';
    font(ctx, 900, size);
    centred(ctx, value, 167, 190);
    font(ctx, 800, 28);
    centred(ctx, unit, 167, 232);
  },
  toll(ctx: Ctx, eyebrow: string, value: string) {
    ctx.fillStyle = COLOURS.tar;
    ctx.beginPath();
    ctx.roundRect(22, 10, 290, 196, 18);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(32, 20, 270, 176, 11);
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    font(ctx, 800, 26);
    centred(ctx, eyebrow, 167, 70);
    const size = fitSize(value, 92, 236, -0.03);
    ctx.fillStyle = COLOURS.yellow;
    font(ctx, 900, size);
    centred(ctx, value, 167, 110 + size * 0.36);
    ctx.fillStyle = COLOURS.tar;
    ctx.fillRect(60, 206, 14, 110);
    ctx.fillRect(260, 206, 14, 110);
    ctx.beginPath();
    ctx.roundRect(40, 290, 54, 30, 4);
    ctx.fill();
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#FFFFFF' : COLOURS.red;
      ctx.fillRect(94 + i * 34, 286, 34, 14);
    }
  },
};

export interface RenderOptions {
  heading: string;
  sample: boolean;
}

/** Draws one card into a canvas of the given format. */
export function drawCard(canvas: HTMLCanvasElement, card: CardModel, format: Format, opts: RenderOptions): void {
  const { w: W, h: H } = FORMATS[format];
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const theme = THEME[card.colour];
  const fg = theme.fg;
  const k = format === 'Square' ? 0.86 : format === 'WhatsApp' ? 0.94 : 1;

  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = BORDER[card.colour];
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.roundRect(22 + 5.5, 22 + 5.5, W - 55, H - 55, 72);
  ctx.stroke();

  const x0 = 88;
  const cw = W - 2 * x0;
  ctx.fillStyle = fg;
  ctx.textBaseline = 'alphabetic';

  // Header.
  font(ctx, 900, 50 * k);
  const top = 88 + 50 * k;
  ctx.fillText(opts.heading, x0, top);
  if (opts.sample) {
    const hw = ctx.measureText(opts.heading).width;
    font(ctx, 800, 34 * k);
    const tw = ctx.measureText('Sample').width + 28;
    ctx.fillRect(x0 + hw + 20, top - 38 * k, tw, 46 * k);
    ctx.fillStyle = theme.bg;
    ctx.fillText('Sample', x0 + hw + 34, top);
    ctx.fillStyle = fg;
  }

  // Footer: the Backseat name, small.
  const bottom = H - 88;
  font(ctx, 900, 36 * k);
  ctx.fillText('Backseat', x0, bottom);
  font(ctx, 600, 28 * k);
  ctx.textAlign = 'right';
  ctx.fillText(opts.sample ? 'Invented sample data' : 'Not affiliated with Uber', W - x0, bottom);
  ctx.textAlign = 'left';

  const titleSize = (card.kind === 'summary' ? (format === 'Square' ? 96 : 120) : 98) * k;
  const bodySize = 52 * k;
  const rowSize = 54 * k;
  const blocks: Block[] = [];
  const text = (t: string, weight: number, size: number, lh: number, gapAfter: number): Block => {
    font(ctx, weight, size);
    const lines = wrap(ctx, t, cw);
    return {
      height: lines.length * size * lh + gapAfter,
      draw: (y) => {
        font(ctx, weight, size);
        ctx.fillStyle = fg;
        lines.forEach((l, i) => ctx.fillText(l, x0, y + size * 0.86 + i * size * lh));
      },
    };
  };
  const title = (t: string) => text(t, 800, titleSize, 1.08, 30 * k);
  const body = (t: string) => text(t, 600, bodySize, 1.42, 24 * k);
  const rows = (rs: Array<[string, string]>): Block => ({
    height: rs.length ? 40 * k + rs.length * rowSize * 1.34 : 0,
    draw: (y) => {
      if (!rs.length) return;
      ctx.fillStyle = fg;
      ctx.fillRect(x0, y, cw, 11);
      rs.forEach(([l, v], i) => {
        const by = y + 40 * k + rowSize * 0.9 + i * rowSize * 1.34;
        font(ctx, 700, rowSize);
        ctx.fillText(l, x0, by);
        ctx.textAlign = 'right';
        ctx.fillText(v, x0 + cw, by);
        ctx.textAlign = 'left';
      });
    },
  });
  const sign = (vw: number, vh: number, draw: () => void, align: 'center' | 'left' = 'center'): Block => ({
    height: 0,
    flex: true,
    draw: (y, h) => inBox(ctx, vw, vh, x0, y + 20 * k, cw, h - 40 * k, draw, align),
  });

  switch (card.kind) {
    case 'trips':
      blocks.push(title(card.title), sign(340, 230, () => signs.bigCount(ctx, card.value, card.unit, fg), 'left'), rows(card.rows));
      break;
    case 'distance':
      blocks.push(title(`${card.title[0]} ${card.title[1]}`), body(card.body), sign(334, 420, () => signs.route(ctx, card)));
      break;
    case 'time':
      blocks.push(title(card.title), sign(304, 304, () => signs.ring(ctx, card.value, card.unit)), body(card.body));
      break;
    case 'hours':
      blocks.push(title(card.title), body(card.body), sign(334, 274, () => signs.hours(ctx, card.hours, card.highlight)), rows(card.rows));
      break;
    case 'late':
      blocks.push(title(card.title), sign(334, 352, () => signs.diamond(ctx, card.value, card.under)), body(card.body));
      break;
    case 'waiting':
      blocks.push(title(card.title), sign(334, 318, () => signs.stop(ctx, card.value, card.unit)), body(card.body), rows(card.rows));
      break;
    case 'spending':
      blocks.push(title(card.title), sign(334, 330, () => signs.toll(ctx, card.eyebrow, card.value)), body(card.body), rows(card.rows));
      break;
    case 'places':
      blocks.push(title(card.title), {
        height: 0,
        flex: true,
        draw: (y, h) => {
          const n = card.items.length;
          const rowH = Math.min(170 * k, h / n);
          const start = y + (h - rowH * n) / 2;
          card.items.forEach((it, i) => {
            const ry = start + i * rowH;
            ctx.fillStyle = fg;
            ctx.fillRect(x0, ry, cw, 11);
            const count = String(it.count);
            const cs = Math.min(100 * k, rowH * 0.6);
            font(ctx, 900, cs);
            const countW = ctx.measureText(count).width;
            ctx.textAlign = 'right';
            ctx.fillText(count, x0 + cw, ry + rowH / 2 + cs * 0.4);
            ctx.textAlign = 'left';
            // Arrow.
            ctx.save();
            ctx.translate(x0, ry + rowH / 2 - 40 * k);
            ctx.scale((80 * k) / 24, (80 * k) / 24);
            ctx.strokeStyle = fg;
            ctx.lineWidth = 3.4;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.stroke(new Path2D('M12 20 V5 M5.5 11 L12 4.5 L18.5 11'));
            ctx.restore();
            const ns = fitText(ctx, it.name, 800, Math.min(78 * k, rowH * 0.48), cw - countW - 140 * k);
            ctx.fillText(it.name, x0 + 110 * k, ry + rowH / 2 + ns * 0.4);
          });
        },
      }, body(card.body));
      break;
    case 'summary':
      blocks.push(text(card.eyebrow, 600, bodySize, 1.3, 16 * k), title(card.title), body(card.body), {
        height: 0,
        flex: true,
        draw: (y, h) => drawTiles(ctx, card.tiles, x0, y + 20 * k, cw, h - 40 * k, k),
      });
      break;
  }

  // Lay out: fixed blocks take their height, the flexible one takes the rest.
  const contentTop = top + 60 * k;
  const contentBottom = bottom - 80 * k;
  const fixed = blocks.reduce((n, b) => n + (b.flex ? 0 : b.height), 0);
  const flexH = Math.max(160, contentBottom - contentTop - fixed);
  let y = contentTop;
  for (const b of blocks) {
    const h = b.flex ? flexH : b.height;
    b.draw(y, h);
    y += h;
  }
}

function drawTiles(ctx: Ctx, tiles: Tile[], x: number, y: number, w: number, h: number, k: number) {
  const gap = 22 * k;
  // Two per row as in the design; three per row when the image is short.
  const perRow = (h - gap * 2) / 3 < 200 ? 3 : 2;
  const rows: Tile[][] = [];
  for (let i = 0; i < tiles.length; i += perRow) rows.push(tiles.slice(i, i + perRow));
  const rowH = Math.min(290 * k, (h - gap * (rows.length - 1)) / rows.length);
  let ry = y + (h - (rowH * rows.length + gap * (rows.length - 1))) / 2;
  for (const row of rows) {
    const parts = row.reduce((n, t) => n + (perRow === 3 ? 1 : t.wide ? 3 : 2), 0);
    const avail = w - gap * (row.length - 1);
    let rx = x;
    for (const t of row) {
      const tw = (avail * (perRow === 3 ? 1 : t.wide ? 3 : 2)) / parts;
      const th = THEME[t.colour];
      const inset = Math.max(8, rowH * 0.06);
      ctx.fillStyle = th.bg;
      ctx.beginPath();
      ctx.roundRect(rx, ry, tw, rowH, 32);
      ctx.fill();
      ctx.strokeStyle = th.fg;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(rx + inset, ry + inset, tw - 2 * inset, rowH - 2 * inset, 22);
      ctx.stroke();
      ctx.fillStyle = th.fg;
      const pad = inset + 26;
      const vs = fitText(ctx, t.value, 900, Math.min(96 * k, rowH * 0.36), tw - 2 * pad);
      ctx.fillText(t.value, rx + pad, ry + inset + 18 + vs * 0.86);
      fitText(ctx, t.label, 700, Math.min(44 * k, rowH * 0.17), tw - 2 * pad);
      ctx.fillText(t.label, rx + pad, ry + rowH - inset - 22);
      rx += tw + gap;
    }
    ry += rowH + gap;
  }
}

/** Renders a card to a PNG file, ready to hand to the share sheet. */
export async function renderCardFile(card: CardModel, format: Format, opts: RenderOptions, name: string): Promise<File> {
  await fontsReady();
  const canvas = document.createElement('canvas');
  drawCard(canvas, card, format, opts);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'));
  return new File([blob], name, { type: 'image/png' });
}

export function canShareFiles(file: File): boolean {
  try {
    return typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/**
 * Shares a prepared file, or downloads it where file sharing is not supported.
 * Call straight from the tap handler with a file made beforehand: iOS Safari
 * refuses share() if other work happens between the tap and the call.
 */
export async function shareOrDownload(file: File): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (canShareFiles(file)) {
    try {
      await navigator.share({ files: [file], title: 'Backseat' });
      return 'shared';
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled';
      // Fall through to a download if the share sheet failed for another reason.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return 'downloaded';
}
