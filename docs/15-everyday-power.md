# 15 — Phase 10: Everyday power features

Goal: make the ledger a daily driver — statements, itemized entries, a paper-ledger
import, a reverse (supplier) khata, and one-click bulk entry with a review gate.

## What this phase adds

### Customer statements (WhatsApp + PDF/print)
`/statement/:customerId` — every money event (credit / payment / writeoff) with a
running balance, oldest first.

- **PDF**: `window.print()` on a print-optimized layout (`@media print` hides the
  app chrome, keeps only the statement table + summary). True vector print, not
  a generated binary — the user saves it from the browser's print dialog.
- **WhatsApp**: `wa.me/<phone>?text=<body>` opens the chat with the statement body
  prefilled. No backend needed — the shopkeeper taps Send in WhatsApp. Falls back
  to `wa.me?text=…` (app picker) when the customer has no registered phone.
- Pure logic in `src/app/lib/statement.js` (`buildStatement`, `statementText`,
  `waLink`, `cleanPhone`) — no DOM, no storage.

### Itemized entries
Voice like `2 kilo chawal, 1 tel, Ramesh ke khate mein` parses into an entry with
`items: ['2 kilo chawal', '1 tel']`. Items are stored on the ledger event
(`data.items`, free-form strings, capped at 20 × 40 chars) and shown in the
confirm sheet as pills. The amount is whatever was said — items document content,
never a re-derived total.

### Bahi import (paper ledger → reviewed entries)
`/bahi` — photograph a paper ledger or paste the text. Proposed entries go through
review **before** anything is saved:

1. **OCR**: a lazy-imported `tesseract.js` worker (WASM + eng language data are
   loaded at runtime; nothing is committed to git). OCR is honest about being a
   best-effort tool — if it fails (offline, no data, low contrast), the paste-text
   fallback is shown instead. Nothing is saved until review.
2. **Parse**: `src/app/lib/bahi.js` — deterministic line parser (name + amount +
   type hint from credit/payment/writeoff words). No LLM, no guesses.
3. **Match**: proposed entries match existing customers by name or alias; unknown
   names are kept and flagged "New customer".
4. **Check + review**: `checkBahiEntries` flags entries with no name or no amount;
   the shopkeeper checks/unchecks each entry (or all), sees the total, and only
   the kept entries are committed (new customers created on commit).

### Reverse khata (suppliers)
`/khata` — what the shopkeeper owes to suppliers, with the same voice flow but a
distinct, saffron-tinted hero accent. Entries are `purchase` (in) / `payment` (out)
and follow the same append-only hash-chained ledger.

- **Voice**: `parseSupplierCommand` — `supplier Stock se 1200 liye` → purchase,
  `supplier Stock ko 500 diye` → payment. Alias-aware supplier lookup; unknown
  supplier names are rejected with an error, never guessed.
- **UI**: `/khata` list (payable to all suppliers) → `/khata/:id` detail (purchases,
  payments, entries, add-entry sheet).

### Bulk entry with review
A voice command that contains several `name amount` segments (comma / aur / i
separated) opens the review list instead of saving — the shopkeeper checks each
entry (or all), sees the total, and commits the kept ones. This is the review gate
from the brief: one action is a single confirm; a batch is a review.

## Data flow

```
voice "name amount" × N → parseEntry(bulk) → review list → commit kept entries
voice "itemized"        → items → confirm sheet → append(data.items)
bahi photo/paste         → OCR → parse → match → check → review list → append
supplier voice           → parseSupplierCommand → appendSupplier(purchase|payment)
```

## Limits (honest)
- OCR quality depends on photo quality and language data availability; the paste
  fallback is always available and the review step is mandatory — nothing is saved
  unreviewed.
- Statements are printed/sent from the browser — no PDF binary is generated
  server-side and no message is sent automatically (WhatsApp needs the human's tap).
- Supplier entries follow the customer ledger's hash-chain pattern but are stored
  in a separate supplier log; they do not appear in the customer balance.
