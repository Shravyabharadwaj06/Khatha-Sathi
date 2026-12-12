# Usability test — 3 non-technical people, 20 minutes each

Phase 2 exit gate. We are not testing whether people *like* it. We are testing whether they can
**say what a screen is for** and **finish the core task without being told where to tap**.

Artifacts under test: [`design/wireframes.html`](../design/wireframes.html) (16 screens) and
[`design/prototype.html`](../design/prototype.html) (clickable: add → confirm → saved → ask).
Run on the phone that will be used in the pilot, at the counter, not in a quiet office.

## 1. Recruit 3 people (not employees, not designers)

| Tester | Who | Why this one |
|---|---|---|
| T1 | Kirana owner, 35–55, keeps a paper khata | the buyer |
| T2 | Family member / helper who writes entries at the counter | the second user, often lower literacy |
| T3 | Owner 50+, low smartphone confidence, Kannada-first | the hardest case; if it works here, it works |

At least one must be Kannada-first. None should have seen the prototype before.

## 2. Before you start (2 min)

Say, in their language:

> "Yeh app abhi ban raha hai. Main aapko dikha raha hoon, aap kuch galat nahi kar sakte.
> Jo bhi soch rahe hain, bolte rahiye — 'yeh kya hai', 'yahan tap karun?'. Main chup rahunga,
> madad nahi karunga, warna test ka matlab nahi rahega. 20 minute. Theek hai?"

Record only with permission. Note the phone model and the noise around you.

**Do not** explain a screen, point at the screen, or say "try the mic". Silence is the instrument.

## 3. Task set (success = done unaided)

| # | Task | Pass when | Watch for |
|---|---|---|---|
| 1 | "Dukaan ka khata shuru karein." | Reaches Home (onboarding done) | Does he read the consent line or tap past it? |
| 2 | "Ramesh ko ₹340 udhaar likhein." | Saved, and can say the new balance | Does he notice the confirmation card? Does he edit anything? |
| 3 | "Ramesh ne ₹100 wapas kiye." | A payment entry exists | Does he choose "Jama" or try to type a minus? |
| 4 | "Pata karein Ramesh ka kitna baaki hai." | Says the right number | Does he use Ask, or open the customer? Both are fine. |
| 5 | "Woh entry galat thi. Sahi karein." | Finds the entry history or an edit path | Where does he look first? Does he expect a long-press? |
| 6 | "Shanti ka ₹200 udhaar" (when Shanti *and* Shanta exist) | Answers the question, or asks why it asks | Confusion here is a fail of D2's wording, not of the user |

Then the **screen-naming test** (the formal "done" gate):

> Show each of the 16 wireframes for 5 seconds, in order. Ask only: "Yeh screen kis kaam ki hai?"

Pass = **14 of 16** screens described correctly by **at least 2 of 3** testers. Write down the exact
words they use for each screen — that vocabulary should replace mine in the UI copy.

## 4. Observation sheet (one per tester)

```
Tester: T_   Age: ___   Language: kn / hi / en   Phone: ________   Noise: quiet / fan / street / crowd
Task 1  pass / hesitates / fail   time ___s   quote: "__________"
Task 2  pass / hesitates / fail   time ___s   quote: "__________"
Task 3  ... (same for 4, 5, 6)
Screens named correctly: __/16   Missed: 01 02 03 ...
S1 (blocks task):   __________
S2 (slows down):    __________
S3 (cosmetic):      __________
One sentence they said about the app: "__________"
```

Severity: **S1** = cannot finish without help · **S2** = finishes but stumbles or asks · **S3** = cosmetic.

## 5. Five questions at the end

1. "Yeh app aapke kaam ka hai? Kyun / kyun nahi?" (first sentence only, don't argue)
2. "Isse tez likhna aasan laga ya diary se?"
3. "Galat entry ho jaye to kya karenge?"
4. "Customer ko statement dikhana ho to?"
5. "Kisi aur dukaandaar ko bataenge? Kya bolenge?" (this is your demo script)

## 6. Fix rules (what actually changes after this)

- **S1: fix before Phase 3 starts.** Max 3 of them, or the flow is wrong and needs re-sketching.
- **S2: fix in Phase 3** if the fix is copy, order, or size. If it needs a new screen, log it and
  push to the owning phase.
- **S3: log only.** Do not touch the design for cosmetics before a single real shop has used it.
- Any vocabulary a tester used that differs from mine → **adopt theirs**, note it in
  [`08-design-system.md`](08-design-system.md) §8.

Write results into `docs/09-usability-results.md` (create on first test) with one row per tester and a
"what we changed" list. No results file = phase not done.

## 7. Exit checklist

- [ ] 3 testers, at least one Kannada-first, none pre-briefed
- [ ] 6 tasks attempted, pass/fail recorded per tester
- [ ] 16-screen naming test scored (pass = 14/16 by 2 of 3)
- [ ] S1 list written, each with an owner and a phase
- [ ] Findings merged into the design doc; prototype updated before the next tester only if the
      change is S1
- [ ] One quote captured that can open the demo
