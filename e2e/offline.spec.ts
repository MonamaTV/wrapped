import { expect, test } from '@playwright/test';

test('works offline after the first load', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Service worker offline mode is checked in Chromium');
  await page.goto('/');
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return !!reg.active;
  });
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'I already have it' })).toBeVisible();
  await page.getByRole('button', { name: 'See a sample year' }).click();
  await expect(page.getByRole('heading', { name: 'This year you got in' })).toBeVisible();
  await context.setOffline(false);
});
