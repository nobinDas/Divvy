import { test, expect } from '@playwright/test';
import { PDFParse } from 'pdf-parse';
import {
  createTrip,
  openTrip,
  addRealTripExpenses,
  fillMoney,
  attachGeneratedPhoto,
} from './helpers.js';

async function exportAndParsePdf(page, { includeReceipts = false } = {}) {
  await page.getByRole('button', { name: 'Export PDF' }).click();
  const toggle = page.getByLabel(/Include receipt photos/);
  if (includeReceipts) {
    await toggle.check();
  } else if (await toggle.isEnabled()) {
    // The toggle remembers its last state within the session — reset it.
    await toggle.uncheck();
  }
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('dialog').getByRole('button', { name: 'Export PDF' }).click();
  const download = await downloadPromise;
  const path = await download.path();
  const { readFile } = await import('node:fs/promises');
  const buffer = await readFile(path);
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  const result = await parser.getText();
  return { filename: download.suggestedFilename(), text: result.text, result };
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('exports a PDF containing trip name, every expense, balances, and the settlement plan', async ({ page }) => {
  await createTrip(page, 'Real Trip', ['a', 'b', 'c', 'd']);
  await openTrip(page, 'Real Trip');
  await addRealTripExpenses(page);

  const { filename, text } = await exportAndParsePdf(page);
  expect(filename).toBe('real-trip-summary.pdf');

  // Trip header
  expect(text).toContain('Real Trip');
  expect(text).toContain('a, b, c, d');
  // All three expenses
  expect(text).toContain('Car rental');
  expect(text).toContain('Lunch');
  expect(text).toContain('Dinner');
  expect(text).toContain('$430.00');
  expect(text).toContain('$1130.00'); // grand total
  // Balances (paid / share / net)
  expect(text).toContain('$411.66');
  expect(text).toContain('$11.67');
  expect(text).toContain('$165.00');
  // Settlement section
  expect(text).toContain('Settle up');
  expect(text).toContain('$258.33');
});

test('REGRESSION: negative balances render with a real minus sign, never as a quote character', async ({ page }) => {
  await createTrip(page, 'Minus Trip', ['a', 'b', 'c', 'd']);
  await openTrip(page, 'Minus Trip');
  await addRealTripExpenses(page);

  const { text } = await exportAndParsePdf(page);
  // The bug rendered U+2212 as a garbage/quote glyph: "$258.33
  expect(text).toMatch(/-\$258\.33/);
  expect(text).toMatch(/-\$165\.00/);
  expect(text).not.toContain('"$258.33');
  expect(text).not.toContain('−'); // no raw U+2212 anywhere
});

test('the receipt-photos toggle adds a Receipts section with the attached image', async ({ page }) => {
  await createTrip(page, 'Receipt PDF Trip', ['Ana', 'Ben']);
  await openTrip(page, 'Receipt PDF Trip');
  await page.getByRole('button', { name: '+ Add expense' }).click();
  await page.getByPlaceholder('e.g. Dinner at the lodge').fill('Documented dinner');
  await fillMoney(page.getByLabel('Amount (USD) *'), 8800);
  await attachGeneratedPhoto(page);
  await expect(page.locator('.receipt-preview img')).toBeVisible();
  await page.getByRole('button', { name: 'Add expense', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();

  const withReceipts = await exportAndParsePdf(page, { includeReceipts: true });
  expect(withReceipts.text).toContain('Receipts');
  expect(withReceipts.text).toContain('Documented dinner');

  const withoutReceipts = await exportAndParsePdf(page);
  expect(withoutReceipts.text).not.toContain('Receipts');
});

test('the receipts toggle is disabled when no expense has a photo', async ({ page }) => {
  await createTrip(page, 'No Photo Trip', ['Ana', 'Ben']);
  await openTrip(page, 'No Photo Trip');
  await page.getByRole('button', { name: 'Export PDF' }).click();
  await expect(page.getByLabel(/Include receipt photos/)).toBeDisabled();
  await expect(page.getByText('(none attached)')).toBeVisible();
});
