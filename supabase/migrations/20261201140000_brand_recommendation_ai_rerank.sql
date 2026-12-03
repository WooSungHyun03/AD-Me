-- AI reranking is strictly downstream of the existing rule-based eligibility gate.
begin;

alter table adme_ops.jobs drop constraint jobs_kind_check;
alter table adme_ops.jobs add constraint jobs_kind_check
  check(kind in('youtube_channel','youtube_daily','marketing_draft','youtube_claim','creator_affinity','brand_recommendation'));

create or replace function adme_ops.job_enabled(p_kind text) returns boolean
language sql stable security definer set search_path='' as $$
  select coalesce((select case
    when p_kind in('marketing_draft','creator_affinity','brand_recommendation') then llm_enabled
    when p_kind in('youtube_channel','youtube_daily','youtube_claim') then ingestion_enabled
    else false end from adme_ops.resource_controls where singleton),false);
$$;

create or replace function adme_ops.limit_job_enqueue() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if not adme_ops.job_enabled(new.kind) then raise sqlstate 'PT404' using message='feature disabled'; end if;
  if new.kind='marketing_draft' then perform adme_ops.require_quota('draft_day',new.owner_id::text,10,86400);
  elsif new.kind='creator_affinity' then perform adme_ops.require_quota('creator_affinity_day',new.owner_id::text,8,86400);
  elsif new.kind='brand_recommendation' then perform adme_ops.require_quota('brand_recommendation_day',new.owner_id::text,5,86400);
  elsif new.kind='youtube_claim' then perform adme_ops.require_quota('claim_day',new.owner_id::text,5,86400);
  elsif new.kind='youtube_channel' then perform adme_ops.require_quota('manual_channel_day',new.owner_id::text,10,86400);
  end if;
  return new;
end; $$;

do $$
declare d text; changed int:=0;
begin
  for d in select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='adme_ops' and p.proname='ops_worker_claim_before49'
  loop
    if position('job.kind in(''marketing_draft'',''creator_affinity'') then ''local_llm''' in d)=0 then
      raise exception 'STOP: expected 14B local-model budget branch not found';
    end if;
    execute replace(d,'job.kind in(''marketing_draft'',''creator_affinity'') then ''local_llm''',
      'job.kind in(''marketing_draft'',''creator_affinity'',''brand_recommendation'') then ''local_llm''');
    changed:=changed+1;
  end loop;
  if changed<>1 then raise exception 'STOP: expected one worker budget function, got %',changed; end if;
end; $$;

-- Preserve historical completed outputs while allowing the new pair for future jobs.
do $$
declare d text; changed int:=0; needle text; replacement text;
begin
  d:=pg_get_functiondef('adme_product_conditions.valid_result(jsonb,adme_product_conditions.requests)'::regprocedure);
  -- Match the stored body of 20261124020115 verbatim (line endings normalised first).
  d:=replace(d,E'\r\n',E'\n');
  needle:=$n$or p->>'runtimeVersion'is distinct from 'ollama-qwen3-local-v2'
 or p->>'model'is distinct from 'qwen3:1.7b-q4_K_M'or p->'requiresConfirmation'$n$;
  replacement:=$n$or not coalesce((p->>'model'='qwen3:1.7b-q4_K_M' and p->>'runtimeVersion'='ollama-qwen3-local-v2')
   or (p->>'model'='qwen3:14b-q4_K_M' and p->>'runtimeVersion'='ollama-qwen3-14b-gpu-v3'),false)
 or p->'requiresConfirmation'$n$;
  if position(needle in d)=0 then raise exception 'STOP: product condition provenance validator changed'; end if;
  d:=replace(d,needle,replacement);execute d;changed:=changed+1;

  d:=pg_get_functiondef('adme_creator_affinity.valid_output(jsonb,text,text)'::regprocedure);
  needle:=$n$p_output->>'model'<>'qwen3:1.7b-q4_K_M' or p_output->>'promptVersion'<>'creator-affinity-v1' or
     p_output->>'runtimeVersion'<>'ollama-qwen3-local-v2' or p_output->>'sourceVersion'<>p_source_version$n$;
  replacement:=$n$not ((p_output->>'model'='qwen3:1.7b-q4_K_M'and p_output->>'runtimeVersion'='ollama-qwen3-local-v2')or(p_output->>'model'='qwen3:14b-q4_K_M'and p_output->>'runtimeVersion'='ollama-qwen3-14b-gpu-v3')) or p_output->>'promptVersion'<>'creator-affinity-v1' or p_output->>'sourceVersion'<>p_source_version$n$;
  if position(needle in d)=0 then raise exception 'STOP: creator affinity provenance validator changed'; end if;
  d:=replace(d,needle,replacement);execute d;changed:=changed+1;
  if changed<>2 then raise exception 'STOP: unexpected validators changed'; end if;
