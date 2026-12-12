# 11 · Numbers and NLU

> Phase 4 deliverable. Speech → one validated ledger entry, with the LLM kept on a leash:
> it may suggest, but the deterministic parser owns every number and the customer list owns
> every name.

## The rule

**The LLM never does arithmetic.** Speech-to-text already loses the difference between
"teen sau chalis" and "340"; models are good at intent and messy phrasing, and unreliable at
amounts. So:

| Layer | Owns | File |
|---|---|---|
| Number parser | the amount, from any script/form | `src/nlu/numbers.js` |
| Intent detector | udhaar / payment / balance / correct / undo | `src/nlu/parse.js` |
| Customer resolver | which customer, or "ask" | `src/nlu/customers.js` |
| LLM draft | a structured guess, strictly validated | `src/nlu/llm.js` + `schema.js` |
| Cross-check | agreement score, confidence, asks | `src/nlu/parse.js` |

The deterministic layer always runs. The LLM is optional (`llm` is injectable); when it is
absent or invalid, the app still works and asks when unsure.

## Pipeline

```
text
 ├─ normalize numerals (Devanagari, Kannada → ASCII)
 ├─ bulk? split on , ; aur / and / ಮತ್ತು → one pass per segment
 ├─ intent   (explicit verbs; conflicting undo+correct ⇒ unknown + ask)
 ├─ date     (aaj/kal/parso/today/yesterday/ಇವತ್ತು/ನಿನ್ನೆ)
 ├─ items    (for … / … के लिए / … ಗೆ, split on and/aur/ಮತ್ತು)
 ├─ amounts  (all candidates with spans, kind digits|words, confidence)
 ├─ customers(names + aliases + phonetics + case suffixes, ambiguity)
 ├─ LLM draft (optional)
 │    └─ extract JSON → strict schema → retry once with errors → else ignore
 ├─ cross-check amount (local vs LLM) and customer (resolve LLM name locally)
 ├─ confidence (weighted, capped by asks)
 └─ action: confirm | ask (+ trilingual question) | entries[] for bulk
```

## Number parser

`parseAmounts(text)` returns every plausible amount in order; `parseAmount(text)` returns
the authoritative one. It handles:

- **Hinglish / Hindi roman**: `teen sau chalis` → 340, `pachaas` → 50, `do hazaar` → 2000,
  `ek hazaar do sau` → 1200, `do lakh` → 200000
- **Devanagari**: `तीन सौ चालीस` → 340, `डेढ़ सौ` → 150, `ढाई हज़ार` → 2500,
  `पाँच हज़ार` → 5000, Devanagari digits `१२००`
- **Kannada script**: `ಮುನ್ನೂರ ನಲವತ್ತು` → 340, `ಎರಡು ಸಾವಿರದ ಐನೂರು` → 2500,
  `ಏಳುನೂರು` → 700, `ನೂರ ಇಪ್ಪತ್ತು` → 120, Kannada digits `೧೨೦೦`
- **Kannada roman**: `munnooru nalavattu`, `eradu savira ainooru`, `nalku sau muvattu` → 430
- **English words**: `three hundred forty`, `two thousand five hundred`
- **digits, separators, currency**: `1200`, `1,200`, `₹340`
- **mixed forms**: `1200 udhaar`, `mukkaal sau`, `nalku sau muvattu`
- **fractions**: `dedh` 1.5, `dhai` 2.5, `sadhe` +0.5, `sava` 1.25, `paune` −0.25,
  `adha` 0.5, `mukkaal` 0.75 (`mukkaal sau` → 75, `mukkaal hazaar` → 750)

Scoring: digits are 0.99, words 0.90. Multiple separate runs lower confidence and trigger
`amount_ambiguous` unless one run is an explicit digit and the rest is clearly not money.
For a correction, the **last** amount wins (`340 nahi 430` → 430); for a bulk phrase each
segment is parsed on its own.

Rejected as numbers: pronouns, verbs (`de do` does not mean 2), item words, and anything
outside the lexicons. `parseAmount` returns `null` rather than a guess.

## Customer resolution

Speech returns `ramesh`, `rammesh`, `रमेश`, `ರಮೇಶ್`, `ರಮೇಶನಿಗೆ`. Matching works on:

1. **normalized exact** — lowercase, punctuation removed, Unicode combining marks removed
   (so `ರಮೇಶ` = `ರಮೇಶ್`), Devanagari postpositions are separate tokens
2. **aliases** — every customer can have Latin, Devanagari and Kannada spellings
3. **phonetic** — consonant skeleton for Latin (`ramesh`/`rammesh` → `rmsh`, `laxmi` →
   `lksm`, `shanti`/`shanta` → `snt`)
4. **Kannada case suffixes** — `-ನಿಗೆ / -ಗೆ / -ಳಿಗೆ / -ನ / -ಯ` are stripped from *text*
   tokens only (never from stored aliases): `ರಮೇಶನಿಗೆ` → `ರಮೇಶ`, `ಮೀನಾಳಿಗೆ` → `ಮೀನಾ`,
   `ಪ್ರಿಯಾಗೆ` → `ಪ್ರಿಯಾ`, `ಶಾಂತಿಯ` → `ಶಾಂತಿ`
5. **edit distance** — only as a *suggestion*. `Rakesh` is distance 1 from `Ramesh`; it is
   shown as a candidate, never auto-linked.

Rules:

