import { test, expect } from '@playwright/test';
import { createTrip, openTrip, addExpense } from './helpers.js';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('shows a friendly empty state when no trips exist yet', async ({ page }) => {
  await expect(page.getByText('No trips yet')).toBeVisible();
  await expect(
    page.getByText('Create a trip, add your friends, and start splitting expenses.')
  ).toBeVisible();
});

test('creates a trip with 3 participants and shows their chips on the card', async ({ page }) => {
  await createTrip(page, 'Tahoe Weekend', ['Ana', 'Ben', 'Cleo']);
  const card = page.locator('.trip-card', { hasText: 'Tahoe Weekend' });
  for (const name of ['Ana', 'Ben', 'Cleo']) {
    await expect(card.locator('.chip', { hasText: name })).toBeVisible();
  }
});

test('participant rows can be added and removed dynamically in the trip form', async ({ page }) => {
  await page.getByRole('button', { name: '+ New trip' }).click();
  // Starts with 2 rows; add two more, then remove one.
  await expect(page.locator('.participant-row')).toHaveCount(2);
  await page.getByRole('button', { name: '+ Add person' }).click();
  await page.getByRole('button', { name: '+ Add person' }).click();
  await expect(page.locator('.participant-row')).toHaveCount(4);
  await page.getByRole('button', { name: 'Remove person 4' }).click();
  await expect(page.locator('.participant-row')).toHaveCount(3);
});

test('rejects a trip with fewer than two named participants', async ({ page }) => {
  await page.getByRole('button', { name: '+ New trip' }).click();
  await page.getByPlaceholder('e.g. Lake Tahoe Weekend').fill('Lonely trip');
  await page.getByPlaceholder('Person 1').fill('Solo');
  await page.getByRole('button', { name: 'Create trip' }).click();
  await expect(page.getByText('Add at least two participants.')).toBeVisible();
});

test('rejects duplicate participant names (case-insensitive)', async ({ page }) => {
  await page.getByRole('button', { name: '+ New trip' }).click();
  await page.getByPlaceholder('e.g. Lake Tahoe Weekend').fill('Dup trip');
  await page.getByPlaceholder('Person 1').fill('Ana');
  await page.getByPlaceholder('Person 2').fill('ana');
  await page.getByRole('button', { name: 'Create trip' }).click();
  await expect(page.getByText('Participant names must be unique.')).toBeVisible();
});

test('opens and renames a trip; new name shows in header and list', async ({ page }) => {
  await createTrip(page, 'Old Name', ['Ana', 'Ben']);
  await openTrip(page, 'Old Name');
  await page.getByRole('button', { name: 'Edit trip' }).click();
  await page.getByPlaceholder('e.g. Lake Tahoe Weekend').fill('Renamed Adventure');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('button', { name: 'Back to trips' }).click();
  await expect(page.locator('.trip-card-name', { hasText: 'Renamed Adventure' })).toBeVisible();
  await expect(page.locator('.trip-card-name', { hasText: 'Old Name' })).toHaveCount(0);
});

test('deleting a trip requires a second confirming tap and then removes it', async ({ page }) => {
  await createTrip(page, 'Doomed Trip', ['Ana', 'Ben']);
  const card = page.locator('.trip-card', { hasText: 'Doomed Trip' });
  await card.getByRole('button', { name: 'Delete', exact: true }).click();
  // First tap arms; the trip is still there.
  await expect(card.getByRole('button', { name: 'Delete forever?' })).toBeVisible();
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Delete forever?' }).click();
  await expect(page.locator('.trip-card', { hasText: 'Doomed Trip' })).toHaveCount(0);
  await expect(page.getByText('No trips yet')).toBeVisible();
});

test('a participant who appears in expenses cannot be removed from the trip', async ({ page }) => {
  await createTrip(page, 'Locked Trip', ['Ana', 'Ben', 'Cleo']);
  await openTrip(page, 'Locked Trip');
  await addExpense(page, { title: 'Coffee', cents: 900, payer: 'Ana' });
  await page.getByRole('button', { name: 'Edit trip' }).click();
  // Ana paid (and everyone shared), so all three are referenced and locked.
  const anaRow = page.locator('.participant-row').filter({ hasText: '' }).first();
  await expect(anaRow.locator('input')).toBeDisabled();
  await expect(anaRow.locator('.icon-btn')).toBeDisabled();
});
