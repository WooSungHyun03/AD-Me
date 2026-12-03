# D084 — admin OTP clicks lost before hydration (2026-11-29, DEV-A)

## Reproduction
CI run 46237399238 (docs-only commit 20a0336) failed `ops.spec` desktop (no `/api/admin/mfa` request after clicking
"OTP 등록 시작") and `reports.spec` mobile (OTP verify stayed on `/admin/security`). Neither failed in the runs before
or after; retention ×2 is the known DEV-B/U001 failure.

## Cause
`AdminMfaForm` buttons are enabled in the server HTML but have no handlers until hydration. On the slower CI dev
server a click in that gap is lost (enroll) or submits the form natively (verify). A real user on a slow network hits
the same gap.

## Change
- `src/components/admin-mfa-form.tsx`: buttons stay disabled until hydrated (`useSyncExternalStore`, no effect).
- `tests/e2e/ops.spec.ts`: with JS chunks blocked, "OTP 등록 시작" must be disabled; then reload normally.

## Runs (replica `d002-replica`, production build)
- New check against the old component: FAIL (`toBeDisabled`), as expected.
- With the fix: ops desktop/mobile 2 passed; team 2 passed. Unit 609, lint 0 errors, tsc PASS.
- `reports.spec`/`p0.spec` need a replica `.env.local`, not created this session; they are covered by the CI fresh-DB run.
Not production-verified.

## Follow-up (same day): shared hook and the recommendation save button
- CI run 46254709987 (c3d0e92, before the fix) also failed `recommendation-policy` mobile: the "현재 추천 저장" click
  right after navigation produced no saved record — the same pre-hydration gap in `RecommendationSave`; and
  `retention.spec:40` mobile at the OTP step (fixed by 5705315).
- CI run 46255435067 (5705315): only the known retention ×2 failed; ops, reports, all DB tests, teams and the restore
  drill passed.
- The check moved into `src/components/use-hydrated.ts` (`useHydrated`), used by `AdminMfaForm` and
  `RecommendationSave`.
- Replica: recommendation-policy, ops, team desktop/mobile 6 passed. Unit/lint/tsc PASS.
