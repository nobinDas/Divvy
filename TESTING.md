# Testing

Three layers: pure math/settlement logic (Vitest), data & state behavior (Vitest + fake IndexedDB), and UI flows / responsive design (Playwright).

## Running the suites

```bash
npm run test:unit    # Vitest — math, validation, PDF labels, IndexedDB layer (~200ms)
npm run test:e2e     # Playwright — builds the app, serves it, runs all UI suites headless
npm run test:all     # both, CI-friendly (headless, non-interactive)
```

One-time setup on a fresh machine:

```bash
npm install
npx playwright install chromium
```

### Visual regression snapshots

`tests/e2e/responsive.spec.js` takes per-viewport screenshots (`toHaveScreenshot`). Baselines live in `tests/e2e/responsive.spec.js-snapshots/`. On a brand-new machine the first run **creates** the baselines (those tests report "failed — snapshot missing" once, then pass). To intentionally accept UI changes:

```bash
npx playwright test tests/e2e/responsive.spec.js --update-snapshots
```

## Layout

```
tests/
├── unit/
│   ├── money.test.js         # cents conversion, rounding, equal splits + leftover cents
│   ├── settlement.test.js    # net balances, greedy simplification, property-based invariants
│   ├── expenseLogic.test.js  # form validation + payer/share builders (pure, extracted)
│   ├── pdfLabels.test.js     # PDF table label formatting
│   └── db.test.js            # Dexie schema + cascade deletes on fake-indexeddb
└── e2e/
    ├── helpers.js            # createTrip / addExpense / money-input / IDB inspection helpers
    ├── trip-list.spec.js     # empty state, create/rename/delete, participant rules
    ├── expense-form.spec.js  # validation, payer modes, split modes, photo attach, cancel
    ├── expense-list.spec.js  # card contents, edit, delete, full-screen receipt viewer
    ├── balances-settle.spec.js # balance coloring/values, settlement lists, empty states
    ├── persistence.spec.js   # reload survival, compression, orphan blobs, corrupt records
    ├── pdf-export.spec.js    # PDF content via pdf-parse, minus-sign regression, receipts toggle
    ├── journey.spec.js       # one full trip → expenses → balances → settle → PDF flow
    └── responsive.spec.js    # 6 viewports, tap targets, overflow, keyboard, snapshots
```

## What the property-based invariants guarantee

`settlement.test.js` uses fast-check to generate ~300 random trips per property (2–8 participants, 0–25 expenses with random amounts, payers, and split subsets) and asserts, for **every** generated trip:

1. **Conservation of money**: the sum of all net balances is exactly **0 cents**. Money is never created or destroyed by the split logic, including uneven splits where leftover cents are assigned.
2. **Settlement completeness**: applying the produced transactions to the net balances zeroes **every** participant exactly — no residual debt, not even one cent.
3. **Boundedness/sanity**: the settlement never needs more than `participants − 1` transactions, and every transaction moves a positive integer number of cents.
4. **No churn**: no settlement ever contains both X→Y and Y→X (debts are netted, never paid back and forth).

Because all arithmetic is in integer cents, these hold *exactly* — "settled" is `=== 0`, no floating-point epsilon required. (That's also verified directly: `$100 / 3` produces shares `3334/3333/3333` and settles to exactly zero.)

## Real bugs found and fixed by writing this suite

1. **PDF minus sign rendered as a quote character** (`"$258.33`) — `formatUSD` used Unicode minus U+2212, which jsPDF's built-in WinAnsi-encoded fonts can't represent. Fixed to ASCII `-` in `src/money.js`; regression-locked in `money.test.js` (ASCII-only assertion) and `pdf-export.spec.js` (parses the actual exported PDF).
2. **Money input digits could prepend instead of append** — typing `5` produced `$50.00` instead of `$0.05` when the caret sat at position 0 (focus without click, or tapping the left edge on a phone). The parse was caret-position-dependent. Fixed in `MoneyInput` (`src/components/ui.jsx`): digit/backspace keys are now handled directly (true ATM behavior, caret-independent) and the caret is pinned to the end for paste/IME fallback paths.
3. **A corrupt expense record white-screened the whole trip view** — `usedNames` in `TripView` iterated `e.payers`/`e.shares` unguarded (`payers is not iterable`), so one bad IndexedDB record made the entire trip unopenable. Fixed with null-tolerant guards there, in `computeTotals`, and in the payer/split labels; locked by `persistence.spec.js` (injects a broken record, app must keep rendering).
4. **Tap targets below the 44px minimum** — small Delete pills were 32px and icon buttons 40px tall. Raised to ≥44px (`styles.css`), asserted at every viewport in `responsive.spec.js`.

Minor test-side findings worth knowing: Playwright's `filter({ hasText: 'A' })` is a *case-insensitive substring* match (it matched "p**a**id" in every balance row — helpers now exact-match names), and the PDF export's "include receipts" checkbox intentionally remembers its last state within the session.
