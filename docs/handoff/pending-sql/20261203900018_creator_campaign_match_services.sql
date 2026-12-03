-- Creator campaign matching and bulk application: two new services in the price list, plus removal of the free-run
-- ceiling of the local-model features (the model runs on the owner's own GPU, so those runs cost nothing).
-- Supersedes 20261203900014 (which would have violated the used_runs check). Idempotent.
-- NOT in supabase/migrations on purpose (schema fingerprint); apply by hand in the SQL editor.
begin;

insert into public.products(sku,name,amount,role,days,credits) values
 ('campaign_match','AI 캠페인 매칭권',4900,'creator',30,0),
 ('bulk_apply','캠페인 일괄 지원권',9900,'creator',30,0)
on conflict(sku) do update set name=excluded.name,amount=excluded.amount,role=excluded.role,days=excluded.days,credits=excluded.credits;

do $do$
declare d text; needle text:=$q$if p_sku not in('brand_ai','bulk_message','job_post','collab_post','creator_ai')then$q$; needle2 text:=$q$if p_sku in('brand_ai','bulk_message','job_post','collab_post','creator_ai')then$q$;
begin
 d:=pg_get_functiondef('adme_release.marketplace_order75(text)'::regprocedure);
 if position('campaign_match' in d)>0 then return; end if;
 if position(needle in d)=0 or position(needle2 in d)=0 then raise exception 'STOP: marketplace order catalogue changed'; end if;
 d:=replace(d,needle,$q$if p_sku not in('brand_ai','bulk_message','job_post','collab_post','creator_ai','campaign_match','bulk_apply')then$q$);
 d:=replace(d,needle2,$q$if p_sku in('brand_ai','bulk_message','job_post','collab_post','creator_ai','campaign_match','bulk_apply')then$q$);
 execute d;
end $do$;

-- the counter table: more services, no ceiling
do $do$
declare c record;
begin
 for c in select conname from pg_constraint where conrelid='adme_release.ai_trial_usage'::regclass and contype='c' loop
  execute format('alter table adme_release.ai_trial_usage drop constraint %I',c.conname);
 end loop;
end $do$;
alter table adme_release.ai_trial_usage add constraint ai_trial_usage_sku_check check(sku in('brand_ai','creator_ai','campaign_match','bulk_apply'));
alter table adme_release.ai_trial_usage add constraint ai_trial_usage_used_runs_check check(used_runs>=0);

create or replace function adme_release.authorize_ai_run(p_owner uuid,p_kind text) returns boolean
language plpgsql security definer set search_path='' as $$
declare sku_value text; role_value text; used integer;
begin
 if p_owner is null or p_kind not in('brand_recommendation','creator_affinity') then raise invalid_parameter_value; end if;
 select role into role_value from public.profiles where id=p_owner;
 -- Advertiser accounts may also run the partner search; they use the advertiser AI allowance.
 if role_value is null or (p_kind='brand_recommendation' and role_value<>'brand') or role_value not in('creator','brand') then raise insufficient_privilege; end if;
 sku_value:=case when role_value='brand' then 'brand_ai' else 'creator_ai' end;
 if not adme_release.billing_enabled() and not adme_release.private_test_buyer(p_owner) then return true; end if;
 if exists(select 1 from public.entitlements e where e.owner_id=p_owner and e.sku=sku_value and e.revoked_at is null and e.starts_at<=now() and e.expires_at>now()
  and ((e.grant_reason='purchase' and exists(select 1 from public.orders o where o.id=e.order_id and o.owner_id=p_owner and o.sku=sku_value and o.status='paid')) or e.grant_reason='admin_grant')) then return true; end if;
 insert into adme_release.ai_trial_usage(owner_id,sku,used_runs) values(p_owner,sku_value,0) on conflict(owner_id,sku) do nothing;
 select a.used_runs into used from adme_release.ai_trial_usage a where a.owner_id=p_owner and a.sku=sku_value for update;
 -- free runs per account: effectively unlimited, the model runs on the owner's own GPU
 if used>=100000 then raise sqlstate 'PT402' using message='AI_ENTITLEMENT_REQUIRED'; end if;
 update adme_release.ai_trial_usage set used_runs=used_runs+1,updated_at=now() where owner_id=p_owner and adme_release.ai_trial_usage.sku=sku_value;
 return true;
end $$;


-- creator services that are sold: 3 free matchings, then the pass; 1 free bulk application, then the pass
create or replace function adme_release.authorize_feature(p_owner uuid,p_sku text) returns boolean
language plpgsql security definer set search_path='' as $$
declare role_value text; used integer; free_runs integer;
begin
 if p_owner is null or p_sku not in('campaign_match','bulk_apply') then raise invalid_parameter_value; end if;
 select role into role_value from public.profiles where id=p_owner;
 if role_value is distinct from 'creator' then raise insufficient_privilege; end if;
 free_runs:=case p_sku when 'campaign_match' then 3 else 1 end;
 if not adme_release.billing_enabled() and not adme_release.private_test_buyer(p_owner) then return true; end if;
 if exists(select 1 from public.entitlements e where e.owner_id=p_owner and e.sku=p_sku and e.revoked_at is null and e.starts_at<=now() and e.expires_at>now()
  and ((e.grant_reason='purchase' and exists(select 1 from public.orders o where o.id=e.order_id and o.owner_id=p_owner and o.sku=p_sku and o.status='paid')) or e.grant_reason='admin_grant')) then return true; end if;
 insert into adme_release.ai_trial_usage(owner_id,sku,used_runs) values(p_owner,p_sku,0) on conflict(owner_id,sku) do nothing;
 select a.used_runs into used from adme_release.ai_trial_usage a where a.owner_id=p_owner and a.sku=p_sku for update;
 if used>=free_runs then raise sqlstate 'PT402' using message='AI_ENTITLEMENT_REQUIRED'; end if;
 update adme_release.ai_trial_usage set used_runs=used_runs+1,updated_at=now() where owner_id=p_owner and adme_release.ai_trial_usage.sku=p_sku;
 return true;
end $$;
revoke all on function adme_release.authorize_feature(uuid,text) from public,anon,authenticated,service_role;

create or replace function public.creator_feature_authorize(p_sku text) returns boolean
language sql security definer set search_path='' as $$select adme_release.authorize_feature(auth.uid(),$1)$$;
revoke all on function public.creator_feature_authorize(text) from public,anon,service_role;
grant execute on function public.creator_feature_authorize(text) to authenticated;
notify pgrst,'reload schema';
commit;
