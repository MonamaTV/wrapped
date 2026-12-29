import { expect, test, type Page } from '@playwright/test';
import { sampleZip, tripsCsv } from './fixtures';

async function importZip(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'I already have it' }).click();
  await page.getByTestId('file-input').setInputFiles({ name: 'Uber Data.zip', mimeType: 'application/zip', buffer: sampleZip() });
  await expect(page.getByRole('heading', { name: 'Found your trips' })).toBeVisible();
}

test('full flow: import, check, every card, share, all trips, keep and delete', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));

  await importZip(page);
  // Only years in the data, newest selected.
  const years = page.getByRole('group', { name: 'Year' }).getByRole('button');
  await expect(years).toHaveText(['2024', '2025', '2026']);
  await expect(page.getByRole('button', { name: '2026', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Parcels (Uber Connect)')).toBeVisible();
  await expect(page.getByText('Found, in ZAR')).toBeVisible();

  const inputs = page.getByRole('textbox');
  await inputs.first().fill('Work');
  await page.getByRole('button', { name: 'Make my 2026 cards' }).click();

  const progress = page.getByRole('img', { name: /^Card \d+ of \d+$/ });
  await expect(progress).toHaveAttribute('aria-label', 'Card 1 of 9');
  await expect(page.getByRole('heading', { name: 'This year you got in' })).toBeVisible();

  // Arrow keys move both ways.
  await page.keyboard.press('ArrowRight');
  await expect(progress).toHaveAttribute('aria-label', 'Card 2 of 9');
  await page.keyboard.press('ArrowLeft');
  await expect(progress).toHaveAttribute('aria-label', 'Card 1 of 9');

  // Cards don't advance on their own.
  await page.waitForTimeout(1500);
  await expect(progress).toHaveAttribute('aria-label', 'Card 1 of 9');

  for (let i = 2; i <= 9; i++) {
    await page.getByRole('button', { name: 'Next card' }).click();
    await expect(progress).toHaveAttribute('aria-label', `Card ${i} of 9`);
  }
  await expect(page.getByRole('heading', { name: 'The Peak Hour Regular' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Share my year' })).toBeVisible();

  await page.getByRole('button', { name: 'Continue to sharing' }).click();
  await expect(page.getByRole('heading', { name: 'Share your year' })).toBeVisible();
  await expect(page.getByRole('img', { name: /Preview of your Story image/ })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Square' }).click();
  await expect(page.getByRole('img', { name: /Preview of your Square image/ })).toBeVisible({ timeout: 15_000 });
  const sw = page.getByRole('switch', { name: 'Show my places' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');

  // The image downloads where file sharing is not available.
  const download = page.waitForEvent('download');
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true }));
  await page.getByRole('button', { name: 'Share image' }).click();
  expect((await download).suggestedFilename()).toMatch(/^backseat-2026-summary-square\.png$/);

  await page.getByRole('button', { name: 'See all my trips' }).click();
  await expect(page.getByRole('heading', { name: '2026 in rides' })).toBeVisible();
  await expect(page.getByText('Longest ride')).toBeVisible();
  await expect(page.getByText('Rating from drivers')).toBeVisible();

  const keep = page.getByRole('switch', { name: 'Keep my trips on this phone' });
  await expect(keep).toHaveAttribute('aria-checked', 'false');
  await keep.click();
  await expect(keep).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByText('On: your trips stay on this phone until you delete them.')).toBeVisible();

  // Kept trips come back after a reload.
  await page.reload();
  await expect(page.getByRole('heading', { name: '2026 in rides' })).toBeVisible();

  await page.getByRole('button', { name: 'Delete my data from this phone' }).click();
  await page.getByRole('button', { name: 'Delete everything' }).click();
  await expect(page.getByText('Done. Your trips are deleted from this phone.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'I already have it' })).toBeVisible();

  // Nothing about trips in local storage or the address bar.
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
  expect(new URL(page.url()).pathname + new URL(page.url()).search + new URL(page.url()).hash).toBe('/');
  expect(errors).toEqual([]);
});

test('asks before discarding unkept trips', async ({ page }) => {
  await importZip(page);
  await page.getByRole('button', { name: 'Make my 2026 cards' }).click();
  await page.getByRole('button', { name: 'Close cards' }).click();
  await expect(page.getByRole('heading', { name: '2026 in rides' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to your cards' }).click();
  await page.getByRole('button', { name: 'Back to your trips' }).click();
  await expect(page.getByRole('heading', { name: 'Found your trips' })).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('alertdialog', { name: 'Leave without keeping your trips?' })).toBeVisible();
  await page.getByRole('button', { name: 'Stay here' }).click();
  await expect(page.getByRole('heading', { name: 'Found your trips' })).toBeVisible();
});

test('swipe moves between cards', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Touch swipe is emulated through Chromium only');
  await page.goto('/');
  await page.getByRole('button', { name: 'See a sample year' }).click();
  const progress = page.getByRole('img', { name: /^Card \d+ of \d+$/ });
  await expect(progress).toHaveAttribute('aria-label', 'Card 1 of 9');
  await expect(page.getByText('Sample', { exact: true })).toBeVisible();
  const box = (await page.locator('.card').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(progress).toHaveAttribute('aria-label', 'Card 2 of 9');
});

test('tapping the sides of a card moves back and forward, like a status', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'See a sample year' }).click();
  const progress = page.getByRole('img', { name: /^Card \d+ of \d+$/ });
  await expect(progress).toHaveAttribute('aria-label', 'Card 1 of 9');
  const card = async () => (await page.locator('.card').boundingBox())!;
  const tapAt = async (fx: number) => {
    const b = await card();
    await page.touchscreen.tap(b.x + b.width * fx, b.y + b.height * 0.5);
  };

  // Left on the first card stays put: a stray tap must not leave the cards.
  await tapAt(0.12);
  await expect(progress).toHaveAttribute('aria-label', 'Card 1 of 9');

  await tapAt(0.85);
  await expect(progress).toHaveAttribute('aria-label', 'Card 2 of 9');
  await tapAt(0.55);
  await expect(progress).toHaveAttribute('aria-label', 'Card 3 of 9');
  await tapAt(0.12);
  await expect(progress).toHaveAttribute('aria-label', 'Card 2 of 9');

  // A button in the right-hand zone moves one card, not two.
  const nextBox = (await page.getByRole('button', { name: 'Next card' }).boundingBox())!;
  await page.touchscreen.tap(nextBox.x + nextBox.width / 2, nextBox.y + nextBox.height / 2);
  await expect(progress).toHaveAttribute('aria-label', 'Card 3 of 9');
  await tapAt(0.12);

  const b = await card();
  await page.mouse.move(b.x + b.width * 0.85, b.y + b.height * 0.5);
  await page.mouse.down();
  await page.waitForTimeout(800);
  await page.mouse.up();
  await expect(progress).toHaveAttribute('aria-label', 'Card 2 of 9'); // a long press is reading, not a tap
});

test('wrong file names the file and says what it holds', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'I already have it' }).click();
  await page.getByTestId('file-input').setInputFiles({ name: 'profile_data.csv', mimeType: 'text/csv', buffer: Buffer.from('first_name,email\nA,b\n') });
  await expect(page.getByRole('heading', { name: 'No trips in that file' })).toBeVisible();
  await expect(page.getByText('profile_data.csv')).toBeVisible();
  await expect(page.getByText(/account details/)).toBeVisible();

  await page.getByRole('button', { name: 'Choose another file' }).click();
  await page.getByTestId('file-input').setInputFiles({ name: 'broken.zip', mimeType: 'application/zip', buffer: Buffer.from([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]) });
  await expect(page.getByRole('heading', { name: 'That ZIP is damaged' })).toBeVisible();
});

test('a single trip gets a short set that still ends on a summary', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'I already have it' }).click();
  await page.getByTestId('file-input').setInputFiles({ name: 'trips.csv', mimeType: 'text/csv', buffer: Buffer.from(tripsCsv(1)) });
  await page.getByRole('button', { name: 'Make my 2026 cards' }).click();
  const progress = page.getByRole('img', { name: /^Card \d+ of \d+$/ });
  await expect(progress).toHaveAttribute('aria-label', 'Card 1 of 5');
  await expect(page.getByText('Last year')).toHaveCount(0);
  for (let i = 2; i <= 5; i++) await page.getByRole('button', { name: 'Next card' }).click();
  await expect(page.getByRole('heading', { name: 'The Occasional Passenger' })).toBeVisible();
});
