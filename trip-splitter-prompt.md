# Prompt for Claude Code

Build a local-first trip expense splitting web app (a personal Splitwise-style prototype). No backend, no login, no LLM — everything runs and stores locally in the browser. It must work well on a phone browser.

## Tech requirements

- Single-page React app (Vite), mobile-first responsive UI.
- All data persists locally: use IndexedDB (via a small wrapper like `idb` or Dexie) because receipt photos (images) must be stored too. Do NOT rely on localStorage for images.
- No server, no API keys, no LLM. The settlement logic is a plain algorithm.
- PDF export must work fully client-side (e.g., jsPDF or browser print-to-PDF with a clean print stylesheet).

## Core flow

1. **Trips**: On launch, show a list of trips. User can create a trip with a trip name and a list of participant names (any number, add/remove dynamically). Trips can be opened, renamed, or deleted.
2. **Inside a trip**: show the expense list, a running total, each person's balance, and a "Settle Up" view.

## Adding an expense

The expense form must have:

- **Title** (required) and **Description** (optional).
- **Amount** (required, currency in USD by default).
- **Date** (defaults to today).
- **Who paid**: default is a single payer selected from participants. But support **multiple payers** — if more than one person paid, let the user enter how much each payer contributed. Validate that payer contributions sum exactly to the total amount.
- **Split among**: default is "All participants, equally." Two override options:
  1. **Custom participants**: pick a subset of participants (e.g., only 3 of the 4 friends joined this activity). Split equally among just those selected.
  2. **Custom amounts**: if the split is not equal, let the user enter each selected person's exact share. Validate that shares sum exactly to the total amount.
- **Receipt photo (optional)**: user can attach a photo via camera or gallery (`<input type="file" accept="image/*" capture="environment">`). Store the image in IndexedDB linked to that expense. Show a thumbnail on the expense; tapping opens it full-screen. Compress/resize large images before storing to keep the database small.

Expenses can be edited and deleted at any time, and balances must recalculate automatically.

## Settlement logic (the important part)

Implement debt simplification with a plain algorithm — no LLM:

1. For each participant, compute **net balance** = (total they paid) − (total of their shares across all expenses).
2. Positive net = they are owed money; negative net = they owe money.
3. Minimize the number of transactions using a greedy algorithm: repeatedly match the largest debtor with the largest creditor, transfer `min(|debt|, credit)`, and continue until all balances are zero (within a cent — handle floating point by working in integer cents).

**Worked example the app must handle correctly**: 4 friends. Friend A pays $400 (split equally = $100/person). Friend B pays $200 (split equally = $50/person). Net: A paid 400, owes 150 → +250. B paid 200, owes 150 → +50. C and D each owe 150 → −150 each. Simplified settlement: C pays A $150, D pays A $100, D pays B $50 (or an equivalent minimal set). Crucially, B should NOT pay A $100 and then A pay B $50 back — the debts must be netted.

Show the settlement as a clear list: "X pays Y $Z."

## PDF export / sharing

At any point (mid-trip or end), the user can export a **trip summary PDF** containing:

- Trip name, date range, participants.
- Full expense table: date, title, amount, who paid, how it was split.
- Each person's totals: paid, share, net balance.
- The final "who pays whom" settlement list.
- Trigger the browser's share sheet (`navigator.share`) if available so it can be sent via WhatsApp/messages, with a download fallback.

Including receipt thumbnails in the PDF is optional — if easy, add a toggle for it.

## UI/UX notes

- Clean, simple, thumb-friendly: big tap targets, bottom action button for "Add expense."
- Balance view: show each person with a colored amount (green = is owed, red = owes).
- Show helpful validation errors inline (e.g., "Payer amounts must add up to $200").
- Handle empty states gracefully (no trips yet, no expenses yet).
- Handle money in integer cents internally to avoid rounding bugs; when an equal split doesn't divide evenly, distribute the leftover cents deterministically (e.g., to the first participants) so shares always sum to the total.

## Deliverable

A runnable project I can start with `npm install && npm run dev`, plus a short README explaining how to run it and how the settlement algorithm works.
