import { test, expect } from '@playwright/test';
import {
  createTrip,
  openTrip,
  addExpense,
  addRealTripExpenses,
  expectBalance,
  fillMoney,
} from './helpers.js';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('worked example: A pays $400, B pays $200 → balances +$250/+$50/−$150/−$150 with green/red coloring', async ({ page }) => {
  await createTrip(page, 'Worked Example', ['A', 'B', 'C', 'D']);
  await openTrip(page, 'Worked Example');
  await addExpense(page, { title: 'Hotel', cents: 40000, payer: 'A' });
  await addExpense(page, { title: 'Food', cents: 20000, payer: 'B' });

  await page.getByRole('tab', { name: 'Balances' }).click();
  await expectBalance(page, 'A', '+$250.00', 'pos');
  await expectBalance(page, 'B', '+$50.00', 'pos');
  await expectBalance(page, 'C', '-$150.00', 'neg');
  await expectBalance(page, 'D', '-$150.00', 'neg');
});

test('worked example settles in exactly 3 netted payments (B never pays A and gets paid back)', async ({ page }) => {
  await createTrip(page, 'Settle Example', ['A', 'B', 'C', 'D']);
  await openTrip(page, 'Settle Example');
  await addExpense(page, { title: 'Hotel', cents: 40000, payer: 'A' });
  await addExpense(page, { title: 'Food', cents: 20000, payer: 'B' });

  await page.getByRole('tab', { name: 'Settle up' }).click();
  const rows = page.locator('.settle-row');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('C');
  await expect(rows.nth(0)).toContainText('A');
  await expect(rows.nth(0).locator('.settle-amount')).toHaveText('$150.00');
  await expect(rows.nth(1)).toContainText('D');
  await expect(rows.nth(1).locator('.settle-amount')).toHaveText('$100.00');
  await expect(rows.nth(2)).toContainText('B');
  await expect(rows.nth(2).locator('.settle-amount')).toHaveText('$50.00');
  // No row where B pays A (the netting rule).
  for (let i = 0; i < 3; i++) {
    const from = await rows.nth(i).locator('.settle-from').textContent();
    expect(from).not.toBe('B');
  }
});

test('real trip data: balances match to the cent (+$411.66 / +$11.67 / −$258.33 / −$165.00)', async ({ page }) => {
  await createTrip(page, 'Real Trip', ['a', 'b', 'c', 'd']);
  await openTrip(page, 'Real Trip');
  await addRealTripExpenses(page);

  await expect(page.locator('.summary-amount')).toHaveText('$1130.00');
  await page.getByRole('tab', { name: 'Balances' }).click();
  await expectBalance(page, 'a', '+$411.66', 'pos');
  await expectBalance(page, 'b', '+$11.67', 'pos');
  await expectBalance(page, 'c', '-$258.33', 'neg');
  await expectBalance(page, 'd', '-$165.00', 'neg');
});

test('balances recalculate after deleting an expense', async ({ page }) => {
  await createTrip(page, 'Recalc Trip', ['A', 'B']);
  await openTrip(page, 'Recalc Trip');
  await addExpense(page, { title: 'Big dinner', cents: 10000, payer: 'A' });
  await addExpense(page, { title: 'Taxi', cents: 2000, payer: 'B' });

  await page.getByRole('tab', { name: 'Balances' }).click();
  await expectBalance(page, 'A', '+$40.00', 'pos');

  await page.getByRole('tab', { name: 'Expenses' }).click();
  const taxi = page.locator('.expense-card', { hasText: 'Taxi' });
  await taxi.getByRole('button', { name: 'Delete', exact: true }).click();
  await taxi.getByRole('button', { name: 'Delete?' }).click();

  await page.getByRole('tab', { name: 'Balances' }).click();
  await expectBalance(page, 'A', '+$50.00', 'pos');
  await expectBalance(page, 'B', '-$50.00', 'neg');
});

test('balances recalculate after editing an expense amount', async ({ page }) => {
  await createTrip(page, 'Edit Recalc', ['A', 'B']);
  await openTrip(page, 'Edit Recalc');
  await addExpense(page, { title: 'Museum', cents: 10000, payer: 'A' });
  await page.locator('.expense-main', { hasText: 'Museum' }).click();
  await fillMoney(page.getByLabel('Amount (USD) *'), 20000);
  await page.getByRole('button', { name: 'Save changes' }).click();

  await page.getByRole('tab', { name: 'Balances' }).click();
  await expectBalance(page, 'A', '+$100.00', 'pos');
  await expectBalance(page, 'B', '-$100.00', 'neg');
});

test('a person excluded from every split shows a $0.00 neutral balance', async ({ page }) => {
  await createTrip(page, 'Excluded Trip', ['A', 'B', 'C', 'D']);
  await openTrip(page, 'Excluded Trip');
  await addExpense(page, {
    title: 'Car',
    cents: 43000,
    payer: 'A',
    split: { subset: ['A', 'B', 'C'], of: ['A', 'B', 'C', 'D'] },
  });
  await page.getByRole('tab', { name: 'Balances' }).click();
  await expectBalance(page, 'D', '$0.00', 'zero');
});

test('settle-up shows the all-settled empty state when there are no expenses', async ({ page }) => {
  await createTrip(page, 'Empty Settle', ['A', 'B']);
  await openTrip(page, 'Empty Settle');
  await page.getByRole('tab', { name: 'Settle up' }).click();
  await expect(page.getByText('All settled')).toBeVisible();
  await expect(page.getByText('Add expenses to see who owes whom.')).toBeVisible();
});

test('settle-up says all settled when everyone paid their own way (all nets zero)', async ({ page }) => {
  await createTrip(page, 'Even Trip', ['A', 'B']);
  await openTrip(page, 'Even Trip');
  await addExpense(page, { title: 'A solo', cents: 5000, payer: 'A', split: { subset: ['A'], of: ['A', 'B'] } });
  await addExpense(page, { title: 'B solo', cents: 7000, payer: 'B', split: { subset: ['B'], of: ['A', 'B'] } });
  await page.getByRole('tab', { name: 'Settle up' }).click();
  await expect(page.getByText('All settled')).toBeVisible();
  await expect(page.getByText('Everyone is even — no payments needed.')).toBeVisible();
  await expect(page.locator('.settle-row')).toHaveCount(0);
});
