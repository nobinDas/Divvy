# Learned

A running journal of significant learnings for this project — not a full changelog, and
not for routine progress. Add an entry whenever something notable happens:

- A major pivot or direction change — especially "we tried X, it didn't work, so we
  switched to Y".
- A surprising constraint or limitation discovered partway through (a library, API,
  hardware, or data limit that changed the plan).
- A decision that was reversed after already being acted on.

Don't log routine work, small bug fixes, or things that went as expected — only things
worth remembering weeks or months from now, once the context has faded.

## Entry format

Copy this block for each new entry. Newest entries go at the top, just below this section.

## 2026-07-19 — Money input parsing must be caret-independent

**What:** The ATM-style `MoneyInput` originally parsed the field's full text on change
("strip non-digits, treat as cents"). The test suite revealed typing `5` could produce
`$50.00` instead of `$0.05`.

**Why it changed:** The parse depended on where the caret was. Focus-without-click (and
tapping the left edge of the field on a phone) puts the caret at position 0, so new
digits *prepended* to the value. Rewrote it to handle digit/Backspace keydown directly
(`cents * 10 + digit`, `floor(cents / 10)`) with caret pinning as fallback for
paste/IME.

**What we learned:** Any masked input that re-parses its own display string inherits the
caret position as hidden state. Compute the next value from the previous *model* value +
the key pressed, never from the rendered text.

## 2026-07-19 — jsPDF built-in fonts silently corrupt non-WinAnsi characters

**What:** Negative balances in the exported PDF rendered as `"$258.33` (quote character
instead of minus). `formatUSD` used the typographically-nice Unicode minus U+2212.

**Why it changed:** jsPDF's built-in Helvetica uses WinAnsi encoding; any character
outside it is silently substituted with a wrong glyph — no error, no warning. Switched
`formatUSD` to ASCII `-` and added a regression test asserting all money strings are
ASCII-only, plus an e2e test that parses the actual exported PDF.

**What we learned:** Text sent to jsPDF standard fonts must stay inside WinAnsi
(effectively printable ASCII plus Latin-1). This also applies to em dashes, curly
quotes, and `·` separators — prefer plain ASCII in any string that reaches the PDF, or
embed a Unicode font.

<!-- New entries go above this line. No entries yet. -->
