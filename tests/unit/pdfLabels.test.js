import { describe, it, expect } from 'vitest';
import { payersLabel, splitLabel } from '../../src/pdfLabels.js';

describe('payersLabel (PDF expense table "Paid by" column)', () => {
  it('shows just the name for a single payer', () => {
    expect(payersLabel({ payers: [{ name: 'Ana', amountCents: 5000 }] })).toBe(
      'Ana'
    );
  });

  it('shows each payer with their contribution for multiple payers', () => {
    expect(
      payersLabel({
        payers: [
          { name: 'Ana', amountCents: 30000 },
          { name: 'Ben', amountCents: 20000 },
        ],
      })
    ).toBe('Ana ($300.00), Ben ($200.00)');
  });

  it('falls back to a dash for a corrupt record with no payers', () => {
    expect(payersLabel({})).toBe('—');
    expect(payersLabel({ payers: [] })).toBe('—');
  });
});

describe('splitLabel (PDF expense table "Split" column)', () => {
  const shares4 = ['Ana', 'Ben', 'Cleo', 'Dev'].map((name) => ({
    name,
    amountCents: 5000,
  }));

  it('labels an everyone-equal split', () => {
    expect(splitLabel({ splitMode: 'all', shares: shares4 }, 4)).toBe(
      'Equally, everyone'
    );
  });

  it('labels a subset split with the included names', () => {
    expect(
      splitLabel({ splitMode: 'subset', shares: shares4.slice(0, 2) }, 4)
    ).toBe('Equally: Ana, Ben');
  });

  it('labels custom amounts with each person’s exact share', () => {
    expect(
      splitLabel(
        {
          splitMode: 'amounts',
          shares: [
            { name: 'Ana', amountCents: 5000 },
            { name: 'Ben', amountCents: 7000 },
          ],
        },
        4
      )
    ).toBe('Ana $50.00, Ben $70.00');
  });
});
