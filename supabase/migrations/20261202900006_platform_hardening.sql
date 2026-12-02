-- Platform hardening found by the independent audit: scheduled jobs, table privileges, shared anonymous rate bucket,
-- chat indexes/limits, bounded badge lookups and an actor check on the chat identity helper.
begin;

-- 1. Scheduled jobs that existed but never ran on the hosted project are recreated through the scheduler itself.
do $do$
declare j record;
begin
 if to_regclass('cron.job') is null then return; end if;
 for j in select jobname,schedule,command from cron.job where jobname in('adme-rate-cleanup','adme-product-conditions-cleanup','adme-saved-search-alerts','adme-deadline-reminders') loop
  perform cron.unschedule(j.jobname);
  perform cron.schedule(j.jobname,j.schedule,j.command);
 end loop;
 -- Unpaid checkout attempts do not stay pending forever.
 perform cron.unschedule('adme-orders-expire') where exists(select 1 from cron.job where jobname='adme-orders-expire');
 perform cron.schedule('adme-orders-expire','25 20 * * *',$c$update public.orders set status='cancelled' where status='pending' and created_at<now()-interval '7 days'$c$);
end $do$;

-- 2. TRUNCATE and structural privileges are never needed by API roles; anonymous visitors never write directly.
revoke truncate,references,trigger on all tables in schema public from anon,authenticated;
revoke insert,update,delete on all tables in schema public from anon;
alter default privileges for role postgres in schema public revoke truncate,references,trigger on tables from anon,authenticated;

-- 3. Anonymous callers are limited per client instead of through one shared bucket.
do $do$
declare d text; needle text:=$q$  start_at := to_timestamp(floor(extract(epoch from statement_timestamp())/p_window)*p_window);$q$;
begin
 d:=pg_get_functiondef('adme_ops.take_quota(text,text,integer,integer,integer)'::regprocedure);
 if position(needle in d)=0 then raise exception 'STOP: quota function changed'; end if;
 d:=replace(d,needle,$q$  if p_subject='anonymous' then
    p_subject:='ip:'||md5(coalesce(nullif(btrim(coalesce(nullif(current_setting('request.headers',true),'')::jsonb->>'x-real-ip',split_part(nullif(current_setting('request.headers',true),'')::jsonb->>'x-forwarded-for',',',1))),''),'unknown'));
  end if;
$q$||needle);
 execute d;
end $do$;

-- 4. Chat: indexes for the list and the room, and a bounded list.
create index if not exists direct_threads_owner_last on adme_messaging.direct_threads(owner_id,last_message_at desc);
create index if not exists direct_threads_requester_last on adme_messaging.direct_threads(requester_id,last_message_at desc);
create index if not exists direct_messages_thread_created on adme_messaging.direct_messages(thread_id,created_at desc,id desc);
create index if not exists direct_reads_user on adme_messaging.direct_reads(user_id);
create index if not exists direct_thread_prefs_user on adme_messaging.direct_thread_prefs(user_id);
do $do$
declare d text; needle text:=$q$and (pr.hidden_at is null or t.last_message_at>pr.hidden_at)$q$;
begin
 d:=pg_get_functiondef('adme_messaging.direct_list()'::regprocedure);
 if position(needle in d)=0 then raise exception 'STOP: chat list changed'; end if;
 execute replace(d,needle,needle||' order by t.last_message_at desc limit 100');
end $do$;

-- 5. The chat identity helper only answers for the caller.
do $do$
declare d text; needle text:=$q$ select * into t from adme_messaging.direct_threads where id=p_thread and p_actor in(owner_id,requester_id);$q$;
begin
 d:=pg_get_functiondef('adme_messaging.direct_identity(uuid,uuid)'::regprocedure);
 if position(needle in d)=0 then raise exception 'STOP: chat identity changed'; end if;
 execute replace(d,needle,$q$ if p_actor is distinct from auth.uid() then raise insufficient_privilege; end if;
$q$||needle);
end $do$;

-- 6. Bulk ad messages are rate limited per advertiser (replays of a stored send stay free).
do $do$
declare d text; needle text:=$q$ insert into adme_bulk.sends(owner_id,send_key,body,campaign_id,requested)$q$;
begin
 d:=pg_get_functiondef('adme_bulk.send(uuid,text[],text,uuid)'::regprocedure);
 if position(needle in d)=0 then raise exception 'STOP: bulk send changed'; end if;
 execute replace(d,needle,$q$ perform adme_ops.require_quota('bulk_send',actor::text,300,3600,array_length(p_creator_refs,1));
$q$||needle);
end $do$;

-- 7. Badge lookups are bounded.
create or replace function public.creator_service_badges(p_creator_refs text[]) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(requested.ref,jsonb_build_object(
  'verified',coalesce(adme_creator.example_creator(c) and c.profile->>'example_badge' in('verified','hot'),false)
   or exists(select 1 from adme_ops.channel_claims cl where cl.owner_id=c.owner_id and cl.verified_at is not null and cl.consent_at is not null))),'{}'::jsonb)
 from unnest(case when cardinality(coalesce(p_creator_refs,'{}'))<=200 then coalesce(p_creator_refs,'{}') else '{}'::text[] end) as requested(ref)
 join public.creators c on c.id=adme_creator.resolve_reference(requested.ref)
 where c.published and c.owner_id is not null
$$;

notify pgrst,'reload schema';
commit;
