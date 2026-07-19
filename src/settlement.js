// Settlement logic — plain algorithm, all in integer cents.

// For each participant: paid = sum of their payer contributions,
// share = sum of their shares across expenses, net = paid − share.
// Positive net → they are owed money; negative net → they owe money.
export function computeTotals(participants, expenses) {
  const map = new Map(
    participants.map((name) => [name, { name, paid: 0, share: 0, net: 0 }])
  );
  for (const e of expenses) {
    // Tolerate corrupt/partial records (missing payers/shares/amounts) rather
    // than crashing the whole trip view.
    for (const p of e?.payers ?? []) {
      const row = map.get(p?.name);
      if (row) row.paid += p.amountCents || 0;
    }
    for (const s of e?.shares ?? []) {
      const row = map.get(s?.name);
      if (row) row.share += s.amountCents || 0;
    }
  }
  for (const row of map.values()) row.net = row.paid - row.share;
  return [...map.values()];
}

// Greedy debt simplification: repeatedly match the largest debtor with the
// largest creditor, transfer min(|debt|, credit), repeat until everyone is
// settled. Working in integer cents means "zero" is exact — no epsilon needed.
export function simplifyDebts(totals) {
  const creditors = totals
    .filter((t) => t.net > 0)
    .map((t) => ({ name: t.name, cents: t.net }));
  const debtors = totals
    .filter((t) => t.net < 0)
    .map((t) => ({ name: t.name, cents: -t.net }));

  const transfers = [];
  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort((a, b) => b.cents - a.cents);
    debtors.sort((a, b) => b.cents - a.cents);
    const debtor = debtors[0];
    const creditor = creditors[0];
    const amount = Math.min(debtor.cents, creditor.cents);
    transfers.push({ from: debtor.name, to: creditor.name, cents: amount });
    debtor.cents -= amount;
    creditor.cents -= amount;
    if (debtor.cents === 0) debtors.shift();
    if (creditor.cents === 0) creditors.shift();
  }
  return transfers;
}
