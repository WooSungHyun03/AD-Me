-- Account-private activity never modifies recruitment or real marketplace proposals.
begin;
create table public.private_campaign_applications(
 owner_id uuid not null references auth.users(id) on delete cascade,
 campaign_id uuid not null references public.campaigns(id) on delete cascade,
 pitch text not null check(length(btrim(pitch)) between 10 and 2000),
 status text not null default 'submitted' check(status in ('submitted','cancelled')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(owner_id,campaign_id)
);
alter table public.private_campaign_applications enable row level security;
revoke all on public.private_campaign_applications from public,anon,authenticated;
grant select,insert,update on public.private_campaign_applications to authenticated;
grant all on public.private_campaign_applications to service_role;
create policy private_applications_read on public.private_campaign_applications for select to authenticated
using(owner_id=auth.uid() and public.account_access());
create policy private_applications_insert on public.private_campaign_applications for insert to authenticated
with check(owner_id=auth.uid() and public.account_access() and exists(
 select 1 from public.campaigns c where c.id=campaign_id and c.is_demo and c.seed_id like 'public-example-%'));
create policy private_applications_update on public.private_campaign_applications for update to authenticated
using(owner_id=auth.uid() and public.account_access())
with check(owner_id=auth.uid() and public.account_access() and exists(
 select 1 from public.campaigns c where c.id=campaign_id and c.is_demo and c.seed_id like 'public-example-%'));

create table adme_release.private_test_buyers(owner_id uuid primary key references auth.users(id) on delete cascade);
alter table adme_release.private_test_buyers enable row level security;
revoke all on adme_release.private_test_buyers from public,anon,authenticated,service_role;
create function adme_release.private_test_buyer(p_owner uuid default auth.uid()) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from adme_release.private_test_buyers where owner_id=p_owner);
$$;
revoke all on function adme_release.private_test_buyer(uuid) from public,anon,authenticated,service_role;
grant execute on function adme_release.private_test_buyer(uuid) to anon,authenticated,service_role;
create policy private_application_account on public.private_campaign_applications as restrictive for all to authenticated
using(adme_release.private_test_buyer(auth.uid()))
with check(adme_release.private_test_buyer(auth.uid()));
drop policy test_products_boundary on public.products;
create policy test_products_boundary on public.products as restrictive for select to anon,authenticated
using(adme_release.billing_enabled() or (auth.uid() is not null and adme_release.private_test_buyer(auth.uid())));
do $$
declare definition text;
begin
 definition:=pg_get_functiondef('adme_release.marketplace_order75(text)'::regprocedure);
 if strpos(definition,'if not adme_release.billing_enabled()then')=0 then raise exception 'Unexpected order boundary'; end if;
 execute replace(definition,'if not adme_release.billing_enabled()then',
 'if not adme_release.billing_enabled() and not adme_release.private_test_buyer(auth.uid()) then');
 definition:=pg_get_functiondef('adme_release.finalize_order(uuid,uuid,text,integer)'::regprocedure);
 if strpos(definition,'if not adme_release.billing_enabled() then')=0 then raise exception 'Unexpected confirmation boundary'; end if;
 execute replace(definition,'if not adme_release.billing_enabled() then',
 'if not adme_release.billing_enabled() and not adme_release.private_test_buyer(p_owner) then');
end;
$$;
notify pgrst,'reload schema';
commit;
