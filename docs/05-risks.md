# Top risks (one mitigation each)

Reviewed at the start of every phase. A risk without an owner and a trigger is a wish.

| # | Risk | Likelihood | Impact | Mitigation (one, concrete) | Owner | Trigger to act |
|---|---|---|---|---|---|---|
| R1 | **STT fails in a real shop** — fan, crowd, code-switching. Demo works, counter doesn't. | High | Fatal | Ship the 60-utterance / 4-noise benchmark now and gate every model change on it; always keep typed input and read-back. | Eng | crowd intent accuracy < 85% (§9) |
| R2 | **Wrong customer written** — two similar names (Shanti/Shanta) silently resolved. | High | Fatal (trust) | Ask when the top two fuzzy scores are within 0.1 (spec D2); no save until answered; Sev-1 bug tag. | Eng | any wrong-customer write in eval |
| R3 | **Gnani access or cost doesn't arrive** — vendor onboarding stalls. | Medium | High | Keep browser STT as the fallback and write the STT adapter behind one interface (`speech.js`) so Gnani is a swap, not a rewrite. | Product | no key by end of Phase 2 |
| R4 | **Kannada is half-done** — digits yes, number words no, so the shopkeeper switches to Hindi. | High | High | Treat Kannada number words as Core C8, not Smart; get one native speaker to annotate `kn` prompts and review TTS. | Eng + native reviewer | kn amount accuracy < 90% |
| R5 | **Privacy promise breaks** — browser STT quietly uploads audio, or a server LLM later sees ledgers. | Medium | High (legal) | Consent line names the STT vendor explicitly; no server call in v1; re-review [04-privacy-consent.md](04-privacy-consent.md) before any sync/LLM phase. | Product | any new outbound network call |
| R6 | **Data loss** — phone lost, browser storage cleared, one-device-only. | Medium | High | Backup/restore JSON (T4) + weekly "backup ho gaya?" nudge; restore round trip and encrypted backups tested in CI; offline reload verified before pilot. | Eng | before pilot |
| R7 | **Shared phone / no lock** — family or helper reads or edits balances. | Medium | Medium | Offer a 4-digit PIN on launch, opt-in, stored hashed locally; document the accepted risk if declined. | Eng | pilot shop reports shared phone |
| R8 | **Scope explodes across 15 phases** — nothing finishes. | High | High | Tiers + cut order in [03-feature-tiers.md](03-feature-tiers.md); at every phase gate, cut from the top of the list, never add. | Product | any phase slips > 3 days |
| R9 | **Test set rots** — IDs mismatched, prompts drift, scores not comparable. | Medium | Medium | `npm run testset:validate` in CI; re-record only per the rules in [02-test-set.md](02-test-set.md#re-recording-rules). | Eng | validation fails |
| R10 | **Shopkeeper abandons after week 1** — extra work vs the paper book. | High | High | Pilot with 10 shops and measure entries/day vs paper; if voice is slower than pen for add, fix latency before adding features. | Product | median entries/day drops after day 3 |
| R11 | **Outbound messages annoy customers / break rules** — WhatsApp policy, DND, 9pm pings. | Medium | Medium (legal) | `STOP` suppression before send, 09:00–20:00 window, 1 per customer per 7 days, all enforced in one place in code. | Eng | first complaint |
| R12 | **UPI sandbox delays block "proof it works"** | Medium | Low | Demo with a mock UPI adapter behind an interface; real reconciliation is Proof tier (P5) and cut first. | Product | end of Phase 14 |

## The two that actually kill the project

R1 and R2. Everything else is recoverable. If the app records the wrong person or can't hear the
shopkeeper over the fan, no amount of insights or reminders matters.
