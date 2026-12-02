-- Messenger features: replies, deleting own messages, per-message unread counts, pinning and leaving a chat.
begin;

alter table adme_messaging.direct_messages
  add column reply_to uuid references adme_messaging.direct_messages(id) on delete set null,
  add column deleted_at timestamptz;

create table adme_messaging.direct_thread_prefs(
 thread_id uuid not null references adme_messaging.direct_threads(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 pinned boolean not null default false,
 hidden_at timestamptz,
 primary key(thread_id,user_id)
);
alter table adme_messaging.direct_thread_prefs enable row level security;
revoke all on adme_messaging.direct_thread_prefs from public,anon,authenticated,service_role;
grant all on adme_messaging.direct_thread_prefs to service_role;

-- Reply to a message of the same conversation (the quoted message must exist and not be deleted).
create function adme_messaging.direct_reply(p_thread uuid,p_key uuid,p_body text,p_reply uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if auth.uid() is null then raise exception 'authentication required' using errcode='42501'; end if;
 if p_reply is not null and not exists(select 1 from adme_messaging.direct_messages m where m.id=p_reply and m.thread_id=p_thread and m.deleted_at is null) then
  raise invalid_parameter_value;
 end if;
 result:=adme_messaging.direct_send(p_thread,p_key,p_body);
 if p_reply is not null then update adme_messaging.direct_messages set reply_to=p_reply where id=result and sender_id=auth.uid(); end if;
 return result;
end $$;

-- Delete one of your own messages for both sides; attachments are removed with it.
create function adme_messaging.direct_delete(p_message uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare m adme_messaging.direct_messages;
begin
 if auth.uid() is null then raise exception 'authentication required' using errcode='42501'; end if;
 select * into m from adme_messaging.direct_messages where id=p_message and sender_id=auth.uid();
 if m.id is null then raise exception 'forbidden' using errcode='42501'; end if;
 if m.deleted_at is not null then return true; end if;
 update adme_messaging.direct_messages set body='삭제된 메시지입니다',deleted_at=now() where id=m.id;
 delete from public.conversation_files where message_id=m.id;
 return true;
end $$;

-- Pin a conversation to the top, or leave it (hidden until a new message arrives).
create function adme_messaging.direct_pref(p_thread uuid,p_action text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or p_action not in('pin','unpin','leave') then raise invalid_parameter_value; end if;
 if not exists(select 1 from adme_messaging.direct_threads t where t.id=p_thread and auth.uid() in(t.owner_id,t.requester_id)) then raise exception 'forbidden' using errcode='42501'; end if;
 insert into adme_messaging.direct_thread_prefs(thread_id,user_id) values(p_thread,auth.uid()) on conflict do nothing;
 if p_action='pin' then update adme_messaging.direct_thread_prefs set pinned=true where thread_id=p_thread and user_id=auth.uid();
 elsif p_action='unpin' then update adme_messaging.direct_thread_prefs set pinned=false where thread_id=p_thread and user_id=auth.uid();
 else update adme_messaging.direct_thread_prefs set hidden_at=now(),pinned=false where thread_id=p_thread and user_id=auth.uid(); end if;
 return true;
end $$;

create function public.direct_message_reply(p_thread uuid,p_key uuid,p_body text,p_reply uuid) returns uuid
language sql set search_path='' as $$ select adme_messaging.direct_reply($1,$2,$3,$4) $$;
create function public.direct_message_delete(p_message uuid) returns boolean
language sql set search_path='' as $$ select adme_messaging.direct_delete($1) $$;
create function public.direct_thread_pref(p_thread uuid,p_action text) returns boolean
language sql set search_path='' as $$ select adme_messaging.direct_pref($1,$2) $$;
revoke all on function adme_messaging.direct_reply(uuid,uuid,text,uuid),adme_messaging.direct_delete(uuid),adme_messaging.direct_pref(uuid,text),
 public.direct_message_reply(uuid,uuid,text,uuid),public.direct_message_delete(uuid),public.direct_thread_pref(uuid,text) from public,anon,authenticated,service_role;
grant execute on function adme_messaging.direct_reply(uuid,uuid,text,uuid),adme_messaging.direct_delete(uuid),adme_messaging.direct_pref(uuid,text),
 public.direct_message_reply(uuid,uuid,text,uuid),public.direct_message_delete(uuid),public.direct_thread_pref(uuid,text) to authenticated;

-- Conversation list: pinned first, unread counts, left conversations return when a new message arrives.
create or replace function adme_messaging.direct_list() returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not public.account_access() then raise exception 'authentication required' using errcode='42501'; end if;
 perform adme_ops.require_quota('direct_thread_list',auth.uid()::text,120,60);
 select coalesce(jsonb_agg(x.j order by x.pinned desc,x.last_at desc),'[]'::jsonb) into result from (
  select t.last_message_at last_at,coalesce(pr.pinned,false) pinned,
   jsonb_build_object('id',t.id,'context',t.context,'contextId',t.context_id,
    'title',case when t.context='collab' then coalesce((select c.title from public.creator_collabs c where c.id=t.context_id::uuid),'협업 문의') when t.context='creator' then '크리에이터 문의' else coalesce((select brief->>'title' from public.campaigns c where c.id=t.context_id::uuid),'캠페인 문의') end,
    'identity',adme_messaging.direct_identity(t.id,auth.uid()),'otherName',adme_messaging.direct_identity(t.id,auth.uid())->>'name',
    'lastMessage',(select m.body from adme_messaging.direct_messages m where m.thread_id=t.id order by m.created_at desc,m.id desc limit 1),
    'lastMessageAt',t.last_message_at,'pinned',coalesce(pr.pinned,false),
    'unreadCount',u.n,'unread',u.n>0) j
  from adme_messaging.direct_threads t
  left join adme_messaging.direct_thread_prefs pr on pr.thread_id=t.id and pr.user_id=auth.uid()
  cross join lateral (select count(*) n from adme_messaging.direct_messages m where m.thread_id=t.id and m.sender_id<>auth.uid() and m.deleted_at is null
    and m.created_at>coalesce((select r.last_read_at from adme_messaging.direct_reads r where r.thread_id=t.id and r.user_id=auth.uid()),'-infinity'::timestamptz)) u
  where auth.uid() in(t.owner_id,t.requester_id) and (pr.hidden_at is null or t.last_message_at>pr.hidden_at)
 ) x;
 return result;
end $$;

-- Conversation page: replies, deleted flags and the pin state.
create or replace function adme_messaging.direct_page(p_thread uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not public.account_access() or not exists(select 1 from adme_messaging.direct_threads t where t.id=p_thread and auth.uid() in(t.owner_id,t.requester_id)) then raise exception 'forbidden' using errcode='42501'; end if;
 perform adme_ops.require_quota('direct_thread_read',auth.uid()::text,120,60);
 insert into adme_messaging.direct_reads(thread_id,user_id,last_read_at) values(p_thread,auth.uid(),now()) on conflict(thread_id,user_id) do update set last_read_at=excluded.last_read_at;
 select jsonb_build_object('items',coalesce(jsonb_agg(jsonb_build_object('id',m.id,'senderId',m.sender_id,'body',m.body,'createdAt',m.created_at,'deleted',m.deleted_at is not null,
   'replyTo',case when m.reply_to is null then null else (select jsonb_build_object('id',r.id,'senderId',r.sender_id,'deleted',r.deleted_at is not null,
      'body',case when r.deleted_at is null then left(r.body,120) else '삭제된 메시지입니다' end) from adme_messaging.direct_messages r where r.id=m.reply_to) end)
   order by m.created_at,m.id) filter (where m.id is not null),'[]'),
  'thread',jsonb_build_object('id',t.id,'context',t.context,'contextId',t.context_id,
   'title',case when t.context='collab' then coalesce((select c.title from public.creator_collabs c where c.id=t.context_id::uuid),'협업 문의') when t.context='creator' then '크리에이터 문의' else coalesce((select brief->>'title' from public.campaigns c where c.id=t.context_id::uuid),'캠페인 문의') end,
   'identity',adme_messaging.direct_identity(t.id,auth.uid()),'otherName',adme_messaging.direct_identity(t.id,auth.uid())->>'name',
   'otherReadAt',(select r.last_read_at from adme_messaging.direct_reads r where r.thread_id=t.id and r.user_id=case when auth.uid()=t.owner_id then t.requester_id else t.owner_id end),
   'pinned',coalesce((select pr.pinned from adme_messaging.direct_thread_prefs pr where pr.thread_id=t.id and pr.user_id=auth.uid()),false),
   'blockedByMe',exists(select 1 from adme_messaging.direct_blocks b where b.thread_id=t.id and b.actor_id=auth.uid()),
   'blocked',exists(select 1 from adme_messaging.direct_blocks b where b.thread_id=t.id))) into result
 from adme_messaging.direct_threads t left join adme_messaging.direct_messages m on m.thread_id=t.id where t.id=p_thread group by t.id;
 return result;
end $$;

notify pgrst,'reload schema';
commit;
