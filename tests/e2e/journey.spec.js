// The one full end-to-end journey: create trip → add the 3 real expenses →
// verify balances → verify settlement → export and inspect the PDF.
import { test, expect } from '@playwright/test';
import { PDFParse } from 'pdf-parse';
import {
  createTrip,
  openTrip,
  addRealTripExpenses,
  expectBalance,
} from './helpers.js';

test('full journey: trip → expenses → balances → settlement → PDF', async ({ page }) => {
  await page.goto('/');

  // 1. Create the trip.
  await createTrip(page, 'Summer Roadtrip', ['a', 'b', 'c', 'd']);
  await openTrip(page, 'Summer Roadtrip');
  await expect(page.getByText('No expenses yet')).toBeVisible();

  // 2. Add the three real expenses (subset split, multi-payer, custom shares).
  await addRealTripExpenses(page);
  await expect(page.locator('.expense-card')).toHaveCount(3);
  await expect(page.locator('.summary-amount')).toHaveText('$1130.00');

  // 3. Balances to the cent.
  await page.getByRole('tab', { name: 'Balances' }).click();
  await expectBalance(page, 'a', '+$411.66', 'pos');
  await expectBalance(page, 'b', '+$11.67', 'pos');
  await expectBalance(page, 'c', '-$258.33', 'neg');
  await expectBalance(page, 'd', '-$165.00', 'neg');

  // 4. Minimal settlement: c→a 258.33, d→a 153.33, d→b 11.67.
  await page.getByRole('tab', { name: 'Settle up' }).click();
  const rows = page.locator('.settle-row');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0).locator('.settle-from')).toHaveText('c');
  await expect(rows.nth(0).locator('.settle-to')).toHaveText('a');
  await expect(rows.nth(0).locator('.settle-amount')).toHaveText('$258.33');
  await expect(rows.nth(1).locator('.settle-from')).toHaveText('d');
  await expect(rows.nth(1).locator('.settle-to')).toHaveText('a');
  await expect(rows.nth(1).locator('.settle-amount')).toHaveText('$153.33');
  await expect(rows.nth(2).locator('.settle-from')).toHaveText('d');
  await expect(rows.nth(2).locator('.settle-to')).toHaveText('b');
  await expect(rows.nth(2).locator('.settle-amount')).toHaveText('$11.67');

  // 5. Export the PDF and verify its contents end-to-end.
  await page.getByRole('button', { name: 'Export PDF' }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('dialog').getByRole('button', { name: 'Export PDF' }).click();
  const download = await downloadPromise;
  const { readFile } = await import('node:fs/promises');
  const buffer = await readFile(await download.path());
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  const { text } = await parser.getText();

  expect(download.suggestedFilename()).toBe('summer-roadtrip-summary.pdf');
  expect(text).toContain('Summer Roadtrip');
  for (const needle of [
    'Car rental',
    'Lunch',
    'Dinner',
    '$1130.00',
    '$411.66',
    '-$258.33',
    '$153.33',
    '$11.67',
    'Settle up',
  ]) {
    expect(text).toContain(needle);
  }
});
