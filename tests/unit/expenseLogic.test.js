import { describe, it, expect } from 'vitest';
import {
  validateExpense,
  buildPayers,
  buildShares,
} from '../../src/expenseLogic.js';

const participants = ['Ana', 'Ben', 'Cleo', 'Dev'];

function baseInput(overrides = {}) {
  return {
    title: 'Dinner',
    amountCents: 20000,
    multiPayer: false,
    participants,
    payerAmounts: {},
    splitMode: 'all',
    splitSelected: new Set(participants),
    shareAmounts: {},
    ...overrides,
  };
}

describe('validateExpense — required fields', () => {
  it('accepts a normal single-payer, split-everyone expense', () => {
    expect(validateExpense(baseInput())).toEqual({});
  });

  it('rejects a missing title', () => {
    expect(validateExpense(baseInput({ title: '  ' }))).toHaveProperty('title');
  });

  it('rejects a $0.00 expense with a validation message', () => {
    const errs = validateExpense(baseInput({ amountCents: 0 }));
    expect(errs.amount).toBe('Enter an amount greater than zero.');
  });

  it('rejects a negative amount', () => {
    expect(validateExpense(baseInput({ amountCents: -500 }))).toHaveProperty(
      'amount'
    );
  });
});

describe('validateExpense — multiple payers', () => {
  it('accepts payer contributions that sum exactly to the total', () => {
    const errs = validateExpense(
      baseInput({
        multiPayer: true,
        payerAmounts: { Ana: 15000, Ben: 5000 },
      })
    );
    expect(errs).toEqual({});
  });

  it('rejects payer contributions that sum under the total, naming the expected amount', () => {
    const errs = validateExpense(
      baseInput({ multiPayer: true, payerAmounts: { Ana: 15000 } })
    );
    expect(errs.payers).toBe(
      'Payer amounts must add up to $200.00 (currently $150.00).'
    );
  });

  it('rejects payer contributions that sum over the total', () => {
    const errs = validateExpense(
      baseInput({
        multiPayer: true,
        payerAmounts: { Ana: 15000, Ben: 15000 },
      })
    );
    expect(errs.payers).toContain('must add up to $200.00');
  });

  it('rejects payer contributions that are off by a single cent', () => {
    const errs = validateExpense(
      baseInput({
        multiPayer: true,
        payerAmounts: { Ana: 10000, Ben: 9999 },
      })
    );
    expect(errs.payers).toContain('currently $199.99');
  });

  it('rejects multi-payer mode with no payer amounts entered at all', () => {
    const errs = validateExpense(baseInput({ multiPayer: true }));
    expect(errs.payers).toBe('Enter how much each payer contributed.');
  });
});

describe('validateExpense — custom splits', () => {
  it('accepts custom unequal shares that sum exactly to the total', () => {
    const errs = validateExpense(
      baseInput({
        splitMode: 'amounts',
        shareAmounts: { Ana: 5000, Ben: 7000, Cleo: 4000, Dev: 4000 },
      })
    );
    expect(errs).toEqual({});
  });

  it('rejects custom shares that sum under the total', () => {
    const errs = validateExpense(
      baseInput({
        splitMode: 'amounts',
        shareAmounts: { Ana: 5000, Ben: 5000 },
      })
    );
    expect(errs.split).toBe(
      'Shares must add up to $200.00 (currently $100.00).'
    );
  });

  it('rejects custom shares that sum over the total', () => {
    const errs = validateExpense(
      baseInput({
        splitMode: 'amounts',
        shareAmounts: { Ana: 15000, Ben: 15000 },
      })
    );
    expect(errs.split).toContain('must add up to $200.00');
  });

  it('rejects custom shares off by one cent in either direction', () => {
    for (const cleoShare of [4999, 5001]) {
      const errs = validateExpense(
        baseInput({
          splitMode: 'amounts',
          shareAmounts: { Ana: 5000, Ben: 5000, Cleo: cleoShare, Dev: 5000 },
        })
      );
      expect(errs.split).toContain('must add up to $200.00');
    }
  });

  it('rejects a subset split with nobody selected', () => {
    const errs = validateExpense(
      baseInput({ splitMode: 'subset', splitSelected: new Set() })
    );
    expect(errs.split).toBe('Select at least one person.');
  });

  it('only counts selected people toward the custom-amount sum', () => {
    const errs = validateExpense(
      baseInput({
        splitMode: 'amounts',
        splitSelected: new Set(['Ana', 'Ben']),
        // Cleo has an amount entered but is deselected — must be ignored.
        shareAmounts: { Ana: 10000, Ben: 10000, Cleo: 99900 },
      })
    );
    expect(errs).toEqual({});
  });
});

describe('buildPayers', () => {
  it('builds a single payer covering the full amount', () => {
    expect(
      buildPayers({
        multiPayer: false,
        participants,
        payerAmounts: {},
        singlePayer: 'Cleo',
        amountCents: 4200,
      })
    ).toEqual([{ name: 'Cleo', amountCents: 4200 }]);
  });

  it('builds multiple payers, dropping participants who contributed nothing', () => {
    expect(
      buildPayers({
        multiPayer: true,
        participants,
        payerAmounts: { Ana: 30000, Ben: 20000, Cleo: 0 },
        singlePayer: 'Ana',
        amountCents: 50000,
      })
    ).toEqual([
      { name: 'Ana', amountCents: 30000 },
      { name: 'Ben', amountCents: 20000 },
    ]);
  });
});

describe('buildShares', () => {
  it('splits equally among everyone in "all" mode', () => {
    const shares = buildShares({
      splitMode: 'all',
      participants,
      splitSelected: new Set(),
      shareAmounts: {},
      amountCents: 40000,
    });
    expect(shares).toEqual(
      participants.map((name) => ({ name, amountCents: 10000 }))
    );
  });

  it('splits equally among only the selected subset, excluding others entirely', () => {
    const shares = buildShares({
      splitMode: 'subset',
      participants,
      splitSelected: new Set(['Ana', 'Ben', 'Cleo']),
      shareAmounts: {},
      amountCents: 43000,
    });
    expect(shares.map((s) => s.name)).toEqual(['Ana', 'Ben', 'Cleo']);
    expect(shares.map((s) => s.amountCents)).toEqual([14334, 14333, 14333]);
    expect(shares.find((s) => s.name === 'Dev')).toBeUndefined();
  });

  it('preserves trip participant order for deterministic leftover-cent placement, regardless of selection order', () => {
    const shares = buildShares({
      splitMode: 'subset',
      participants,
      splitSelected: new Set(['Dev', 'Ana', 'Cleo']), // insertion order shuffled
      shareAmounts: {},
      amountCents: 10000,
    });
    expect(shares.map((s) => s.name)).toEqual(['Ana', 'Cleo', 'Dev']);
    expect(shares.map((s) => s.amountCents)).toEqual([3334, 3333, 3333]);
  });

  it('uses the exact entered amounts in "amounts" mode', () => {
    const shares = buildShares({
      splitMode: 'amounts',
      participants,
      splitSelected: new Set(['Ana', 'Ben', 'Cleo', 'Dev']),
      shareAmounts: { Ana: 5000, Ben: 7000, Cleo: 4000, Dev: 4000 },
      amountCents: 20000,
    });
    expect(shares.reduce((s, x) => s + x.amountCents, 0)).toBe(20000);
    expect(shares.find((s) => s.name === 'Ben').amountCents).toBe(7000);
  });
});
