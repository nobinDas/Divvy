// Responsive layout tests across phone/tablet/desktop viewports:
// no horizontal scroll, tap targets ≥ 44px, reachable bottom action button,
// truncation of long text, and visual regression snapshots.
import { test, expect } from '@playwright/test';
import {
  createTrip,
  openTrip,
  splitSection,
  moneyRow,
  fillMoney,
} from './helpers.js';

const VIEWPORTS = [
  { name: 'small-phone', width: 320, height: 568 },
  { name: 'iphone', width: 390, height: 844 },
  { name: 'android', width: 412, height: 915 },
  { name: 'tablet-portrait', width: 768, height: 1024 },
  { name: 'tablet-landscape', width: 1024, height: 768 },
  { name: 'desktop', width: 1440, height: 900 },
];

const TWELVE = ['Ana', 'Ben', 'Cleo', 'Dev', 'Elif', 'Finn', 'Gita', 'Hugo', 'Iris', 'Jon', 'Kai', 'Lena'];

async function expectNoHorizontalScroll(page) {
  const overflow = await page.evaluate(() => {
    const el = document.scrollingElement;
    return el.scrollWidth - el.clientWidth;
  });
  expect(overflow, 'page must not scroll horizontally').toBeLessThanOrEqual(1);
}

async function expectTapTargets(page) {
  const boxes = await page
    .locator('.pill-btn:visible, .icon-btn:visible, .segmented button:visible, .chip.choice:visible')
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
  expect(boxes.length).toBeGreaterThan(0);
  for (const h of boxes) {
    expect(h, 'every tap target is at least 44px tall').toBeGreaterThanOrEqual(43.5);
  }
}

// Seed a trip with 22 expenses directly through IndexedDB (much faster than
// clicking through the form 22 times).
async function seedBigTrip(page, participants, expenseCount = 22) {
  await page.goto('/');
  await page.evaluate(
    ({ participants, expenseCount }) =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('trip-splitter');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const dbx = req.result;
          const tx = dbx.transaction(['trips', 'expenses'], 'readwrite');
          const share = Math.floor(10000 / participants.length);
          const first = 10000 - share * (participants.length - 1);
          tx.objectStore('trips').add({
            name: 'Big Trip',
            participants,
            createdAt: Date.now(),
          }).onsuccess = function () {
            const tripId = this.result;
            for (let i = 0; i < expenseCount; i++) {
              tx.objectStore('expenses').add({
                tripId,
                title: `Expense number ${i + 1}`,
                description: '',
                amountCents: 10000,
                date: `2026-07-${String((i % 28) + 1).padStart(2, '0')}`,
                payers: [{ name: participants[i % participants.length], amountCents: 10000 }],
                splitMode: 'all',
                shares: participants.map((name, j) => ({
                  name,
                  amountCents: j === 0 ? first : share,
                })),
              });
            }
          };
          tx.oncomplete = () => resolve();
        };
      }),
    { participants, expenseCount }
  );
  await page.reload();
}

for (const vp of VIEWPORTS) {
  test.describe(`${vp.name} (${vp.width}×${vp.height})`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test('trip list renders without horizontal scroll and with ≥44px tap targets', async ({ page }) => {
      await page.goto('/');
      await createTrip(page, 'Layout Trip', ['Ana', 'Ben', 'Cleo']);
      await expectNoHorizontalScroll(page);
      await expectTapTargets(page);
      await expect(page).toHaveScreenshot(`trip-list-${vp.name}.png`, {
        animations: 'disabled',
        fullPage: true,
      });
    });

    test('expense form in its tallest state (multi-payer + exact amounts) stays usable', async ({ page }) => {
      await page.goto('/');
      await createTrip(page, 'Form Layout', ['Ana', 'Ben', 'Cleo', 'Dev']);
      await openTrip(page, 'Form Layout');
      await page.getByRole('button', { name: '+ Add expense' }).click();
      await page.getByLabel('Multiple payers').check();
      await splitSection(page).getByRole('button', { name: 'Exact amounts' }).click();
      await expectNoHorizontalScroll(page);
      // The save button is reachable by scrolling the sheet body.
      const save = page.getByRole('button', { name: 'Add expense', exact: true });
      await save.scrollIntoViewIfNeeded();
      await expect(save).toBeVisible();
      // Money inputs aren't clipped: the last share input can be focused and filled.
      const devInput = moneyRow(splitSection(page), 'Dev');
      await devInput.scrollIntoViewIfNeeded();
      await fillMoney(devInput, 1234);
      await expect(devInput).toHaveValue('$12.34');
    });

    test('a 22-expense list scrolls with the bottom Add-expense button always reachable', async ({ page }) => {
      await seedBigTrip(page, ['Ana', 'Ben', 'Cleo', 'Dev']);
      await openTrip(page, 'Big Trip');
      await expect(page.locator('.expense-card')).toHaveCount(22);
      await expectNoHorizontalScroll(page);
      // Scroll to the last expense — the fixed FAB must still be visible and clickable.
      await page.locator('.expense-card').last().scrollIntoViewIfNeeded();
      const fab = page.getByRole('button', { name: '+ Add expense' });
      await expect(fab).toBeVisible();
      await fab.click();
      await expect(page.getByRole('dialog')).toBeVisible();
    });

    test('balances and settle-up views render correctly', async ({ page }) => {
      await seedBigTrip(page, ['Ana', 'Ben', 'Cleo', 'Dev'], 5);
      await openTrip(page, 'Big Trip');
      await page.getByRole('tab', { name: 'Balances' }).click();
      await expect(page.locator('.balance-row')).toHaveCount(4);
      await expectNoHorizontalScroll(page);
      await page.getByRole('tab', { name: 'Settle up' }).click();
      await expectNoHorizontalScroll(page);
      await expect(page).toHaveScreenshot(`settle-up-${vp.name}.png`, {
        animations: 'disabled',
      });
    });
  });
}

