# Branch rules & repo workflow

Trunk-based, one long-lived branch (`main`), short-lived work branches, PR required.

## Branches

| Branch | Purpose | Lifetime |
|---|---|---|
| `main` | Always deployable. What the demo runs from. | permanent |
| `phase-<n>/<slug>` | One phase's work, e.g. `phase-3/gnani-stt` | ≤ 5 days |
| `fix/<slug>` | Production/demo bug | hours |
| `spike/<slug>` | Throwaway experiment, never merged | ≤ 2 days |

## Commit messages

`<type>: <what changed>` — `feat`, `fix`, `spec`, `test`, `chore`, `docs`.
Example: `feat: ask when two customers match (D2)`.

## Pull requests

- PR title = the phase issue it closes. Body uses `.github/pull_request_template.md`.
- **Required to merge:** CI green (`npm ci`, unit tests, build, `testset:validate`), one review from
  someone who is not the author, and a note on which spec IDs are now true.
- Self-merge allowed only for `docs/` and `fix/` under 20 lines, and only if CI is green.
- No direct pushes to `main`. If you must hot-fix the demo, push to `fix/`, merge the same hour, and
  open a follow-up issue.

## CI gates (`.github/workflows/ci.yml`)

1. `npm ci`
2. `npm test` — parser + ledger unit tests
3. `npm run build` — bundle must compile
4. `npm run testset:validate` — the 60-utterance manifest is intact

Any red gate blocks merge. A test that is flaky gets quarantined by name in the workflow, not deleted.

## Review checklist (what a reviewer actually checks)

- Does it match an ID in [01-spec.md](01-spec.md)? Which one?
- Can this write a wrong balance? (If yes, stop.)
- Is the typed path still equal to the voice path?
- New vendor call: is the key server-side, and is the failure path visible to the user?
- Any new stored field: is it in the data map in [04-privacy-consent.md](04-privacy-consent.md)?

## Enabling protection on `main`

The current GitHub account has **write**, not admin, so branch protection cannot be set from here.
An owner must run once (or set it in Settings → Rules):

```bash
gh api -X PUT repos/Shravyabharadwaj06/Khatha-Sathi/branches/main/protection \
  -F required_status_checks.strict=true \
  -F required_status_checks.contexts[]='ci' \
  -F enforce_admins=true \
  -F required_pull_request_reviews.required_approving_review_count=1 \
  -F restrictions=null
```

Until then the rule is social, not enforced: PRs, green CI, one review.
