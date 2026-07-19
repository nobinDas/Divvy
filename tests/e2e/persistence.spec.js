import { test, expect } from '@playwright/test';
import {
  createTrip,
  openTrip,
  addExpense,
  fillMoney,
  attachGeneratedPhoto,
  storedReceiptSizes,
} from './helpers.js';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('trips and expenses persist in IndexedDB and survive a full page reload', async ({ page }) => {
  await createTrip(page, 'Persistent Trip', ['Ana', 'Ben']);
  await openTrip(page, 'Persistent Trip');
  await addExpense(page, { title: 'Campsite', cents: 12000, date: '2026-07-10' });

  await page.reload();
  await expect(page.locator('.trip-card-name', { hasText: 'Persistent Trip' })).toBeVisible();
  await openTrip(page, 'Persistent Trip');
  const card = page.locator('.expense-card', { hasText: 'Campsite' });
  await expect(card).toBeVisible();
  await expect(card.locator('.expense-amount')).toHaveText('$120.00');
});

test('receipt photos persist across reload and stay linked to their expense', async ({ page }) => {
  await createTrip(page, 'Photo Trip', ['Ana', 'Ben']);
  await openTrip(page, 'Photo Trip');
  await page.getByRole('button', { name: '+ Add expense' }).click();
  await page.getByPlaceholder('e.g. Dinner at the lodge').fill('Souvenirs');
  await fillMoney(page.getByLabel('Amount (USD) *'), 3300);
  await attachGeneratedPhoto(page);
  await expect(page.locator('.receipt-preview img')).toBeVisible();
  await page.getByRole('button', { name: 'Add expense', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();

  await page.reload();
  await openTrip(page, 'Photo Trip');
  await expect(
    page.locator('.expense-card', { hasText: 'Souvenirs' }).locator('.thumb-btn img')
  ).toBeVisible();
});

test('large images are compressed before storage (stored blob much smaller than the input)', async ({ page }) => {
  await createTrip(page, 'Compress Trip', ['Ana', 'Ben']);
  await openTrip(page, 'Compress Trip');
  await page.getByRole('button', { name: '+ Add expense' }).click();
  await page.getByPlaceholder('e.g. Dinner at the lodge').fill('Huge photo');
  await fillMoney(page.getByLabel('Amount (USD) *'), 1000);
  // 2400×1800 noise JPEG at quality 0.98 — several MB of input.
  const originalSize = await attachGeneratedPhoto(page, {
    width: 2400,
    height: 1800,
    noise: true,
  });
  await expect(page.locator('.receipt-preview img')).toBeVisible();
  await page.getByRole('button', { name: 'Add expense', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.locator('.thumb-btn img')).toBeVisible();

  const stored = await storedReceiptSizes(page);
  expect(stored).toHaveLength(1);
  expect(stored[0].full).toBeGreaterThan(0);
  // Resized to ≤1280px and re-encoded at q0.8 — must be well under the input.
  expect(stored[0].full).toBeLessThan(originalSize / 2);
  expect(stored[0].thumb).toBeLessThan(stored[0].full);
});

test('deleting an expense also deletes its stored receipt (no orphaned blobs)', async ({ page }) => {
  await createTrip(page, 'Orphan Trip', ['Ana', 'Ben']);
  await openTrip(page, 'Orphan Trip');
  await page.getByRole('button', { name: '+ Add expense' }).click();
  await page.getByPlaceholder('e.g. Dinner at the lodge').fill('Doomed receipt');
  await fillMoney(page.getByLabel('Amount (USD) *'), 500);
  await attachGeneratedPhoto(page);
  await expect(page.locator('.receipt-preview img')).toBeVisible();
  await page.getByRole('button', { name: 'Add expense', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(await storedReceiptSizes(page)).toHaveLength(1);

  const card = page.locator('.expense-card', { hasText: 'Doomed receipt' });
  await card.getByRole('button', { name: 'Delete', exact: true }).click();
  await card.getByRole('button', { name: 'Delete?' }).click();
  await expect(page.locator('.expense-card')).toHaveCount(0);
  expect(await storedReceiptSizes(page)).toHaveLength(0);
});

test('deleting a trip removes its expenses and receipts from IndexedDB', async ({ page }) => {
  await createTrip(page, 'Cascade Trip', ['Ana', 'Ben']);
  await openTrip(page, 'Cascade Trip');
  await page.getByRole('button', { name: '+ Add expense' }).click();
  await page.getByPlaceholder('e.g. Dinner at the lodge').fill('Going away');
  await fillMoney(page.getByLabel('Amount (USD) *'), 700);
  await attachGeneratedPhoto(page);
  await expect(page.locator('.receipt-preview img')).toBeVisible();
  await page.getByRole('button', { name: 'Add expense', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('button', { name: 'Back to trips' }).click();

  const card = page.locator('.trip-card', { hasText: 'Cascade Trip' });
  await card.getByRole('button', { name: 'Delete', exact: true }).click();
  await card.getByRole('button', { name: 'Delete forever?' }).click();
  await expect(page.getByText('No trips yet')).toBeVisible();

  const counts = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const req = indexedDB.open('trip-splitter');
        req.onsuccess = () => {
          const dbx = req.result;
          const tx = dbx.transaction(['trips', 'expenses', 'receipts']);
          const out = {};
          for (const store of ['trips', 'expenses', 'receipts']) {
            const c = tx.objectStore(store).count();
            c.onsuccess = () => {
              out[store] = c.result;
              if (Object.keys(out).length === 3) resolve(out);
            };
          }
        };
      })
  );
  expect(counts).toEqual({ trips: 0, expenses: 0, receipts: 0 });
});

test('a corrupt expense record (missing payers/shares) does not crash the trip view', async ({ page }) => {
  await createTrip(page, 'Corrupt Trip', ['Ana', 'Ben']);
  await openTrip(page, 'Corrupt Trip');
  await addExpense(page, { title: 'Good expense', cents: 5000 });

  // Inject a broken record straight into IndexedDB, then reload.
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        const req = indexedDB.open('trip-splitter');
        req.onsuccess = () => {
          const dbx = req.result;
          const tx = dbx.transaction(['trips', 'expenses'], 'readwrite');
          tx.objectStore('trips').getAll().onsuccess = function () {
            const tripId = this.result[0].id;
            tx.objectStore('expenses').add({
              tripId,
              title: 'Corrupt expense',
              date: '2026-07-11',
              // amountCents, payers, shares all missing
            });
          };
          tx.oncomplete = () => resolve();
        };
      })
  );

  await page.reload();
  await openTrip(page, 'Corrupt Trip');
  // Both rows render; the app didn't white-screen.
  await expect(page.locator('.expense-card', { hasText: 'Good expense' })).toBeVisible();
  await expect(page.locator('.expense-card', { hasText: 'Corrupt expense' })).toBeVisible();
  // Balances still computable from the intact record.
  await page.getByRole('tab', { name: 'Balances' }).click();
  await expect(page.locator('.balance-row').filter({ hasText: 'Ana' })).toBeVisible();
});