// --- cross-cutting responsive cases (single representative viewports) -----

test.describe('mobile edge cases', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('long trip names and long expense titles truncate or wrap without breaking layout', async ({ page }) => {
    const longName = 'The Extremely Long And Absurdly Detailed Grand European Summer Adventure Tour 2026';
    await page.goto('/');
    await createTrip(page, longName, ['Ana', 'Ben']);
    await expectNoHorizontalScroll(page);
    await openTrip(page, longName);
    await expectNoHorizontalScroll(page);
    await page.getByRole('button', { name: '+ Add expense' }).click();
    await page
      .getByPlaceholder('e.g. Dinner at the lodge')
      .fill('An unreasonably verbose expense title describing every single item purchased at the market');
    await fillMoney(page.getByLabel('Amount (USD) *'), 5000);
    await page.getByRole('button', { name: 'Add expense', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expectNoHorizontalScroll(page);
  });

  test('a 12-participant trip renders chips and balances without overflow', async ({ page }) => {
    await page.goto('/');
    await createTrip(page, 'Everyone Came', TWELVE);
    await expectNoHorizontalScroll(page);
    await openTrip(page, 'Everyone Came');
    await expectNoHorizontalScroll(page);
    await page.getByRole('tab', { name: 'Balances' }).click();
    await expect(page.locator('.balance-row')).toHaveCount(12);
    await expectNoHorizontalScroll(page);
    // The expense form fits all 12 as payer chips and split rows.
    await page.getByRole('tab', { name: 'Expenses' }).click();
    await page.getByRole('button', { name: '+ Add expense' }).click();
    await page.getByLabel('Multiple payers').check();
    await expect(page.locator('.section-card').filter({ hasText: 'Who paid?' }).locator('.amount-row')).toHaveCount(12);
    await expectNoHorizontalScroll(page);
  });

  test('full-screen receipt viewer fits the small screen', async ({ page }) => {
    await page.goto('/');
    await createTrip(page, 'Viewer Trip', ['Ana', 'Ben']);
    await openTrip(page, 'Viewer Trip');
    await page.getByRole('button', { name: '+ Add expense' }).click();
    await page.getByPlaceholder('e.g. Dinner at the lodge').fill('Pic');
    await fillMoney(page.getByLabel('Amount (USD) *'), 100);
    await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1600;
      canvas.height = 1200;
      canvas.getContext('2d').fillRect(0, 0, 1600, 1200);
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
      const dt = new DataTransfer();
      dt.items.add(new File([blob], 'r.jpg', { type: 'image/jpeg' }));
      const input = document.querySelector('input[type=file]:not([capture])');
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(page.locator('.receipt-preview img')).toBeVisible();
    await page.getByRole('button', { name: 'Add expense', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await page.locator('.thumb-btn').click();
    const img = page.locator('.receipt-fullscreen img');
    await expect(img).toBeVisible();
    const box = await img.boundingBox();
    expect(box.width).toBeLessThanOrEqual(390);
    expect(box.height).toBeLessThanOrEqual(844);
    await expectNoHorizontalScroll(page);
  });
});

test.describe('on-screen keyboard simulation (reduced viewport height)', () => {
  // When the keyboard is open, the visual viewport shrinks to ~half height.
  test.use({ viewport: { width: 390, height: 420 } });

  test('the focused amount input stays visible inside the scrollable sheet', async ({ page }) => {
    await page.goto('/');
    await createTrip(page, 'Keyboard Trip', ['Ana', 'Ben', 'Cleo', 'Dev']);
    await openTrip(page, 'Keyboard Trip');
    await page.getByRole('button', { name: '+ Add expense' }).click();
    await splitSection(page).getByRole('button', { name: 'Exact amounts' }).click();
    const devInput = moneyRow(splitSection(page), 'Dev');
    await devInput.scrollIntoViewIfNeeded();
    await devInput.focus();
    await devInput.pressSequentially('4200');
    await expect(devInput).toHaveValue('$42.00');
    const box = await devInput.boundingBox();
    expect(box).not.toBeNull();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(420);
  });
});
