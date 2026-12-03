# D085 — sixth clean-DB run (2026-11-30, main e8fa4b6)

Command: `bash tests/ci-db.sh`, the same script as the CI `migrations` job, run on an isolated local Supabase from an empty DB in the DEV-B worktree.
- DEV-A's replica folder `output/dev-a-db` was moved aside during the run and restored afterwards.
- The log is not committed.

Why this run: after the 2026-11-30 production rollout ([PRODUCTION_20261130](../../../../docs/handoff/PRODUCTION_20261130.md)), the CI `migrations` job still fails. That is true of every run on main from `0e1f199` to `e8fa4b6`, and the job logs need auth. `tests/e2e/retention.spec.ts` was changed in `4059a80`, so retention is no longer the expected failure.

## Results
| Item | Result |
|---|---|
| Migrations | 149 PASS |
| E2E (desktop+mobile) | 212 passed / **14 failed** / 6 skipped (7 specs × 2) |
| DB suites | `analytics` fails; the others pass |
| restore_drill | PASS |

A first attempt failed only because the worktree's `node_modules` lacked the new `@fontsource-variable/noto-sans-kr`. After `npm ci`, the results above were produced. CI runs `npm ci`, so that was a local issue.

## Root cause: `20261130100000_hosted_grant_reconciliation.sql`
The migration revokes table privileges from `authenticated` that the app still uses through the signed-in user's client. RLS policies remain, but without the grant PostgREST returns `42501 permission denied`.

| Revoke (line) | App path using the user's client | Failing check |
|---|---|---|
| `revoke UPDATE on table public.profiles from public, authenticated` (139) | `src/app/api/account/route.ts` PATCH updates `name` and `analytics_opt_out` | `tests/analytics.mjs:180` (`42501 permission denied for table profiles`); E2E `service.spec.ts:264` ("계정 설정을 저장하지 못했습니다."); `analytics.spec.ts:12` |
| `revoke … SELECT … on table public.creator_claims from public, authenticated` (104) | `collectExport(c.db, …)` in `src/app/api/privacy/download/route.ts` reads own claims; `src/components/admin-operations.tsx` reads claims | `privacy/download` POST → `INTERNAL_ERROR`; E2E `privacy-export.spec.ts:25` (no download); `privacy-session.spec.ts:11`; likely `claims.spec.ts:28` (admin claim card never appears) |

Cross-check: every table revoke for `authenticated` in that migration was matched against `src/**` `.from("<table>").select|insert|update|upsert|delete` calls. Only `profiles` (update) and `creator_claims` (select) are used through a user client. `uploads` insert and delete use the service client.

Other failures:
- `p0-finish.spec.ts:21` expects the text "현재 공개 프로필", which `15732a5` removed from the home page. The test is outdated after a UI copy change.
- `youtube-profile.spec.ts:90` ("저장됨" button never appears): not yet traced.

## Production impact (not verified by DEV-B)
The rollout record says that 1 grant reconciliation was applied to production with the 103 changes. If that is this file, then on be-celeb.org:
- saving the account name or the analytics opt-out fails;
- the own-data export fails.

The anonymous smoke (14/14) does not cover signed-in writes. DEV-B has no production account and did not check this.

## Fix direction (not applied)
A forward-fix migration would grant only what the app needs, for example `grant update (name, analytics_opt_out) on public.profiles to authenticated` and `grant select on public.creator_claims to authenticated`, keeping RLS as the row filter. Applying it to production is operator work (U004), and every new SQL file blocks automatic production builds until the fingerprint is updated.
