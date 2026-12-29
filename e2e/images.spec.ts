import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { sampleZip } from './fixtures';

/** Saves every share image from invented data so they can be checked by eye. */
test('share images in every format', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Image export checked in Chromium');
  mkdirSync('screenshots/images', { recursive: true });
  await page.goto('/');
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true }));
  await page.getByRole('button', { name: 'I already have it' }).click();
  await page.getByTestId('file-input').setInputFiles({ name: 'Uber Data.zip', mimeType: 'application/zip', buffer: sampleZip() });
  await page.getByRole('textbox').nth(0).fill('Home');
  await page.getByRole('textbox').nth(1).fill('Gym');
  await page.getByRole('button', { name: 'Make my 2026 cards' }).click();
  for (let i = 1; i <= 9; i++) {
    const share = page.getByRole('button', { name: /Share (this card|my year)/ });
    await expect(share).toHaveAttribute('aria-busy', 'false', { timeout: 15_000 });
    const dl = page.waitForEvent('download');
    await share.click();
    const d = await dl;
    await d.saveAs(`screenshots/images/card${i}-${d.suggestedFilename()}`);
    if (i < 9) await page.getByRole('button', { name: 'Next card' }).click();
  }
  await page.getByRole('button', { name: 'Continue to sharing' }).click();
  for (const f of ['Story', 'Square', 'WhatsApp']) {
    await page.getByRole('button', { name: f, exact: true }).click();
    await expect(page.getByRole('button', { name: 'Share image' })).toBeEnabled({ timeout: 15_000 });
    const dl = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Share image' }).click();
    const d = await dl;
    await d.saveAs(`screenshots/images/places-off-${d.suggestedFilename()}`);
    const size = await page.evaluate(async (name) => {
      const img = document.querySelector<HTMLImageElement>('img[alt^="Preview"]')!;
      await img.decode();
      return [img.naturalWidth, img.naturalHeight, name];
    }, f);
    expect(size.slice(0, 2)).toEqual(f === 'Story' ? [1080, 1920] : f === 'Square' ? [1080, 1080] : [1080, 1440]);
  }
});
