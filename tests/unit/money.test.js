import { describe, it, expect } from 'vitest';
import {
  dollarsToCents,
  centsToDollars,
  formatUSD,
  splitEqualCents,
} from '../../src/money.js';

describe('dollarsToCents', () => {
  it('converts whole dollars and cents exactly', () => {
    expect(dollarsToCents('400')).toBe(40000);
    expect(dollarsToCents('4.30')).toBe(430);
    expect(dollarsToCents(0.01)).toBe(1);
  });

  it('is immune to classic binary-float artifacts (0.1 + 0.2)', () => {
    expect(dollarsToCents(0.1 + 0.2)).toBe(30);
  });

  it('rounds amounts typed with more than 2 decimal places to the nearest cent', () => {
    expect(dollarsToCents('12.344')).toBe(1234);
    expect(dollarsToCents('12.346')).toBe(1235);
    // 12.345 * 100 === 1234.5000000000002 in IEEE 754, so it rounds up — the
    // point is the result is a consistent integer, never a fractional cent.
    expect(dollarsToCents('12.345')).toBe(1235);
    expect(Number.isInteger(dollarsToCents('12.345'))).toBe(true);
  });

  it('treats empty/garbage input as zero cents', () => {
    expect(dollarsToCents('')).toBe(0);
    expect(dollarsToCents(null)).toBe(0);
    expect(dollarsToCents('abc')).toBe(0);
  });

  it('preserves negative sign so validation can reject negatives', () => {
    expect(dollarsToCents('-5')).toBe(-500);
  });

  it('handles very large amounts ($9,999,999.99) without precision loss', () => {
    expect(dollarsToCents('9999999.99')).toBe(999999999);
    expect(centsToDollars(999999999)).toBe('9999999.99');
  });
});

describe('formatUSD', () => {
  it('formats positive and zero amounts', () => {
    expect(formatUSD(430)).toBe('$4.30');
    expect(formatUSD(0)).toBe('$0.00');
  });

  it('formats negatives with a leading minus', () => {
    expect(formatUSD(-25833)).toBe('-$258.33');
  });

  it('REGRESSION: uses only WinAnsi-encodable ASCII characters so jsPDF never renders the minus as a quote character', () => {
    // U+2212 (−) is outside WinAnsi and rendered as garbage by jsPDF's
    // built-in fonts, producing e.g. "$258.33 in the exported PDF.
    for (const cents of [-25833, -1, -999999999, 0, 12345]) {
      expect(formatUSD(cents)).toMatch(/^[\x20-\x7E]+$/);
      expect(formatUSD(cents)).not.toContain('−');
    }
  });
});

describe('splitEqualCents', () => {
  it('splits an evenly-divisible amount into equal shares ($400 / 4)', () => {
    expect(splitEqualCents(40000, 4)).toEqual([10000, 10000, 10000, 10000]);
  });

  it('assigns leftover cents deterministically to the first participants ($100 / 3)', () => {
    const shares = splitEqualCents(10000, 3);
    expect(shares).toEqual([3334, 3333, 3333]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(10000);
  });

  it('always sums exactly to the total for awkward divisions', () => {
    for (const [total, n] of [
      [10000, 3],
      [1, 4],
      [999999999, 7],
      [100, 12],
      [43000, 3],
    ]) {
      const shares = splitEqualCents(total, n);
      expect(shares).toHaveLength(n);
      expect(shares.reduce((a, b) => a + b, 0)).toBe(total);
      // No two shares differ by more than one cent.
      expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(1);
    }
  });

  it('gives the full amount to a single participant', () => {
    expect(splitEqualCents(12345, 1)).toEqual([12345]);
  });

  it('returns an empty list for zero participants instead of dividing by zero', () => {
    expect(splitEqualCents(1000, 0)).toEqual([]);
  });

  it('handles very large totals without overflow ($9,999,999.99 / 7)', () => {
    const shares = splitEqualCents(999999999, 7);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(999999999);
    expect(shares.every(Number.isInteger)).toBe(true);
  });
});
