-- R001: restore only the caller-facing columns removed by hosted reconciliation.
-- Row policies and deletion guards remain authoritative; private claim proof stays closed.
begin;
grant update (name, analytics_opt_out) on public.profiles to authenticated;
grant select (id, creator_id, claimant_id, method, status, expires_at, created_at, reviewed_at)
  on public.creator_claims to authenticated;
notify pgrst, 'reload schema';
commit;
