begin;

insert into public.products(sku,name,amount,role,days,credits) values
 ('brand_ai','AI 크리에이터 탐색권',9900,'brand',30,0),
 ('bulk_message','광고 메시지 발송권',19000,'brand',30,50),
 ('job_post','캠페인 등록권',5000,'brand',30,1),
 ('collab_post','협업 모집 등록권',2000,'creator',30,1),
 ('creator_hot','HOT 부스트',9900,'creator',30,0),
 ('creator_ai','AI 파트너 탐색권',4900,'creator',30,0)
on conflict(sku) do update set name=excluded.name,amount=excluded.amount,role=excluded.role,days=excluded.days,credits=excluded.credits;

create table adme_release.ai_trial_usage(
 owner_id uuid not null references auth.users(id) on delete cascade,
 sku text not null check(sku in('brand_ai','creator_ai')),
 used_runs integer not null default 0 check(used_runs between 0 and 3),
 updated_at timestamptz not null default now(),
 primary key(owner_id,sku)
);
alter table adme_release.ai_trial_usage enable row level security;
revoke all on adme_release.ai_trial_usage from public,anon,authenticated,service_role;
create function adme_release.authorize_ai_run(p_owner uuid,p_kind text) returns boolean
language plpgsql security definer set search_path='' as $$
declare sku_value text; role_value text; used integer;
begin
 if p_owner is null or p_kind not in('brand_recommendation','creator_affinity') then raise invalid_parameter_value; end if;
 sku_value:=case p_kind when 'brand_recommendation' then 'brand_ai' else 'creator_ai' end;
 role_value:=case p_kind when 'brand_recommendation' then 'brand' else 'creator' end;
 if not exists(select 1 from public.profiles where id=p_owner and role=role_value) then raise insufficient_privilege; end if;
 if not adme_release.billing_enabled() and not adme_release.private_test_buyer(p_owner) then return true; end if;
 if exists(select 1 from public.entitlements e where e.owner_id=p_owner and e.sku=sku_value and e.revoked_at is null and e.starts_at<=now() and e.expires_at>now()
  and ((e.grant_reason='purchase' and exists(select 1 from public.orders o where o.id=e.order_id and o.owner_id=p_owner and o.sku=sku_value and o.status='paid')) or e.grant_reason='admin_grant')) then return true; end if;
 insert into adme_release.ai_trial_usage(owner_id,sku,used_runs) values(p_owner,sku_value,0) on conflict(owner_id,sku) do nothing;
 select a.used_runs into used from adme_release.ai_trial_usage a where a.owner_id=p_owner and a.sku=sku_value for update;
 if used>=3 then raise sqlstate 'PT402' using message='AI_ENTITLEMENT_REQUIRED'; end if;
 update adme_release.ai_trial_usage set used_runs=used_runs+1,updated_at=now() where owner_id=p_owner and adme_release.ai_trial_usage.sku=sku_value;
 return true;
end $$;
revoke all on function adme_release.authorize_ai_run(uuid,text) from public,anon,authenticated,service_role;

create or replace function adme_ops.limit_job_enqueue() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not adme_ops.job_enabled(new.kind) then raise sqlstate 'PT404' using message='feature disabled'; end if;
 if new.kind in('brand_recommendation','creator_affinity') then perform adme_release.authorize_ai_run(new.owner_id,new.kind);
 elsif new.kind='youtube_claim' then perform adme_ops.require_quota('claim_day',new.owner_id::text,5,86400);
 elsif new.kind='youtube_channel' then perform adme_ops.require_quota('manual_channel_day',new.owner_id::text,10,86400);
 end if;
 return new;
end $$;

-- Chat is free: drop the conversation-pass charge from direct thread creation.
do $$
declare d text:=pg_get_functiondef('adme_messaging.direct_start(text,text)'::regprocedure); i integer; j integer;
begin
 i:=position('if (select role from public.profiles where id=requester_value)=''brand''' in d);
 if i=0 then raise exception 'STOP: conversation charge block not found'; end if;
 j:=position('return result;' in substr(d,i));
 if j=0 then raise exception 'STOP: conversation charge block end not found'; end if;
 execute substr(d,1,i-1)||substr(d,i+j-1);
end $$;

-- New orders may use only the six current products; old orders and entitlements remain queryable.
do $$
declare d text; needle text:='if p_sku not in(''search_run'',''job_post'',''job_application'',''creator_hot'',''chat_pass'')then raise exception ''PRODUCT_NOT_AVAILABLE''using errcode=''PT422'';end if;'; needle2 text:=$q$if p_sku in('search_run','job_post','job_application','creator_hot','chat_pass')then$q$;
begin
 d:=pg_get_functiondef('adme_release.marketplace_order75(text)'::regprocedure);
 if position(needle in d)=0 then raise exception 'STOP: marketplace order catalogue changed'; end if;
 d:=replace(d,needle,'if p_sku not in(''brand_ai'',''bulk_message'',''job_post'',''collab_post'',''creator_hot'',''creator_ai'')then raise exception ''PRODUCT_NOT_AVAILABLE''using errcode=''PT422'';end if;');
 if position(needle2 in d)=0 then raise exception 'STOP: marketplace order idempotency changed'; end if;
 d:=replace(d,needle2,$q$if p_sku in('brand_ai','bulk_message','job_post','collab_post','creator_hot','creator_ai')then$q$);
 execute d;
