# Khatha-Sathi — Phase 1: Foundation & Spec

Everything in this folder is the paper trail for Phase 1. Code lives in `src/`; this folder
answers *what we are building, for whom, and how we will judge it*.

| Doc | Answers |
|---|---|
| [01-spec.md](01-spec.md) | Acceptance spec for add, repay, correct, disambiguate, balance. Testable criteria + targets. |
| [02-test-set.md](02-test-set.md) | How the 60-utterance, 3-language, 4-noise, 3-speaker set is recorded, stored and scored. |
| [03-feature-tiers.md](03-feature-tiers.md) | Core / Trust / Smart / Proof, plus the exact cut order when time runs out. |
| [04-privacy-consent.md](04-privacy-consent.md) | What is stored, who is contacted, how opt-out works, consent script. |
| [05-risks.md](05-risks.md) | Top risks, one mitigation each, owner and trigger. |
| [06-keys-and-access.md](06-keys-and-access.md) | Gnani, LLM, WhatsApp/SMS, UPI — what to request, cost, free path, status. |
| [07-branch-rules.md](07-branch-rules.md) | Trunk-based flow, naming, review and CI gates. |
| [board.md](board.md) | The 15 phases as issues, with Phase 1's checklist. |

## Phase 1 status

Human-only work is tracked as `needs-human` issues on the board. Code/artifact work is done here.

| Item | Artifact | Status |
|---|---|---|
| Interview 3–5 kirana owners | [02-test-set.md §Field protocol](02-test-set.md#field-protocol) + `interviews/` | **todo (human)** |
| Acceptance spec | [01-spec.md](01-spec.md) | done |
| 60-utterance test set scaffold | [`testset/`](../testset) | scaffold done, **recordings todo (human)** |
| Feature tiers + cut order | [03-feature-tiers.md](03-feature-tiers.md) | done |
| Keys & access | [06-keys-and-access.md](06-keys-and-access.md) | checklist done, **signups todo (human)** |
| Repo, compose, branches, board | this repo, [07-branch-rules.md](07-branch-rules.md), [board.md](board.md) | done |
| Consent & privacy rules | [04-privacy-consent.md](04-privacy-consent.md) | draft, needs legal read |
| Top risks | [05-risks.md](05-risks.md) | done |

**Done when** the three `needs-human` rows above have evidence attached to their issues and
`npm run testset:validate` passes on a fully recorded manifest.

## What this prototype is, honestly

- React + Vite, all client-side, ledger in `localStorage`. No server, no accounts, no sync.
- STT/TTS are the browser's Web Speech API. Gnani is **not** connected; `VITE_GNANI_API_KEY`
  only flips a status string in `src/lib/speech.js`.
- Parsing is rule-based (`src/lib/nluParser.js`, `src/lib/numberParser.js`), not an LLM call.
- So Phase 1's spec describes the *target* product; gaps against today's code are marked
  **GAP** so we don't claim behaviour we haven't built.
