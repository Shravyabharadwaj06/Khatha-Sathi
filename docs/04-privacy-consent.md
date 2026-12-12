# Consent & privacy rules (draft v0.1 — needs a lawyer's read)

Not legal advice. Written against India's DPDP Act 2023 in the plainest terms we can defend, and
deliberately built so v1 needs no server.

**One-line promise:** the khata stays on the shopkeeper's phone. We do not upload audio, we do not
sell data, and a customer can ask the shopkeeper to see or delete what is written about them.

## 1. Who is who

| Role | Who | Under DPDP |
|---|---|---|
| Data Fiduciary | The shopkeeper (the shop decides what to record) | decides purpose |
| Data Processor | Us (the app vendor) | only if data leaves the device; in v1 it does not |
| Data Principal | The **customer** whose udhaar is recorded | has rights |
| User | The shopkeeper | the person we contract with |

Design consequence: in v1 the app is a **local tool**, not a cloud service. That keeps processor
obligations minimal. The moment we add sync, WhatsApp or a server-side LLM, this document must be
rewritten before that build ships.

## 2. Data map — what is stored and where

| Data | Where | Retention | Leaves device? |
|---|---|---|---|
| Customer name, phone (optional) | `localStorage` (`khata-saathi-ledger-v1`, `khata-phones`) | until shopkeeper deletes / resets | No |
| Entry: amount, type, note, timestamp | `localStorage` | same | No |
| Transcript of shopkeeper's speech | **GAP** — currently not stored; spec G8 says store it | with entry, if added | No |
| Raw audio | **not stored at all** by the app | n/a | Browser Web Speech may send audio to Google/Apple — see §5 |
| Shop name, UPI id | `localStorage` (`khata-shop`) | until reset | No |
| Test-set recordings (Phase 1 lab) | `testset/recordings/` on our laptop, git-ignored | 12 months, then delete | No |

## 3. What we never do

- No audio upload to our servers. No `fetch` of audio anywhere in v1.
- No customer phone number used for marketing, no contact list access.
- No data sale, no ad SDKs, no third-party analytics on ledger content.
- No names or amounts in logs, crash reports or screenshots used for demos.
- No contacting a customer unless the shopkeeper taps share **for that customer**.

## 4. Retention & deletion

- Shopkeeper: "Reset data" wipes `localStorage` for that origin; "Backup" exports a JSON file they own.
- Customer: can ask the shopkeeper to delete their rows; the app must make this a 3-tap action
  (open customer → delete entry / delete customer). **GAP:** no "delete customer and all entries" today.
- Us: test-set recordings deleted 12 months after collection, or on request, whichever first.

## 5. The awkward truth about browser speech

`window.SpeechRecognition` in Chrome sends audio to Google's servers; Safari routes to Apple.
So "nothing leaves the device" is true of the *ledger*, not of the *microphone*. We must say that
plainly in the consent line, not bury it. When Gnani is wired server-side (Phase 3), audio goes to
Gnani under their DPA — at that point §2's "leaves device" column changes for audio only, and the
consent line becomes: "Awaz Gnani ko jaati hai, sirf text samajhne ke liye. Audio hum save nahi karte."

## 6. Consent

**Shopkeeper → us:** first-run screen, one checkbox, not pre-ticked:

> Main apni dukaan ka khata is app mein rakhna chahta/chahti hoon. Samajh gaya ki data is phone par
> rehta hai, backup mera hai, aur main kabhi bhi reset kar sakta/sakti hoon.

**Shopkeeper → customer:** not a signed form. A counter script the shopkeeper can say:

| Language | Script |
|---|---|
| Kannada | "ನಿಮ್ಮ ಹೆಸರು ಮತ್ತು ಬಾಕಿ ನನ್ನ ಖಾತೆ ಪುಸ್ತಕದಲ್ಲಿ ಬರೆಯುತ್ತೇನೆ, ಫೋನ್‌ನಲ್ಲಿ. ಬೇಕಿದ್ರೆ ನೋಡಿ, ಅಳಿಸಬಹುದು." |
| Hindi | "Aapka naam aur baaki main apni khata book mein likhta hoon, phone par. Chahein to dekh sakte hain, mita bhi sakte hain." |
| English | "I'm writing your name and balance in my khata on this phone. You can see it or ask me to delete it." |

Displayed in-app on the customer sheet so the shopkeeper doesn't have to remember it. ⚠ Kannada
line needs a native speaker's sign-off.

**Recording for the test set (Phase 1 lab):** spoken + written consent, purpose stated, storage
location stated (our laptop only), right to withdraw, no names published. Template:

> I agree to my voice being recorded today to help improve the voice entry feature. The recordings
> will be stored on the researcher's laptop, used only for testing accuracy, not published, and
> deleted within 12 months. I can ask for them to be deleted at any time. — name, date, signature/thumb

## 7. Who is contacted, and opt-out

- **Customers are never contacted by the app automatically.** Sharing a statement requires an explicit
  tap per customer.
- When WhatsApp/SMS reminders exist (Phase 7/14), every outbound message carries:
  `Reply STOP to opt out.` / `ಬಂದ್ ಮಾಡಲು STOP ಕಳುಹಿಸಿ` / `बंद करने के लिए STOP भेजें`.
- `STOP` from a customer number sets a permanent suppression flag **before** any send, and the flag is
  visible to the shopkeeper ("Yeh customer reminder band hai").
- The shopkeeper can also opt out of *our* messages with `STOP` in one tap.
- Sending window: 09:00–20:00 IST only, max 1 reminder per customer per 7 days.

## 8. Security we can honestly claim in v1

- Ledger is per-browser-origin `localStorage`; on a shared phone another app cannot read it, but anyone
  holding the unlocked phone can open the app.
- Therefore: **PIN lock is Core for pilot** if the phone is shared with family/helpers, otherwise a
  documented risk accepted by the shopkeeper (see [05-risks.md](05-risks.md) R7).
- Backups are plain JSON — the shopkeeper is told the file contains customer names and balances and must
  be kept like the paper book.

## 9. Open questions for the legal read

1. Is a shopkeeper's udhaar ledger "personal data" of the customer under DPDP? (We assume yes.)
2. Does a consent notice need to be in Kannada to be valid in Karnataka? (We assume yes for the customer-facing script.)
3. Retention limit for a ledger used to recover money — is "as long as the debt is live + 3 years" defensible?
4. If a customer exercises erasure, must the shopkeeper keep a record of the debt for legal recovery? How do we reconcile?
5. Do we need a grievance officer + named contact before the pilot, even with 10 shops?
