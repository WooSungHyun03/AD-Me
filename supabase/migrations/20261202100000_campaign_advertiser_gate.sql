begin;

-- A campaign is publicly eligible only while its owner has a published advertiser profile.
create or replace function adme_ops.campaign_advertiser_ready(p_owner uuid)
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from public.brand_profiles b where b.owner_id=p_owner and b.published and length(btrim(b.brand_name))>0) $$;
revoke all on function adme_ops.campaign_advertiser_ready(uuid) from public,anon,authenticated,service_role;
grant execute on function adme_ops.campaign_advertiser_ready(uuid) to authenticated;

-- Keep the existing rule (hidden only when a board post has expired) and add the advertiser requirement.
create or replace function adme_ops.marketplace_visible(p_campaign uuid) returns boolean
language sql stable security definer set search_path=''
as $$ select not exists(select 1 from adme_ops.job_posts j where j.campaign_id=p_campaign and (j.expires_at is null or j.expires_at<=now()))
 and exists(select 1 from public.campaigns c where c.id=p_campaign and (c.is_demo or adme_ops.campaign_advertiser_ready(c.owner_id))) $$;
revoke all on function adme_ops.marketplace_visible(uuid) from public,anon,authenticated,service_role;
grant execute on function adme_ops.marketplace_visible(uuid) to anon,authenticated;

do $$
declare body text:=pg_get_functiondef('adme_ops.marketplace_board(uuid)'::regprocedure); needle text:='where (p_id is null or c.id=p_id) and (';
begin
 if strpos(body,needle)=0 then raise exception 'Unexpected campaign board definition; review before applying'; end if;
 body:=replace(body,needle,'where (p_id is null or c.id=p_id) and (c.owner_id=auth.uid() or c.is_demo or adme_ops.campaign_advertiser_ready(c.owner_id)) and (');
 execute body;
end $$;

create or replace function adme_ops.require_campaign_advertiser()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  -- Existing explicitly marked fixture campaigns are not marketplace listings; the public
  -- directory filters them independently. User-created rows cannot set is_demo.
  if new.status='published' and not new.is_demo and not adme_ops.campaign_advertiser_ready(new.owner_id) then
    raise exception 'ADVERTISER_PROFILE_REQUIRED' using errcode='23514';
  end if;
  return new;
end $$;
create trigger campaign_advertiser_required before insert or update of status,owner_id on public.campaigns
for each row execute function adme_ops.require_campaign_advertiser();

-- Showcase records represent third-party advertisers that do not have accounts.
-- Keep their display identity in the existing showcase projection.
alter table public.proposals add column if not exists channel_snapshot jsonb;
alter table public.private_campaign_applications add column if not exists channel_snapshot jsonb;
alter table public.proposals add constraint proposals_channel_snapshot_object
  check(channel_snapshot is null or jsonb_typeof(channel_snapshot)='object');
alter table public.private_campaign_applications add constraint private_applications_channel_snapshot_object
  check(channel_snapshot is null or jsonb_typeof(channel_snapshot)='object');

create or replace function adme_ops.capture_application_channel()
returns trigger language plpgsql security definer set search_path=''
as $$
declare channel jsonb;
begin
 if new.channel_snapshot is not null then return new; end if;
 select jsonb_build_object('channelId',ch.channel_id,'name',ch.title,'avatar',ch.metadata->'avatar',
   'subscribers',ch.subscriber_count,'url','https://www.youtube.com/channel/'||ch.channel_id,'verified',true)
 into channel
 from adme_ops.channel_claims cl join adme_ops.channels ch using(channel_id)
 where cl.owner_id=new.creator_user_id and cl.verified_at is not null
 order by cl.created_at desc limit 1;
 if channel is null then raise exception 'VERIFIED_YOUTUBE_CHANNEL_REQUIRED' using errcode='42501'; end if;
 new.channel_snapshot:=channel; return new;
