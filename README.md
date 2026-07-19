# Divvy

A local-first trip expense splitting app (a personal Splitwise-style prototype). NotebookLM-inspired UI — rounded cards, pill buttons, pastel participant chips — with Divvy branding: an animated launch splash that builds the split-network logo and hands off to the header wordmark. Bright light theme by default with a one-tap dark mode toggle (persisted locally).

**Installable as an app (PWA)**: serve it over https, open it on your phone, and use *Share → Add to Home Screen* (iOS) or the install prompt (Android). It launches full-screen with its own icon and works fully offline — no App Store needed. All data lives in the browser's IndexedDB on the device. No backend, no login, no LLM: everything runs and stores locally in your browser.

## Run it

```bash
npm install
npm run dev
```

Open the printed URL (default `http://localhost:5173`). It's mobile-first — try it in a phone browser or your devtools device emulator. To test on your phone over Wi-Fi: `npm run dev -- --host` and open the network URL.

## Features

- **Trips** with any number of participants (add/remove dynamically; participants used by expenses can't be removed).
- **Expenses** with title, description, amount (USD), date, single or **multiple payers**, and three split modes: everyone equally, a subset equally, or exact per-person amounts. Inline validation ensures payer contributions and custom shares sum exactly to the total.
- **Receipt photos** via camera or gallery, compressed client-side (resized to ≤1280px JPEG) and stored in **IndexedDB** (Dexie) — never localStorage. Thumbnails in the list, tap for full screen.
- **Balances** per person (green = owed, red = owes) recalculated automatically on every edit/delete.
- **Settle Up** — a minimal "who pays whom" list.
- **PDF export** fully client-side (jsPDF): trip info, expense table, per-person totals, settlement plan, optional receipt photos. Uses the native share sheet (`navigator.share`) when available, with a download fallback.

## How the settlement algorithm works

All money is handled as **integer cents** — floats never touch the math, so "settled" means exactly zero, no epsilon needed.

1. **Net balance per person** = total they paid − total of their shares across all expenses.
   Positive → they are owed money; negative → they owe money.
2. **Equal splits that don't divide evenly** (e.g. $10.00 / 3) hand the leftover cents deterministically to the first participants, so shares always sum exactly to the total.
3. **Greedy debt simplification** (`src/settlement.js`): repeatedly match the **largest debtor** with the **largest creditor**, transfer `min(debt, credit)`, and drop whoever reaches zero. Repeat until everyone is settled. This nets debts instead of chaining them.

### Worked example

4 friends. A pays $400 (split equally), B pays $200 (split equally).

| Person | Paid | Share | Net  |
| ------ | ---- | ----- | ---- |
| A      | 400  | 150   | +250 |
| B      | 200  | 150   | +50  |
| C      | 0    | 150   | −150 |
| D      | 0    | 150   | −150 |

Greedy matching: C pays A $150 → D pays A $100 → D pays B $50. Three payments, fully netted — B never pays A only to get $50 back.

## Storage layout

IndexedDB database `trip-splitter` (via Dexie):

- `trips` — `{ id, name, participants[], createdAt }`
- `expenses` — `{ id, tripId, title, description, amountCents, date, payers[], splitMode, shares[] }`
- `receipts` — `{ id, expenseId, full (Blob), thumb (Blob) }`

All data stays on your device. Clearing site data deletes everything.
