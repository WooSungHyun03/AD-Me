begin;
create table public.creator_collabs(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles(id) on delete cascade,
 title text not null check(length(btrim(title)) between 1 and 80), description text not null check(length(btrim(description)) between 1 and 2000),
 categories text[] not null check(cardinality(categories) between 1 and 3), format text not null check(length(btrim(format)) between 1 and 80),
 recruit_until date not null, status text not null default 'open' check(status in ('open','closed')), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(categories <@ array['게임','교육','라이프스타일','뷰티','엔터테인먼트','여행','테크','패션','푸드','피트니스']::text[]),
 check(adme_creator.safe_public_text(title) and adme_creator.safe_public_text(description) and adme_creator.safe_public_text(format))
);
alter table public.creator_collabs enable row level security;
create policy creator_collabs_public_read on public.creator_collabs for select to anon,authenticated using(status='open' or owner_id=auth.uid());
create policy creator_collabs_owner_insert on public.creator_collabs for insert to authenticated with check(owner_id=auth.uid() and public.account_access() and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='creator'));
create policy creator_collabs_owner_update on public.creator_collabs for update to authenticated using(owner_id=auth.uid() and public.account_access()) with check(owner_id=auth.uid() and public.account_access());
create policy creator_collabs_owner_delete on public.creator_collabs for delete to authenticated using(owner_id=auth.uid());
revoke all on public.creator_collabs from public,anon,authenticated,service_role;
grant select(id,title,description,categories,format,recruit_until,status,created_at,updated_at) on public.creator_collabs to anon,authenticated;
grant insert(owner_id,title,description,categories,format,recruit_until) on public.creator_collabs to authenticated;
grant update(title,description,categories,format,recruit_until,status,updated_at) on public.creator_collabs to authenticated;
grant delete on public.creator_collabs to authenticated;
grant all on public.creator_collabs to service_role;
create index creator_collabs_directory on public.creator_collabs(status,recruit_until desc,created_at desc);
create function public.creator_collab_owned(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$select auth.uid() is not null and exists(select 1 from public.creator_collabs c where c.id=p_id and c.owner_id=auth.uid())$$;
revoke all on function public.creator_collab_owned(uuid) from public,anon,authenticated,service_role;grant execute on function public.creator_collab_owned(uuid) to authenticated;
create table adme_messaging.direct_threads(
 id uuid primary key default gen_random_uuid(), context text not null check(context in ('campaign','collab','creator')),
 context_id text not null, owner_id uuid not null references public.profiles(id), requester_id uuid not null references public.profiles(id),
 created_at timestamptz not null default now(), last_message_at timestamptz not null default now(), unique(context,context_id,owner_id,requester_id), check(owner_id<>requester_id)
);
create table adme_messaging.direct_messages(
 id uuid primary key default gen_random_uuid(), thread_id uuid not null references adme_messaging.direct_threads(id) on delete cascade,
 sender_id uuid not null references public.profiles(id), idempotency_key uuid not null, body text not null check(length(btrim(body)) between 1 and 3000), created_at timestamptz not null default now(), unique(thread_id,sender_id,idempotency_key)
);
create table adme_messaging.direct_reads(thread_id uuid not null references adme_messaging.direct_threads(id) on delete cascade,user_id uuid not null references public.profiles(id) on delete cascade,last_read_at timestamptz not null default now(),primary key(thread_id,user_id));
alter table adme_messaging.direct_threads enable row level security;
alter table adme_messaging.direct_messages enable row level security;
alter table adme_messaging.direct_reads enable row level security;
create policy direct_threads_participant_read on adme_messaging.direct_threads for select to authenticated using(auth.uid() in(owner_id,requester_id));
create policy direct_messages_participant_read on adme_messaging.direct_messages for select to authenticated using(exists(select 1 from adme_messaging.direct_threads t where t.id=thread_id and auth.uid() in(t.owner_id,t.requester_id)));
create policy direct_reads_self on adme_messaging.direct_reads for select to authenticated using(user_id=auth.uid());
revoke all on adme_messaging.direct_threads,adme_messaging.direct_messages,adme_messaging.direct_reads from public,anon,authenticated,service_role;
grant select on adme_messaging.direct_threads,adme_messaging.direct_messages,adme_messaging.direct_reads to authenticated;
grant all on adme_messaging.direct_threads,adme_messaging.direct_messages,adme_messaging.direct_reads to service_role;
create function adme_messaging.direct_start(p_context text,p_context_id text) returns uuid language plpgsql security definer set search_path='' as $fn$
declare owner_value uuid; requester_value uuid:=auth.uid(); result uuid;
begin
 if requester_value is null or not public.account_access() then raise exception 'authentication required' using errcode='42501'; end if;
 if p_context='collab' then select owner_id into owner_value from public.creator_collabs where id=p_context_id::uuid and status='open' and recruit_until>=current_date;
 elsif p_context='campaign' then select c.owner_id into owner_value from public.campaigns c left join adme_ops.campaign_showcases s on s.campaign_id=c.id where c.id=p_context_id::uuid and c.moderation_status='allowed' and (not c.is_demo or (c.seed_id like 'public-example-%' and s.recruit_until>now()));
 elsif p_context='creator' then select c.owner_id into owner_value from public.creators c where c.id=adme_creator.resolve_reference(p_context_id) and c.published=true and c.owner_id is not null and adme_creator.catalog_dto(c) is not null;
 else raise invalid_parameter_value; end if;
 if owner_value is null then raise exception 'not found' using errcode='P0002'; end if;
 if owner_value=requester_value then raise exception 'self conversation' using errcode='42501'; end if;
 if public.contact_denied(requester_value,owner_value) is not null then raise exception 'blocked' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(requester_value::text||':conversation',0));
 select id into result from adme_messaging.direct_threads where context=p_context and context_id=p_context_id and owner_id=owner_value and requester_id=requester_value;
 if result is not null then return result; end if;
 perform adme_ops.require_quota('direct_thread_start',requester_value::text,30,60);
 insert into adme_messaging.direct_threads(context,context_id,owner_id,requester_id) values(p_context,p_context_id,owner_value,requester_value)
 on conflict(context,context_id,owner_id,requester_id) do nothing returning id into result;
 if result is null then select id into result from adme_messaging.direct_threads where context=p_context and context_id=p_context_id and owner_id=owner_value and requester_id=requester_value; return result; end if;
 if (select role from public.profiles where id=requester_value)='brand' and p_context='creator' and
   (adme_release.billing_enabled() or adme_release.private_test_buyer(requester_value)) and
   (select count(*) from adme_messaging.direct_threads where requester_id=requester_value and context='creator' and created_at>now()-interval '30 days')+
   (select count(*) from public.proposals where brand_id=requester_value and kind='proposal' and created_at>now()-interval '30 days')>20 then
   perform adme_ops.marketplace_credit(requester_value,'chat_pass',p_context||':'||p_context_id,jsonb_build_object('context',p_context,'contextId',p_context_id));
 end if;
 return result;
