# Design system v1 — tokens, components, states, voice

Phase 2 deliverable. Three files implement it, no build step:

| File | What it is |
|---|---|
| [`design/tokens.css`](../design/tokens.css) | Colour, type, space, shape, motion. Single source of truth. |
| [`design/components.css`](../design/components.css) | `ds-*` components, all states, tokens only. |
| [`design/components.html`](../design/components.html) | Living gallery — if a state isn't there, it isn't designed. |
| [`design/prototype.html`](../design/prototype.html) | Clickable core flow; `?s=home` / `?s=confirm` / `?s=ambiguous` / `?s=error` deep links for testing. |
| [`design/wireframes.html`](../design/wireframes.html) | 16 lo-fi screens for the walkthrough. |

> **The new tokens supersede the dark theme** currently in `src/theme.css`. Do not half-migrate: Phase 3
> moves one screen at a time onto `ds-*` and deletes the corresponding override.

## 1. Principles (to be checked against the interviews)

1. **The balance is the page.** Money is the largest thing on any screen, in tabular numerals.
2. **One decision at a time.** Sheets for choices, full-screen only for listening.
3. **Nothing saves silently.** Every write is shown, editable, then confirmed — and reversible.
4. **Colour is a warning system, not decoration.** Green = ownership/confirmed, saffron = the action of
   speaking, red = money at risk. Using red for a delete button destroys the only signal that matters.
5. **Assume one hand, a queue, and noise.** Targets ≥ 48px, body text ≥ 16px, no hover-only affordances.
6. **Language is per-person, not per-app.** Kannada/Hindi/English switchable at any time, including mid-task.
7. **Empty states teach the sentence to say.** Not "no data" — the exact phrase, in their language.

## 2. Tokens

### Colour

| Token | Value | Use | Contrast on `--bg` |
|---|---|---|---|
| `--bg` | `#FAF7F0` | app background, warm paper | — |
| `--surface` | `#FFFFFF` | cards, sheets, rows | — |
| `--surface-sunk` | `#F2EDE2` | inputs, chips, secondary buttons | — |
| `--green-700` | `#175C43` | primary action, links, focus | 7.4:1 (white text: 6.6:1) |
| `--green-900` | `#0E3A2B` | ink on green tints | — |
| `--saffron-500` / `600` | `#E08A1E` / `#C2760F` | mic fill / mic pressed, waveform | icon on fill: 6.1:1 |
| `--red-600` | `#B3261E` | **overdue or disputed only** | 6.3:1 |
| `--ink` | `#17231E` | body text | 12.9:1 |
| `--ink-soft` | `#4E5F55` | secondary text | 7.0:1 |

Rules enforced by review, not by CSS:
- `--red-*` never on a button that only deletes, never on a "save failed" message. Errors use ink + icon + words.
- Solid saffron is only ever the mic. The **tint** (`--tint-saffron`) means *needs a human decision*:
  ageing 8–30 days, a guessed name, "confirm this customer".
- Amounts that are overdue may be red; amounts merely large stay ink.

### Type

One Noto Sans family across Latin, Kannada and Devanagari (fallbacks: Nirmala UI, Tunga, system).
Mixed-script lines must share a baseline — that is why it is one stack, not three families.

| Scale | Size | Use |
|---|---|---|
| `--num-hero` | 52px | home total (only one per screen) |
| `--num-xl` | 40px | customer balance, confirmation amount |
| `--num-lg` | 32px | row balance |
| `--text-2xl` | 28px | screen title |
| `--text-lg` | 18px | row title, button label |
| `--text-base` | 16px | body — **minimum**, never smaller on a phone |
| `--text-sm` | 14px | metadata |
| `--text-xs` | 12px | timestamps, chip labels |

Money always `.num` (tabular figures, 700). Rupee symbol is part of the number, never separated.

### Space, shape, motion

4px grid (`--space-1…8`). Radii: 8 (chips/inputs), 14 (rows/actions), 20 (cards), 28 (sheets/hero),
999 (buttons, mic). Shadows are two soft layers, never a hard drop. Motion 120/220/420ms,
`cubic-bezier(.2,.7,.3,1)`, and everything collapses under `prefers-reduced-motion`.

## 3. Components and their states

| Component | States | Class |
|---|---|---|
| Mic button | idle · listening (ring+wave) · thinking (dots) · error (ink outline) | `.ds-mic[data-state]` |
| Confirmation card | certain · needs confirm · two customers · new customer · amount missing | `.ds-confirm`, `.ds-hint` |
| Customer row | normal · overdue · settled · advance · selected | `.ds-row` |
| Balance chip | neutral · credit · due · overdue · disputed | `.ds-chip--*` |
| Ageing badge | new (0–7) · warm (8–30) · late (31+) | `.ds-age[data-age]` |
| Bottom bar | active tab · mic raised | `.ds-bar` |
| Bottom sheet | decision · message preview · customer picker | `.ds-sheet` |
| Banner | info · offline · warn · danger | `.ds-banner--*` |
| Toast | saved (+Undo) · error · info | `.ds-toast` |
| Loading | skeleton · inline spinner in mic | `.ds-skeleton` |
| Empty | with the sentence to say | `.ds-empty` |

**Rules for states:** every async action gets *thinking* within 100ms, *success* with a specific
sentence ("Ramesh, ₹340 udhaar. Baaki ₹680."), and a named *failure* ("Mic se awaz nahi aayi"),
never "Something went wrong".

## 4. Screens × states matrix

`●` = designed in this phase · `○` = deliberately deferred (owner phase) · `–` = not applicable.
The prototype implements the ● ones for the core flow; the rest are specified so Phase 3+ does not
invent them.

