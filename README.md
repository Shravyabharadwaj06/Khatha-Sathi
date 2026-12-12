# Khata Saathi — Voice Khata for kirana stores

Speak or type a sentence in Hinglish / Hindi / English ("Ramesh ka teen sau chalis udhaar") and it is turned
into a ledger entry, with balances, history and CSV export.

## Run (one command, no keys needed)

```bash
docker compose up --build
```

Open http://localhost:3000. Without Docker: `npm install && npm start`.

## Project docs (start here)

Phase 1 is planned on paper before more UI: **[docs/](docs/README.md)**

| Doc | What it settles |
|---|---|
| [`docs/01-spec.md`](docs/01-spec.md) | Acceptance spec: add, repay, correct, disambiguate, balance + accuracy targets |
| [`docs/02-test-set.md`](docs/02-test-set.md) | The 60-utterance Kannada/Hindi/English benchmark (3 speakers × 4 noise beds) |
| [`docs/03-feature-tiers.md`](docs/03-feature-tiers.md) | Core / Trust / Smart / Proof and the cut order |
| [`docs/04-privacy-consent.md`](docs/04-privacy-consent.md) | Data map, consent scripts, opt-out |
| [`docs/05-risks.md`](docs/05-risks.md) | Top risks, one mitigation each |
| [`docs/06-keys-and-access.md`](docs/06-keys-and-access.md) | Gnani / LLM / WhatsApp / UPI access checklist |
| [`docs/board.md`](docs/board.md) | The 15-phase board |
| [`design/`](design/prototype.html) | Phase 2: 16 wireframes, component gallery, clickable prototype ([tokens](design/tokens.css) · [wireframes](design/wireframes.html) · [components](design/components.html)) |

Checks: `npm test` (unit), `npm run testset:validate` (benchmark coverage), `npm run build`.
The test set lives in [`testset/`](testset/README.md); audio is git-ignored on purpose.

## What was built in this hackathon (new code)

| File | What it does |
|---|---|
| `src/lib/numberParser.js` | Amounts from digits (Latin/Devanagari/Kannada) and number words: "teen sau chaalis", "dedh sau", "sadhe teen sau", "do lakh", "three hundred forty" |
| `src/lib/nluParser.js` | Intent (udhaar / payment / balance), fuzzy customer matching for noisy speech ("rammesh" → Ramesh), new-customer detection, item notes, issue reporting |
| `src/lib/ledger.js` | Entries as the single source of truth, derived balances, add/delete, summaries, CSV export, localStorage persistence |
| `src/lib/speech.js` | Browser Web Speech STT/TTS wrapper and a "cloud voice key not set" status |
| `src/main.jsx` | App: voice + typed input, editable review screen, customers, history, undo/delete, reset demo data |
| `tests/parser.test.js` | 16 unit tests (`npm test`) for parsing and the ledger |

## Attribution

The visual layout, styling (`src/style.css`) and the sample customers/entries (`src/lib/seed.js`) started from a
recreation of the public Khata Saathi prototype UI. The parsing, ledger, persistence, voice layer and the app logic
in `src/main.jsx` were written for this submission.

## Limits (honest)

- Speech recognition is the browser's Web Speech API (best in Chrome/Edge); typed commands work everywhere.
- A cloud engine such as Gnani is not connected yet; with `VITE_GNANI_API_KEY` unset the app says so and uses browser voice.
- Number words are covered up to lakhs; Kannada number words are not covered (Kannada digits are).
- Data lives in the browser (localStorage), no server or multi-device sync.
