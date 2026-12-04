-- ===== 20261203900018_creator_campaign_match_services.sql =====
-- Creator campaign matching (local-model job) and bulk application: two new services in the price list, removal of the
-- free-run ceiling of the local-model features (the model runs on the owner's own GPU, so those runs cost nothing),
-- the campaign_match job pipeline, and opening the TEST price list.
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

-- ---------------------------------------------------------------------------------------------------------------
-- campaign_match job: the local model re-ranks rule-ranked campaigns for one channel and explains each choice
-- ---------------------------------------------------------------------------------------------------------------
do $do$
declare c record;
begin
 for c in select conname from pg_constraint where conrelid='adme_ops.jobs'::regclass and contype='c' and pg_get_constraintdef(oid) like '%char_length(input)%' loop
  execute format('alter table adme_ops.jobs drop constraint %I',c.conname);
 end loop;
 alter table adme_ops.jobs add constraint jobs_input_length_check check(char_length(input) between 1 and 4000);
end $do$;

do $do$
declare def text;
begin
 select pg_get_constraintdef(oid) into def from pg_constraint where conrelid='adme_ops.jobs'::regclass and conname='jobs_kind_check';
 if def is null or position('''brand_recommendation''::text' in def)=0 then raise exception 'STOP: jobs_kind_check changed'; end if;
 if position('campaign_match' in def)=0 then
  alter table adme_ops.jobs drop constraint jobs_kind_check;
  execute 'alter table adme_ops.jobs add constraint jobs_kind_check '||replace(def,'''brand_recommendation''::text','''brand_recommendation''::text, ''campaign_match''::text');
 end if;
end $do$;

do $do$
declare d text; needle text:=$n$'creator_affinity','brand_recommendation') then llm_enabled$n$;
begin
 d:=pg_get_functiondef('adme_ops.job_enabled(text)'::regprocedure);
 if position('campaign_match' in d)>0 then return; end if;
 if position(needle in d)=0 then raise exception 'STOP: job_enabled changed'; end if;
 execute replace(d,needle,$n$'creator_affinity','brand_recommendation','campaign_match') then llm_enabled$n$);
end $do$;

-- No per-user enqueue quota: local-model features are uncapped (see 20261201150000_unlimited_local_ai).

do $do$
declare d text; changed int:=0; needle text:=$n$job.kind in('marketing_draft','creator_affinity','brand_recommendation') then 'local_llm'$n$;
begin
 for d in select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='adme_ops' and p.proname='ops_worker_claim_before49' loop
  if position('campaign_match' in d)>0 then return; end if;
  if position(needle in d)=0 then raise exception 'STOP: worker budget branch changed'; end if;
  execute replace(d,needle,$n$job.kind in('marketing_draft','creator_affinity','brand_recommendation','campaign_match') then 'local_llm'$n$);
  changed:=changed+1;
 end loop;
 if changed<>1 then raise exception 'STOP: expected one worker budget function, got %',changed; end if;
end $do$;

