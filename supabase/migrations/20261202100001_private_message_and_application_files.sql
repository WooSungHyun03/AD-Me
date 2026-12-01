begin;

create table public.conversation_files(
 id uuid primary key default gen_random_uuid(),
 uploader_id uuid not null references auth.users(id) on delete cascade,
 thread_id uuid not null references adme_messaging.direct_threads(id) on delete cascade,
 message_id uuid references adme_messaging.direct_messages(id) on delete cascade,
 path text not null unique,
 original_name text not null check(length(original_name) between 1 and 120),
 mime text not null check(mime in ('image/png','image/jpeg','image/webp','application/pdf')),
 size_bytes integer not null check(size_bytes between 1 and 5242880),
 created_at timestamptz not null default now()
);
alter table public.conversation_files enable row level security;
create policy conversation_files_visible on public.conversation_files for select to authenticated
 using (message_id is not null and exists(select 1 from adme_messaging.direct_threads t where t.id=thread_id and auth.uid() in(t.owner_id,t.requester_id)));
revoke all on public.conversation_files from public,anon,authenticated,service_role;
grant select on public.conversation_files to authenticated;
grant all on public.conversation_files to service_role;

create table public.application_files(
 id uuid primary key default gen_random_uuid(),
 uploader_id uuid not null references auth.users(id) on delete cascade,
 campaign_id uuid not null references public.campaigns(id) on delete cascade,
 proposal_id uuid references public.proposals(id) on delete cascade,
 private_owner_id uuid,
 path text not null unique,
 original_name text not null check(length(original_name) between 1 and 120),
 mime text not null check(mime in ('image/png','image/jpeg','image/webp','application/pdf')),
 size_bytes integer not null check(size_bytes between 1 and 5242880),
 created_at timestamptz not null default now(),
 check(proposal_id is null or private_owner_id is null)
);
alter table public.application_files enable row level security;
create policy application_files_visible on public.application_files for select to authenticated
 using (
   (proposal_id is not null and exists(select 1 from public.proposals p where p.id=proposal_id and auth.uid() in(p.brand_id,p.creator_user_id)))
   or (private_owner_id is not null and auth.uid() in(private_owner_id,(select c.owner_id from public.campaigns c where c.id=campaign_id)))
   or (proposal_id is null and private_owner_id is null and uploader_id=auth.uid())
 );
revoke all on public.application_files from public,anon,authenticated,service_role;
grant select on public.application_files to authenticated;
grant all on public.application_files to service_role;

create function adme_messaging.attach_files(p_thread uuid,p_message uuid,p_files uuid[]) returns integer
language plpgsql security definer set search_path='' as $$
declare t adme_messaging.direct_threads; m adme_messaging.direct_messages; n integer;
begin
 if auth.uid() is null or p_files is null or cardinality(p_files)>5 then raise invalid_parameter_value; end if;
 select * into t from adme_messaging.direct_threads where id=p_thread for update;
 select * into m from adme_messaging.direct_messages where id=p_message and thread_id=p_thread for update;
 if t.id is null or m.id is null or m.sender_id<>auth.uid() or auth.uid() not in(t.owner_id,t.requester_id) then raise exception 'forbidden' using errcode='42501'; end if;
 if exists(select 1 from (select unnest(p_files) id) f left join public.conversation_files x on x.id=f.id where x.id is null or x.uploader_id<>auth.uid() or x.thread_id<>p_thread or (x.message_id is not null and x.message_id<>p_message)) then raise exception 'files_forbidden' using errcode='42501'; end if;
 select count(*) into n from public.conversation_files where message_id=p_message and id<>all(p_files);
 if n+cardinality(p_files)>5 then raise exception 'too_many_files' using errcode='22023'; end if;
 update public.conversation_files set message_id=p_message where id=any(p_files) and uploader_id=auth.uid() and thread_id=p_thread;
 return cardinality(p_files);
end; $$;

create function public.application_attach_files(p_proposal uuid,p_files uuid[]) returns integer
language plpgsql security definer set search_path='' as $$
declare p public.proposals; n integer;
begin
 if auth.uid() is null or p_files is null or cardinality(p_files)>5 then raise invalid_parameter_value; end if;
 select * into p from public.proposals where id=p_proposal for update;
 if p.id is null or p.kind<>'application' or p.creator_user_id<>auth.uid() then raise exception 'forbidden' using errcode='42501'; end if;
 if exists(select 1 from (select unnest(p_files) id) f left join public.application_files x on x.id=f.id where x.id is null or x.uploader_id<>auth.uid() or x.campaign_id<>p.campaign_id or (x.proposal_id is not null and x.proposal_id<>p.id) or x.private_owner_id is not null) then raise exception 'files_forbidden' using errcode='42501'; end if;
 select count(*) into n from public.application_files where proposal_id=p.id and id<>all(p_files);
 if n+cardinality(p_files)>5 then raise exception 'too_many_files' using errcode='22023'; end if;
 update public.application_files set proposal_id=p.id where id=any(p_files) and uploader_id=auth.uid() and campaign_id=p.campaign_id;
 return cardinality(p_files);
end; $$;
create function public.direct_attach_files(p_thread uuid,p_message uuid,p_files uuid[]) returns integer
language sql security invoker set search_path='' as $$ select adme_messaging.attach_files($1,$2,$3) $$;
create function public.private_application_attach_files(p_campaign uuid,p_files uuid[]) returns integer
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if auth.uid() is null or p_files is null or cardinality(p_files)>5 then raise invalid_parameter_value; end if;
 if not exists(select 1 from public.private_campaign_applications a where a.owner_id=auth.uid() and a.campaign_id=p_campaign and a.status='submitted') then raise exception 'forbidden' using errcode='42501'; end if;
 if exists(select 1 from (select unnest(p_files) id) f left join public.application_files x on x.id=f.id where x.id is null or x.uploader_id<>auth.uid() or x.campaign_id<>p_campaign or x.proposal_id is not null or (x.private_owner_id is not null and x.private_owner_id<>auth.uid())) then raise exception 'files_forbidden' using errcode='42501'; end if;
 select count(*) into n from public.application_files where campaign_id=p_campaign and private_owner_id=auth.uid() and id<>all(p_files);
 if n+cardinality(p_files)>5 then raise exception 'too_many_files' using errcode='22023'; end if;
 update public.application_files set private_owner_id=auth.uid() where id=any(p_files) and uploader_id=auth.uid() and campaign_id=p_campaign;
 return cardinality(p_files);
end; $$;
revoke all on function adme_messaging.attach_files(uuid,uuid,uuid[]),public.direct_attach_files(uuid,uuid,uuid[]),public.application_attach_files(uuid,uuid[]),public.private_application_attach_files(uuid,uuid[]) from public,anon,authenticated,service_role;
grant execute on function adme_messaging.attach_files(uuid,uuid,uuid[]),public.direct_attach_files(uuid,uuid,uuid[]),public.application_attach_files(uuid,uuid[]),public.private_application_attach_files(uuid,uuid[]) to authenticated;
notify pgrst,'reload schema';
commit;
