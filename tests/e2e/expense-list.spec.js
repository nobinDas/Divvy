import { test, expect } from '@playwright/test';
import {
  createTrip,
  openTrip,
  addExpense,
  fillMoney,
  attachGeneratedPhoto,
} from './helpers.js';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await createTrip(page, 'List Trip', ['Ana', 'Ben']);
  await openTrip(page, 'List Trip');
});

test('an expense card shows title, formatted amount, payer, and date', async ({ page }) => {
  await addExpense(page, {
    title: 'Ferry tickets',
    cents: 4550,
    date: '2026-07-04',
    payer: 'Ben',
  });
  const card = page.locator('.expense-card', { hasText: 'Ferry tickets' });
  await expect(card.locator('.expense-amount')).toHaveText('$45.50');
  await expect(card.locator('.expense-meta')).toContainText('Jul 4, 2026');
  await expect(card.locator('.expense-meta')).toContainText('Ben paid');
});

test('editing an expense updates the list and the running total', async ({ page }) => {
  await addExpense(page, { title: 'Groceries', cents: 6000 });
  await expect(page.locator('.summary-amount')).toHaveText('$60.00');
  await page.locator('.expense-main', { hasText: 'Groceries' }).click();
  await expect(page.getByRole('heading', { name: 'Edit expense' })).toBeVisible();
  await page.getByPlaceholder('e.g. Dinner at the lodge').fill('Groceries + wine');
  await fillMoney(page.getByLabel('Amount (USD) *'), 8000);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.locator('.expense-card', { hasText: 'Groceries + wine' })).toBeVisible();
  await expect(page.locator('.summary-amount')).toHaveText('$80.00');
});

test('deleting an expense requires a confirming second tap and updates totals', async ({ page }) => {
  await addExpense(page, { title: 'Kayak rental', cents: 3000 });
  const card = page.locator('.expense-card', { hasText: 'Kayak rental' });
  await card.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(card.getByRole('button', { name: 'Delete?' })).toBeVisible();
  await card.getByRole('button', { name: 'Delete?' }).click();
  await expect(page.locator('.expense-card')).toHaveCount(0);
  await expect(page.getByText('No expenses yet')).toBeVisible();
  await expect(page.locator('.summary-amount')).toHaveText('$0.00');
});

test('tapping a receipt thumbnail opens the photo full-screen, and tapping again closes it', async ({ page }) => {
  await page.getByRole('button', { name: '+ Add expense' }).click();
  await page.getByPlaceholder('e.g. Dinner at the lodge').fill('With receipt');
  await fillMoney(page.getByLabel('Amount (USD) *'), 1500);
  await attachGeneratedPhoto(page);
  await expect(page.locator('.receipt-preview img')).toBeVisible();
  await page.getByRole('button', { name: 'Add expense', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();

  const thumb = page.locator('.thumb-btn img');
  await expect(thumb).toBeVisible();
  await page.locator('.thumb-btn').click();
  await expect(page.locator('.receipt-fullscreen img')).toBeVisible();
  await page.locator('.receipt-fullscreen').click();
  await expect(page.locator('.receipt-fullscreen')).toHaveCount(0);
});