end $$;
create trigger proposal_capture_channel before insert on public.proposals
for each row when (new.kind='application') execute function adme_ops.capture_application_channel();

create or replace function adme_ops.capture_private_application_channel()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if new.channel_snapshot is null then
  select jsonb_build_object('channelId',ch.channel_id,'name',ch.title,'avatar',ch.metadata->'avatar',
   'subscribers',ch.subscriber_count,'url','https://www.youtube.com/channel/'||ch.channel_id,'verified',true)
  into new.channel_snapshot from adme_ops.channel_claims cl join adme_ops.channels ch using(channel_id)
  where cl.owner_id=new.owner_id and cl.verified_at is not null order by cl.created_at desc limit 1;
  if new.status='submitted' and new.channel_snapshot is null then raise exception 'VERIFIED_YOUTUBE_CHANNEL_REQUIRED' using errcode='42501'; end if;
 end if;
 return new;
end $$;
create trigger private_application_capture_channel before insert or update on public.private_campaign_applications
for each row execute function adme_ops.capture_private_application_channel();

create or replace function public.ops_own_channels() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
  'channel_id',c.channel_id,'challenge',case when c.verified_at is null then c.challenge end,
  'verified',c.verified_at is not null,'consent',c.consent_at is not null,'review',ch.review,
  'channel_name',ch.title,'avatar',ch.metadata->>'avatar','subscribers',ch.subscriber_count,
  'url','https://www.youtube.com/channel/'||c.channel_id,
  'job',(select j.status from adme_ops.jobs j where j.kind='youtube_claim' and j.owner_id=c.owner_id and split_part(j.input,':',1)=c.id::text order by j.created_at desc limit 1)
 ) order by c.created_at desc),'[]') from adme_ops.channel_claims c
 left join adme_ops.channels ch on ch.channel_id=c.channel_id and ch.fetched_at>now()-interval '30 days'
 where c.owner_id=auth.uid();
$$;

create or replace function adme_ops.oauth_verify_channel(p_owner uuid,p_channel_id text)
returns boolean language plpgsql security definer set search_path=''
as $$
begin
  if auth.role() is distinct from 'service_role' or p_owner is null or p_channel_id is null then raise insufficient_privilege; end if;
  update adme_ops.channel_claims set verified_at=now()
   where owner_id=p_owner and channel_id=p_channel_id and verified_at is null
   and not exists(select 1 from adme_ops.channel_claims other where other.channel_id=p_channel_id and other.verified_at is not null);
  if found then return true; end if;
  return exists(select 1 from adme_ops.channel_claims where owner_id=p_owner and channel_id=p_channel_id and verified_at is not null);
