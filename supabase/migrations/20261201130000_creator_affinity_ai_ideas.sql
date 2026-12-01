-- Queue a private, source-versioned local-model collaboration idea from public tags.
begin;

alter table adme_ops.jobs drop constraint jobs_kind_check;
alter table adme_ops.jobs add constraint jobs_kind_check
  check(kind in('youtube_channel','youtube_daily','marketing_draft','youtube_claim','creator_affinity'));

create or replace function adme_ops.job_enabled(p_kind text) returns boolean
language sql stable security definer set search_path='' as $$
  select coalesce((select case
    when p_kind in('marketing_draft','creator_affinity') then llm_enabled
    when p_kind in('youtube_channel','youtube_daily','youtube_claim') then ingestion_enabled
    else false end from adme_ops.resource_controls where singleton),false);
$$;

create or replace function adme_ops.limit_job_enqueue() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if not adme_ops.job_enabled(new.kind) then raise sqlstate 'PT404' using message='feature disabled'; end if;
  if new.kind='marketing_draft' then
    perform adme_ops.require_quota('draft_day',new.owner_id::text,10,86400);
  elsif new.kind='creator_affinity' then
    perform adme_ops.require_quota('creator_affinity_day',new.owner_id::text,8,86400);
  elsif new.kind='youtube_claim' then
    perform adme_ops.require_quota('claim_day',new.owner_id::text,5,86400);
  elsif new.kind='youtube_channel' then
    perform adme_ops.require_quota('manual_channel_day',new.owner_id::text,10,86400);
  end if;
  return new;
end;
$$;

-- Route local-model usage through the existing bounded local_llm budget.
do $$
declare d text; changed int:=0;
begin
  for d in select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='adme_ops' and p.proname='ops_worker_claim_before49'
  loop
    if position('job.kind=''marketing_draft'' then ''local_llm''' in d)=0 then
      raise exception 'STOP: expected local-model provider budget branch not found';
    end if;
    execute replace(d,'job.kind=''marketing_draft'' then ''local_llm''',
      'job.kind in(''marketing_draft'',''creator_affinity'') then ''local_llm''');
    changed:=changed+1;
  end loop;
  if changed<>1 then raise exception 'STOP: expected one worker claim budget function, got %',changed; end if;
end; $$;

