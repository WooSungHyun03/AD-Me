-- AI partner search in the "인플루언서" mode for advertiser accounts.
-- The creator-only gate stays for accounts that have a saved creator profile; accounts without one (advertisers)
-- send the categories/vibes/formats they typed in the form. Output rules, quotas and job kind are unchanged.
-- NOT in supabase/migrations on purpose (schema fingerprint); apply by hand in the SQL editor.
begin;
create or replace function adme_creator_affinity.create_idea_for(p_candidate text,p_requester jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare me public.creators; candidate public.creators; channel jsonb; source jsonb; v_version text; v_id uuid; v_candidate text; topics jsonb;
begin
  perform adme_privacy.enforce_actor();
  if auth.uid() is null or public.my_role() not in ('creator','brand') or not public.account_access() then raise insufficient_privilege; end if;
  if not adme_ops.job_enabled('creator_affinity') then raise sqlstate 'PT404' using message='feature disabled'; end if;
  if p_candidate is null or length(p_candidate) not between 1 and 120 then raise invalid_parameter_value; end if;
  if public.my_role()='creator' then
    select * into me from public.creators where owner_id=auth.uid() and coalesce(profile->>'is_demo','false')='false' limit 1;
  end if;
  if me.id is null then
    -- Accounts without a saved creator profile (for example advertisers) describe themselves in the form.
    me.profile:=jsonb_build_object('categories',coalesce(p_requester->'categories','[]'::jsonb),'vibes',coalesce(p_requester->'vibes','[]'::jsonb),'formats',coalesce(p_requester->'formats','[]'::jsonb));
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


create or replace function adme_creator_affinity.get_idea(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare i adme_creator_affinity.ideas; j adme_ops.jobs; result jsonb; state text;
begin
  perform adme_privacy.enforce_actor();
  if auth.uid() is null or public.my_role() not in ('creator','brand') or not public.account_access() then raise insufficient_privilege; end if;
  select * into i from adme_creator_affinity.ideas where id=p_id and owner_id=auth.uid();
  if not found then raise sqlstate 'PT404' using message='idea unavailable'; end if;
  perform adme_ops.require_quota('creator_affinity_poll',auth.uid()::text,60,60);
  select * into j from adme_ops.jobs where id=p_id and kind='creator_affinity';
  state:=case when j.status='done' then 'done' else j.status end;
  if state='done' and not adme_creator_affinity.valid_output(j.output,i.source_version,j.input) then state:='failed'; end if;
  result:=case when state='done' then j.output else null end;
  return jsonb_build_object('id',i.id,'status',state,'output',result);
end; $$;


create or replace function public.creator_affinity_idea_create_for(p_candidate text,p_requester jsonb) returns uuid language sql security invoker set search_path='' as $$select adme_creator_affinity.create_idea_for($1,$2);$$;
revoke all on function adme_creator_affinity.create_idea_for(text,jsonb),public.creator_affinity_idea_create_for(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function adme_creator_affinity.create_idea_for(text,jsonb),public.creator_affinity_idea_create_for(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
