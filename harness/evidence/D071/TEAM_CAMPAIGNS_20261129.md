# D071 stage 1 — team-linked campaigns, co-editing (2026-11-29, DEV-A)

Owner decision (2026-11-29): team-owned campaigns with co-editing. Stage 1 is the campaign record itself; members
taking part in proposals/chat (DEV-B tables) is stage 2 and needs the A/B contract.

## Change
- Migration `20261129111825_d071_team_campaigns.sql` (expand, manifest row):
  - `campaigns.team_id` (FK teams, on delete set null) and permissive `campaigns_team_read/update` for current members.
  - Trigger `campaigns_owner_fixed`: no direct REST insert/update may set `team_id` or change `owner_id`
    (table grants are the broad Supabase default, so a column grant alone was not a boundary — the first test run
    showed an owner could write any team id directly; fixed before commit).
  - `team_link_campaign(campaign, team|null)`: owner only, only into a team they belong to, idempotent.
  - A leaving member's campaigns are unlinked; ownership never moves; delete stays owner-only.
  - `guard_campaign_status` same rules, but the active-proposal check uses definer `has_active_proposals`
    (a member cannot read the owner's proposals, so the old invoker check silently passed).
  - `team_page()` adds the team's campaigns (moderation-hidden ones only for their owner).
- `GET /api/teams` also returns the caller's own campaigns; `POST` action `link`. `PATCH /api/campaigns` relies on RLS
  instead of `owner_id = me`; `/campaigns/[id]/edit` allows the owner or a member of the linked team.
- Team panel: "팀 캠페인" list (edit links, owner, status, 공유 해제) and "공유할 내 캠페인 / 팀에 공유".

## Runs (replica `d002-replica`, production build)
| Check | Result |
|---|---|
| `tests/teams.mjs` | 13 groups PASS ×2; new group: owner-only link, direct team_id/owner_id writes denied, outsider denied, member edit, member delete no-op, active-proposal draft guard, leave unlinks |
| same group against the old guard body | FAIL (`has_active_proposals` not raised) — proves the guard change |
| `tests/e2e/team.spec.ts` desktop/mobile | 2 passed (lead shares, staff edits from the team list, lead sees the new title) |
| `tests/e2e/ops.spec.ts` desktop/mobile | 2 passed |
| unit (campaign-api mock updated to the id-only chain) / lint / tsc / migration_check | 609 PASS / 0 errors / PASS |

Not run locally: `security/recruiting/proposals/agreements/claims.mjs` need a replica `.env.local` (not created this
session); they run in the CI fresh-DB job.

## Remaining (D071 IN_PROGRESS)
- Stage 2: members sending proposals, joining chat, brief files/calendar/copy for team campaigns (DEV-B contract).
- Brand switching UI (team context in dashboard lists). Production migration (U004). Not production-verified.

## Follow-up: brand switching (dashboard team context)
- `/dashboard` (brand) adds a "팀 캠페인" section: campaigns teammates linked, with team name and author, linking to
  the edit page. Read through `team_page` (current teams only), so published campaigns of other teams never mix in.
- Replica: team E2E desktop/mobile 2 passed (teammate dashboard shows the shared campaign with the edit link);
  campaign-terms, conversation, deadline-reminders, campaign-brief-files 10 passed. Unit/lint/tsc PASS.
- Still open: a team selector that scopes the whole dashboard (proposals/chat belong to stage 2).

## Remote CI for f88e537 (run 46257302471, fresh DB)
Every migration from scratch (144) + E2E: only the known retention ×2 failed (DEV-B/U001). All DB permission suites
passed, including the ones not run locally: security (RLS isolation, privilege escalation), claims, recruiting,
proposals, agreements, notifications, reports, privacy, uploads, safety, retention, and the new `teams` group
"linked campaigns". Restore drill passed.
