import { expect, test } from '@playwright/test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { zipSync } from 'fflate';

/**
 * The owner's real export, on their machine only. Skipped when data/Rider is absent.
 * Asserts pass or fail only: no screenshots, no page text in the output.
 */
const DIR = 'data/Rider';
const has = existsSync(DIR);

for (const mode of ['separate CSVs', 'zipped'] as const) {
  test(`real Rider folder imports as ${mode}`, async ({ page }) => {
    test.skip(!has, 'No real data on this machine');
    const names = readdirSync(DIR).filter((f) => f.endsWith('.csv'));
    const files = names.map((name) => ({ name, mimeType: 'text/csv', buffer: readFileSync(join(DIR, name)) }));
    const input =
      mode === 'zipped'
        ? [{ name: 'Uber Data.zip', mimeType: 'application/zip', buffer: Buffer.from(zipSync(Object.fromEntries(files.map((f) => [`Uber Data/Rider/${f.name}`, new Uint8Array(f.buffer)])))) }]
        : files;
    const errors: number[] = [];
    page.on('pageerror', () => errors.push(1));
    page.on('console', (m) => m.type() === 'error' && errors.push(1));
    await page.goto('/');
    await page.getByRole('button', { name: 'I already have it' }).click();
    await page.getByTestId('file-input').setInputFiles(input);
    expect(await page.getByRole('heading', { name: 'Found your trips' }).waitFor({ timeout: 30_000 }).then(() => true, () => false)).toBe(true);
    await page.getByRole('button', { name: /^Make my \d{4} cards$/ }).click();
    const label = (await page.getByRole('img', { name: /^Card \d+ of \d+$/ }).getAttribute('aria-label')) ?? '';
    const total = Number(label.split(' of ')[1]);
    expect(total >= 5).toBe(true);
    for (let i = 1; i < total; i++) await page.getByRole('button', { name: 'Next card' }).click();
    expect(await page.getByRole('button', { name: 'Share my year' }).isVisible()).toBe(true);
    expect(errors.length).toBe(0);
  });
}
