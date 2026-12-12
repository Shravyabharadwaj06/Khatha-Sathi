# The 60-utterance test set

Goal: a small, boring, repeatable benchmark we can re-record and re-score after every model or parser
change, in the four acoustic conditions a kirana counter actually has.

- **60 utterances** = 3 languages × 20 prompts
- **3 languages**: Kannada (`kn`), Hindi (`hi`), English (`en`, Indian English with Hinglish code-mixing)
- **4 noise beds**: `quiet`, `fan`, `street`, `crowd` — 5 recordings per bed, per language
- **3+ speakers**: `S1`, `S2`, `S3`; each speaker records in every language and every noise bed
- **20 prompts** cover the five core flows in [01-spec.md](01-spec.md), plus two negatives

Machine-readable source of truth:
- [`testset/prompts.json`](../testset/prompts.json) — the 20 prompts, their expected parse, all 3 languages
- [`testset/manifest.csv`](../testset/manifest.csv) — the 60 planned recordings + annotation columns
- `npm run testset:validate` — checks coverage, speaker spread and that recorded files exist

## Prompt matrix

| # | Flow | Covers spec | Notes |
|---|---|---|---|
| P01 | add | A1, A5 | 340 in words |
| P02 | add | A1, A6 | 1200 as digits |
| P03 | add | A1, A5 | 50 in words |
| P04 | add | A5 | `dedh sau` / one-fifty |
| P05 | add | A5 | 2500 (`dhai hazaar`) |
| P06 | add | A4 | brand-new customer |
| P07 | add | A7 | item note ("atta aur tel") |
| P08 | add | A5 | 2000 |
| P09 | add | A1 | 120 |
| P10 | add | A5 | 5000 |
| P11 | repay | B1 | 50 paid |
| P12 | repay | B3 | partial 200 |
| P13 | repay | B1 | 1000 `jama` |
| P14 | repay | B1 | 100 `chukaye` |
| P15 | balance | E1 | named customer |
| P16 | balance | E2 | shop total |
| P17 | balance | E1 | second customer |
| P18 | correct | C3 | "galat hai, hata do" — must ask, not guess |
| P19 | disambiguate | D2 | Shanti vs Shanta — must ask |
| P20 | negative | A8 | vague sentence — must refuse to save |

## Field protocol (interviews + recording, one visit)

Do these in one 60–75 minute visit per shop. Ask permission to record; record on the phone you will
use for the pilot.

**Part 1 — interview (15 min, notes only).**
1. "Udhaar aap kaise likhte hain abhi?" → have them open the actual book/app. Photograph one page
   (with permission, blur the names if they prefer).
2. "Kabhi likhna reh jaata hai? Kab?" → listen for: queue, closing time, customer in a hurry,
   amount in words, "baad mein".
3. "Counter par aap kaunsi bhasha bolte hain?" → and *which language per customer type*.
4. "Agar app galat naam par likh de to?" → how they'd notice and what they'd do. This tells us how
   much confirmation is too much.
5. "Phone kis haath mein, kis angle se?" → informs mic guidance and button placement.

**Part 2 — recording (45 min).**
6. Read the 20 prompts in their strongest language, then the other two if fluent. Natural pace,
   natural volume, no acting.
7. Record each prompt once per noise bed. `quiet` = back room or after closing. `fan` = standing
   under the counter fan at normal speed. `street` = door open. `crowd` = during a real rush, with
   consent from nobody identifiable (no customer names audible other than the roster names).
8. Between takes, say the ID out loud ("P07, fan, S2") — or log it in the sheet. ID mismatch is the
   most common way a test set rots.
9. Save as `testset/recordings/<UTT-ID>.wav` (mono, 16 kHz+, ≤ 10 s). Do not trim aggressively;
   silence at the edges is realistic.

**Consent before recording:** explain it's for improving the app, that the audio stays on the shop's
phone / our laptop, that their name won't be published, and that they can stop at any point. Written
consent form in [04-privacy-consent.md](04-privacy-consent.md).

## Annotation

One row per recording in `manifest.csv`. Fill in, in this order:

| Column | Meaning |
|---|---|
| `status` | `todo` → `recorded` → `annotated` → `verified` |
| `asr_engine` | `browser`, `gnani`, `whisper`, … |
| `asr_text` | verbatim engine output, **do not fix it** |
| `correct_intent` | what a human says the speaker meant |
| `correct_customer` / `correct_amount` | human-corrected truth |
| `notes` | hesitations, code-switching, dropouts |

Truth is the human's reading of the audio, not the prompt. If the speaker said a different amount,
the truth is what they said.

## Scoring

For each utterance compare the parser draft against `correct_*`:

- **Intent hit** — `intent`, `customer`, `amount` all correct. One clarification question is allowed
  for `P19` and for any fuzzy name, and it counts as a hit if the question was the right one.
- **Amount hit** — exact rupee value.
- **Customer hit** — exact customer after normalisation (case, trailing `ji`).
- **Wrong-customer write** — a saved entry under a name other than `correct_customer`. This is the
  one metric that cannot be traded off; a build with a single wrong-customer write fails the phase.

Report per language × noise bed, never only as an overall average — averages hide the crowd case.

## Re-recording rules

Re-record only when: the prompt text changed, the mic/phone changed, or the recording is corrupt.
Never re-record to make a score look better. Keep a `CHANGELOG` line in this file when the set changes.

## Changelog

- 2026-12-12 — v1 scaffold: 20 prompts × 3 languages × 4 noise beds, manifest generated, validation script added.
