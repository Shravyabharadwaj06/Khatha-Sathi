# Phase 5 — Voice loop and confidence gate

This phase makes the app shell voice-first end to end: a spoken sentence is recognized, parsed,
checked by a confidence gate, saved (or clarified), read back aloud, and can be cancelled or
corrected by voice.

Run it:

```bash
npm install
npm start                 # app (browser Web Speech fallback)
npm run voice:relay      # local Gnani relay (needs GNANI_API_KEY in env)
npm test                 # 119 tests
npm run build
```

`npm start` works without any Gnani key. With a relay configured, the app uses Gnani streaming
STT and Gnani TTS; without it, it falls back to browser Web Speech recognition and
`speechSynthesis`.

---

## 1. Done criteria

> **End-to-end voice works in a quiet room and the noise baseline is recorded.**

| Check | Evidence |
|---|---|
| Gnani STT + TTS integration (streaming) | `src/app/lib/voice/gnani.js`, `src/app/lib/voice/tts.js`, `scripts/voice-relay.mjs` |
| Customer names passed as hot words | `startVoice()` collects customer names/aliases and passes them as `hotwords`; Gnani adapter sends `keyterms` |
| Confidence gate | `src/app/lib/voice/gate.js`: high >= 0.75 saves + reads back; medium 0.45–0.74 asks one question; low asks to repeat |
| Read back every saved entry + “nahi” cancel window | `beginReadback()` speaks read-back, starts cancel listener only after TTS ends, 6s window; “Nahi” button or spoken cancel appends `undo` |
| Voice correction and undo end to end | `findCorrectionTarget` / `findUndoTarget` / `buildCorrectionPatch`; correction appends `correction` event, undo appends `undo` |
| Balance query with cached TTS | balance path speaks answer; `warmPhrases()` pre-synthesizes common prompts; TTS cache keyed by language+text |
| STT failure/timeouts -> text fallback | overlay shows error + “Type instead”; typed submit uses same `handleVoiceText` path |
| Noise baseline recorded | `testset/results/voice-noise-text-baseline-2026-12-12.json` (text baseline, 60 rows, entry-correct 58/60 = 96.7%, WER 0 by construction) |

Browser smoke (automated logic): parse/gate/clarify/cancel/target resolution exercised by
`tests/voice.test.js` and a node smoke script. Real microphone + Gnani relay verification
requires `GNANI_API_KEY` and a quiet-room run (see limitations).

---

## 2. Architecture

### Provider selection

`src/app/lib/speech.js` is the only voice entry point used by the app.

- If `VITE_GNANI_RELAY_URL` is set, STT uses the Gnani streaming adapter and TTS uses the relay.
- Otherwise STT uses browser Web Speech (`SpeechRecognition` / `webkitSpeechRecognition`) and TTS
  uses `speechSynthesis`.
- `speakText()` returns `{ ok, ended, provider }`. The cancel listener is started only when
  `ended` is true, so the app does not hear its own read-back.

### Gnani relay

The browser cannot safely attach Gnani auth headers, so `scripts/voice-relay.mjs` holds the key
server-side:

```bash
export GNANI_API_KEY=...           # server-side only, never VITE_*
export GNANI_STT_URL=wss://...     # optional override
export GNANI_TTS_URL=https://...   # optional override
npm run voice:relay                # http://localhost:8787
```

Client config (`.env.local`, safe to expose as a URL only):

```bash
VITE_GNANI_RELAY_URL=http://localhost:8787
VITE_GNANI_MODEL=prisma-v3.0       # optional
VITE_GNANI_VOICE=Shivani           # optional
VITE_GNANI_TTS_MODEL=timbre-v3.0   # optional
```

Relay endpoints:

- `WS /stt?language_code=hi-IN&model=...&sample_rate=16000&keyterms=[...]` — proxies PCM16
  audio frames to Gnani and forwards transcript messages back.
- `POST /tts` — accepts `{ text, language, voice, model, audio_config }`, calls Gnani with
  `X-API-Key-ID`, returns audio bytes.
- `GET /health` — reports configured/upstream state.

### STT protocol (Gnani)

`src/app/lib/voice/gnani.js` implements the documented realtime flow:

- 16 kHz mono PCM16 frames, 1,024 bytes per frame (32 ms).
- Hot words are passed as `keyterms` (customer names and aliases, capped).
- Server messages normalized: `transcript` (interim/final text), `speech`/`processing`, `error`,
  `session_end`.
- A short settle window (~900 ms) after a final transcript allows a two-clause sentence to arrive
  as one read-back.
- Timeouts: 12s no-speech timeout, 25s max session, 1.5s final-settle fallback on stop.

### Confidence gate

`src/app/lib/voice/gate.js` maps parser output + draft to one decision:

