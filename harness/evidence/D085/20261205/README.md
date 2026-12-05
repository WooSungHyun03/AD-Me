# D085 reopened (2026-12-05, main c069792 → fixes)

## Why reopened
D085 was TESTED on 12-01. Since then:
- Every GitHub Actions run on main has been red.
- Six schema changes were applied to hosted from `docs/handoff/pending-sql/` (12-02/03) without migration files or ledger rows, so a clean DB and CI no longer build the hosted schema.

## Fixes (repository side)
| Commit | Problem | Fix | Check |
|---|---|---|---|
| provenance | `tests/asset-provenance.test.ts` fails (`public/hero/poster.jpg`, `hero.mp4`, `hero-m.mp4` have no source row), so the `checks` job fails on every push | Row in `docs/licenses/README.md`, marked **RIGHTS_UNVERIFIED**: the repo has no generation prompt, account, or fal.ai/model commercial terms. No file or page changed | unit 124 files / 740 tests PASS, lint 0 errors |
| ci-db | (a) `provision.mjs` creates a verified channel (since `e3369b7`) before `setup-isolated-youtube.sql` enables the source policy, so the run stops on "source policy pending". (b) `tests/promotions.mjs` was deleted in `9e535ca` but is still called | Setup SQL runs before provisioning; `promotions` removed from the suite list | Clean-DB run below reaches E2E, DB suites and restore drill |
| migration move (held, see below) | Six hosted-applied schema files outside `supabase/migrations` | `R100` renames into `supabase/migrations`, manifest rows, `pending-sql/STATUS.md` note, operator packet `docs/handoff/release-20261205/` | `migration_check` 186 PASS; clean DB applies all 186 |

## Clean-DB run (`bash tests/ci-db.sh`, DEV-B worktree, all fixes applied)
| Item | Result |
|---|---|
| Migrations | 186 applied from empty, `migration_check` PASS |
| E2E (desktop+mobile) | 251 passed / **29 failed** / 6 skipped |
| DB suites | 25/28 PASS; `safety`, `selection-review`, `usage-ledger` fail |
| restore_drill | PASS (data RTO 1.19 s) |

`output/dev-a-db` was moved aside during the run and restored. The log is not committed.

### Failure triage (not D085 code; handed to the authors of the 12-02~12-04 feature commits)
1. **Cascade from one spec.**
   - `bulk-message.spec.ts` times out on `/pricing`. On the clean DB, `premium-visual` also waits for `pricing-brand_ai` and never finds it.
   - `src/components/pricing-plans.tsx` (`138fb9a`/`51054b2`) now lists only `brand_ai`, `bulk_message`, `campaign_match`, `bulk_apply`, while the spec still expects `job_post`, `collab_post`, `creator_ai`. `campaign_match` and `bulk_apply` exist only in the unapplied `pending-sql` 0018. Why `brand_ai` is missing locally was not traced.
   - Its `finally` block then throws on `context.close()` before `f.cleanup()`, so the recruitment fixture never restores `billing_boundary` (left **off**) and its campaigns stay in the DB.
   - Later tests that need billing on, or exact counts, then fail: `entitlement-boundary` (expects `t`), `entitlements`, `premium-visual`, `marketplace`, `service.spec` (count 13≠10, status 404≠422), `sequential-dev-a`, `reconstruction-*`, and the `usage-ledger` DB suite ("TEST billing disabled").
   - Check: after turning billing back on, `usage-ledger` passed alone.
2. **Product guard added without updating its test.** `20261202100000_campaign_advertiser_gate.sql` refuses campaigns from accounts without an advertiser profile (`ADVERTISER_PROFILE_REQUIRED`). `tests/safety.mjs:82` still inserts a campaign for a bare brand account. This is a real test-versus-product mismatch.
3. **Leftover data.** `tests/selection-review.mjs:70` copies the brief of *any* non-demo campaign. After the cascade it picks a closed one and gets `RECRUITMENT_NOT_OPEN`. Likely cascade; not re-run in isolation.
4. **Copy or navigation drift**, likely from the 12-02~12-04 UI commits; each needs its owner:
   - `ai-studio` waits for a "탐색" summary;
   - `p0-consent-accessibility` admin lands on `/admin/security`, not `/admin`;
   - `youtube-profile` (×5) shows 404 or has no "관심 채널 저장" button;
   - `reconstruction-saved`, `direct-chat`, `product-condition-workflow` (viewport).

Tests were not relaxed or skipped.

## Policy risks seen while reconciling (not D085 scope; for the operator and team)
- `pending-sql` 0011/0015/0016 put **63 real Korean brand names** on production as example advertisers with 146 postings. AGENTS.md requires fictional demo data and no real-brand claims.
- 0015/0017 inserted example accounts directly into production `auth.users` by SQL.
- Billing changes 0014/0018/0023/0024/0025 are not applied and need the billing decision. The app (`51054b2`) already shows the 0018 lineup, so production pricing may not match the DB products.

## Remaining gates
- **Push of the migration move: held for the user.** It changes the production fingerprint to `675051a3…`, and production deploys stay cancelled until the operator records the ledger rows and registers the value.
- Operator (U004/U005): `docs/handoff/release-20261205/` steps 1–5.
- Test owners: the failures above.

D085 → **IN_PROGRESS**.
