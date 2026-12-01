-- The model runs on the operator's own machine, so AI generation has no daily cap.
-- External YouTube API limits stay unchanged. Additive: earlier migrations are untouched.
begin;
create or replace function adme_ops.limit_job_enqueue() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if not adme_ops.job_enabled(new.kind) then raise sqlstate 'PT404' using message='feature disabled'; end if;
  if new.kind='youtube_claim' then perform adme_ops.require_quota('claim_day',new.owner_id::text,5,86400);
  elsif new.kind='youtube_channel' then perform adme_ops.require_quota('manual_channel_day',new.owner_id::text,10,86400);
  end if;
  return new;
end; $$;

-- Remove the shared local_llm budget from the worker claim, keeping the YouTube one.
do $$
declare d text; head_needle text:='retry:=adme_ops.take_quota(''provider_day'',provider,';
  tail_needle text:=',86400,cost);'; changed int:=0;
begin
  for d in select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='adme_ops' and p.proname='ops_worker_claim_before49'
  loop
    if (length(d)-length(replace(d,head_needle,'')))<>length(head_needle)
      or (length(d)-length(replace(d,tail_needle,'')))<>length(tail_needle) then
      raise exception 'STOP: unexpected worker budget statement';
    end if;
    d:=replace(d,head_needle,'retry:=case when provider=''local_llm'' then 0 else adme_ops.take_quota(''provider_day'',provider,');
    execute replace(d,tail_needle,',86400,cost) end;');
    changed:=changed+1;
  end loop;
  if changed<>1 then raise exception 'STOP: expected one worker claim function, got %',changed; end if;
end; $$;
-- Drop the per-user "3 drafts per hour" rule (drafts and product condition requests).
-- The waiting-queue ceiling stays: it protects the single local worker from a backlog.
do $$
declare d text:=pg_get_functiondef('adme_ops.ops_draft_create(text)'::regprocedure); changed text;
begin
  changed:=regexp_replace(d,'\s+or\s+\(select count\(\*\) from adme_ops\.jobs where owner_id=v_owner[^\n]*interval ''1 hour''\)>=3','');
  if changed=d then raise exception 'STOP: expected the hourly draft rule'; end if;
  execute changed;
end; $$;
commit;
