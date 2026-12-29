/**
 * Renders a 34-second vertical promo (1080x1920, 30 fps) to demo/backseat-promo.webm.
 *
 * 1. Opens the built app, imports the invented sample export (never data/), names
 *    the invented stops and captures every card plus the three share images.
 * 2. Loads scripts/promo/promo.html, which draws the promo from those captures and
 *    the sample's own numbers, and seeks it to each frame.
 * 3. Pipes the frames into the ffmpeg that ships with Playwright (VP9 WebM).
 *
 * Run: npm run promo   (builds first)
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { preview } from 'vite';
import { sampleZip } from '../e2e/fixtures.ts';
import { sampleCsv } from '../src/lib/sample.ts';
import { importFiles } from '../src/lib/import.ts';
import { computeYear } from '../src/lib/stats.ts';
import { compareDistance } from '../src/lib/distance.ts';

const OUT = 'demo';
const ASSETS = join(OUT, 'promo-assets');
const FPS = 30;
const YEAR = 2026;

/** Names for the invented sample stops, matched by their invented street. */
const STOP_NAMES: Array<[RegExp, string]> = [
  [/Acacia/, 'Home'],
  [/Commerce/, 'Work'],
  [/Fitness/, 'Gym'],
  [/Lantern/, 'Friday spot'],
  [/Airport/, 'OR Tambo'],
];

function findFfmpeg(): string {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, join(homedir(), 'AppData/Local/ms-playwright'), join(homedir(), '.cache/ms-playwright'), join(homedir(), 'Library/Caches/ms-playwright')];
  for (const root of roots) {
    if (!root || !existsSync(root)) continue;
    for (const dir of readdirSync(root).filter((d) => d.startsWith('ffmpeg')).sort().reverse()) {
      const exe = readdirSync(join(root, dir)).find((f) => f.startsWith('ffmpeg'));
      if (exe) return join(root, dir, exe);
    }
  }
  throw new Error('No ffmpeg found. Run `npx playwright install ffmpeg` or set FFMPEG.');
}

/** The sample's numbers, computed by the same library the app uses. */
function sampleNumbers() {
  const r = importFiles([{ name: 'sample.csv', bytes: new TextEncoder().encode(sampleCsv()) }]);
  if (!r.ok) throw new Error('sample did not import');
  const s = computeYear(r.data, YEAR);
  return {
    trips: s.trips,
    late: s.lateNights,
    distanceKm: Math.round(s.distanceKm),
    distanceSentence: compareDistance(s.distanceKm).sentence,
    hours: Math.round(s.ridingSec / 3600),
  };
}