end $$;
revoke all on function adme_ops.oauth_verify_channel(uuid,text) from public,anon,authenticated,service_role;
grant execute on function adme_ops.oauth_verify_channel(uuid,text) to service_role;
create function public.oauth_verify_youtube_channel(p_owner uuid,p_channel_id text)
returns boolean language sql security invoker set search_path=''
as $$ select adme_ops.oauth_verify_channel($1,$2) $$;
revoke all on function public.oauth_verify_youtube_channel(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.oauth_verify_youtube_channel(uuid,text) to service_role;

create or replace function adme_messaging.direct_identity(p_thread uuid,p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare t adme_messaging.direct_threads; other uuid; label text; profile_url text; avatar text; role_label text; creator_id text;
begin
 select * into t from adme_messaging.direct_threads where id=p_thread and p_actor in(owner_id,requester_id);
 if t.id is null then raise insufficient_privilege; end if;
 other:=case when p_actor=t.owner_id then t.requester_id else t.owner_id end;
 if t.context='campaign' and p_actor=t.requester_id then
   select coalesce(s.advertiser_name,b.brand_name) into label from public.campaigns c
    left join adme_ops.campaign_showcases s on s.campaign_id=c.id
    left join public.brand_profiles b on b.owner_id=c.owner_id and b.published where c.id=t.context_id::uuid;
   profile_url:='/jobs/'||t.context_id; role_label:='광고주';
 elsif t.context in ('campaign','creator','collab') then
   select c.profile->>'name',c.id into label,creator_id from public.creators c where c.owner_id=other and c.published order by c.created_at desc limit 1;
   if label is not null then profile_url:='/creators/'||adme_creator.public_reference(creator_id); role_label:='크리에이터';
   else
    select b.brand_name,b.id into label,creator_id from public.brand_profiles b where b.owner_id=other and b.published;
    if label is not null then profile_url:='/brands/'||creator_id;role_label:='광고주';
    else select nullif(p.name,'') into label from public.profiles p where p.id=other;role_label:='상대방';end if;
   end if;
 end if;
 if label is null then select coalesce(nullif(p.name,''),'상대방') into label from public.profiles p where p.id=other; end if;
 return jsonb_build_object('name',coalesce(label,'상대방'),'profileUrl',profile_url,'avatar',avatar,'role',coalesce(role_label,'상대방'));
end $$;
revoke all on function adme_messaging.direct_identity(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function adme_messaging.direct_identity(uuid,uuid) to authenticated;

create or replace function adme_messaging.direct_list() returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not public.account_access() then raise exception 'authentication required' using errcode='42501'; end if;
 perform adme_ops.require_quota('direct_thread_list',auth.uid()::text,120,60);
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'context',t.context,'contextId',t.context_id,
  'title',case when t.context='collab' then coalesce((select c.title from public.creator_collabs c where c.id=t.context_id::uuid),'협업 문의') when t.context='creator' then '크리에이터 문의' else coalesce((select brief->>'title' from public.campaigns c where c.id=t.context_id::uuid),'캠페인 문의') end,
  'identity',adme_messaging.direct_identity(t.id,auth.uid()),'otherName',adme_messaging.direct_identity(t.id,auth.uid())->>'name',
  'lastMessage',(select m.body from adme_messaging.direct_messages m where m.thread_id=t.id order by m.created_at desc,m.id desc limit 1),
  'lastMessageAt',t.last_message_at,'unread',exists(select 1 from adme_messaging.direct_messages m where m.thread_id=t.id and m.sender_id<>auth.uid() and m.created_at>coalesce((select r.last_read_at from adme_messaging.direct_reads r where r.thread_id=t.id and r.user_id=auth.uid()),'-infinity'::timestamptz))) order by t.last_message_at desc),'[]') into result
 from adme_messaging.direct_threads t where auth.uid() in(t.owner_id,t.requester_id);
 return result;
end $$;