| Level | Condition | UI / voice behaviour |
|---|---|---|
| High | confidence >= 0.75, no asks, known customer, amount/intent present, not write-off | Auto-save, read back, start cancel window |
| Medium | confidence 0.45–0.74 or a specific missing/ambiguous field | Ask one specific question; show tappable choices |
| Low | below 0.45 or unknown intent | Ask to repeat; keep typed fallback |

Medium questions are specific:

- Amount ambiguous: “Did you say ₹200 or ₹300?” with amount choices.
- Customer ambiguous: name choices.
- Missing customer: recent debtor choices.
- New customer: yes/no confirmation.
- Missing intent: credit / payment / balance choices.
- Write-off: asks for a reason and routes to the confirm card (never auto-saved).

### Read-back and cancel

After a successful save (`credit`, `payment`, `writeoff`), the app:

1. Shows `ReadbackBar` with the saved entry.
2. Speaks `readback.credit/payment/writeoff` (“… Say ‘nahi’ to cancel.”).
3. If TTS ended normally, starts a short recognizer that listens for cancel phrases
   (`nahi`, `cancel`, `undo`, `galat`, Kannada/Hindi equivalents).
4. Keeps the window open for ~6 seconds.

Cancel appends a normal `undo` event targeting the saved entry (`Cancelled by voice after
read-back`). The ledger remains append-only; no bytes are removed.

### Correction and undo

- **Undo**: targets the entry just read back (45s TTL), else the latest live money event.
  Appends `undo`.
- **Correction**: targets the read-back entry, or the last live entry, or the latest entry for
  the named customer. Builds a patch (`amount` / `customerId` / `type`) and appends a
  `correction` event. Speaks “Corrected. <name>, <amount> now.”
- Both flows stop the cancel recognizer first to avoid racing the read-back window.

### Balance query

Balance intent is answered without writing ledger data. The app resolves the customer (or asks a
clarifying customer question), computes the live balance from derived ledger state, shows the
balance sheet, and speaks a cached sentence (“<name> ka <amount> baaki hai” / no-dues / advance).

---

## 3. Files

| File | Role |
|---|---|
| `src/app/App.jsx` | Voice flow controller: gate, auto-save, readback/cancel, clarify, correction/undo, balance |
| `src/app/lib/speech.js` | Provider selection, hotwords, mic permission |
| `src/app/lib/voice/config.js` | Relay/model config from `VITE_*` (no secrets) |
| `src/app/lib/voice/gnani.js` | Gnani streaming STT adapter |
| `src/app/lib/voice/tts.js` | Cached TTS, Gnani fetch + browser fallback |
| `src/app/lib/voice/gate.js` | Gate, clarify questions/choices, cancel/readback phrases |
| `src/app/lib/voice/targets.js` | Read-back/last-event target resolution and correction patch |
| `src/app/components/VoiceOverlay.jsx` | Listening/thinking/clarify UI, choices, typed fallback |
| `src/app/components/ReadbackBar.jsx` | Saved read-back bar with keep/cancel actions |
| `scripts/voice-relay.mjs` | Local Gnani relay (WS STT + HTTP TTS) |
| `scripts/noise-test.mjs` | Noise/ASR scoring harness |
| `scripts/noise-lib.mjs` | WER and entry-correct helpers |
| `tests/voice.test.js` | Gate/target/cancel/cache/noise-helper tests |

---

## 4. Noise baseline

Command:

```bash
npm run noise:baseline
```

Current recorded artifact:

- `testset/results/voice-noise-text-baseline-2026-12-12.json`
- mode: `text-baseline` (no `asr_text` in manifest; no audio recordings committed)
- rows scored: 60/60
- entry-correct: 58/60 (96.7%)
- WER: 0.0 by construction (hypothesis = reference prompt text)

This baseline measures the NLU/parser path over the manifest prompts, not microphone
recognition. Real ASR WER / entry-correct across `quiet/fan/street/crowd` requires recordings or
captured `asr_text` values in `testset/manifest.csv` and then:

```bash
npm run noise:test -- --out testset/results/voice-noise-asr-<date>.json
```

---

## 5. Limitations

- Real Gnani STT/TTS end-to-end requires a Gnani key and the local relay; CI/build does not call
  Gnani.
- Browser Web Speech recognition quality/availability varies by browser and OS; typed fallback is
  always available.
- The cancel listener runs only after TTS reports completion (`ended:true`). If audio playback is
  interrupted by autoplay policy, the bar still offers the manual “Nahi” button.
- Noise round 1 audio evidence is pending (no recordings/ASR transcripts in the repo). The
  committed baseline is parser-only.
- Correction parsing depends on NLU extracting the intended new amount; ambiguous corrections are
  safer when the user speaks the final amount clearly (“make it 430”).