async function captureApp(url: string) {
  mkdirSync(ASSETS, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await page.route((u) => !u.href.startsWith(url), (r) => r.abort());
  await page.goto(url);
  await page.getByRole('button', { name: 'I already have it' }).click();
  await page.getByTestId('file-input').setInputFiles({ name: 'Uber Data.zip', mimeType: 'application/zip', buffer: sampleZip() });
  await page.getByRole('heading', { name: 'Found your trips' }).waitFor();
  await page.getByRole('button', { name: String(YEAR), exact: true }).click();

  const inputs = page.locator('input[id^="stop-"]');
  for (let i = 0; i < (await inputs.count()); i++) {
    const input = inputs.nth(i);
    const label = await page.locator(`label[for="${await input.getAttribute('id')}"]`).innerText();
    const name = STOP_NAMES.find(([re]) => re.test(label))?.[1];
    if (name) await input.fill(name);
  }
  await page.getByRole('button', { name: `Make my ${YEAR} cards` }).click();

  const progress = page.getByRole('img', { name: /^Card \d+ of \d+$/ });
  await progress.waitFor();
  const total = Number((await progress.getAttribute('aria-label'))!.match(/of (\d+)/)![1]);
  const cards: string[] = [];
  for (let i = 1; i <= total; i++) {
    await page.waitForTimeout(700); // let the slide-in finish
    const file = `card${i}.png`;
    await page.screenshot({ path: join(ASSETS, file) });
    cards.push(`/assets/${file}`);
    if (i < total) await page.getByRole('button', { name: 'Next card' }).click();
  }

  await page.getByRole('button', { name: 'Continue to sharing' }).click();
  await page.getByRole('switch', { name: 'Show my places' }).click();
  for (const [label, file] of [['Story', 'story'], ['Square', 'square'], ['WhatsApp', 'whatsapp']] as const) {
    await page.getByRole('group', { name: 'Format' }).getByRole('button', { name: label }).click();
    const img = page.getByRole('img', { name: new RegExp(`Preview of your ${label} image`) });
    await img.waitFor({ timeout: 15_000 });
    await page.waitForTimeout(400); // the switch re-renders the image
    // The app's CSP blocks fetch() of blob: URLs, so copy the preview through a canvas.
    const b64 = await img.evaluate(async (el: HTMLImageElement) => {
      await el.decode();
      const c = document.createElement('canvas');
      c.width = el.naturalWidth;
      c.height = el.naturalHeight;
      c.getContext('2d')!.drawImage(el, 0, 0);
      return c.toDataURL('image/png').split(',')[1]!;
    });
    writeFileSync(join(ASSETS, `share-${file}.png`), Buffer.from(b64, 'base64'));
  }
  await browser.close();
  return cards;
}

const TYPES: Record<string, string> = { '.html': 'text/html', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

async function serveFromDisk(page: Page) {
  await page.route('http://promo.local/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    const file =
      path === '/' ? resolve('scripts/promo/promo.html')
      : path.startsWith('/assets/') ? resolve(ASSETS, path.slice(8))
      : path.startsWith('/fonts/') ? resolve('node_modules/@fontsource/overpass/files', path.slice(7))
      : path === '/icon.svg' ? resolve('public/icon.svg')
      : '';
    if (!file || !existsSync(file)) return route.fulfill({ status: 404 });
    return route.fulfill({ body: readFileSync(file), contentType: TYPES[extname(file)] ?? 'application/octet-stream' });
  });
}

async function main() {
  const server = await preview({ preview: { port: 4181, strictPort: true }, logLevel: 'warn' });
  const cards = await captureApp('http://localhost:4181/');
  await new Promise<void>((done) => server.httpServer.close(() => done()));
  const data = { ...sampleNumbers(), cards };

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('promo page:', e.message));
  await serveFromDisk(page);
  await page.addInitScript((d) => ((window as unknown as { DATA: unknown }).DATA = d), data);
  await page.goto('http://promo.local/');
  await page.evaluate(() => (window as unknown as { ready: Promise<void> }).ready);
  const duration = await page.evaluate(() => (window as unknown as { DURATION: number }).DURATION);

  // STILLS=2,9.5,20 saves those moments as PNGs instead of rendering the video.
  if (process.env.STILLS) {
    mkdirSync(join(OUT, 'promo-stills'), { recursive: true });
    for (const t of process.env.STILLS.split(',').map(Number)) {
      await page.evaluate((t) => (window as unknown as { seek: (t: number) => void }).seek(t), t);
      await page.screenshot({ path: join(OUT, 'promo-stills', `t${t}.png`) });
    }
    await browser.close();
    return;
  }

  const out = join(OUT, 'backseat-promo.webm');
  const ffmpeg = spawn(findFfmpeg(), ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', 'pipe:0',
    '-c:v', 'libvpx-vp9', '-b:v', '7M', '-deadline', 'good', '-cpu-used', '3', '-row-mt', '1', '-an', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise<number>((r) => ffmpeg.on('close', (code) => r(code ?? 1)));

  const frames = Math.round(duration * FPS);
  for (let f = 0; f < frames; f++) {
    await page.evaluate((t) => (window as unknown as { seek: (t: number) => void }).seek(t), f / FPS);
    const jpg = await page.screenshot({ type: 'jpeg', quality: 92 });
    if (!ffmpeg.stdin.write(jpg)) await new Promise((r) => ffmpeg.stdin.once('drain', r));
    if (f % (FPS * 5) === 0) console.log(`frame ${f}/${frames}`);
  }
  ffmpeg.stdin.end();
  await browser.close();
  if ((await done) !== 0) throw new Error('ffmpeg failed');
  console.log(`Saved ${out}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
