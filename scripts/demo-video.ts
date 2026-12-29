/**
 * Records a phone-sized demo of the whole flow into demo/backseat-demo.webm.
 * Uses only the invented sample export (src/lib/sample.ts). It never reads data/.
 * Run: npm run build && npx tsx scripts/demo-video.ts
 */
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import { preview } from 'vite';
import { sampleZip } from '../e2e/fixtures.ts';

const W = 390;
const H = 844;
const OUT = 'demo';

/** A soft dot where the "finger" taps, so viewers can follow along. */
function tapIndicator() {
  addEventListener(
    'pointerdown',
    (e: PointerEvent) => {
      const dot = document.createElement('div');
      Object.assign(dot.style, {
        position: 'fixed', left: `${e.clientX - 22}px`, top: `${e.clientY - 22}px`, width: '44px', height: '44px',
        borderRadius: '50%', background: 'rgba(37,40,45,0.35)', border: '2px solid rgba(255,255,255,0.9)',
        pointerEvents: 'none', zIndex: '99999', transition: 'opacity 450ms, transform 450ms',
      });
      document.body.appendChild(dot);
      requestAnimationFrame(() => { dot.style.opacity = '0'; dot.style.transform = 'scale(1.6)'; });
      setTimeout(() => dot.remove(), 500);
    },
    true,
  );
}

const pause = (page: Page, ms: number) => page.waitForTimeout(ms);

async function tap(page: Page, name: string | RegExp, role: 'button' | 'switch' = 'button') {
  const el = page.getByRole(role, { name, exact: typeof name === 'string' });
  await el.scrollIntoViewIfNeeded();
  const box = (await el.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 });
  await pause(page, 250);
  await el.click();
}

async function swipeLeft(page: Page) {
  const box = (await page.locator('.card').boundingBox())!;
  const y = box.y + box.height * 0.55;
  await page.mouse.move(box.x + box.width * 0.85, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.15, y, { steps: 12 });
  await page.mouse.up();
}

async function main() {
  const server = await preview({ preview: { port: 4180, strictPort: true }, logLevel: 'warn' });
  const url = 'http://localhost:4180/';
  rmSync(`${OUT}/raw`, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });

  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: false, // mouse events drive both taps and the swipe in the recording
    colorScheme: 'light',
    recordVideo: { dir: `${OUT}/raw`, size: { width: W * 2, height: H * 2 } },
  });
  await context.addInitScript(tapIndicator);
  const page = await context.newPage();
  const video = page.video()!;

  // Block anything that isn't this app, just as the real app does.
  await page.route((u) => !u.href.startsWith(url), (r) => r.abort());

  await page.goto(url);
  await page.getByRole('button', { name: 'I already have it' }).waitFor();
  await pause(page, 3000);

  // Import the invented export.
  await tap(page, 'I already have it');
  await pause(page, 2000);
  await page.getByTestId('file-input').setInputFiles({ name: 'Uber Data.zip', mimeType: 'application/zip', buffer: sampleZip() });
  await page.getByRole('heading', { name: 'Found your trips' }).waitFor();
  await pause(page, 2500);

  // Check screen: look at an older year, come back, name the stops.
  await tap(page, '2025');
  await pause(page, 1500);
  await tap(page, '2026');
  await pause(page, 1000);
  // Name each invented stop by its invented street.
  const names: Array<[RegExp, string]> = [[/Commerce/, 'Work'], [/Acacia/, 'Home'], [/Fitness/, 'Gym'], [/Lantern/, 'Friday spot'], [/Airport/, 'OR Tambo']];
  const inputs = page.locator('input[id^="stop-"]');
  for (let i = 0; i < (await inputs.count()); i++) {
    const box = inputs.nth(i);
    const label = await page.locator(`label[for="${await box.getAttribute('id')}"]`).innerText();
    const name = names.find(([re]) => re.test(label))?.[1];
    if (!name) continue;
    await box.scrollIntoViewIfNeeded();
    await box.click();
    await box.pressSequentially(name, { delay: 90 });
    await pause(page, 300);
  }
  await pause(page, 800);
  await tap(page, 'Make my 2026 cards');

  // Every card: tap through most, swipe a couple.
  const progress = page.getByRole('img', { name: /^Card \d+ of \d+$/ });
  await progress.waitFor();
  const total = Number((await progress.getAttribute('aria-label'))!.match(/of (\d+)/)![1]);
  for (let i = 1; i < total; i++) {
    await pause(page, 3200);
    if (i === 2 || i === 5) await swipeLeft(page);
    else await tap(page, 'Next card');
  }
  await pause(page, 4000);

  // Share: formats and the places switch.
  await tap(page, 'Continue to sharing');
  await page.getByRole('img', { name: /Preview of your Story image/ }).waitFor({ timeout: 15_000 });
  await pause(page, 2500);
  await tap(page, 'Square');
  await page.getByRole('img', { name: /Preview of your Square image/ }).waitFor({ timeout: 15_000 });
  await pause(page, 2000);
  await tap(page, 'WhatsApp');
  await page.getByRole('img', { name: /Preview of your WhatsApp image/ }).waitFor({ timeout: 15_000 });
  await pause(page, 2000);
  await tap(page, 'Show my places', 'switch');
  await pause(page, 2500);

  // All trips, scrolled slowly.
  await tap(page, 'See all my trips');
  await page.getByRole('heading', { name: '2026 in rides' }).waitFor();
  await pause(page, 2000);
  for (let i = 0; i < 12; i++) {
    await page.mouse.wheel(0, 120);
    await pause(page, 250);
  }
  await pause(page, 1500);
  await tap(page, 'Keep my trips on this phone', 'switch');
  await page.getByText('On: your trips stay on this phone until you delete them.').waitFor();
  await pause(page, 3000);

  await context.close();
  renameSync(await video.path(), `${OUT}/backseat-demo.webm`);
  rmSync(`${OUT}/raw`, { recursive: true, force: true });
  await browser.close();
  await new Promise<void>((done) => server.httpServer.close(() => done()));
  console.log(`Saved ${OUT}/backseat-demo.webm`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
