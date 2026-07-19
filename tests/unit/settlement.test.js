import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { computeTotals, simplifyDebts } from '../../src/settlement.js';
import { splitEqualCents } from '../../src/money.js';

// --- helpers -------------------------------------------------------------

function equalSplitExpense(payerName, amountCents, group) {
  const split = splitEqualCents(amountCents, group.length);
  return {
    amountCents,
    payers: [{ name: payerName, amountCents }],
    shares: group.map((name, i) => ({ name, amountCents: split[i] })),
  };
}

function netOf(totals, name) {
  return totals.find((t) => t.name === name).net;
}

function applyTransfers(totals, transfers) {
  const net = new Map(totals.map((t) => [t.name, t.net]));
  for (const t of transfers) {
    net.set(t.from, net.get(t.from) + t.cents);
    net.set(t.to, net.get(t.to) - t.cents);
  }
  return [...net.values()];
}

// --- net balance computation --------------------------------------------

describe('computeTotals — net balances', () => {
  const friends = ['A', 'B', 'C', 'D'];

  it('handles the worked example: A pays $400, B pays $200, both split equally → A +250, B +50, C −150, D −150', () => {
    const totals = computeTotals(friends, [
      equalSplitExpense('A', 40000, friends),
      equalSplitExpense('B', 20000, friends),
    ]);
    expect(netOf(totals, 'A')).toBe(25000);
    expect(netOf(totals, 'B')).toBe(5000);
    expect(netOf(totals, 'C')).toBe(-15000);
    expect(netOf(totals, 'D')).toBe(-15000);
  });

  it('handles the real trip data (car/lunch/dinner with multi-payers and custom shares) → a +411.66, b +11.67, c −258.33, d −165.00', () => {
    const people = ['a', 'b', 'c', 'd'];
    const car = equalSplitExpense('a', 43000, ['a', 'b', 'c']);
    const lunch = {
      amountCents: 50000,
      payers: [
        { name: 'a', amountCents: 30000 },
        { name: 'b', amountCents: 20000 },
      ],
      shares: people.map((name, i) => ({
        name,
        amountCents: splitEqualCents(50000, 4)[i],
      })),
    };
    const dinner = {
      amountCents: 20000,
      payers: [
        { name: 'b', amountCents: 15000 },
        { name: 'c', amountCents: 5000 },
      ],
      splitMode: 'amounts',
      shares: [
        { name: 'a', amountCents: 5000 },
        { name: 'b', amountCents: 7000 },
        { name: 'c', amountCents: 4000 },
        { name: 'd', amountCents: 4000 },
      ],
    };
    const totals = computeTotals(people, [car, lunch, dinner]);
    expect(netOf(totals, 'a')).toBe(41166);
    expect(netOf(totals, 'b')).toBe(1167);
    expect(netOf(totals, 'c')).toBe(-25833);
    expect(netOf(totals, 'd')).toBe(-16500);
    expect(totals.reduce((s, t) => s + t.net, 0)).toBe(0);
  });

  it('gives the excluded person a $0 share in a custom-subset split ($430 among 3 of 4)', () => {
    const totals = computeTotals(friends, [
      equalSplitExpense('A', 43000, ['A', 'B', 'C']),
    ]);
    expect(totals.find((t) => t.name === 'D').share).toBe(0);
    expect(netOf(totals, 'D')).toBe(0);
  });

  it('handles a payer who is not part of the split group (paid full, owes $0)', () => {
    const totals = computeTotals(friends, [
      equalSplitExpense('D', 30000, ['A', 'B', 'C']),
    ]);
    expect(totals.find((t) => t.name === 'D').paid).toBe(30000);
    expect(totals.find((t) => t.name === 'D').share).toBe(0);
    expect(netOf(totals, 'D')).toBe(30000);
  });

  it('handles a payer who is the only person in the split (owes themself, net zero)', () => {
    const totals = computeTotals(friends, [
      equalSplitExpense('A', 5000, ['A']),
    ]);
    expect(netOf(totals, 'A')).toBe(0);
    expect(simplifyDebts(totals)).toEqual([]);
  });

  it('recalculates correctly when an expense is deleted', () => {
    const e1 = equalSplitExpense('A', 40000, friends);
    const e2 = equalSplitExpense('B', 20000, friends);
    const after = computeTotals(friends, [e1]); // e2 deleted
    expect(netOf(after, 'A')).toBe(30000);
    expect(netOf(after, 'B')).toBe(-10000);
  });

  it('recalculates correctly when an expense is edited (amount, payers, and split mode changed)', () => {
    const original = equalSplitExpense('A', 40000, friends);
    const edited = {
      amountCents: 10000,
      payers: [
        { name: 'C', amountCents: 6000 },
        { name: 'D', amountCents: 4000 },
      ],
      splitMode: 'amounts',
      shares: [
        { name: 'A', amountCents: 9000 },
        { name: 'B', amountCents: 1000 },
      ],
    };
    const before = computeTotals(friends, [original]);
    const after = computeTotals(friends, [edited]);
    expect(netOf(before, 'A')).toBe(30000);
    expect(netOf(after, 'A')).toBe(-9000);
    expect(netOf(after, 'B')).toBe(-1000);
    expect(netOf(after, 'C')).toBe(6000);
    expect(netOf(after, 'D')).toBe(4000);
  });

  it('tolerates corrupt records (missing payers/shares/amounts) without crashing', () => {
    const totals = computeTotals(friends, [
      {},
      { payers: null, shares: undefined },
      { payers: [{ name: 'A' }], shares: [{ name: 'B' }] },
      { payers: [null], shares: [null] },
      equalSplitExpense('A', 1000, friends),
    ]);
    expect(totals.reduce((s, t) => s + t.net, 0)).toBe(0);
    expect(netOf(totals, 'A')).toBe(750);
  });

  it('a trip with a single participant always nets to zero with no settlement', () => {
    const totals = computeTotals(['Solo'], [equalSplitExpense('Solo', 9900, ['Solo'])]);
    expect(netOf(totals, 'Solo')).toBe(0);
    expect(simplifyDebts(totals)).toEqual([]);
  });
});

