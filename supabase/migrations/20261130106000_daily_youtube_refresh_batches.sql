-- Refresh the full eligible directory daily, with bounded resumable jobs.
begin;
create or replace function adme_ops.daily_tick() returns void language plpgsql set search_path='' as $$
declare local_now timestamp:=now() at time zone 'Asia/Seoul';
begin
 delete from adme_ops.channels where fetched_at<=now()-interval '29 days' or expires_at<=now();
 delete from adme_ops.jobs where created_at<=now()-interval '14 days';
 if local_now::time>=time '04:00' then
  insert into adme_ops.jobs(kind,input)values('youtube_daily',local_now::date::text)on conflict do nothing;
  insert into adme_ops.jobs(kind,input,checkpoint)
  select 'youtube_daily',local_now::date::text||':refresh:'||batch,
   jsonb_build_object('version',1,'candidates',jsonb_agg(channel_id order by channel_id),'completed','[]'::jsonb)
  from (
   select channel_id,(row_number()over(order by channel_id)-1)/25 as batch
   from adme_ops.channels
   where review<>'rejected' and not adme_ops.source_deleted(channel_id)
    and (fetched_at at time zone 'Asia/Seoul')::date<local_now::date
   order by channel_id limit 1000
  ) channels group by batch on conflict do nothing;
 end if;
end;
$$;
do $$
declare definition text:=pg_get_functiondef('adme_ops.worker_checkpoint(text,uuid,uuid,jsonb,jsonb)'::regprocedure);
needle text:='where adme_ops.channel_fresh(value#>>''{}'')';
begin
 if strpos(definition,needle)=0 then raise exception 'Unexpected checkpoint freshness rule';end if;
 execute replace(definition,needle,needle||' and j.kind<>''youtube_daily''');
end;
$$;
notify pgrst,'reload schema';
commit;
