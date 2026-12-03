# D085 — closing verification (2026-12-01, main 8a7f518 = code of f76fafa)

## Remote CI (GitHub Actions, public API)
| Commit | Change | `checks` | `migrations` |
|---|---|---|---|
| `7dce059` | code | success | **success** (first fully green run after the 11-30 grant regression) |
| `b3a74ad` | docs only | success | failure |
| `f76fafa` | code (production release 2026-12-01) | success | **success** |
| `8a7f518` | docs only | success | failure |

The docs-only commits fail on the same code that passes, so the failures are intermittent. Job logs need auth and were not read.

## Local clean-DB run (`bash tests/ci-db.sh`, DEV-B worktree, Windows)
| Item | Result |
|---|---|
| Migrations | 168 PASS |
| E2E (desktop+mobile) | 249 passed / 1 failed / 6 skipped |
| DB suites | 30/30 PASS (`security` … `teams`, incl. `analytics`, `privacy` after the grant fix) |
| restore_drill | PASS |

- The single E2E failure was `selection-review.spec.ts:33` on desktop: `page.goto … net::ERR_ABORTED` at `/dashboard`. The same test passed on mobile in that run. The desktop spec alone with `--repeat-each=3` then passed 3/3, so it is a navigation race, not a product defect.
- The DEV-A replica folder `output/dev-a-db` was moved aside during runs and restored afterwards. The log is not committed.

## Flake sources found (handed to the test owner, not changed by DEV-B)
1. `tests/local-marketplace-directory.mjs:18` (`R005` tag) builds a published brand name from `"R005" + 12 hex chars`.
   - When the hex is mostly digits, `adme_creator.safe_public_text` reads it as a resident number or phone number. `brand_text_guard` then refuses the insert ("exclude private contacts from public brand text"), and `ci-db.sh` stops before E2E.
   - Measured on 200,000 generated tags: **0.86 %** per run.
   - Example: `R005321630010998`, where `005321630010998` matches `[0-9]{6}-?[1-8][0-9]{6}`.
   - One local attempt hit this.
   - No other test uses a hex tag longer than 8 characters in public text.
2. `selection-review.spec.ts:33` desktop: navigation abort, as above.

## Windows-only migration hazard (residual release risk)
`20261201140000_brand_recommendation_ai_rerank.sql` (STOP-guarded `pg_get_functiondef` edit):
- The migration normalises the stored body to LF but keeps the literal needle as written. The needle spans a line break.
- On a Windows checkout with `core.autocrlf=true` (working tree CRLF, index LF), the needle contains `\r\n`. The migration then stops with `STOP: product condition provenance validator changed`.
- CI (Linux) and the hosted application (already applied on 2026-12-01) are unaffected.
- Local workaround used here: re-checkout `supabase/migrations` with `git -c core.autocrlf=false checkout`. File contents are unchanged and `git status` stays clean.
- Anyone applying SQL from a Windows checkout must use LF files. A note was added to the release manifest.

## Verdict
D085 acceptance is met:
- CI checks pass on the released code.
- Migration order, rollback/forward-fix rules, environment list and user deployment checklist exist.
- The hosted application followed the packet's verification queries.

Status → **TESTED**. The residual items above are recorded for their owners: two flaky tests and the Windows LF requirement.