// --- settlement ----------------------------------------------------------

describe('simplifyDebts — greedy debt simplification', () => {
  const friends = ['A', 'B', 'C', 'D'];

  it('settles the worked example in exactly 3 transactions with no circular pay-back', () => {
    const totals = computeTotals(friends, [
      equalSplitExpense('A', 40000, friends),
      equalSplitExpense('B', 20000, friends),
    ]);
    const transfers = simplifyDebts(totals);
    expect(transfers).toHaveLength(3);
    expect(applyTransfers(totals, transfers).every((n) => n === 0)).toBe(true);
    // Greedy order: C (150) → A (250), then D (150) → A (100), D → B (50)
    expect(transfers).toEqual([
      { from: 'C', to: 'A', cents: 15000 },
      { from: 'D', to: 'A', cents: 10000 },
      { from: 'D', to: 'B', cents: 5000 },
    ]);
  });

  it('never produces a pair where X pays Y and Y also pays X (debts are netted)', () => {
    const totals = computeTotals(friends, [
      equalSplitExpense('A', 40000, friends),
      equalSplitExpense('B', 20000, friends),
    ]);
    const transfers = simplifyDebts(totals);
    const seen = new Set(transfers.map((t) => `${t.from}->${t.to}`));
    for (const t of transfers) {
      expect(seen.has(`${t.to}->${t.from}`)).toBe(false);
    }
  });

  it('produces exactly 1 transaction for a single debtor and single creditor', () => {
    const totals = computeTotals(['X', 'Y'], [equalSplitExpense('X', 10000, ['X', 'Y'])]);
    const transfers = simplifyDebts(totals);
    expect(transfers).toEqual([{ from: 'Y', to: 'X', cents: 5000 }]);
  });

  it('produces 0 transactions when everyone is already even', () => {
    const totals = computeTotals(friends, []);
    expect(simplifyDebts(totals)).toEqual([]);
    // Everyone pays their own way:
    const even = computeTotals(
      friends,
      friends.map((f) => equalSplitExpense(f, 2500, [f]))
    );
    expect(simplifyDebts(even)).toEqual([]);
  });

  it('leaves no residual balance — integer cents make "settled" exact, not within-epsilon', () => {
    // The classic float trap: $100 / 3. In cents the shares are 3334/3333/3333
    // and settlement terminates at exactly zero.
    const group = ['A', 'B', 'C'];
    const totals = computeTotals(group, [equalSplitExpense('A', 10000, group)]);
    const transfers = simplifyDebts(totals);
    const residual = applyTransfers(totals, transfers);
    expect(residual.every((n) => n === 0)).toBe(true);
    expect(residual.every((n) => Math.abs(n) < 1)).toBe(true); // < 1 cent
  });

  it('settles a 1-cent imbalance with a single 1-cent transaction', () => {
    const transfers = simplifyDebts([
      { name: 'A', net: 1 },
      { name: 'B', net: -1 },
    ]);
    expect(transfers).toEqual([{ from: 'B', to: 'A', cents: 1 }]);
  });

  it('handles a 2-participant trip and a 12-participant trip correctly and fast', () => {
    const many = Array.from({ length: 12 }, (_, i) => `P${i}`);
    const expenses = many.map((p, i) =>
      equalSplitExpense(p, (i + 1) * 1234, many)
    );
    const start = performance.now();
    const totals = computeTotals(many, expenses);
    const transfers = simplifyDebts(totals);
    const elapsed = performance.now() - start;
    expect(applyTransfers(totals, transfers).every((n) => n === 0)).toBe(true);
    expect(transfers.length).toBeLessThanOrEqual(many.length - 1);
    expect(elapsed).toBeLessThan(200);
  });

  it('handles very large amounts without overflow or precision loss', () => {
    const totals = computeTotals(
      ['Rich', 'Poor'],
      [equalSplitExpense('Rich', 999999999, ['Rich', 'Poor'])]
    );
    const transfers = simplifyDebts(totals);
    expect(transfers).toEqual([{ from: 'Poor', to: 'Rich', cents: 499999999 }]);
  });
});

