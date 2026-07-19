// Shared helpers for the Playwright e2e suite.
import { expect } from '@playwright/test';

export async function createTrip(page, name, participants) {
  await page.getByRole('button', { name: '+ New trip' }).click();
  await page.getByPlaceholder('e.g. Lake Tahoe Weekend').fill(name);
  for (let i = 0; i < participants.length; i++) {
    if (i >= 2) await page.getByRole('button', { name: '+ Add person' }).click();
    await page.getByPlaceholder(`Person ${i + 1}`).fill(participants[i]);
  }
  await page.getByRole('button', { name: 'Create trip' }).click();
  await expect(page.locator('.trip-card-name', { hasText: name })).toBeVisible();
}

export async function openTrip(page, name) {
  await page.locator('.trip-card', { hasText: name }).getByRole('button', { name: 'Open →' }).click();
  await expect(page.locator('.top-bar-title')).toHaveText(name);
}

export function payerSection(page) {
  return page.locator('.section-card').filter({ hasText: 'Who paid?' });
}

export function splitSection(page) {
  return page.locator('.section-card').filter({ hasText: 'Split among' });
}

export function moneyRow(section, name) {
  return section
    .locator('.amount-row')
    .filter({ hasText: name })
    .locator('input[type="text"]');
}

// Fill a MoneyInput by typing raw cent digits (ATM-style input): "43000" → $430.00
export async function fillMoney(input, centsDigits) {
  await input.fill(String(centsDigits));
}

/**
 * Add an expense through the UI.
 * opts: {
 *   title, cents, date?, payer?,                       — single payer name
 *   multiPayers?: { name: cents, ... },                — switches on multi-payer
 *   split?: 'all' | { subset: [names] } | { amounts: { name: cents } },
 * }
 */
export async function addExpense(page, opts) {
  await page.getByRole('button', { name: '+ Add expense' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByPlaceholder('e.g. Dinner at the lodge').fill(opts.title);
  await fillMoney(page.getByLabel('Amount (USD) *'), opts.cents);
  if (opts.date) await page.getByLabel('Date').fill(opts.date);

  if (opts.multiPayers) {
    await page.getByLabel('Multiple payers').check();
    for (const [name, cents] of Object.entries(opts.multiPayers)) {
      await fillMoney(moneyRow(payerSection(page), name), cents);
    }
  } else if (opts.payer) {
    await payerSection(page).getByRole('button', { name: opts.payer, exact: true }).click();
  }

  const split = opts.split ?? 'all';
  if (split !== 'all' && split.subset) {
    await splitSection(page).getByRole('button', { name: 'Some people' }).click();
    // "Some people" starts with everyone selected — deselect the rest.
    // split.of must list ALL trip participants.
    for (const name of split.of.filter((n) => !split.subset.includes(n))) {
      await splitSection(page).getByRole('button', { name, exact: true }).click();
    }
  } else if (split !== 'all' && split.amounts) {
    await splitSection(page).getByRole('button', { name: 'Exact amounts' }).click();
    for (const [name, cents] of Object.entries(split.amounts)) {
      await fillMoney(moneyRow(splitSection(page), name), cents);
    }
  }

  await page.getByRole('button', { name: 'Add expense', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
}

// The three-expense "real trip" fixture used across specs.
// car $430 paid by a, split a/b/c; lunch $500 paid a 300 + b 200 split all;
// dinner $200 paid b 150 + c 50, custom shares a 50 / b 70 / c 40 / d 40.
export async function addRealTripExpenses(page) {
  await addExpense(page, {
    title: 'Car rental',
    cents: 43000,
    date: '2026-07-01',
    payer: 'a',
    split: { subset: ['a', 'b', 'c'], of: ['a', 'b', 'c', 'd'] },
  });
  await addExpense(page, {
    title: 'Lunch',
    cents: 50000,
    date: '2026-07-02',
    multiPayers: { a: 30000, b: 20000 },
  });
  await addExpense(page, {
    title: 'Dinner',
    cents: 20000,
    date: '2026-07-03',
    multiPayers: { b: 15000, c: 5000 },
    split: { amounts: { a: 5000, b: 7000, c: 4000, d: 4000 } },
  });
}

export async function expectBalance(page, name, text, sign) {
  // Exact-match the name: hasText with a string is a case-insensitive
  // substring match ('A' would match "paid"/"share" in every row).
  const row = page.locator('.balance-row').filter({
    has: page.locator('.balance-name', { hasText: new RegExp(`^${name}$`) }),
  });
  await expect(row.locator('.balance-amount')).toHaveText(text);
  if (sign) await expect(row.locator('.balance-amount')).toHaveClass(new RegExp(sign));
}

// Attach a generated JPEG to the expense form's gallery input from inside the
// page (canvas → File → input.files), returning the original byte size.
export async function attachGeneratedPhoto(page, { width = 800, height = 600, noise = false } = {}) {
  return page.evaluate(
    async ({ width, height, noise }) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (noise) {
        const img = ctx.createImageData(width, height);
        for (let i = 0; i < img.data.length; i++) {
          img.data[i] = (Math.random() * 256) | 0;
        }
        ctx.putImageData(img, 0, 0);
      } else {
        ctx.fillStyle = '#3366cc';
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = '#ffffff';
        ctx.font = '48px sans-serif';
        ctx.fillText('RECEIPT', 40, 80);
      }
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.98));
      const dt = new DataTransfer();
      dt.items.add(new File([blob], 'receipt.jpg', { type: 'image/jpeg' }));
      const input = document.querySelector('input[type=file]:not([capture])');
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return blob.size;
    },
    { width, height, noise }
  );
}

// Read all receipt blob sizes straight out of IndexedDB.
export async function storedReceiptSizes(page) {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('trip-splitter');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const dbx = req.result;
          const all = dbx.transaction('receipts').objectStore('receipts').getAll();
          all.onsuccess = () =>
            resolve(all.result.map((r) => ({ full: r.full.size, thumb: r.thumb.size })));
          all.onerror = () => reject(all.error);
        };
      })
  );
}