end;$fn$;
create function adme_messaging.direct_send(p_thread uuid,p_key uuid,p_body text) returns uuid language plpgsql security definer set search_path='' as $fn$
declare t adme_messaging.direct_threads; result uuid; prior adme_messaging.direct_messages;
begin
 if auth.uid() is null or not public.account_access() then raise exception 'authentication required' using errcode='42501'; end if;
 select * into t from adme_messaging.direct_threads where id=p_thread for update;
 if t.id is null or auth.uid() not in(t.owner_id,t.requester_id) then raise exception 'forbidden' using errcode='42501'; end if;
 if public.contact_denied(auth.uid(),case when auth.uid()=t.owner_id then t.requester_id else t.owner_id end) is not null then raise exception 'blocked' using errcode='42501'; end if;
 if (select count(*) from adme_messaging.direct_messages m where m.sender_id=auth.uid() and m.created_at>now()-interval'10 minutes')>=30 then raise exception 'rate_limited'; end if;
 if p_key is null or length(btrim(p_body)) not between 1 and 3000 then raise invalid_parameter_value; end if;
 select * into prior from adme_messaging.direct_messages where thread_id=t.id and sender_id=auth.uid() and idempotency_key=p_key;
 if found then if prior.body<>btrim(p_body) then raise unique_violation; end if; return prior.id; end if;
 insert into adme_messaging.direct_messages(thread_id,sender_id,idempotency_key,body) values(t.id,auth.uid(),p_key,btrim(p_body)) returning id into result;
 update adme_messaging.direct_threads set last_message_at=now() where id=t.id;
 return result;
end;$fn$;
create function adme_messaging.direct_list() returns jsonb language plpgsql security definer set search_path='' as $fn$
declare result jsonb;
begin
 if auth.uid() is null or not public.account_access() then raise exception 'authentication required' using errcode='42501'; end if;
 perform adme_ops.require_quota('direct_thread_list',auth.uid()::text,120,60);
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'context',t.context,'contextId',t.context_id,'title',
   case when t.context='collab' then (select c.title from public.creator_collabs c where c.id=t.context_id::uuid)
    when t.context='creator' then (select c.profile->>'name' from public.creators c where c.id=adme_creator.resolve_reference(t.context_id) and adme_creator.safe_public_text(c.profile->>'name'))
    else '캠페인 문의' end,'otherName',coalesce((select nullif(p.name,'') from public.profiles p where p.id=case when auth.uid()=t.owner_id then t.requester_id else t.owner_id end),'상대방'),
    'lastMessage',(select m.body from adme_messaging.direct_messages m where m.thread_id=t.id order by m.created_at desc,m.id desc limit 1),
    'lastMessageAt',t.last_message_at,'unread',exists(select 1 from adme_messaging.direct_messages m where m.thread_id=t.id and m.sender_id<>auth.uid() and m.created_at>coalesce((select r.last_read_at from adme_messaging.direct_reads r where r.thread_id=t.id and r.user_id=auth.uid()),'-infinity'::timestamptz))) order by t.last_message_at desc),'[]'::jsonb)
 into result from adme_messaging.direct_threads t where auth.uid() in(t.owner_id,t.requester_id);
 return result;