// --- property-based invariants -------------------------------------------

describe('property-based invariants (fast-check)', () => {
  const namePool = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

  // Arbitrary for one valid expense over `names`: a single payer pays the full
  // amount, split equally among a non-empty subset.
  const expenseArb = (names) =>
    fc
      .record({
        amountCents: fc.integer({ min: 1, max: 1_000_000 }),
        payerIdx: fc.integer({ min: 0, max: names.length - 1 }),
        mask: fc.array(fc.boolean(), {
          minLength: names.length,
          maxLength: names.length,
        }),
      })
      .map(({ amountCents, payerIdx, mask }) => {
        const group = names.filter((_, i) => mask[i]);
        const finalGroup = group.length > 0 ? group : [names[0]];
        const split = splitEqualCents(amountCents, finalGroup.length);
        return {
          amountCents,
          payers: [{ name: names[payerIdx], amountCents }],
          shares: finalGroup.map((name, i) => ({ name, amountCents: split[i] })),
        };
      });

  const tripArb = fc
    .integer({ min: 2, max: 8 })
    .chain((n) =>
      fc.record({
        names: fc.constant(namePool.slice(0, n)),
        expenses: fc.array(expenseArb(namePool.slice(0, n)), {
          minLength: 0,
          maxLength: 25,
        }),
      })
    );

  it('for ANY set of valid expenses, the net balances sum to exactly 0 cents', () => {
    fc.assert(
      fc.property(tripArb, ({ names, expenses }) => {
        const totals = computeTotals(names, expenses);
        return totals.reduce((s, t) => s + t.net, 0) === 0;
      }),
      { numRuns: 300 }
    );
  });

  it('applying the settlement transactions always zeroes every balance exactly', () => {
    fc.assert(
      fc.property(tripArb, ({ names, expenses }) => {
        const totals = computeTotals(names, expenses);
        const transfers = simplifyDebts(totals);
        return applyTransfers(totals, transfers).every((n) => n === 0);
      }),
      { numRuns: 300 }
    );
  });

  it('settlement never needs more than (participants − 1) transactions and never moves negative or zero amounts', () => {
    fc.assert(
      fc.property(tripArb, ({ names, expenses }) => {
        const totals = computeTotals(names, expenses);
        const transfers = simplifyDebts(totals);
        return (
          transfers.length <= Math.max(0, names.length - 1) &&
          transfers.every((t) => t.cents > 0 && Number.isInteger(t.cents))
        );
      }),
      { numRuns: 300 }
    );
  });

  it('no settlement ever contains both X→Y and Y→X', () => {
    fc.assert(
      fc.property(tripArb, ({ names, expenses }) => {
        const totals = computeTotals(names, expenses);
        const transfers = simplifyDebts(totals);
        const seen = new Set(transfers.map((t) => `${t.from}->${t.to}`));
        return transfers.every((t) => !seen.has(`${t.to}->${t.from}`));
      }),
      { numRuns: 300 }
    );
  });
});
