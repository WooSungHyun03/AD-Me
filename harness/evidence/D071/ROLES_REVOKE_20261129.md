# D071 — role change and invite revocation (2026-11-29, DEV-A)

## Before
`TEAMS_20261129.md` left two gaps: an admin could not change an existing member's role, and a pending invite could
only lapse after 24 h.

## Change
- Migration `20261129104923_d071_team_roles_revoke.sql` (expand; manifest row added): `public.team_set_role` and
  `public.team_revoke_invite` → security definer `adme_teams.set_role/revoke_invite`, brand admins only, same team-row
  lock as remove. Role change refuses to leave a team without an admin (23514); same role is a no-op. Revoke deletes
  only an unused invite, is idempotent, and keeps used invites as the join record. Non-members get 404, members 42501.
- `POST /api/teams` actions `role` and `revoke` (code-based customer messages).
- Settings panel: "관리자로 지정 / 구성원으로 변경" per other member (admins), "철회" per pending invite.

## Runs (source = this commit)
| Check | Result |
|---|---|
| `tests/teams.mjs`, replica `d002-replica` (migration applied) | 11 groups PASS (new: role/revoke denial, last admin, idempotency, used invite kept) |
| `tests/e2e/team.spec.ts`, replica production build, desktop/mobile | 2 passed |
| unit / lint / tsc / migration_check / secret_scan / domain boundaries | 609 PASS / 0 errors (old warning) / PASS |

Screenshots: `roles-{desktop,mobile}-20261129.png`. Replica note: its gateway had stopped because Docker recreated the
old scratchpad template mounts as directories; the repo templates were copied back. Fresh-DB CI run is pending on push.

## Remaining (D071 stays IN_PROGRESS)
- Brand switching and team-scoped campaigns/briefs (campaign RLS).
- Concurrent mutual demotion: covered in `tests/teams.mjs` (exactly one succeeds, the other gets 42501; 3 replica runs PASS).
- Production migration (U004). Not production-verified.
