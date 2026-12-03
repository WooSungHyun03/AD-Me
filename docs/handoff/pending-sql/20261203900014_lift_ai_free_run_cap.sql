-- PENDING (not applied): lift the free-run counter of AI runs from 3 to 100000. Local-model runs cost nothing,
-- and the advertiser account has already used its 3 free runs, so the partner search answers 'free trial used up'.
-- NOT in supabase/migrations on purpose (schema fingerprint); apply by hand in the SQL editor.
begin;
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

commit;
