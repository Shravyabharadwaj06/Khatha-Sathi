# Access & keys — checklist

Rule: **no key ever enters git.** Only `.env.example` (names + placeholders) is committed; real values
live in `.env.local` (git-ignored) or in the deploy platform's secret store. All vendor keys used by the
frontend must be treated as public, so anything secret goes behind a tiny proxy in Phase 3.

Status column is the only thing we trust. `blocked` = waiting on vendor, `todo` = we haven't tried.

| Need | Vendor / option | What to request | Cost (verify) | Free path if blocked | Status |
|---|---|---|---|---|---|
| Kannada/Hindi/English **STT** | **Gnani.ai** — primary | Sandbox/API key + docs for streaming ASR, `kn-IN`/`hi-IN`/`en-IN` models, sample rate + codec, concurrency, per-minute price | Commercial; ask for eval credits | Browser Web Speech (works now), or Bhashini / local Whisper | `todo` |
| **TTS** (read-back in the shopkeeper's language) | **Gnani.ai** — primary | TTS voices for `kn`, `hi`, `en`; sample clips for the 3 consent lines | Commercial | Browser `speechSynthesis` (works now) | `todo` |
| **LLM** (fallback parse / notes / translation) | Any hosted API (OpenAI / Anthropic / Gemini / Sarvam) | Key with a hard spend cap; decide *where* it runs (must be server-side, never in the bundle) | Pay per token | Rule-based parser already in `src/lib/nluParser.js` | `todo` |
| **WhatsApp** reminders | WhatsApp Cloud API (Meta) via a BSP, or Twilio Sandbox | Test number, message template approval, opt-out keyword handling | Meta has a free service-conversation allowance — verify current terms | Twilio WhatsApp sandbox; or SMS | `todo` |
| **SMS** fallback | Twilio / MSG91 / Kaleyra | Trial sender ID, DLT registration for India (transactional) | Low per-SMS | Email/print statement | `todo` |
| **UPI** (collect / verify) | Razorpay / Cashfree / Setu sandbox | Sandbox merchant, test VPAs, webhook signing secret, refund/collect API | Sandbox free | Mock adapter; UPI intent link (`upi://pay?pa=…`) needs no key | `todo` |
| Hosting (demo) | Vercel / Netlify / Cloudflare Pages / GitHub Pages | Free project linked to repo | Free tier | `vite preview` locally | `todo` |
| Crash/analytics | **None in v1** | Deliberately none on ledger content | — | — | accepted |

## Where each key goes

```bash
# .env.local — never committed
VITE_GNANI_API_KEY=            # public-ish, still keep out of git
VITE_GNANI_ASR_URL=            # Phase 3 proxy URL, not the vendor URL
VITE_WHATSAPP_PHONE_ID=        # Phase 14
LLM_API_KEY=                   # server-side only, Phase 3+
UPI_WEBHOOK_SECRET=            # server-side only, Phase 14
```

## Request templates

**Gnani (email/partner form):**
> We are building a voice-first khata (credit ledger) app for kirana shops in Bengaluru, used in
> Kannada, Hindi and Indian English, in noisy shops. We need streaming ASR + TTS in `kn-IN`, `hi-IN`,
> `en-IN`. Could we get sandbox access and eval credits to run a 60-utterance benchmark? We will report
> accuracy per language and noise condition back to you.

**WhatsApp BSP:**
> Transactional reminders only, initiated by the shopkeeper, with STOP opt-out, 09:00–20:00 IST.
> Need a test number and template approval for: "Namaskara, {{shop}} reminded: ₹{{amount}} baaki hai."

## Acceptance for this Phase 1 item

- [ ] Every row above is `have` or has a named free-path fallback that is already working in code
- [ ] Keys stored outside git; `git log -p | grep -i "api_key="` returns nothing sensitive
- [ ] `VITE_GNANI_API_KEY` set in `.env.local` flips `voiceStatus().cloudKeySet` to true (current behaviour)
- [ ] One written quote/credit confirmation from Gnani on file in the Phase 1 issue