- exact/alias or phonetic ⇒ score 1.0 / 0.9 and can auto-match
- two customers within 0.12 of the top and both ≥ 0.85 ⇒ **ambiguous** → ask
  (`Shanti` vs `Shanta`, with names in the question)
- no trusted match ⇒ `isNew: true` with a best-guess display name; the app asks
  "Naya customer add karein?" and never writes a new customer silently

## Strict LLM JSON

Contract in `src/nlu/schema.js` (also embedded in the prompt):

```json
{
  "intent": "add | repay | writeoff | balance | correct | undo | unknown",
  "customer": "string | null",
  "amount": 340,
  "type": "credit | payment | writeoff | correction | undo | null",
  "date": "YYYY-MM-DD | null",
  "items": ["atta", "tel"],
  "confidence": 0.95,
  "note": "optional",
  "targetHint": "optional, for correct/undo",
  "entries": [ "... same shape ... (optional, bulk)" ]
}
```

Validation is strict: required keys, no unknown keys, integer amount in range, intent/type
consistency, ISO date, string items, confidence 0–1. A failure is retried **once** with the
validation errors appended to the prompt; a second failure discards the draft and the local
parse proceeds. Invalid LLM output can never reach the ledger.

`extractJSON` accepts fenced or chatty output, but only the balanced object is validated.

## Cross-checks

- **Amount**: if the LLM's amount disagrees with the deterministic parser, the deterministic
  value wins, `agreement = 'mismatch'`, the amount component is capped at 0.55, and the app
  asks "did you say ₹X or ₹Y?".
- If only the LLM found an amount, it is used (`amountSource: 'llm'`) but **always read back**
  (`amount_unverified`) before it can be written. There is no path where the model's number
  is auto-confirmed.
- **Customer**: the LLM's name string is resolved against the shop's real list before use;
  the local text resolution wins when it is confident.
- **Intent**: an explicit local verb wins; the LLM may only fill an otherwise-unknown intent.

## Correction, undo, bulk

- **Correction** — `nahi, 430`, `340 nahi 430`, `galat hai, 430 hoga`: intent `correct`,
  amount = the new value, `type: correction`. The UI supplies the target id from the audit
  trail (`toLedgerInput(entry, { targetId })`); free text never picks a target.
- **Undo** — `ruko`, `cancel karo`, `hata do`, `mat likho`, `ಅಳಿಸಿ`: intent `undo`.
  "last/pichla/abhi" sets `targetHint: 'last'`; otherwise the app asks which entry.
- **Ambiguous** — `udhaar galat hai, hata do` (correct **and** undo) is deliberately
  `unknown` + ask, because guessing here would change money the wrong way.
- **Bulk** — `Ramesh 340, Suresh 120` or `Ramesh 340 aur Suresh 120`: comma/`aur` segments
  are parsed independently; each entry carries its own confidence and asks. Every entry must
  be confirmed; a single bad entry does not block the others.

## Confidence and asking

Weights:

| Intent | Formula |
|---|---|
| add / repay / writeoff | 0.35 customer + 0.35 amount + 0.20 intent + 0.10 agreement |
| correct | 0.25 customer + 0.35 amount + 0.30 intent + 0.10 agreement |
| undo | 0.60 intent + 0.20 agreement + 0.20 target |
| balance | 0.45 customer + 0.40 intent + 0.15 agreement |

`CONFIDENCE.confirm = 0.75`; any open question caps confidence at 0.74, so an ask can never
look confirmed. Asks carry the exact trilingual question (`hi`, `kn`, `en`):

`customer_missing`, `amount_missing`, `amount_ambiguous`, `amount_unverified`,
`amount_mismatch`, `customer_ambiguous`, `new_customer`, `intent_unknown`,
`correction_target`, `undo_target`.

## Ledger bridge

```js
const parsed = await parseEntry('Ramesh ka teen sau chalis udhaar', { customers });
// { action:'confirm', intent:'add', type:'credit', customer:{id:'c_ramesh',…},
//   amount:340, confidence:0.9, asks:[] }

const input = toLedgerInput(parsed);          // { type:'credit', data:{ customerId, amount, source:'voice' } }
ledger.append(input.type, input.data);
```

`toLedgerInput` refuses unconfirmed entries and corrections/undos without an explicit
target id. Phase 5 wires the mic UI to this; the ledger engine itself is unchanged.

## Results

- `npm run nlu:testset` → **60/60 = 100%** customer + amount accuracy over the text version
  of the Phase 1 test set (20 prompts × hi/kn/en), ≥95% required.
- `npm test` → **92 passing** (62 ledger + 30 NLU), including:
  numbers in every script/form, phonetic + Kannada-case customer matching, ambiguity,
  schema rejection, LLM retry, amount cross-check (mismatch lowers confidence and asks),
  correction/undo/bulk, LLM-only amount never auto-confirmed, end-to-end parse → ledger.

## Honest limitations

- Lexicons cover the Hindi/Hinglish and Kannada forms in the pilot corpus; unseen compound
  numerals fall back to "ask", not to a guess.
- `kal` means both yesterday and tomorrow; we default to yesterday at confidence 0.7. The
  confirmation screen shows the date so the shopkeeper can change it.
- New-customer names are displayed in the script they were spoken in; transliteration is a
  UI concern, not a matching one.
- The LLM provider is injectable but not bundled: the app must set `llm` to its fetch call.
  Without it, the deterministic parser is the whole product and behaves as tested here.
