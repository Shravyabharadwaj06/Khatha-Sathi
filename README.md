# Khata Saathi — Voice Khata for kirana stores

Speak or type a sentence in Hinglish / Hindi / English ("Ramesh ka teen sau chalis udhaar") and it is turned
into a ledger entry, with balances, history and CSV export.

## Run (one command, no keys needed)

```bash
docker compose up --build
```

Open http://localhost:3000. Without Docker: `npm install && npm start`.

## What was built in this hackathon (new code)

| File | What it does |
|---|---|
| `src/lib/numberParser.js` | Amounts from digits (Latin/Devanagari/Kannada) and number words: "teen sau chaalis", "dedh sau", "sadhe teen sau", "do lakh", "three hundred forty" |
| `src/lib/nluParser.js` | Intent (udhaar / payment / balance), fuzzy customer matching for noisy speech ("rammesh" → Ramesh), new-customer detection, item notes, issue reporting |
| `src/lib/ledger.js` | Entries as the single source of truth, derived balances, add/delete, summaries, CSV export, localStorage persistence |
| `src/lib/speech.js` | Browser Web Speech STT/TTS wrapper and a "cloud voice key not set" status |
| `src/main.jsx` | App: voice + typed input, editable review screen, customers, history, undo/delete, reset demo data |
| `tests/parser.test.js` | 10 unit tests (`npm test`) for parsing and the ledger |

## Attribution

The visual layout, styling (`src/style.css`) and the sample customers/entries (`src/lib/seed.js`) started from a
recreation of the public Khata Saathi prototype UI. The parsing, ledger, persistence, voice layer and the app logic
in `src/main.jsx` were written for this submission.

## Limits (honest)

- Speech recognition is the browser's Web Speech API (best in Chrome/Edge); typed commands work everywhere.
- A cloud engine such as Gnani is not connected yet; with `VITE_GNANI_API_KEY` unset the app says so and uses browser voice.
- Number words are covered up to lakhs; Kannada number words are not covered (Kannada digits are).
- Data lives in the browser (localStorage), no server or multi-device sync.