create schema adme_creator_affinity;
revoke all on schema adme_creator_affinity from public,anon,authenticated,service_role;
grant usage on schema adme_creator_affinity to authenticated;
create table adme_creator_affinity.ideas(
  id uuid primary key references adme_ops.jobs(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  candidate_ref text not null check(length(candidate_ref) between 1 and 120),
  source_version text not null check(source_version ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  unique(owner_id,candidate_ref,source_version)
);
alter table adme_creator_affinity.ideas enable row level security;
revoke all on adme_creator_affinity.ideas from public,anon,authenticated,service_role;

create function adme_creator_affinity.valid_output(p_output jsonb,p_source_version text,p_input text)
returns boolean language plpgsql immutable set search_path='' as $$
declare idea text; usage jsonb; tag text; found_tag boolean:=false;
begin
  if p_output is null or jsonb_typeof(p_output)<>'object' or
     (select count(*) from jsonb_object_keys(p_output))<>6 or
     exists(select 1 from jsonb_object_keys(p_output)k where k<>all(array['idea','model','promptVersion','runtimeVersion','sourceVersion','usage'])) then return false; end if;
  idea:=p_output->>'idea'; usage:=p_output->'usage';
  if jsonb_typeof(p_output->'idea')<>'string' or length(btrim(idea)) not between 40 and 300 or idea !~ '[가-힣]' or
     idea ~ '[0-9０-９]' or idea ~* 'https?://|www\.|[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}' or
     idea ~ '(전화|연락|이메일|메일|DM|URL|구독자|팔로워|조회|오디언스|시청자|고객|소비자|타깃|대상|매출|판매|성공|성과|효과|효능|성장|전환|수익|도달)' or
     p_output->>'model'<>'qwen3:1.7b-q4_K_M' or p_output->>'promptVersion'<>'creator-affinity-v1' or
     p_output->>'runtimeVersion'<>'ollama-qwen3-local-v2' or p_output->>'sourceVersion'<>p_source_version or
     jsonb_typeof(usage)<>'object' or (select count(*) from jsonb_object_keys(usage))<>3 or
     jsonb_typeof(usage->'inputTokens')<>'number' or jsonb_typeof(usage->'outputTokens')<>'number' or jsonb_typeof(usage->'durationNs')<>'number' or
     (usage->>'inputTokens') !~ '^[0-9]{1,4}$' or (usage->>'outputTokens') !~ '^[0-9]{1,3}$' or (usage->>'durationNs') !~ '^[0-9]{1,12}$' or
     (usage->>'inputTokens')::int>4096 or (usage->>'outputTokens')::int>650 or (usage->>'durationNs')::bigint>180000000000 then return false; end if;
  for tag in select jsonb_array_elements_text(coalesce(p_input::jsonb#>'{requester,categories}','[]'::jsonb)) union all
             select jsonb_array_elements_text(coalesce(p_input::jsonb#>'{requester,vibes}','[]'::jsonb)) union all
             select jsonb_array_elements_text(coalesce(p_input::jsonb#>'{requester,formats}','[]'::jsonb)) union all
             select jsonb_array_elements_text(coalesce(p_input::jsonb#>'{candidate,categories}','[]'::jsonb)) union all
             select jsonb_array_elements_text(coalesce(p_input::jsonb#>'{candidate,vibes}','[]'::jsonb)) union all
             select jsonb_array_elements_text(coalesce(p_input::jsonb#>'{candidate,formats}','[]'::jsonb)) loop
    if length(tag)>1 and strpos(idea,tag)>0 then found_tag:=true; exit; end if;
  end loop;
  return found_tag;
exception when others then return false;
end; $$;

create function adme_creator_affinity.safe_tags(p_tags jsonb) returns jsonb
language sql immutable set search_path='' as $$
  select coalesce(jsonb_agg(tag order by ordinal), '[]'::jsonb) from (
    select tag,min(ordinality) ordinal from (
      select left(value,50) tag,ordinality
      from jsonb_array_elements_text(case when jsonb_typeof(p_tags)='array' then p_tags else '[]'::jsonb end) with ordinality x(value,ordinality)
      where value ~ '^[가-힣A-Za-z][가-힣A-Za-z ·_-]{0,49}$'
    ) safe_values group by tag order by min(ordinality)
    limit 8
  ) cleaned;
$$;

create function adme_creator_affinity.create_idea(p_candidate text) returns uuid
language plpgsql security definer set search_path='' as $$
declare me public.creators; candidate public.creators; channel jsonb; source jsonb; v_version text; v_id uuid; v_candidate text; topics jsonb;
begin
  perform adme_privacy.enforce_actor();
  if auth.uid() is null or public.my_role() is distinct from 'creator' or not public.account_access() then raise insufficient_privilege; end if;
  if not adme_ops.job_enabled('creator_affinity') then raise sqlstate 'PT404' using message='feature disabled'; end if;
  if p_candidate is null or length(p_candidate) not between 1 and 120 then raise invalid_parameter_value; end if;
  select * into me from public.creators where owner_id=auth.uid() and coalesce(profile->>'is_demo','false')='false' limit 1;
  if not found or jsonb_typeof(me.profile->'categories')<>'array' and jsonb_typeof(me.profile->'vibes')<>'array' and jsonb_typeof(me.profile->'formats')<>'array' then
    raise sqlstate 'PT404' using message='creator profile unavailable';
  end if;
  if p_candidate ~ '^UC[A-Za-z0-9_-]{22}$' then
    select adme_ops.featured_youtube('',p_candidate,1)->0 into channel;
    if channel is null or channel='null'::jsonb or channel->>'creator_id' is not null then raise sqlstate 'PT404' using message='candidate unavailable'; end if;
    topics:=case when jsonb_typeof(channel#>'{metadata,topics}')='array' then channel#>'{metadata,topics}' else '[]'::jsonb end;
    source:=jsonb_build_object('requester',jsonb_build_object(
      'categories',adme_creator_affinity.safe_tags(me.profile->'categories'),'vibes',adme_creator_affinity.safe_tags(me.profile->'vibes'),'formats',adme_creator_affinity.safe_tags(me.profile->'formats')),
      'candidate',jsonb_build_object('categories',coalesce((select jsonb_agg(tag) from (select mapping.tag from (values
        ('뷰티·패션','Fashion'),('음식','Food'),('테크·게임','Technology'),('테크·게임','Video_game'),('건강·운동','Physical_fitness'),('건강·운동','Health'),('건강·운동','Sport'),('라이프스타일','Lifestyle_(sociology)'),('라이프스타일','Hobby'),('라이프스타일','Tourism'),('엔터테인먼트','Entertainment'),('엔터테인먼트','Film'),('엔터테인먼트','Music')) mapping(tag,topic)
        where exists(select 1 from jsonb_array_elements_text(topics)t where regexp_replace(t,'^.*/','')=mapping.topic) order by mapping.tag limit 5) matched),'[]'::jsonb),'vibes','[]'::jsonb,'formats','[]'::jsonb));
    v_candidate:=p_candidate;
  else
    select * into candidate from public.creators where id=adme_creator.resolve_reference(p_candidate) and owner_id is not null and owner_id<>auth.uid()
      and published and moderation_status='allowed' and coalesce(profile->>'is_demo','false')='false' and adme_creator.catalog_dto(public.creators) is not null;
    if not found then raise sqlstate 'PT404' using message='candidate unavailable'; end if;
    source:=jsonb_build_object('requester',jsonb_build_object(
      'categories',adme_creator_affinity.safe_tags(me.profile->'categories'),'vibes',adme_creator_affinity.safe_tags(me.profile->'vibes'),'formats',adme_creator_affinity.safe_tags(me.profile->'formats')),
      'candidate',jsonb_build_object('categories',adme_creator_affinity.safe_tags(candidate.profile->'categories'),
       'vibes',adme_creator_affinity.safe_tags(candidate.profile->'vibes'),'formats',adme_creator_affinity.safe_tags(candidate.profile->'formats')));
    v_candidate:=p_candidate;
  end if;
  if octet_length(source::text)>1300 or (jsonb_array_length(source#>'{requester,categories}')+jsonb_array_length(source#>'{requester,vibes}')+jsonb_array_length(source#>'{requester,formats}')+
      jsonb_array_length(source#>'{candidate,categories}')+jsonb_array_length(source#>'{candidate,vibes}')+jsonb_array_length(source#>'{candidate,formats}'))=0 then raise invalid_parameter_value; end if;
  v_version:=encode(sha256(convert_to(source::text,'UTF8')),'hex');
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':'||v_candidate||':'||v_version,0));
  select id into v_id from adme_creator_affinity.ideas where owner_id=auth.uid() and candidate_ref=v_candidate and source_version=v_version;
  if v_id is not null then return v_id; end if;
  insert into adme_ops.jobs(kind,owner_id,input) values('creator_affinity',auth.uid(),(source||jsonb_build_object('sourceVersion',v_version))::text) returning id into v_id;
  insert into adme_creator_affinity.ideas(id,owner_id,candidate_ref,source_version) values(v_id,auth.uid(),v_candidate,v_version);
  return v_id;
end; $$;

create function adme_creator_affinity.get_idea(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare i adme_creator_affinity.ideas; j adme_ops.jobs; result jsonb; state text;
begin
  perform adme_privacy.enforce_actor();
  if auth.uid() is null or public.my_role() is distinct from 'creator' or not public.account_access() then raise insufficient_privilege; end if;
  select * into i from adme_creator_affinity.ideas where id=p_id and owner_id=auth.uid();
  if not found then raise sqlstate 'PT404' using message='idea unavailable'; end if;
  perform adme_ops.require_quota('creator_affinity_poll',auth.uid()::text,60,60);
  select * into j from adme_ops.jobs where id=p_id and kind='creator_affinity';
  state:=case when j.status='done' then 'done' else j.status end;
  if state='done' and not adme_creator_affinity.valid_output(j.output,i.source_version,j.input) then state:='failed'; end if;
  result:=case when state='done' then j.output else null end;
  return jsonb_build_object('id',i.id,'status',state,'output',result);
end; $$;

do $$
declare d text;
begin
  d:=pg_get_functiondef('adme_ops.ops_worker_finish(text,uuid,uuid,jsonb,text,integer)'::regprocedure);
  execute replace(d,'CREATE OR REPLACE FUNCTION adme_ops.ops_worker_finish(', 'CREATE OR REPLACE FUNCTION adme_ops.ops_worker_finish_before_affinity(');
end; $$;
create or replace function adme_ops.ops_worker_finish(p_token text,p_id uuid,p_lease uuid,p_result jsonb,p_error text,p_elapsed int)
returns boolean language plpgsql security definer set search_path='' as $$
declare j adme_ops.jobs; i adme_creator_affinity.ideas;
begin
  perform adme_ops.verify_worker(p_token);
  select * into j from adme_ops.jobs where id=p_id and kind='creator_affinity' and status='running' and lease=p_lease and lease_until>now() for update;
  if found and p_error is null then
    select * into i from adme_creator_affinity.ideas where id=p_id;
    if not found or not adme_creator_affinity.valid_output(p_result,i.source_version,j.input) then
      return adme_ops.ops_worker_finish_before_affinity(p_token,p_id,p_lease,null,'MODEL_INVALID_OUTPUT',p_elapsed);
    end if;
  end if;
  return adme_ops.ops_worker_finish_before_affinity(p_token,p_id,p_lease,p_result,p_error,p_elapsed);
end; $$;

revoke all on function adme_creator_affinity.valid_output(jsonb,text,text),adme_creator_affinity.safe_tags(jsonb),adme_creator_affinity.create_idea(text),adme_creator_affinity.get_idea(uuid) from public,anon,authenticated,service_role;
revoke all on function adme_ops.ops_worker_finish_before_affinity(text,uuid,uuid,jsonb,text,int) from public,anon,authenticated,service_role;
create function public.creator_affinity_idea_create(p_candidate text) returns uuid language sql security invoker set search_path='' as $$select adme_creator_affinity.create_idea($1);$$;
create function public.creator_affinity_idea_get(p_id uuid) returns jsonb language sql security invoker set search_path='' as $$select adme_creator_affinity.get_idea($1);$$;
revoke all on function public.creator_affinity_idea_create(text),public.creator_affinity_idea_get(uuid) from public,anon,authenticated,service_role;
grant execute on function adme_creator_affinity.create_idea(text),adme_creator_affinity.get_idea(uuid),public.creator_affinity_idea_create(text),public.creator_affinity_idea_get(uuid) to authenticated;

notify pgrst,'reload schema';
commit;
