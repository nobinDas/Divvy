// Launch splash tests. The splash auto-skips when navigator.webdriver is
// true (so every other spec is unaffected); here we spoof it off to let the
// animation play.
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Object.getPrototypeOf(navigator), 'webdriver', {
      get: () => false,
    });
  });
});

test('the launch splash plays and hands off to the header divvy wordmark', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.splash-overlay')).toBeVisible();
  // Content is held back while the splash plays.
  await expect(page.locator('.content')).toHaveCSS('opacity', '0');
  // The animation (~3.4s) finishes and the overlay leaves.
  await expect(page.locator('.splash-overlay')).toHaveCount(0, { timeout: 8000 });
  await expect(page.locator('.wordmark-text')).toHaveText('divvy');
  await expect(page.locator('.content')).toBeVisible();
});

test('tapping the splash skips it immediately', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.splash-overlay')).toBeVisible();
  await page.locator('.splash-overlay').click();
  await expect(page.locator('.splash-overlay')).toHaveCount(0, { timeout: 2000 });
  await expect(page.getByText('No trips yet')).toBeVisible();
});

test('the splash plays once per session, not on every reload', async ({ page }) => {
  await page.goto('/');
  await page.locator('.splash-overlay').click();
  await expect(page.locator('.splash-overlay')).toHaveCount(0, { timeout: 2000 });
  await page.reload();
  await expect(page.locator('.wordmark-text')).toBeVisible();
  await expect(page.locator('.splash-overlay')).toHaveCount(0);
});
