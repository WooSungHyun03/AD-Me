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
