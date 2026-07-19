// All money is stored and computed in integer cents to avoid floating-point
// rounding bugs. Convert to/from dollars only at the UI edges.

export function dollarsToCents(value) {
  if (value === '' || value === null || value === undefined) return 0;
  const n = typeof value === 'number' ? value : parseFloat(value);
  if (Number.isNaN(n)) return 0;
  return Math.round(n * 100);
}

export function centsToDollars(cents) {
  return (cents / 100).toFixed(2);
}

export function formatUSD(cents) {
  // ASCII hyphen-minus only: jsPDF's built-in fonts use WinAnsi encoding and
  // render Unicode minus (U+2212) as a garbage character in exported PDFs.
  const sign = cents < 0 ? '-' : '';
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

// Split a total (in cents) equally among n people. Leftover cents that don't
// divide evenly go deterministically to the first participants, so the shares
// always sum exactly to the total.
export function splitEqualCents(totalCents, n) {
  if (n <= 0) return [];
  const base = Math.floor(totalCents / n);
  let remainder = totalCents - base * n;
  const shares = new Array(n).fill(base);
  for (let i = 0; i < n && remainder > 0; i++) {
    shares[i] += 1;
    remainder -= 1;
  }
  return shares;
}

export function fmtDate(isoDate) {
  if (!isoDate) return '';
  const d = new Date(`${isoDate}T00:00:00`);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function todayISO() {
  const d = new Date();
  const pad = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
