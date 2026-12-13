# Phase 12 — Chotu local companion

Chotu is an **optional local assistant** for Khatha-Sathi. The React app remains the source of
truth for the khata. Chotu can understand a spoken or typed command, answer balance and history
questions from a compact local snapshot, and prepare entries — but it **cannot write to the
ledger**. The browser writes an entry only after an explicit confirmation, then acknowledges the
pending Python state.

Everything private stays in `.local/chotu/`, which is git-ignored:

- `.env` with `GROQ_API_KEY` and `GNANI_API_KEY`
- Gnani voice recordings and generated audio
- the ECAPA speaker profile (`owner_profile.pt`)
- the SpeechBrain ECAPA model checkpoint
- the Python virtual environment
- a local customer-name snapshot used by the language model

None of these files are tracked by Git or sent to the browser.

## Architecture

```text
React / PWA (localhost)
  ├─ Chotu screen, settings, wake-phrase listener
  ├─ keeps ledger, balances and event history
  └─ fetch → http://127.0.0.1:8790
                ├─ Groq language model (command understanding only)
                ├─ Gnani Prisma STT / Timbre TTS
                ├─ SpeechBrain ECAPA voice verification
                └─ no ledger writes; returns pending entries
```

The service binds only to `127.0.0.1`. There is no cloud deployment, remote login or public API.
The browser sends only the name, aliases, balance and filtered event amounts that Chotu needs for
a read answer. Notes, transcripts, phone numbers and receipts are omitted.

## Setup

1. Install the private runtime and Python dependencies:

   ```bash
   ./scripts/setup-chotu.sh "/path/to/chotu.ai{Old}.zip"
   ```

   If the private assets are already in `.local/chotu/`, run it without the ZIP path:

   ```bash
   ./scripts/setup-chotu.sh
   ```

2. Edit `.local/chotu/.env` and add your own keys. The importer can copy the ZIP's existing
   `.env` into ignored local storage, but never commit that file.

3. Start the service:

   ```bash
   ./scripts/start-chotu.sh
   curl http://127.0.0.1:8790/health
   ```

4. Start the app in another terminal:

   ```bash
   npm run dev
   ```

5. Open **Settings → Chotu assistant**, turn Chotu on, check the local service, and optionally
   enable **Hey Chotu** and **Owner voice lock**.

`ffmpeg` is recommended for browser recordings. Without it, the service still accepts WAV files,
but WebM/Opus recordings cannot be converted.

## “Hey Chotu”

When enabled in Settings, the app runs a continuous wake-phrase listener while it is open. It
matches English, Hindi and Kannada forms such as `Hey Chotu`, `hay cho tu`, `हे चोटू` and
`ಹೇ ಚೋಟು`. A match:

1. stores a one-shot wake flag,
2. navigates to the Chotu screen,
3. starts command recording automatically, and
4. sends the recorded command through the local service.

This is a real wake-phrase path, not a button labelled “wake word”. The recognition itself uses
the browser's Web Speech API. That means:

- it works in browsers that support speech recognition (for example Chrome);
- it requires microphone permission;
- the browser vendor may process the always-listening wake audio; it is **not** an offline
  acoustic model;
- it stops when the app is closed;
- if the browser does not support speech recognition, the UI says so and the mic button and
  text input remain available.

For a fully offline always-on wake word, the next step is a custom **openWakeWord** “hey chotu”
ONNX model (the ZIP only contains a model-list test, no custom model). That model can replace the
browser listener without changing the rest of the flow. A custom Picovoice Porcupine keyword is
another option, but requires a Picovoice account and a platform model.

## Voice authentication

The service can verify the shopkeeper's voice before accepting commands:

- ECAPA-TDNN embeddings are computed by SpeechBrain entirely on the Mac.
- The existing `owner_profile.pt` is used when present.
- `/api/voice/verify` returns a cosine score and accepts at or above
  `CHOTU_VOICE_THRESHOLD` (default `0.55`).
- The Chotu screen can enroll three new samples through `/api/voice/enroll`. Existing private
  recordings are never committed.

Verification is **best effort**, not a security boundary for a stolen unlocked phone. A PIN is
still the launch lock. If a voice does not match, the recording stays local and the command is
not sent to Chotu.

## Ledger confirmation

1. Chotu extracts a credit or payment and returns `pending_entries`.
2. The UI shows the customer, amount and direction.
3. A spoken “haan”/“yes” or the **Write to khata** button confirms it.
4. The browser matches or creates the customer, appends the event through Khatha-Sathi's ledger,
   and only then calls `/api/ack-commit`.
5. If the ledger write fails, appended events are undone and the Python pending state remains so
   the shopkeeper can retry.

Chotu never invents a balance. Balance, history and shop-health answers come from the snapshot
sent by the browser. If the data is insufficient, it says so.

## API

| Endpoint | Purpose |
| --- | --- |
| `GET /health` | Service health and which private assets are configured; never returns secrets |
| `POST /api/chat` | Chotu conversation, pending entries and ledger reads |
| `POST /api/ack-commit` | Clear a pending state after the browser wrote to its ledger |
| `POST /api/session/reset` | Reset a conversation |
| `POST /api/audio/transcribe` | Convert uploaded audio and call Gnani Prisma |
| `POST /api/audio/speak` | Return Gnani Timbre WAV audio |
| `GET /api/voice/status` | Whether a profile/model exists and the threshold |
| `POST /api/voice/verify` | ECAPA voice match score |
| `POST /api/voice/enroll` | Average at least three local voice samples into a new profile |

The server only allows CORS from `localhost`, `127.0.0.1` and `[::1]`.

## Verification performed

- Frontend: the full test suite passed, including wake-phrase and snapshot-privacy tests.
- Production build: passed.
- `GET /health`: Groq, Gnani, speaker model and voice profile configured.
- Live Groq command: `Ramesh ka 100 udhaar likho` returned one pending credit.
- Spoken confirmation: `haan` returned `awaiting_local_commit`; `/api/ack-commit` cleared it.
- Live read: `Ramesh ka kitna udhaar baaki hai?` answered from the supplied snapshot.
- Gnani STT returned a Hindi transcript; Gnani TTS returned a valid 48 kHz mono WAV.
- ECAPA verification accepted the owner sample at `0.82` and rejected another voice at `0.29`.
- Voice enrolment averaged three samples successfully; the original profile was restored.

## Troubleshooting

- **Local service not reachable**: run `./scripts/start-chotu.sh` and check
  `curl http://127.0.0.1:8790/health`.
- **Missing keys**: fill `.local/chotu/.env` and restart the service.
- **Voice unavailable**: use text, or allow microphone permission in the browser.
- **Wake phrase does not work**: use a browser with speech recognition; keep the app open and
  allow the microphone. This is a browser limitation, not a hidden button.
- **Port conflict**: set `CHOTU_PORT` for the service and change the endpoint in Settings. The
  existing Phase 9 Node voice relay also uses port `8787`; Chotu defaults to `8790` to avoid it.
