import { expect, test } from '@playwright/test';
import { sampleZip } from './fixtures';

/**
 * The promise: the file never leaves the phone. Import a file, go through every
 * card, share and overview screens, and fail on any request to another origin.
 */
test('no request leaves the app’s own origin', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const outside: string[] = [];
  const check = (url: string) => {
    if (url.startsWith('data:') || url.startsWith('blob:')) return;
    if (new URL(url).origin !== origin) outside.push(url);
  };
  page.on('request', (r) => check(r.url()));
  page.on('websocket', (w) => outside.push(w.url()));
  await page.context().route('**/*', (route) => {
    const u = route.request().url();
    if (u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
    outside.push(u);
    return route.abort();
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'I already have it' }).click();
  await page.getByTestId('file-input').setInputFiles({ name: 'Uber Data.zip', mimeType: 'application/zip', buffer: sampleZip() });
  await page.getByRole('textbox').first().fill('Work');
  await page.getByRole('button', { name: 'Make my 2026 cards' }).click();
  const progress = page.getByRole('img', { name: /^Card \d+ of \d+$/ });
  const total = Number((await progress.getAttribute('aria-label'))!.split(' of ')[1]);
  for (let i = 1; i < total; i++) {
    // Each card prepares its share image; let it finish before moving on.
    await expect(page.getByRole('button', { name: /Share (this card|my year)/ })).toHaveAttribute('aria-busy', 'false');
    await page.getByRole('button', { name: 'Next card' }).click();
  }
  await page.getByRole('button', { name: 'Continue to sharing' }).click();
  for (const f of ['Square', 'WhatsApp', 'Story']) {
    await page.getByRole('button', { name: f }).click();
    await expect(page.getByRole('img', { name: new RegExp(`Preview of your ${f} image`) })).toBeVisible({ timeout: 15_000 });
  }
  await page.getByRole('switch', { name: 'Show my places' }).click();
  await page.getByRole('button', { name: 'See all my trips' }).click();
  await page.getByRole('switch', { name: 'Keep my trips on this phone' }).click();
  await page.getByRole('button', { name: 'Watch my cards again' }).click();
  await page.waitForLoadState('networkidle');

  expect(outside).toEqual([]);
});

test('the Content Security Policy only allows this origin', async ({ page }) => {
  const res = await page.goto('/');
  const meta = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(meta).toContain("connect-src 'self'");
  expect(meta).toContain("default-src 'self'");
  expect(meta).not.toMatch(/https?:/);
  expect(res?.status()).toBe(200);
  // A request to another origin is refused by the browser itself.
  const blocked = await page.evaluate(async () => {
    try {
      await fetch('https://example.com/');
      return false;
    } catch {
      return true;
    }
  });
  expect(blocked).toBe(true);
});
