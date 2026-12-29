import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { sampleZip, tripsCsv } from './fixtures';

/**
 * Screenshots of every screen with invented data, plus layout checks: nothing
 * wider than the screen, and card content that fits without clipping.
 */
const SIZES = [
  { w: 390, h: 844, shots: true },
  { w: 360, h: 640, shots: true },
  { w: 320, h: 568, shots: false },
  { w: 430, h: 932, shots: false },
];

async function layoutProblems(page: Page): Promise<string[]> {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  return page.evaluate(() => {
    const out: string[] = [];
    const vw = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > vw + 1) out.push(`page is ${document.documentElement.scrollWidth}px wide in a ${vw}px viewport`);
    for (const el of document.querySelectorAll<HTMLElement>('.card-scroll')) {
      if (el.scrollHeight > el.clientHeight + 2) out.push(`card content needs ${el.scrollHeight}px but has ${el.clientHeight}px`);
    }
    for (const el of document.querySelectorAll<HTMLElement>('h1, p, span, strong, label, button')) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > vw + 1 || r.left < -1)) out.push(`"${(el.textContent ?? '').slice(0, 30)}" runs off screen`);
    }
    return out;
  });
}

let shotDir = '';
async function snap(page: Page, name: string, size: (typeof SIZES)[number]) {
  await page.evaluate(() => document.fonts.ready);
  const problems = await layoutProblems(page);
  expect(problems, `${name} at ${size.w}x${size.h}`).toEqual([]);
  if (size.shots) await page.screenshot({ path: `${shotDir}/${size.w}x${size.h}/${name}.png` });
}

test.describe('screens', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Screenshots from Chromium only');

  for (const size of SIZES) {
    test(`every screen at ${size.w}x${size.h}`, async ({ page }) => {
      shotDir = 'screenshots';
      mkdirSync(`${shotDir}/${size.w}x${size.h}`, { recursive: true });
      await page.setViewportSize({ width: size.w, height: size.h });
      await page.goto('/');
      await snap(page, 'Main', size);
      await page.getByRole('button', { name: 'Get my Uber file' }).click();
      await snap(page, 'GetFile', size);
      await page.getByRole('button', { name: 'I’ve requested it' }).click();
      await snap(page, 'Waiting', size);
      await page.getByRole('button', { name: 'My file is ready' }).click();
      await snap(page, 'Import', size);
      await page.getByTestId('file-input').setInputFiles({ name: 'profile_data.csv', mimeType: 'text/csv', buffer: Buffer.from('first_name\nA\n') });
      await snap(page, 'WrongFile', size);
      await page.getByRole('button', { name: 'Choose another file' }).click();
      await page.getByTestId('file-input').setInputFiles({ name: 'Uber Data.zip', mimeType: 'application/zip', buffer: sampleZip() });
      await expect(page.getByRole('heading', { name: 'Found your trips' })).toBeVisible();
      const names = ['Work', 'Gym', 'Friday spot', 'OR Tambo'];
      const boxes = page.getByRole('textbox');
      for (let i = 0; i < (await boxes.count()); i++) await boxes.nth(i).fill(names[i] ?? `Stop ${i}`);
      await snap(page, 'Check', size);
      await page.getByRole('button', { name: 'Make my 2026 cards' }).click();
      for (let i = 1; i <= 9; i++) {
        await snap(page, `Card${i}`, size);
        if (i < 9) await page.getByRole('button', { name: 'Next card' }).click();
      }
      await page.getByRole('button', { name: 'Continue to sharing' }).click();
      await expect(page.getByRole('img', { name: /Preview/ })).toBeVisible({ timeout: 15_000 });
      await snap(page, 'Share', size);
      await page.getByRole('button', { name: 'See all my trips' }).click();
      await snap(page, 'Overview', size);
    });
  }

  test('desktop landing', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false });
    const page = await ctx.newPage();
    await page.goto('/');
    await expect(page.getByText('Drop your Uber ZIP here')).toBeVisible();
    mkdirSync('screenshots/desktop', { recursive: true });
    await page.screenshot({ path: 'screenshots/desktop/Desktop.png' });
    await ctx.close();
  });

  for (const n of [5, 214, 1204]) {
    for (const size of [SIZES[2]!, SIZES[1]!]) {
      test(`${n} trips with a long stop name fit at ${size.w}x${size.h}`, async ({ page }) => {
        await page.setViewportSize({ width: size.w, height: size.h });
        await page.goto('/');
        await page.getByRole('button', { name: 'I already have it' }).click();
        await page.getByTestId('file-input').setInputFiles({ name: 'trips.csv', mimeType: 'text/csv', buffer: Buffer.from(tripsCsv(n)) });
        const boxes = page.getByRole('textbox');
        if (await boxes.count()) await boxes.first().fill('My favourite rooftop');
        await page.getByRole('button', { name: 'Make my 2026 cards' }).click();
        const progress = page.getByRole('img', { name: /^Card \d+ of \d+$/ });
        const total = Number((await progress.getAttribute('aria-label'))!.split(' of ')[1]);
        for (let i = 1; i <= total; i++) {
          await page.evaluate(() => document.fonts.ready);
          expect(await layoutProblems(page), `${n} trips, card ${i}`).toEqual([]);
          if (i < total) await page.getByRole('button', { name: 'Next card' }).click();
        }
      });
    }
  }
});
