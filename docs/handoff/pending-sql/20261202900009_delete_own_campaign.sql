-- PENDING (not in supabase/migrations on purpose: adding it there changes the production schema fingerprint
-- and blocks Vercel builds until the SQL is applied and ADME_PRODUCTION_SCHEMA_SHA256 is updated).
--
-- Why: the campaigns_delete RLS policy is `owner_id=auth.uid() and not adme_ops.marketplace_locked(id)`, and
-- every campaign created through /jobs/new has an adme_ops.job_posts row, so owners cannot delete them directly.
-- DELETE /api/campaigns already calls this RPC first and falls back to the plain RLS delete when it is absent
-- (PostgREST PGRST202), so the app works before and after this is applied.
--
-- Rules: brand owner only, not moderation-restricted, no proposals/applications (those are the other party's
-- records and stay protected). job_posts, recommendation snapshots, brief files etc. cascade from campaigns.
begin;
create or replace function public.delete_own_campaign(p_campaign uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.campaigns;
begin
  if auth.uid() is null or public.my_role() is distinct from 'brand' then
    raise insufficient_privilege;
  end if;
  select * into c from public.campaigns where id = p_campaign and owner_id = auth.uid() for update;
  if not found then
    raise exception 'CAMPAIGN_NOT_FOUND' using errcode = 'P0002';
  end if;
  if c.moderation_status is distinct from 'allowed' then
    raise insufficient_privilege;
  end if;
  if exists (select 1 from public.proposals where campaign_id = p_campaign) then
    raise exception 'CAMPAIGN_HAS_PROPOSALS' using errcode = 'P0001';
  end if;
  delete from public.campaigns where id = p_campaign;
end $$;
revoke all on function public.delete_own_campaign(uuid) from public, anon;
grant execute on function public.delete_own_campaign(uuid) to authenticated;
commit;