end;$fn$;
create function adme_messaging.direct_page(p_thread uuid) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare result jsonb;
begin
 if auth.uid() is null or not public.account_access() or not exists(select 1 from adme_messaging.direct_threads t where t.id=p_thread and auth.uid() in(t.owner_id,t.requester_id)) then raise exception 'forbidden' using errcode='42501'; end if;
 perform adme_ops.require_quota('direct_thread_read',auth.uid()::text,120,60);
 insert into adme_messaging.direct_reads(thread_id,user_id,last_read_at) values(p_thread,auth.uid(),now()) on conflict(thread_id,user_id) do update set last_read_at=excluded.last_read_at;
 select jsonb_build_object('items',coalesce(jsonb_agg(jsonb_build_object('id',m.id,'senderId',m.sender_id,'body',m.body,'createdAt',m.created_at) order by m.created_at,m.id),'[]'::jsonb),'thread',jsonb_build_object('id',t.id,'context',t.context,'title',case when t.context='collab' then (select c.title from public.creator_collabs c where c.id=t.context_id::uuid) when t.context='creator' then (select c.profile->>'name' from public.creators c where c.id=adme_creator.resolve_reference(t.context_id) and adme_creator.safe_public_text(c.profile->>'name')) else '캠페인 문의' end,'otherName',coalesce((select nullif(p.name,'') from public.profiles p where p.id=case when auth.uid()=t.owner_id then t.requester_id else t.owner_id end),'상대방'))) into result
 from adme_messaging.direct_threads t left join adme_messaging.direct_messages m on m.thread_id=t.id where t.id=p_thread group by t.id;
 return result;
end;$fn$;
create function public.direct_thread_list() returns jsonb language sql security invoker set search_path='' as $$select adme_messaging.direct_list()$$;
create function public.direct_thread_page(p_thread uuid) returns jsonb language sql security invoker set search_path='' as $$select adme_messaging.direct_page($1)$$;
create function public.direct_thread_start(p_context text,p_context_id text) returns uuid language sql security invoker set search_path='' as $$select adme_messaging.direct_start($1,$2)$$;
create function public.direct_message_send(p_thread uuid,p_key uuid,p_body text) returns uuid language sql security invoker set search_path='' as $$select adme_messaging.direct_send($1,$2,$3)$$;
revoke all on function adme_messaging.direct_start(text,text),adme_messaging.direct_send(uuid,uuid,text),adme_messaging.direct_list(),adme_messaging.direct_page(uuid),public.direct_thread_start(text,text),public.direct_message_send(uuid,uuid,text),public.direct_thread_list(),public.direct_thread_page(uuid) from public,anon,authenticated,service_role;
grant execute on function public.direct_thread_start(text,text),public.direct_message_send(uuid,uuid,text),public.direct_thread_list(),public.direct_thread_page(uuid) to authenticated;
grant execute on function adme_messaging.direct_start(text,text),adme_messaging.direct_send(uuid,uuid,text),adme_messaging.direct_list(),adme_messaging.direct_page(uuid) to authenticated;
create or replace function adme_ops.charge_new_conversation() returns trigger language plpgsql security definer set search_path='' as $fn$
declare free_per_period constant integer:=20; total integer;
begin
 if new.kind is distinct from 'proposal' or new.brand_id is distinct from auth.uid() or not (adme_release.billing_enabled() or adme_release.private_test_buyer(new.brand_id)) then return new; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.brand_id::text||':conversation',0));
 select (select count(*) from public.proposals p where p.brand_id=new.brand_id and p.kind='proposal' and p.created_at>now()-interval '30 days')+
   (select count(*) from adme_messaging.direct_threads t where t.requester_id=new.brand_id and t.context='creator' and t.created_at>now()-interval '30 days') into total;
 if total>=free_per_period then perform adme_ops.marketplace_credit(new.brand_id,'chat_pass',new.id::text,jsonb_build_object('id',new.id)); end if;
 return new;
end;$fn$;
do $do$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='adme_messaging' and tablename='direct_messages') then execute 'alter publication supabase_realtime add table adme_messaging.direct_messages'; end if;
 end if;
end $do$;
notify pgrst,'reload schema'; commit;
