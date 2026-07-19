// Pure label formatting for the PDF export (kept separate from pdf.js so it
// can be unit-tested without pulling in jsPDF).

import { formatUSD } from './money.js';

export function payersLabel(expense) {
  if (!expense.payers?.length) return '—';
  if (expense.payers.length === 1) return expense.payers[0].name;
  return expense.payers
    .map((p) => `${p.name} (${formatUSD(p.amountCents)})`)
    .join(', ');
}

export function splitLabel(expense, participantCount) {
  const names = (expense.shares ?? []).map((s) => s.name);
  if (expense.splitMode === 'amounts') {
    return expense.shares
      .map((s) => `${s.name} ${formatUSD(s.amountCents)}`)
      .join(', ');
  }
  if (names.length === participantCount) return 'Equally, everyone';
  return `Equally: ${names.join(', ')}`;
}
