# AD Me regression audit — 2026-12-01

## Scope and result

This is a follow-up to [the 2026-11-30 audit](./FINAL_AUDIT_20261130.md). The review checked the latest fetched `origin/main`, repeated the previously failing local CI browser flows against an isolated Supabase instance, fixed test isolation/expectation defects and a hydration mismatch, and reran the affected browser suite. It does **not** establish production readiness: `D088` remains open, the latest GitHub migration job failed, and the current production deployment predates the audited commits.

## Git and production

- `git fetch origin` completed. At review time, local `main` was `59fe46e923e5b55243b28f9061b7711d5c437248`, one commit ahead of `origin/main` `1909a47771eaf706effae73aa13352502fa10031`; this follow-up's fixes are still uncommitted.
- GitHub Actions run [46439002101](https://github.com/WooSungHyun03/AD-Me/actions/runs/46439002101) completed with `checks` successful and `migrations` failed. The latter reported five browser assertions: dashboard saved creator card (desktop/mobile), private message history (mobile), recruiting login (mobile), and accepted collaboration state (mobile). The local re-run below addressed the applicable regression cases; a fresh hosted CI run is still required.
- The live site health endpoint returned `{"status":"ok"}`. The previously verified live SHA remains `e478fa79484c684ba2ec41d71e453b7882f82680`; the later Vercel deployment is blocked because its production migration fingerprint is not verified. No production schema/environment change was made and no new deployment is claimed.
- Other developer branches were fetched earlier in this audit chain and found to contain no commits missing from `origin/main`; this check does not establish that all historical tickets are complete.

## Changes in this follow-up

- Playwright now starts its own loopback Next server on the requested port, refuses implicit remote targets, never reuses a potentially production-configured developer server, and supplies the isolated local Supabase/app origin to test workers.
- CI helper scripts resolve the disposable Supabase container from its project configuration instead of relying on the stale `supabase_db_AD-Me` name. The public-reference-list test uses that same discovered container.
- Realtime E2E uses separate, newly provisioned brand and creator accounts in different browser contexts and removes them after the scenario. Recruiting and campaign flows use fresh isolated identities. A proposal-state assertion now queries the proposal ID rather than accidentally querying with the parent campaign ID.
- The saved-favourites browser test now reloads after a same-document dashboard hash navigation, so it actually tests persisted server-rendered state. It was not a product data loss bug.
- Delivery history timestamps use a stable `Asia/Seoul` formatter in both server and browser renders. This removes locale-dependent SSR hydration differences observed in the prior browser logs. Two unit tests cover midnight and afternoon formatting.

## Verification evidence

- `npm run lint`: passed.
- `npm run typecheck`: passed.
- `npm test`: 104 files, 621 tests passed.
- `npm run build`: passed; Next generated 105 static pages.
- Focused Playwright coverage: 18 desktop/mobile tests across `conversation.spec.ts`, `lists.spec.ts`, `recruiting.spec.ts`, and `service.spec.ts` passed after re-running two saved-list cases whose initial run exposed a same-document navigation issue in the test itself. The scenarios cover bidirectional Realtime messaging and persisted history, saved-list persistence, public YouTube discovery/filtering, campaign recruiting windows, two-role application/acceptance, access denial, and keyless purchase UI.
- The disposable local Supabase instance was stopped, temporary project configuration and local credentials were restored, and temporary QA files were removed.

## Still open / not verified

- A new GitHub Actions migration/browser run for these fixes has not yet completed. Because the previous `migrations` job failed, this local evidence alone is insufficient to unblock deployment.
- Production is not on the latest `main`; schema fingerprint mismatch still blocks Vercel promotion. No fingerprint was changed to bypass the release gate.
- Full production-authenticated brand/creator/admin paths, Toss provider approval/transaction, Local AI provider readiness, YouTube ingestion quota and scheduled execution, SMTP delivery, and production Realtime were not re-run here.
- The Google Docs source and its attachments were not accessible in connected tools during this audit chain, so this report does not claim line-by-line verification of that document. The previously fetched Figma homepage node was inspected, but full-page Figma parity and three complete visual review passes are not evidenced.
- Public production data remains eight closed planning examples with zero open campaigns. This audit did not publish fictional brands/campaigns or present unpaid profiles as paying members.

## Release decision

**NO-GO for declaring production-ready or promoting a new production deployment.** First push the verified code, require a fresh green full GitHub workflow, then resolve the existing schema-fingerprint release gate through the documented migration verification path. Recheck the live deployment SHA and authenticated user scenarios afterward. `D088` remains open.

## Post-push CI follow-up

- Commit `2b7cc6e3dfe7cb51edea203eb1bba449c9c09dc6` is now on `origin/main`; the `checks` job passed.
- Full run [46453629603](https://github.com/WooSungHyun03/AD-Me/actions/runs/46453629603) failed four E2E assertions (two specs on desktop/mobile): campaign showcase notice assumed there were no other published campaign fixtures, and the service smoke expected TEST checkout controls to be absent even though CI explicitly runs in isolated `test_demo` mode with a local-only TEST key. The application and DB/RLS checks passed; the restore drill passed.
- Updated those two E2E expectations to follow the actual list contents and isolated billing mode. Lint and typecheck pass after the fixes. A fresh full CI run is required before release-gate reassessment.
- Manual production browser captures (home, pricing, campaigns) were saved under ignored `output/playwright/`; lazy-loaded bottom campaign images were rechecked after scrolling. Public route smoke returned HTTP 200 for all eight checked paths. These read-only checks do not replace authenticated production E2E.