end $$;

-- Application and chat threads are free. Existing records and order history remain intact.
drop trigger if exists z_charge_new_conversation on public.proposals;

-- Usage receipts allow the first campaign/collaboration publish in any rolling 30 days.
create table adme_release.free_service_uses(
 owner_id uuid not null references auth.users(id) on delete cascade,
 sku text not null check(sku in('job_post','collab_post')),
 action_key text not null,
 created_at timestamptz not null default now(),
 primary key(owner_id,sku,action_key)
);
alter table adme_release.free_service_uses enable row level security;
revoke all on adme_release.free_service_uses from public,anon,authenticated,service_role;

-- One charging rule for every publish path (campaign form, edit, marketplace action).
-- Only billing-enabled accounts are charged; republishing the same campaign never charges twice.
create function adme_release.charge_campaign_publish() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if session_user in('postgres','supabase_admin') or new.is_demo or new.status<>'published'
   or (tg_op='UPDATE' and old.status='published')
   or not (adme_release.billing_enabled() or adme_release.private_test_buyer(new.owner_id)) then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text||':job-post',0));
 if exists(select 1 from adme_release.free_service_uses where owner_id=new.owner_id and sku='job_post' and action_key=new.id::text)
   or exists(select 1 from adme_ops.credit_uses where owner_id=new.owner_id and sku='job_post' and action_key=new.id::text) then return new; end if;
 if exists(select 1 from adme_release.free_service_uses where owner_id=new.owner_id and sku='job_post' and created_at>now()-interval '30 days') then
  perform adme_ops.marketplace_credit(new.owner_id,'job_post',new.id::text,jsonb_build_object('id',new.id,'status','published'));
 else
  insert into adme_release.free_service_uses(owner_id,sku,action_key) values(new.owner_id,'job_post',new.id::text);
 end if;
 return new;
end $$;
revoke all on function adme_release.charge_campaign_publish() from public,anon,authenticated,service_role;
create trigger campaign_paid_publish_guard after insert or update of status on public.campaigns
for each row execute function adme_release.charge_campaign_publish();

do $$
declare d text; needle text:=$n$if billing then
     perform adme_ops.marketplace_credit(actor,'job_post',p_campaign::text,response);
   else
     perform adme_ops.require_quota('marketplace_publish',actor::text,10,86400);
   end if;$n$;
begin
 d:=pg_get_functiondef('adme_ops.marketplace_action(text,uuid,text)'::regprocedure);
 if position(needle in d)=0 then raise exception 'STOP: campaign publish branch changed'; end if;
 d:=replace(d,needle,'');
 d:=replace(d,'   perform adme_ops.marketplace_credit(actor,''job_application'',p_campaign::text,response);','');
 execute d;
end $$;

-- Collaboration registration/reopening has one free use in each rolling 30-day period.
create function adme_release.guard_collab_publish() returns trigger
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if session_user in('postgres','supabase_admin') then return new; end if;
 if new.status<>'open' or (tg_op='UPDATE' and old.status='open') then return new; end if;
 if actor is null or new.owner_id<>actor or public.my_role() is distinct from 'creator' or not public.account_access() then raise insufficient_privilege; end if;
 if not (adme_release.billing_enabled() or adme_release.private_test_buyer(actor)) then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text||':collab-post',0));
 if exists(select 1 from adme_release.free_service_uses where owner_id=actor and sku='collab_post' and action_key=new.id::text)
   or exists(select 1 from adme_ops.credit_uses where owner_id=actor and sku='collab_post' and action_key=new.id::text) then return new; end if;
 if exists(select 1 from adme_release.free_service_uses where owner_id=actor and sku='collab_post' and created_at>now()-interval '30 days') then
  begin
   perform adme_ops.marketplace_credit(actor,'collab_post',new.id::text,jsonb_build_object('id',new.id,'status','open'));
  exception when raise_exception then raise sqlstate 'PT402' using message='COLLAB_CREDIT_REQUIRED';
  end;
 else
  insert into adme_release.free_service_uses(owner_id,sku,action_key) values(actor,'collab_post',new.id::text);
 end if;
 return new;
end $$;
create trigger creator_collab_paid_publish_guard before insert or update of status on public.creator_collabs
for each row execute function adme_release.guard_collab_publish();

-- The old Marketplace API application branch is also free, with no stale job_application credit consumption.
do $$
declare d text; needle text:=$n$if billing then
   perform adme_ops.marketplace_credit(actor,'job_application',p_campaign::text,response);
 end if;$n$;
begin
 d:=pg_get_functiondef('adme_ops.marketplace_action(text,uuid,text)'::regprocedure);
 -- Earlier replacement removes the only application charge statement; keep the stable application receipt path.
 if position($q$marketplace_credit(actor,'job_application',$q$ in d)>0 then raise exception 'STOP: old job_application charge remains'; end if;
end $$;

notify pgrst,'reload schema';
commit;