create schema if not exists adme_creator_match;
revoke all on schema adme_creator_match from public,anon,authenticated,service_role;
grant usage on schema adme_creator_match to authenticated;
create table if not exists adme_creator_match.runs(
 id uuid primary key references adme_ops.jobs(id) on delete cascade,
 owner_id uuid not null references public.profiles(id) on delete cascade,
 source_version text not null check(source_version ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default now()
);
alter table adme_creator_match.runs enable row level security;
revoke all on adme_creator_match.runs from public,anon,authenticated,service_role;

create or replace function adme_creator_match.valid_output(p_output jsonb,p_source_version text,p_input text) returns boolean
language plpgsql immutable set search_path='' as $$
declare item jsonb; usage jsonb; n integer; total integer; seen integer[]:='{}'; reason text;
begin
 if p_output is null or jsonb_typeof(p_output)<>'object' or (select count(*) from jsonb_object_keys(p_output))<>6
  or exists(select 1 from jsonb_object_keys(p_output) k where k<>all(array['matches','model','promptVersion','runtimeVersion','sourceVersion','usage'])) then return false; end if;
 usage:=p_output->'usage';
 if not coalesce((p_output->>'model'='qwen3:1.7b-q4_K_M' and p_output->>'runtimeVersion'='ollama-qwen3-local-v2')
   or (p_output->>'model'='qwen3:14b-q4_K_M' and p_output->>'runtimeVersion'='ollama-qwen3-14b-gpu-v3'),false)
  or p_output->>'promptVersion'<>'campaign-match-v1' or p_output->>'sourceVersion'<>p_source_version
  or jsonb_typeof(usage)<>'object' or (select count(*) from jsonb_object_keys(usage))<>3
  or jsonb_typeof(usage->'inputTokens')<>'number' or jsonb_typeof(usage->'outputTokens')<>'number' or jsonb_typeof(usage->'durationNs')<>'number'
  or (usage->>'inputTokens') !~ '^[0-9]{1,5}$' or (usage->>'outputTokens') !~ '^[0-9]{1,4}$' or (usage->>'durationNs') !~ '^[0-9]{1,12}$'
  or (usage->>'inputTokens')::int>8192 or (usage->>'outputTokens')::int>2048 or (usage->>'durationNs')::bigint>300000000000 then return false; end if;
 total:=jsonb_array_length(p_input::jsonb->'items');
 if jsonb_typeof(p_output->'matches')<>'array' or jsonb_array_length(p_output->'matches') not between 1 and 8 then return false; end if;
 for item in select value from jsonb_array_elements(p_output->'matches') loop
  if jsonb_typeof(item)<>'object' or (select count(*) from jsonb_object_keys(item))<>3 or exists(select 1 from jsonb_object_keys(item) k where k<>all(array['n','score','reason'])) then return false; end if;
  if jsonb_typeof(item->'n')<>'number' or (item->>'n') !~ '^[0-9]{1,2}$' or jsonb_typeof(item->'score')<>'number' or (item->>'score') !~ '^[0-9]{1,3}$' or jsonb_typeof(item->'reason')<>'string' then return false; end if;
  n:=(item->>'n')::int;
  if n<1 or n>total or n=any(seen) or (item->>'score')::int>100 then return false; end if;
  seen:=array_append(seen,n);
  reason:=item->>'reason';
  if length(btrim(reason)) not between 10 and 200 or reason !~ '[가-힣]' or reason ~* 'https?://|www\.|[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}|01[016789][-. ]?[0-9]{3,4}[-. ]?[0-9]{4}|ADME-' or reason ~ '[<>]' then return false; end if;
 end loop;
 return true;
exception when others then return false;
end $$;

create or replace function adme_creator_match.create_run(p_source jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_version text; item jsonb; idx integer:=0; field text;
begin
 perform adme_privacy.enforce_actor();
 if auth.uid() is null or public.my_role() is distinct from 'creator' or not public.account_access() then raise insufficient_privilege; end if;
 if not adme_ops.job_enabled('campaign_match') then raise sqlstate 'PT404' using message='feature disabled'; end if;
 if p_source is null or jsonb_typeof(p_source)<>'object' or (select count(*) from jsonb_object_keys(p_source))<>2 or not (p_source ? 'channel') or not (p_source ? 'items')
  or jsonb_typeof(p_source->'channel')<>'object' or jsonb_typeof(p_source->'items')<>'array' or jsonb_array_length(p_source->'items') not between 1 and 8
  or octet_length(p_source::text)>6000 or p_source::text ~ '[<>]|[[:cntrl:]]' then raise invalid_parameter_value; end if;
 if (select count(*) from jsonb_object_keys(p_source->'channel'))<>4 or exists(select 1 from jsonb_object_keys(p_source->'channel') k where k<>all(array['name','topics','subs','about']))
  or jsonb_typeof(p_source#>'{channel,name}')<>'string' or length(p_source#>>'{channel,name}') not between 1 and 120
  or jsonb_typeof(p_source#>'{channel,topics}')<>'array' or jsonb_array_length(p_source#>'{channel,topics}')>6
  or jsonb_typeof(p_source#>'{channel,about}')<>'string' or length(p_source#>>'{channel,about}')>400
  or jsonb_typeof(p_source#>'{channel,subs}') not in('number','null') then raise invalid_parameter_value; end if;
 for item in select value from jsonb_array_elements(p_source->'items') loop
  idx:=idx+1;
  if jsonb_typeof(item)<>'object' or (select count(*) from jsonb_object_keys(item))<>6 or exists(select 1 from jsonb_object_keys(item) k where k<>all(array['n','t','p','c','b','g'])) then raise invalid_parameter_value; end if;
  if (item->>'n') is distinct from idx::text then raise invalid_parameter_value; end if;
  foreach field in array array['t','p','c','g'] loop
   if jsonb_typeof(item->field)<>'string' or length(item->>field) not between 1 and 160 then raise invalid_parameter_value; end if;
  end loop;
  if jsonb_typeof(item->'b')<>'number' or (item->>'b') !~ '^[0-9]{1,6}$' then raise invalid_parameter_value; end if;
 end loop;
 perform adme_release.authorize_feature(auth.uid(),'campaign_match');
 v_version:=encode(sha256(convert_to(p_source::text,'UTF8')),'hex');
 insert into adme_ops.jobs(kind,owner_id,input) values('campaign_match',auth.uid(),(p_source||jsonb_build_object('sourceVersion',v_version))::text) returning id into v_id;
 insert into adme_creator_match.runs(id,owner_id,source_version) values(v_id,auth.uid(),v_version);
 return v_id;
end $$;

create or replace function adme_creator_match.get_run(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r adme_creator_match.runs; j adme_ops.jobs; state text;
begin
 perform adme_privacy.enforce_actor();
 if auth.uid() is null or public.my_role() is distinct from 'creator' or not public.account_access() then raise insufficient_privilege; end if;
 select * into r from adme_creator_match.runs where id=p_id and owner_id=auth.uid();
 if not found then raise sqlstate 'PT404' using message='run unavailable'; end if;
 perform adme_ops.require_quota('campaign_match_poll',auth.uid()::text,120,60);
 select * into j from adme_ops.jobs where id=p_id and kind='campaign_match';
 state:=j.status;
 if state='done' and not adme_creator_match.valid_output(j.output,r.source_version,j.input) then state:='failed'; end if;
 return jsonb_build_object('id',r.id,'status',state,'output',case when state='done' then j.output else null end);
end $$;

do $do$
declare d text;
begin
 d:=pg_get_functiondef('adme_ops.ops_worker_finish(text,uuid,uuid,jsonb,text,integer)'::regprocedure);
 if position('before_campaign_match' in d)>0 then return; end if;
 execute replace(d,'CREATE OR REPLACE FUNCTION adme_ops.ops_worker_finish(','CREATE OR REPLACE FUNCTION adme_ops.ops_worker_finish_before_campaign_match(');
end $do$;
create or replace function adme_ops.ops_worker_finish(p_token text,p_id uuid,p_lease uuid,p_result jsonb,p_error text,p_elapsed int)
returns boolean language plpgsql security definer set search_path='' as $$
declare j adme_ops.jobs; r adme_creator_match.runs;
begin
 perform adme_ops.verify_worker(p_token);
 select * into j from adme_ops.jobs where id=p_id and kind='campaign_match' and status='running' and lease=p_lease and lease_until>now() for update;
 if found and p_error is null then
  select * into r from adme_creator_match.runs where id=p_id;
  if not found or not adme_creator_match.valid_output(p_result,r.source_version,j.input) then
   return adme_ops.ops_worker_finish_before_campaign_match(p_token,p_id,p_lease,null,'MODEL_INVALID_OUTPUT',p_elapsed);
  end if;
 end if;
 return adme_ops.ops_worker_finish_before_campaign_match(p_token,p_id,p_lease,p_result,p_error,p_elapsed);
end $$;

revoke all on function adme_creator_match.valid_output(jsonb,text,text),adme_creator_match.create_run(jsonb),adme_creator_match.get_run(uuid),adme_ops.ops_worker_finish_before_campaign_match(text,uuid,uuid,jsonb,text,int) from public,anon,authenticated,service_role;
create or replace function public.campaign_match_create(p_source jsonb) returns uuid language sql security invoker set search_path='' as $$select adme_creator_match.create_run($1);$$;
create or replace function public.campaign_match_get(p_id uuid) returns jsonb language sql security invoker set search_path='' as $$select adme_creator_match.get_run($1);$$;
revoke all on function public.campaign_match_create(jsonb),public.campaign_match_get(uuid) from public,anon,service_role;
grant execute on function adme_creator_match.create_run(jsonb),adme_creator_match.get_run(uuid),public.campaign_match_create(jsonb),public.campaign_match_get(uuid) to authenticated;

-- open the price list (TEST checkout only; no real charge)
select adme_release.set_test_billing(true,'beta-pricing-20261203');

notify pgrst,'reload schema';
commit;

-- ===== 20261203900019_interests_and_message_draft.sql =====
-- (1) Creator interests: advertisers and collaboration posts a creator marked as "관심" (used as bulk-message recipients).
-- (2) The local-model job `message_draft`: writes a short outreach message for a creator (from the YouTube channel)
--     or an advertiser (from the ad product). Same pipeline as `campaign_match`; free (the model runs on the owner's GPU).
-- Needs 20261203900018 applied first. Idempotent. NOT in supabase/migrations on purpose (schema fingerprint).
begin;

create table if not exists public.creator_interests(
 owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 kind text not null check(kind in('brand','collab')),
 ref uuid not null,
 label text not null check(char_length(label) between 1 and 120),
 created_at timestamptz not null default now(),
 primary key(owner_id,kind,ref)
);
alter table public.creator_interests enable row level security;
revoke all on public.creator_interests from public,anon,authenticated,service_role;
grant select,insert,delete on public.creator_interests to authenticated;
drop policy if exists creator_interests_read on public.creator_interests;
drop policy if exists creator_interests_add on public.creator_interests;
drop policy if exists creator_interests_remove on public.creator_interests;
create policy creator_interests_read on public.creator_interests for select to authenticated using(owner_id=auth.uid());
create policy creator_interests_add on public.creator_interests for insert to authenticated
 with check(owner_id=auth.uid() and public.my_role() in('creator','brand') and (select count(*) from public.creator_interests i where i.owner_id=auth.uid())<200);
create policy creator_interests_remove on public.creator_interests for delete to authenticated using(owner_id=auth.uid());

-- job kind
do $do$
declare def text;
begin
 select pg_get_constraintdef(oid) into def from pg_constraint where conrelid='adme_ops.jobs'::regclass and conname='jobs_kind_check';
 if def is null or position('''campaign_match''::text' in def)=0 then raise exception 'STOP: apply 20261203900018 first (jobs_kind_check)'; end if;
 if position('message_draft' in def)=0 then
  alter table adme_ops.jobs drop constraint jobs_kind_check;
  execute 'alter table adme_ops.jobs add constraint jobs_kind_check '||replace(def,'''campaign_match''::text','''campaign_match''::text, ''message_draft''::text');
 end if;
end $do$;

do $do$
declare d text; needle text:=$n$'brand_recommendation','campaign_match') then llm_enabled$n$;
begin
 d:=pg_get_functiondef('adme_ops.job_enabled(text)'::regprocedure);
 if position('message_draft' in d)>0 then return; end if;
 if position(needle in d)=0 then raise exception 'STOP: job_enabled changed'; end if;
 execute replace(d,needle,$n$'brand_recommendation','campaign_match','message_draft') then llm_enabled$n$);
end $do$;

do $do$
declare d text; changed int:=0; needle text:=$n$'brand_recommendation','campaign_match') then 'local_llm'$n$;
begin
 for d in select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='adme_ops' and p.proname='ops_worker_claim_before49' loop
  if position('message_draft' in d)>0 then return; end if;
  if position(needle in d)=0 then raise exception 'STOP: worker budget branch changed'; end if;
  execute replace(d,needle,$n$'brand_recommendation','campaign_match','message_draft') then 'local_llm'$n$);
  changed:=changed+1;
 end loop;
 if changed<>1 then raise exception 'STOP: expected one worker budget function, got %',changed; end if;
end $do$;

create schema if not exists adme_message_draft;
revoke all on schema adme_message_draft from public,anon,authenticated,service_role;
grant usage on schema adme_message_draft to authenticated;
create table if not exists adme_message_draft.runs(
 id uuid primary key references adme_ops.jobs(id) on delete cascade,
 owner_id uuid not null references public.profiles(id) on delete cascade,
 source_version text not null check(source_version ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default now()
);
alter table adme_message_draft.runs enable row level security;
revoke all on adme_message_draft.runs from public,anon,authenticated,service_role;

create or replace function adme_message_draft.valid_output(p_output jsonb,p_source_version text,p_input text) returns boolean
language plpgsql immutable set search_path='' as $$
declare usage jsonb; draft text;
begin
 if p_output is null or jsonb_typeof(p_output)<>'object' or (select count(*) from jsonb_object_keys(p_output))<>6
  or exists(select 1 from jsonb_object_keys(p_output) k where k<>all(array['draft','model','promptVersion','runtimeVersion','sourceVersion','usage'])) then return false; end if;
 usage:=p_output->'usage';
 if not coalesce((p_output->>'model'='qwen3:1.7b-q4_K_M' and p_output->>'runtimeVersion'='ollama-qwen3-local-v2')
   or (p_output->>'model'='qwen3:14b-q4_K_M' and p_output->>'runtimeVersion'='ollama-qwen3-14b-gpu-v3'),false)
  or p_output->>'promptVersion'<>'message-draft-v1' or p_output->>'sourceVersion'<>p_source_version
  or jsonb_typeof(usage)<>'object' or (select count(*) from jsonb_object_keys(usage))<>3
  or jsonb_typeof(usage->'inputTokens')<>'number' or jsonb_typeof(usage->'outputTokens')<>'number' or jsonb_typeof(usage->'durationNs')<>'number'
  or (usage->>'inputTokens') !~ '^[0-9]{1,5}$' or (usage->>'outputTokens') !~ '^[0-9]{1,4}$' or (usage->>'durationNs') !~ '^[0-9]{1,12}$'
  or (usage->>'inputTokens')::int>8192 or (usage->>'outputTokens')::int>2048 or (usage->>'durationNs')::bigint>300000000000 then return false; end if;
 if jsonb_typeof(p_output->'draft')<>'string' then return false; end if;
 draft:=p_output->>'draft';
 if length(btrim(draft)) not between 40 and 700 or draft !~ '[가-힣]'
  or draft ~* 'https?://|www\.|[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}|01[016789][-. ]?[0-9]{3,4}[-. ]?[0-9]{4}|ADME-' or draft ~ '[<>]' then return false; end if;
 return true;
exception when others then return false;
end $$;

create or replace function adme_message_draft.create_run(p_source jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_version text; field text; max_len integer;
begin
 perform adme_privacy.enforce_actor();
 if auth.uid() is null or public.my_role() not in('creator','brand') or not public.account_access() then raise insufficient_privilege; end if;
 if not adme_ops.job_enabled('message_draft') then raise sqlstate 'PT404' using message='feature disabled'; end if;
 if p_source is null or jsonb_typeof(p_source)<>'object' or (select count(*) from jsonb_object_keys(p_source))<>7
  or exists(select 1 from jsonb_object_keys(p_source) k where k<>all(array['who','name','about','topics','subs','goal','extra']))
  or octet_length(p_source::text)>2500 or p_source::text ~ '[<>]|[[:cntrl:]]' then raise invalid_parameter_value; end if;
 if p_source->>'who' not in('creator','brand') then raise invalid_parameter_value; end if;
 foreach field in array array['name','about','goal','extra'] loop
  max_len:=(case field when 'name' then 120 when 'about' then 400 when 'goal' then 60 else 160 end);
  if jsonb_typeof(p_source->field)<>'string' or length(p_source->>field)>max_len then raise invalid_parameter_value; end if;
 end loop;
 if length(p_source->>'name')<1 or jsonb_typeof(p_source->'topics')<>'array' or jsonb_array_length(p_source->'topics')>6
  or jsonb_typeof(p_source->'subs') not in('number','null') then raise invalid_parameter_value; end if;
 perform adme_ops.require_quota('message_draft_create',auth.uid()::text,30,60);
 v_version:=encode(sha256(convert_to(p_source::text,'UTF8')),'hex');
 insert into adme_ops.jobs(kind,owner_id,input) values('message_draft',auth.uid(),(p_source||jsonb_build_object('sourceVersion',v_version))::text) returning id into v_id;
 insert into adme_message_draft.runs(id,owner_id,source_version) values(v_id,auth.uid(),v_version);
 return v_id;
end $$;

create or replace function adme_message_draft.get_run(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r adme_message_draft.runs; j adme_ops.jobs; state text;
begin
 perform adme_privacy.enforce_actor();
 if auth.uid() is null or public.my_role() not in('creator','brand') or not public.account_access() then raise insufficient_privilege; end if;
 select * into r from adme_message_draft.runs where id=p_id and owner_id=auth.uid();
 if not found then raise sqlstate 'PT404' using message='run unavailable'; end if;
 perform adme_ops.require_quota('message_draft_poll',auth.uid()::text,120,60);
 select * into j from adme_ops.jobs where id=p_id and kind='message_draft';
 state:=j.status;
 if state='done' and not adme_message_draft.valid_output(j.output,r.source_version,j.input) then state:='failed'; end if;
 return jsonb_build_object('id',r.id,'status',state,'output',case when state='done' then j.output else null end);
end $$;

do $do$
declare d text;
begin
 d:=pg_get_functiondef('adme_ops.ops_worker_finish(text,uuid,uuid,jsonb,text,integer)'::regprocedure);
 if position('before_message_draft' in d)>0 then return; end if;
 execute replace(d,'CREATE OR REPLACE FUNCTION adme_ops.ops_worker_finish(','CREATE OR REPLACE FUNCTION adme_ops.ops_worker_finish_before_message_draft(');
end $do$;
create or replace function adme_ops.ops_worker_finish(p_token text,p_id uuid,p_lease uuid,p_result jsonb,p_error text,p_elapsed int)
returns boolean language plpgsql security definer set search_path='' as $$
declare j adme_ops.jobs; r adme_message_draft.runs;
begin
 perform adme_ops.verify_worker(p_token);
 select * into j from adme_ops.jobs where id=p_id and kind='message_draft' and status='running' and lease=p_lease and lease_until>now() for update;
 if found and p_error is null then
  select * into r from adme_message_draft.runs where id=p_id;
  if not found or not adme_message_draft.valid_output(p_result,r.source_version,j.input) then
   return adme_ops.ops_worker_finish_before_message_draft(p_token,p_id,p_lease,null,'MODEL_INVALID_OUTPUT',p_elapsed);
  end if;
 end if;
 return adme_ops.ops_worker_finish_before_message_draft(p_token,p_id,p_lease,p_result,p_error,p_elapsed);
end $$;

revoke all on function adme_message_draft.valid_output(jsonb,text,text),adme_message_draft.create_run(jsonb),adme_message_draft.get_run(uuid),adme_ops.ops_worker_finish_before_message_draft(text,uuid,uuid,jsonb,text,int) from public,anon,authenticated,service_role;
create or replace function public.message_draft_create(p_source jsonb) returns uuid language sql security invoker set search_path='' as $$select adme_message_draft.create_run($1);$$;
create or replace function public.message_draft_get(p_id uuid) returns jsonb language sql security invoker set search_path='' as $$select adme_message_draft.get_run($1);$$;
revoke all on function public.message_draft_create(jsonb),public.message_draft_get(uuid) from public,anon,service_role;
grant execute on function adme_message_draft.create_run(jsonb),adme_message_draft.get_run(uuid),public.message_draft_create(jsonb),public.message_draft_get(uuid) to authenticated;

notify pgrst,'reload schema';
commit;

-- ===== 20261203900020_ai_recommendations_open_to_both_roles.sql =====
-- AI recommendations are open to advertiser AND creator accounts: the role checks of the two recommendation pipelines
-- are widened in place (live function bodies are patched, each with a STOP guard). Needs 0018 and 0019 applied. Idempotent.
-- NOT in supabase/migrations on purpose (schema fingerprint); apply by hand in the SQL editor.
begin;

do $do$
declare d text; r record; hits int; patched int:=0; pairs text[][]:=array[
 array['adme_creator_match','create_run','public.my_role() is distinct from ''creator''','public.my_role() not in(''creator'',''brand'')'],
 array['adme_creator_match','get_run','public.my_role() is distinct from ''creator''','public.my_role() not in(''creator'',''brand'')'],
 array['adme_brand_recommendations','create_request','public.my_role() is distinct from ''brand''','public.my_role() not in(''brand'',''creator'')'],
 array['adme_brand_recommendations','get_request','public.my_role() is distinct from ''brand''','public.my_role() not in(''brand'',''creator'')'],
 array['adme_release','authorize_feature','if role_value is distinct from ''creator'' then raise insufficient_privilege; end if;','if role_value is distinct from ''creator'' then if role_value=''brand'' then return true; end if; raise insufficient_privilege; end if;'],
 array['adme_release','authorize_ai_run','(p_kind=''brand_recommendation'' and role_value<>''brand'')','false']
]; i int;
begin
 for i in 1..array_length(pairs,1) loop
  hits:=0;
  for r in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname=pairs[i][1] and p.proname=pairs[i][2] loop
   hits:=hits+1;
   d:=pg_get_functiondef(r.oid);
   if position(pairs[i][3] in d)>0 then execute replace(d,pairs[i][3],pairs[i][4]); patched:=patched+1;
   elsif position(pairs[i][4] in d)=0 then raise exception 'STOP: %.% changed',pairs[i][1],pairs[i][2]; end if;
  end loop;
  if hits=0 then raise exception 'STOP: %.% missing',pairs[i][1],pairs[i][2]; end if;
 end loop;
 raise notice 'patched % function(s)',patched;
end $do$;

notify pgrst,'reload schema';
commit;

-- ===== 20261203900023_no_free_runs.sql =====
-- No free allowances: every AI recommendation, bulk send, campaign/collaboration post and new conversation needs a purchase.
-- Patches the live function bodies in place (aborts if an expected statement is missing). Needs 0018 and 0020.
-- The billing boundary stays as it was: while billing is disabled (adme_release.billing_enabled() false) nothing can be bought,
-- so those calls are still let through; turn TEST billing on (adme_release.set_test_billing) to make purchase mandatory.
do $do$
declare def text; patched text;
begin
 -- AI recommendation runs (advertiser + creator partner search)
 def:=pg_get_functiondef('adme_release.authorize_ai_run(uuid,text)'::regprocedure);
 patched:=regexp_replace(def,'if used>=[0-9]+ then raise sqlstate ''PT402''','if true then raise sqlstate ''PT402''');
 if patched=def then raise exception 'authorize_ai_run: free-run check not found'; end if;
 execute patched;

 -- campaign_match / bulk_apply: no free runs and no unconditional pass for advertisers
 def:=pg_get_functiondef('adme_release.authorize_feature(uuid,text)'::regprocedure);
 patched:=replace(def,'if role_value is distinct from ''creator'' then if role_value=''brand'' then return true; end if; raise insufficient_privilege; end if;','if role_value is null or role_value not in(''creator'',''brand'') then raise insufficient_privilege; end if;');
 patched:=replace(patched,'if used>=free_runs then','if true then');
 if patched=def or position('if true then' in patched)=0 then raise exception 'authorize_feature: expected statements not found'; end if;
 execute patched;

 -- 30-day free campaign post
 def:=pg_get_functiondef('adme_release.charge_campaign_publish()'::regprocedure);
 patched:=replace(def,'if exists(select 1 from adme_release.free_service_uses where owner_id=new.owner_id and sku=''job_post'' and created_at>now()-interval ''30 days'') then','if true then');
 if patched=def then raise exception 'charge_campaign_publish: free post check not found'; end if;
 execute patched;

 -- 30-day free collaboration post
 def:=pg_get_functiondef('adme_release.guard_collab_publish()'::regprocedure);
 patched:=replace(def,'if exists(select 1 from adme_release.free_service_uses where owner_id=actor and sku=''collab_post'' and created_at>now()-interval ''30 days'') then','if true then');
 if patched=def then raise exception 'guard_collab_publish: free post check not found'; end if;
 execute patched;

 -- 20 free new conversations per 30 days
 def:=pg_get_functiondef('adme_ops.charge_new_conversation()'::regprocedure);
 patched:=replace(def,'free_per_period constant integer:=20;','free_per_period constant integer:=0;');
 if patched=def then raise exception 'charge_new_conversation: free allowance not found'; end if;
 execute patched;
end $do$;

