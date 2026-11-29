# D084 — restore drill PGRST202 after schema recreate (2026-11-29, DEV-A, shared CI file)

CI run 46256106631 (a33f848, DEV-B docs commit): all E2E except the known retention ×2 and all DB tests passed, then
`harness/restore_drill.mjs:245` failed: `reapply_tombstones` → `PGRST202 ... not in the schema cache`. The drill had
just recreated the schema; PostgREST reloads its cache asynchronously, so the first RPC can race it. Other runs passed.

Change: retry that RPC only while the error is PGRST202, up to 30 × 500 ms; any other error still fails at once.
Not run locally (needs the CI `.env.local` and truncates the database); verified by the next CI run.
Owner of the file is DEV-B (D085) — flagged for review.
