import { test, expect } from '@playwright/test';
import {
  createTrip,
  openTrip,
  payerSection,
  splitSection,
  moneyRow,
  fillMoney,
  attachGeneratedPhoto,
} from './helpers.js';

const FRIENDS = ['Ana', 'Ben', 'Cleo', 'Dev'];

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await createTrip(page, 'Form Trip', FRIENDS);
  await openTrip(page, 'Form Trip');
  await page.getByRole('button', { name: '+ Add expense' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('requires title and a non-zero amount, with inline errors', async ({ page }) => {
  await page.getByRole('button', { name: 'Add expense', exact: true }).click();
  await expect(page.getByText('Title is required.')).toBeVisible();
  await expect(page.getByText('Enter an amount greater than zero.')).toBeVisible();
  // Dialog stays open — nothing was saved.
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('defaults to single payer (first participant) and "Everyone" equal split', async ({ page }) => {
  await expect(
    payerSection(page).getByRole('button', { name: 'Ana', exact: true })
  ).toHaveClass(/selected/);
  await expect(
    splitSection(page).getByRole('button', { name: 'Everyone' })
  ).toHaveClass(/active/);
  await expect(page.getByText('Split equally among all 4 participants')).toBeVisible();
});

test('money input is ATM-style: digits shift in from the right with a fixed decimal point', async ({ page }) => {
  const amount = page.getByLabel('Amount (USD) *');
  await expect(amount).toHaveValue('$0.00');
  await amount.pressSequentially('5');
  await expect(amount).toHaveValue('$0.05');
  await amount.pressSequentially('4');
  await expect(amount).toHaveValue('$0.54');
  await amount.pressSequentially('3');
  await expect(amount).toHaveValue('$5.43');
  await amount.press('Backspace');
  await expect(amount).toHaveValue('$0.54');
});

test('multi-payer mode shows per-payer inputs with live sum and exact-total validation', async ({ page }) => {
  await page.getByPlaceholder('e.g. Dinner at the lodge').fill('Lunch');
  await fillMoney(page.getByLabel('Amount (USD) *'), 20000);
  await page.getByLabel('Multiple payers').check();
  // One input per participant appears.
  await expect(payerSection(page).locator('.amount-row')).toHaveCount(4);
  await fillMoney(moneyRow(payerSection(page), 'Ana'), 15000);
  await expect(payerSection(page).getByText('Total entered: $150.00 of $200.00')).toBeVisible();
  await page.getByRole('button', { name: 'Add expense', exact: true }).click();
  await expect(
    page.getByText('Payer amounts must add up to $200.00 (currently $150.00).')
  ).toBeVisible();
  // Fix the sum → saves.
  await fillMoney(moneyRow(payerSection(page), 'Ben'), 5000);
  await page.getByRole('button', { name: 'Add expense', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('custom participants mode shows selectable chips and requires at least one person', async ({ page }) => {
  await page.getByPlaceholder('e.g. Dinner at the lodge').fill('Boat ride');
  await fillMoney(page.getByLabel('Amount (USD) *'), 9000);
  await splitSection(page).getByRole('button', { name: 'Some people' }).click();
  // All four chips selectable, all initially selected.
  await expect(splitSection(page).locator('.chip.choice.selected')).toHaveCount(4);
  for (const name of FRIENDS) {
    await splitSection(page).getByRole('button', { name, exact: true }).click();
  }
  await page.getByRole('button', { name: 'Add expense', exact: true }).click();
  await expect(page.getByText('Select at least one person.')).toBeVisible();
});

test('custom amounts mode validates that shares sum exactly to the total, with live inline error', async ({ page }) => {
  await page.getByPlaceholder('e.g. Dinner at the lodge').fill('Dinner');
  await fillMoney(page.getByLabel('Amount (USD) *'), 20000);
  await splitSection(page).getByRole('button', { name: 'Exact amounts' }).click();
  await fillMoney(moneyRow(splitSection(page), 'Ana'), 5000);
  await fillMoney(moneyRow(splitSection(page), 'Ben'), 7000);
  await expect(splitSection(page).getByText('Total entered: $120.00 of $200.00')).toBeVisible();
  await page.getByRole('button', { name: 'Add expense', exact: true }).click();
  await expect(
    page.getByText('Shares must add up to $200.00 (currently $120.00).')
  ).toBeVisible();
  await fillMoney(moneyRow(splitSection(page), 'Cleo'), 4000);
  await fillMoney(moneyRow(splitSection(page), 'Dev'), 4000);
  await page.getByRole('button', { name: 'Add expense', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('attaching a photo shows a preview thumbnail that can be removed', async ({ page }) => {
  await attachGeneratedPhoto(page);
  await expect(page.locator('.receipt-preview img')).toBeVisible();
  await page.getByRole('button', { name: 'Remove' }).click();
  await expect(page.locator('.receipt-preview')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '📷 Camera' })).toBeVisible();
});

test('canceling the form discards all input', async ({ page }) => {
  await page.getByPlaceholder('e.g. Dinner at the lodge').fill('Never saved');
  await fillMoney(page.getByLabel('Amount (USD) *'), 12345);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByText('No expenses yet')).toBeVisible();
  // Reopen — fields are back to defaults.
  await page.getByRole('button', { name: '+ Add expense' }).click();
  await expect(page.getByPlaceholder('e.g. Dinner at the lodge')).toHaveValue('');
  await expect(page.getByLabel('Amount (USD) *')).toHaveValue('$0.00');
});
