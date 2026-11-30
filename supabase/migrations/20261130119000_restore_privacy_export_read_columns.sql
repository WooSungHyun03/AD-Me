-- D074: preserve the narrow owner-readable projection after the privilege reconciliation sweep.
-- The token hash and mutation columns remain inaccessible to authenticated clients.
begin;
grant select (id, user_id, expires_at, consumed_at, created_at)
  on table public.privacy_exports to authenticated;
notify pgrst, 'reload schema';
commit;