end; $$;

do $$
declare d text; old_limit text:='180000000000'; new_limit text:='240000000000';
begin
  d:=pg_get_functiondef('adme_product_conditions.valid_result(jsonb,adme_product_conditions.requests)'::regprocedure);
  if position(old_limit in d)=0 then raise exception 'STOP: product duration bound changed'; end if;
  execute replace(d,old_limit,new_limit);
  d:=pg_get_functiondef('adme_creator_affinity.valid_output(jsonb,text,text)'::regprocedure);
  if position(old_limit in d)=0 then raise exception 'STOP: creator affinity duration bound changed'; end if;
  execute replace(d,old_limit,new_limit);
end; $$;

create schema adme_brand_recommendations;
revoke all on schema adme_brand_recommendations from public,anon,authenticated,service_role;
grant usage on schema adme_brand_recommendations to authenticated;
create table adme_brand_recommendations.requests(
  id uuid primary key references adme_ops.jobs(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  source_version text not null check(source_version ~ '^[a-f0-9]{64}$'),
  source jsonb not null check(jsonb_typeof(source)='object' and octet_length(source::text)<=12000),
  created_at timestamptz not null default now(),
  unique(owner_id,source_version)
);
alter table adme_brand_recommendations.requests enable row level security;
revoke all on adme_brand_recommendations.requests from public,anon,authenticated,service_role;

create function adme_brand_recommendations.public_name(p_name text) returns text
language sql immutable set search_path='' as $$
  select left(btrim(regexp_replace(regexp_replace(regexp_replace(coalesce(p_name,''),'[\w.+-]+@[\w-]+\.[\w.-]+','', 'g'),'(?:\+?82[-\s]?)?0?1[016789][-.\s]?\d{3,4}[-.\s]?\d{4}','', 'g'),'https?://\S+|www\.\S+','', 'gi')),80);
$$;

create function adme_brand_recommendations.valid_output(p_output jsonb,p_source_version text,p_source jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare item jsonb; candidate jsonb; reason text; rest text; ident text; tag text; seen text[]:=array[]::text[]; facts jsonb; grounded boolean;
begin
  if p_output is null or jsonb_typeof(p_output)<>'object' or octet_length(p_output::text)>12000 or
    (select count(*) from jsonb_object_keys(p_output))<>6 or
    exists(select 1 from jsonb_object_keys(p_output)k where k<>all(array['items','model','promptVersion','runtimeVersion','sourceVersion','usage'])) then return false; end if;
  if p_output->>'model' not in('qwen3:1.7b-q4_K_M','qwen3:14b-q4_K_M') or
    not ((p_output->>'model'='qwen3:1.7b-q4_K_M' and p_output->>'runtimeVersion'='ollama-qwen3-local-v2') or
         (p_output->>'model'='qwen3:14b-q4_K_M' and p_output->>'runtimeVersion'='ollama-qwen3-14b-gpu-v3')) or
    p_output->>'promptVersion'<>'brand-recommendation-v1' or p_output->>'sourceVersion'<>p_source_version or
    jsonb_typeof(p_output->'items')<>'array' or jsonb_array_length(p_output->'items')<>jsonb_array_length(p_source->'candidates') or
    jsonb_typeof(p_output->'usage')<>'object' or (select count(*) from jsonb_object_keys(p_output->'usage'))<>3 then return false; end if;
  if jsonb_typeof(p_output#>'{usage,inputTokens}')<>'number' or jsonb_typeof(p_output#>'{usage,outputTokens}')<>'number' or jsonb_typeof(p_output#>'{usage,durationNs}')<>'number' or
    (p_output#>>'{usage,inputTokens}') !~ '^[0-9]{1,4}$' or (p_output#>>'{usage,outputTokens}') !~ '^[0-9]{1,3}$' or (p_output#>>'{usage,durationNs}') !~ '^[0-9]{1,12}$' or
    (p_output#>>'{usage,inputTokens}')::int>4096 or (p_output#>>'{usage,outputTokens}')::int>650 or (p_output#>>'{usage,durationNs}')::bigint>240000000000 then return false; end if;
  for item in select value from jsonb_array_elements(p_output->'items') loop
    if jsonb_typeof(item)<>'object' or (select count(*) from jsonb_object_keys(item))<>2 or exists(select 1 from jsonb_object_keys(item)k where k<>all(array['id','reason'])) then return false; end if;
    ident:=item->>'id'; reason:=item->>'reason';
    if jsonb_typeof(item->'id')<>'string' or jsonb_typeof(item->'reason')<>'string' or length(btrim(reason)) not between 20 and 180 or
      reason !~ '[가-힣]' or ident=any(seen) then return false; end if;
    select value into candidate from jsonb_array_elements(p_source->'candidates') where value->>'id'=ident;
    if candidate is null then return false; end if;
    -- The candidate's own name may contain digits or listed words; judge the rest of the sentence.
    rest:=replace(reason,candidate->>'name',' ');
    if rest ~ '[0-9０-９]' or rest ~* 'https?://|www\.|[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}' or
      rest ~ '(구독자|팔로워|조회수|오디언스|시청자|고객|소비자|연락|전화|이메일|메일|DM|URL|매출)' or
      rest ~ '(^|[^가-힣])(성과|효과|효능|성공|성장률)' then return false; end if;
    -- An advertiser preference is not a candidate trait unless the candidate really lists it.
    if exists(select 1 from jsonb_array_elements_text(coalesce(p_source->'brief'->'preferences','[]'::jsonb)) want
      where strpos(rest,want)>0 and not coalesce(candidate->'vibes','[]'::jsonb) ? want) then return false; end if;
    if strpos(reason,candidate->>'name')=0 then return false; end if;
    facts:=p_source->'brief'; grounded:=false;
    for tag in select jsonb_array_elements_text(coalesce(facts->'preferences','[]'::jsonb)) union all
      select facts->>'category' union all select facts->>'format' union all
      select candidate->>'name' union all
      select jsonb_array_elements_text(coalesce(candidate->'categories','[]'::jsonb)) union all
      select jsonb_array_elements_text(coalesce(candidate->'vibes','[]'::jsonb)) union all
      select jsonb_array_elements_text(coalesce(candidate->'formats','[]'::jsonb)) loop
      if tag is not null and length(tag)>1 and strpos(reason,tag)>0 then grounded:=true;exit;end if;
    end loop;
    if not grounded then return false; end if;
    seen:=array_append(seen,ident);
  end loop;
  return cardinality(seen)=jsonb_array_length(p_source->'candidates') and
    (select count(distinct value->>'id') from jsonb_array_elements(p_source->'candidates'))=cardinality(seen);
exception when others then return false;
end; $$;

create function adme_brand_recommendations.create_request(
  p_refs text[],p_channels text[],p_category text,p_budget integer,p_category_policy text,p_budget_policy text,p_format text,p_preferences text[]
) returns uuid language plpgsql security definer set search_path='' as $$
declare ref text; c public.creators; dto jsonb; ch adme_ops.channels; topic_names text[]; category_values text[]; source jsonb; candidates jsonb:='[]'::jsonb; brief jsonb; version text; result_id uuid; price numeric; follower numeric; views jsonb;
begin
  perform adme_privacy.enforce_actor();
  if auth.uid() is null or public.my_role() is distinct from 'brand' or not public.account_access() then raise insufficient_privilege; end if;
  if not adme_ops.job_enabled('brand_recommendation') then raise sqlstate 'PT404' using message='feature disabled'; end if;
  if p_refs is null or p_channels is null or cardinality(p_refs)>6 or cardinality(p_channels)>6 or cardinality(p_refs)+cardinality(p_channels)=0 or
    cardinality(p_refs)<>(select count(distinct x) from unnest(p_refs)x) or cardinality(p_channels)<>(select count(distinct x) from unnest(p_channels)x) or
    p_category not in('뷰티·패션','음식','테크·게임','건강·운동','라이프스타일','엔터테인먼트') or
    p_budget not between 10000 and 100000000 or p_category_policy not in('hard','soft') or p_budget_policy not in('hard','soft') or
    p_format not in('','숏폼','제품 리뷰','브이로그','언박싱','튜토리얼','PPL','화보') or coalesce(cardinality(p_preferences),0)>8 or
    exists(select 1 from unnest(coalesce(p_preferences,array[]::text[]))v where v !~ '^[가-힣A-Za-z][가-힣A-Za-z ·_-]{0,49}$') then raise invalid_parameter_value; end if;
  category_values:=case p_category when '뷰티·패션' then array['뷰티','패션'] when '음식' then array['푸드'] when '테크·게임' then array['테크','게임'] when '건강·운동' then array['피트니스'] when '라이프스타일' then array['라이프스타일','여행'] else array['엔터테인먼트'] end;
  topic_names:=case p_category when '뷰티·패션' then array['Fashion'] when '음식' then array['Food'] when '테크·게임' then array['Technology','Video_game'] when '건강·운동' then array['Physical_fitness','Health','Sport'] when '라이프스타일' then array['Lifestyle_(sociology)','Hobby','Tourism'] else array['Entertainment','Film','Music'] end;
  brief:=jsonb_build_object('category',p_category,'format',p_format,'preferences',adme_creator_affinity.safe_tags(to_jsonb(coalesce(p_preferences,array[]::text[]))));
  foreach ref in array p_refs loop
    select * into c from public.creators where id=adme_creator.resolve_reference(ref) and owner_id is not null and owner_id<>auth.uid()
      and published and moderation_status='allowed' and coalesce(profile->>'is_demo','false')='false' and profile->>'is_available'='true';
    if not found then continue; end if;
    dto:=adme_creator.catalog_dto(c);
    if dto is null then continue; end if;
    if p_category_policy='hard' and not exists(select 1 from jsonb_array_elements_text(dto->'categories')v where v=any(category_values)) then continue; end if;
    if p_budget_policy='hard' then
      if jsonb_typeof(dto->'price_min_krw')<>'number' then continue; end if;
      price:=(dto->>'price_min_krw')::numeric;if price>p_budget then continue;end if;
    end if;
    follower:=case when jsonb_typeof(dto->'followers')='number' then (dto->>'followers')::numeric else null end;
    candidates:=candidates||jsonb_build_array(jsonb_build_object('id',adme_creator.public_reference(c.id),'kind','registered',
      'name',adme_brand_recommendations.public_name(dto->>'name'),'categories',adme_creator_affinity.safe_tags(dto->'categories'),
      'vibes',adme_creator_affinity.safe_tags(dto->'vibes'),'formats',adme_creator_affinity.safe_tags(dto->'formats'),
      'subscribers',follower,'averageViews',null));
  end loop;
  foreach ref in array p_channels loop
    if ref !~ '^UC[A-Za-z0-9_-]{22}$' then continue; end if;
    select * into ch from adme_ops.channels where channel_id=ref and review<>'rejected' and adme_ops.channel_fresh(channel_id)
      and exists(select 1 from adme_ops.featured_channel_ids fi where fi.channel_id=ref)
      and not exists(select 1 from adme_ops.channel_claims claim join public.creators creator on creator.owner_id=claim.owner_id
        where claim.channel_id=ref and claim.verified_at is not null and claim.consent_at is not null and creator.published
          and coalesce(creator.profile->>'is_demo','false')='false' and adme_creator.catalog_dto(creator)is not null);
    if not found then continue; end if;
    if not exists(select 1 from jsonb_array_elements_text(case when jsonb_typeof(ch.metadata->'topics')='array' then ch.metadata->'topics' else '[]'::jsonb end)t where regexp_replace(t,'^.*/','')=any(topic_names)) then continue; end if;
    views:=adme_ops.video_view_summary(ch.videos);
    candidates:=candidates||jsonb_build_array(jsonb_build_object('id',ch.channel_id,'kind','directory',
      'name',adme_brand_recommendations.public_name(ch.title),'categories',jsonb_build_array(p_category),'vibes','[]'::jsonb,'formats','[]'::jsonb,
      'subscribers',case when ch.subscriber_count between 0 and 9007199254740991 then ch.subscriber_count else null end,
      'averageViews',(views->>'average_views')::numeric));
  end loop;
  if jsonb_array_length(candidates)=0 then raise sqlstate 'PT404' using message='no eligible candidates'; end if;
  source:=jsonb_build_object('brief',brief,'candidates',candidates);
  if octet_length(source::text)>11000 then raise invalid_parameter_value; end if;
  version:=encode(sha256(convert_to(source::text,'UTF8')),'hex');
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':'||version,0));
  select id into result_id from adme_brand_recommendations.requests where owner_id=auth.uid() and source_version=version;
  if result_id is not null then return result_id; end if;
  insert into adme_ops.jobs(kind,owner_id,input) values('brand_recommendation',auth.uid(),'brand-recommendation-v1:'||version) returning id into result_id;
  source:=source||jsonb_build_object('sourceVersion',version);
  insert into adme_brand_recommendations.requests(id,owner_id,source_version,source) values(result_id,auth.uid(),version,source);
  return result_id;
end; $$;

create function adme_brand_recommendations.get_request(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare r adme_brand_recommendations.requests; j adme_ops.jobs; state text; result jsonb;
begin
  perform adme_privacy.enforce_actor();
  if auth.uid() is null or public.my_role() is distinct from 'brand' or not public.account_access() then raise insufficient_privilege; end if;
  select * into r from adme_brand_recommendations.requests where id=p_id and owner_id=auth.uid();
  if not found then raise sqlstate 'PT404' using message='recommendation unavailable'; end if;
  perform adme_ops.require_quota('brand_recommendation_poll',auth.uid()::text,60,60);
  select * into j from adme_ops.jobs where id=p_id and kind='brand_recommendation';
  state:=j.status;
  if state='done' and not adme_brand_recommendations.valid_output(j.output,r.source_version,r.source) then state:='failed'; end if;
  result:=case when state='done' then j.output else null end;
  return jsonb_build_object('id',r.id,'status',state,'candidateIds',
    (select coalesce(jsonb_agg(value->>'id' order by ordinality),'[]'::jsonb) from jsonb_array_elements(r.source->'candidates') with ordinality candidates(value,ordinality)),
    'output',result);
end; $$;

do $$
declare d text;
begin
  d:=pg_get_functiondef('adme_ops.ops_worker_claim(text)'::regprocedure);
  execute replace(d,'CREATE OR REPLACE FUNCTION adme_ops.ops_worker_claim(', 'CREATE OR REPLACE FUNCTION adme_ops.ops_worker_claim_before_recommendation(');
end; $$;
create or replace function adme_ops.ops_worker_claim(p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; r adme_brand_recommendations.requests;
begin
  result:=adme_ops.ops_worker_claim_before_recommendation(p_token);
  if result is null or result->>'kind'<>'brand_recommendation' then return result; end if;
  select * into r from adme_brand_recommendations.requests where id=(result->>'id')::uuid;
  if not found or not adme_ops.job_enabled('brand_recommendation') then return null; end if;
  return result||jsonb_build_object('recommendationSource',r.source,'sourceVersion',r.source_version);
end; $$;

do $$
declare d text;
begin
  d:=pg_get_functiondef('adme_ops.ops_worker_finish(text,uuid,uuid,jsonb,text,integer)'::regprocedure);
  execute replace(d,'CREATE OR REPLACE FUNCTION adme_ops.ops_worker_finish(', 'CREATE OR REPLACE FUNCTION adme_ops.ops_worker_finish_before_recommendation(');
end; $$;
create or replace function adme_ops.ops_worker_finish(p_token text,p_id uuid,p_lease uuid,p_result jsonb,p_error text,p_elapsed int)
returns boolean language plpgsql security definer set search_path='' as $$
declare j adme_ops.jobs; r adme_brand_recommendations.requests;
begin
  perform adme_ops.verify_worker(p_token);
  select * into j from adme_ops.jobs where id=p_id and kind='brand_recommendation' and status='running' and lease=p_lease and lease_until>now() for update;
  if found and p_error is null then
    select * into r from adme_brand_recommendations.requests where id=p_id;
    if not found or not adme_brand_recommendations.valid_output(p_result,r.source_version,r.source) then
      return adme_ops.ops_worker_finish_before_recommendation(p_token,p_id,p_lease,null,'RECOMMENDATION_INVALID_OUTPUT',p_elapsed);
    end if;
  end if;
  return adme_ops.ops_worker_finish_before_recommendation(p_token,p_id,p_lease,p_result,p_error,p_elapsed);
end; $$;

create function public.brand_recommendation_create(p_refs text[],p_channels text[],p_category text,p_budget integer,p_category_policy text,p_budget_policy text,p_format text,p_preferences text[]) returns uuid
language sql security invoker set search_path='' as $$select adme_brand_recommendations.create_request($1,$2,$3,$4,$5,$6,$7,$8);$$;
create function public.brand_recommendation_get(p_id uuid) returns jsonb
language sql security invoker set search_path='' as $$select adme_brand_recommendations.get_request($1);$$;
revoke all on function adme_brand_recommendations.public_name(text),adme_brand_recommendations.valid_output(jsonb,text,jsonb),adme_brand_recommendations.create_request(text[],text[],text,int,text,text,text,text[]),adme_brand_recommendations.get_request(uuid) from public,anon,authenticated,service_role;
revoke all on function adme_ops.ops_worker_claim_before_recommendation(text),adme_ops.ops_worker_finish_before_recommendation(text,uuid,uuid,jsonb,text,int) from public,anon,authenticated,service_role;
revoke all on function public.brand_recommendation_create(text[],text[],text,integer,text,text,text,text[]),public.brand_recommendation_get(uuid) from public,anon,authenticated,service_role;
grant execute on function adme_brand_recommendations.create_request(text[],text[],text,int,text,text,text,text[]),adme_brand_recommendations.get_request(uuid),public.brand_recommendation_create(text[],text[],text,integer,text,text,text,text[]),public.brand_recommendation_get(uuid) to authenticated;

notify pgrst,'reload schema';
commit;