| # | Screen | empty | loading | listening | thinking | error | offline | success |
|---|---|---|---|---|---|---|---|---|
| 01 | Onboarding | – | – | – | – | ● consent declined | – | ● |
| 02 | Home | ● | ● | – | – | ○ 6 | ● | ● toast |
| 03 | Voice overlay | – | – | ● | ● | ● mic denied / no speech | ○ 3 | – |
| 04 | Confirmation | – | – | – | – | ● ambiguous / missing amount | ● | ● |
| 05 | Customers | ● | ● | ○ search | – | ○ 6 | ● | – |
| 06 | Customer detail | – | ● | – | – | ○ 6 | ● | ● |
| 07 | Entry history | ● no changes | ● | – | – | ○ 5 | ● | – |
| 08 | Ask | ● | ● | ● | ● | ● unknown customer | ● | ● answer |
| 09 | Reminders | ● nothing due | ● | – | – | ● send failed | ● | ● sent |
| 10 | Credit check | ● too little data | ● | – | – | ○ 13 | ● | – |
| 11 | Statements | ● no entries | ● | – | – | ● share failed | ● | ● shared |
| 12 | Supplier khata | ● | ● | – | – | ○ 4 | ● | ● |
| 13 | Reports | ● | ● | – | – | ○ 13 | ● | ● exported |
| 14 | Credit passport | ● needs 3 months | ● | – | – | ○ 13 | ● | ● |
| 15 | Staff mode | – | – | – | – | ● wrong PIN | ● | ● unlocked |
| 16 | Settings | – | ● backup | – | – | ● backup failed | – | ● saved |

Every screen also inherits: **focus ring**, **large-text mode**, and **reduced motion**.

## 5. Voice persona

The app is a shop assistant, not a bank. Short, warm, never chatty. Speaks first only when asked.

**Tone rules**
- ≤ 7 words per sentence. Numbers said digit-grouped ("teen sau chaalis", not "three hundred and forty").
- Never "sorry", never "invalid", never "error". Say what happened and what to do.
- One question at a time. If two things are unclear, ask the customer name first (money follows the person).
- After a save: name, amount, new balance. That is the whole sentence.
- Silence is a feature: no sound on screen change, no "welcome" chatter.

| Moment | Kannada | Hindi | English | Pause / behaviour |
|---|---|---|---|---|
| Ready | ಹೇಳಿ | Boliye | Go ahead | 400ms after mic, then listen |
| Thinking | ಒಂದು ಕ್ಷಣ | Ek second | One second | never more than 1.2s without a follow-up |
| Saved | ರಮೇಶ, ಮುನ್ನೂರ ನಲವತ್ತು ಉಧಾರ. ಈಗ ಬಾಕಿ ಆರುನೂರ ಎಂಬತ್ತು. | Ramesh, teen sau chaalis udhaar. Ab baaki chhe sau assi. | Ramesh, three forty credit. Balance now six eighty. | speak after the tick, not before |
| Ask back | ಶಾಂತಿ ಅಥವಾ ಶಾಂತ? | Shanti ya Shanta? | Shanti or Shanta? | stop, wait, do not re-ask |
| Not heard | ಕೇಳಿಸಲಿಲ್ಲ. ಮತ್ತೊಮ್ಮೆ ಹೇಳಿ. | Sunai nahi diya. Phir se boliye. | Didn't catch that. Say it again. | after 2 failures, offer typing |
| Answer | ರಮೇಶನ ಬಾಕಿ ಮುನ್ನೂರ ನಲವತ್ತು. | Ramesh ka teen sau chaalis baaki. | Ramesh owes three forty. | amount first, then name, then context |

**Sound design** — exactly two cues, generated (no files), max 200ms, never on navigation:

| Cue | Sound | Meaning |
|---|---|---|
| saved | two sine notes 660 → 880Hz, 90ms apart, soft attack | "written down" |
| error | one triangle 220Hz, 180ms | "nothing was written" |

Both respect the mute switch and `prefers-reduced-motion` (people who disable motion usually want quiet).
Haptic: 12ms on save, `[18,40,18]` on error, Android only.

## 6. Large-font / low-literacy mode

One attribute: `data-large` on `<html>`. Type +25%, tap targets 56px, mic 84px. No layout change, so
muscle memory survives. Plus, in this mode:

- Icons always paired with a word, and the word is the verb ("Udhaar", not "Add").
- Amounts read aloud automatically after save (even if sound is otherwise off) — **opt-in**, asked at onboarding.
- Row metadata reduced to one line; no truncation of the balance, ever.
- Numbers never abbreviated (`₹4,190`, not `₹4.1k`).

Low literacy is not the same as low numeracy: the balance is the one thing that must stay visible.

## 7. What "done" means for this phase

A shopkeeper can walk `design/wireframes.html` and say what each screen is for (target: 14/16 screens
named correctly by 2 of 3 testers), and complete **add udhaar → confirm → ask balance** on
`design/prototype.html` without being told where to tap. Protocol in [09-usability-test.md](09-usability-test.md).

## 8. Open design questions for the usability test

1. Does "Log" (customers) read as a place, or as a history? Alternative: "Graahak".
2. Is the raised mic in the bar discoverable, or does it look like decoration? Fallback: a labelled
   "Bolo" button on Home.
3. Do people trust the confirmation card, or tap Save without reading? If the latter, the card must
   shrink to amount + name only.
4. Is ₹4,190 understood faster as digits than as words in Kannada? (Test both.)
5. Does "Purana" as an overdue filter make sense, or should it be "31+ din" only?
