// Pure expense-form logic, extracted from the ExpenseForm component so it can
// be unit-tested. All amounts are integer cents.

import { formatUSD, splitEqualCents } from './money.js';

export function payerSumCents(participants, payerAmounts) {
  return participants.reduce((sum, p) => sum + (payerAmounts[p] || 0), 0);
}

export function shareSumCents(splitSelected, shareAmounts) {
  return [...splitSelected].reduce((sum, p) => sum + (shareAmounts[p] || 0), 0);
}

// Returns an object of field -> error message; empty object means valid.
export function validateExpense({
  title,
  amountCents,
  multiPayer,
  participants,
  payerAmounts,
  splitMode,
  splitSelected,
  shareAmounts,
}) {
  const errs = {};
  if (!title.trim()) errs.title = 'Title is required.';
  if (amountCents <= 0) errs.amount = 'Enter an amount greater than zero.';

  if (multiPayer) {
    const active = participants.filter((p) => (payerAmounts[p] || 0) > 0);
    const sum = payerSumCents(participants, payerAmounts);
    if (active.length === 0) {
      errs.payers = 'Enter how much each payer contributed.';
    } else if (sum !== amountCents) {
      errs.payers = `Payer amounts must add up to ${formatUSD(amountCents)} (currently ${formatUSD(sum)}).`;
    }
  }

  if (splitMode !== 'all' && splitSelected.size === 0) {
    errs.split = 'Select at least one person.';
  }
  if (splitMode === 'amounts' && splitSelected.size > 0) {
    const sum = shareSumCents(splitSelected, shareAmounts);
    if (sum !== amountCents) {
      errs.split = `Shares must add up to ${formatUSD(amountCents)} (currently ${formatUSD(sum)}).`;
    }
  }
  return errs;
}

export function buildPayers({
  multiPayer,
  participants,
  payerAmounts,
  singlePayer,
  amountCents,
}) {
  return multiPayer
    ? participants
        .filter((p) => (payerAmounts[p] || 0) > 0)
        .map((p) => ({ name: p, amountCents: payerAmounts[p] }))
    : [{ name: singlePayer, amountCents }];
}

export function buildShares({
  splitMode,
  participants,
  splitSelected,
  shareAmounts,
  amountCents,
}) {
  if (splitMode === 'amounts') {
    return [...splitSelected]
      .filter((p) => (shareAmounts[p] || 0) > 0)
      .map((p) => ({ name: p, amountCents: shareAmounts[p] }));
  }
  // Preserve trip order so leftover cents land deterministically on the
  // first participants.
  const names =
    splitMode === 'all'
      ? participants
      : participants.filter((p) => splitSelected.has(p));
  const split = splitEqualCents(amountCents, names.length);
  return names.map((name, i) => ({ name, amountCents: split[i] }));
}
