-- Check shared example eligibility without exposing underlying campaign rows through RLS.
begin;
create function adme_release.internal_campaign_eligible(p_campaign uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and public.account_access() and exists(
  select 1 from public.campaigns c join adme_ops.job_posts j on j.campaign_id=c.id
  where c.id=p_campaign and c.is_demo and c.seed_id like 'public-example-%' and c.moderation_status='allowed'
 );
$$;
revoke all on function adme_release.internal_campaign_eligible(uuid) from public,anon,authenticated,service_role;
grant execute on function adme_release.internal_campaign_eligible(uuid) to authenticated;
alter policy private_applications_insert on public.private_campaign_applications
with check(owner_id=auth.uid() and public.account_access() and adme_release.internal_campaign_eligible(campaign_id));
alter policy private_applications_update on public.private_campaign_applications
using(owner_id=auth.uid() and public.account_access())
with check(owner_id=auth.uid() and public.account_access() and adme_release.internal_campaign_eligible(campaign_id));
notify pgrst,'reload schema';
commit;