create or replace function adme_messaging.direct_page(p_thread uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not public.account_access() or not exists(select 1 from adme_messaging.direct_threads t where t.id=p_thread and auth.uid() in(t.owner_id,t.requester_id)) then raise exception 'forbidden' using errcode='42501'; end if;
 perform adme_ops.require_quota('direct_thread_read',auth.uid()::text,120,60);
 insert into adme_messaging.direct_reads(thread_id,user_id,last_read_at) values(p_thread,auth.uid(),now()) on conflict(thread_id,user_id) do update set last_read_at=excluded.last_read_at;
 select jsonb_build_object('items',coalesce(jsonb_agg(jsonb_build_object('id',m.id,'senderId',m.sender_id,'body',m.body,'createdAt',m.created_at) order by m.created_at,m.id) filter (where m.id is not null),'[]'),
  'thread',jsonb_build_object('id',t.id,'context',t.context,'contextId',t.context_id,
   'title',case when t.context='collab' then coalesce((select c.title from public.creator_collabs c where c.id=t.context_id::uuid),'협업 문의') when t.context='creator' then '크리에이터 문의' else coalesce((select brief->>'title' from public.campaigns c where c.id=t.context_id::uuid),'캠페인 문의') end,
   'identity',adme_messaging.direct_identity(t.id,auth.uid()),'otherName',adme_messaging.direct_identity(t.id,auth.uid())->>'name',
   'otherReadAt',(select r.last_read_at from adme_messaging.direct_reads r where r.thread_id=t.id and r.user_id=case when auth.uid()=t.owner_id then t.requester_id else t.owner_id end),
   'blockedByMe',exists(select 1 from adme_messaging.direct_blocks b where b.thread_id=t.id and b.actor_id=auth.uid()),
   'blocked',exists(select 1 from adme_messaging.direct_blocks b where b.thread_id=t.id))) into result
 from adme_messaging.direct_threads t left join adme_messaging.direct_messages m on m.thread_id=t.id where t.id=p_thread group by t.id;
 return result;
end $$;

create table adme_messaging.direct_blocks(thread_id uuid not null references adme_messaging.direct_threads(id) on delete cascade,actor_id uuid not null references public.profiles(id) on delete cascade,created_at timestamptz not null default now(),primary key(thread_id,actor_id));
create table adme_messaging.direct_reports(id uuid primary key default gen_random_uuid(),thread_id uuid not null references adme_messaging.direct_threads(id) on delete cascade,message_id uuid not null references adme_messaging.direct_messages(id) on delete cascade,reporter_id uuid not null references public.profiles(id) on delete cascade,reason text not null check(length(btrim(reason)) between 10 and 2000),created_at timestamptz not null default now(),unique(message_id,reporter_id));
alter table adme_messaging.direct_blocks enable row level security; alter table adme_messaging.direct_reports enable row level security;
revoke all on adme_messaging.direct_blocks,adme_messaging.direct_reports from public,anon,authenticated,service_role;
grant all on adme_messaging.direct_blocks,adme_messaging.direct_reports to service_role;
create function adme_messaging.guard_direct_block() returns trigger language plpgsql security definer set search_path='' as $$
begin if exists(select 1 from adme_messaging.direct_blocks b where b.thread_id=new.thread_id) then raise exception 'blocked' using errcode='42501'; end if; return new; end $$;
create trigger direct_message_block_guard before insert on adme_messaging.direct_messages for each row execute function adme_messaging.guard_direct_block();
create function adme_messaging.direct_safety(p_thread uuid,p_action text,p_message uuid default null,p_reason text default null) returns boolean language plpgsql security definer set search_path='' as $$
declare t adme_messaging.direct_threads; result boolean:=true;
begin
 if auth.uid() is null then raise insufficient_privilege; end if;
 select * into t from adme_messaging.direct_threads where id=p_thread and auth.uid() in(owner_id,requester_id);
 if t.id is null then raise insufficient_privilege; end if;
 if p_action='block' then insert into adme_messaging.direct_blocks(thread_id,actor_id) values(t.id,auth.uid()) on conflict do nothing;
 elsif p_action='report' then
  if p_message is null or p_reason is null or length(btrim(p_reason)) not between 10 and 2000 or not exists(select 1 from adme_messaging.direct_messages m where m.id=p_message and m.thread_id=t.id and m.sender_id<>auth.uid()) then raise invalid_parameter_value; end if;
  insert into adme_messaging.direct_reports(thread_id,message_id,reporter_id,reason) values(t.id,p_message,auth.uid(),btrim(p_reason)) on conflict(message_id,reporter_id) do nothing;
 else raise invalid_parameter_value; end if;
 return result;
end $$;
revoke all on function adme_messaging.direct_safety(uuid,text,uuid,text) from public,anon,authenticated,service_role;
grant execute on function adme_messaging.direct_safety(uuid,text,uuid,text) to authenticated;
create function public.direct_thread_safety(p_thread uuid,p_action text,p_message uuid default null,p_reason text default null) returns boolean language sql security invoker set search_path='' as $$select adme_messaging.direct_safety($1,$2,$3,$4)$$;
revoke all on function public.direct_thread_safety(uuid,text,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.direct_thread_safety(uuid,text,uuid,text) to authenticated;

commit;
