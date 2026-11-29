-- D071: free agency teams for brand accounts. Membership, email-bound one-use invites, leave/remove.
-- No billing, no data sharing yet (team-scoped campaigns and brand switching are a later slice).
begin;
create schema adme_teams;
revoke all on schema adme_teams from public,anon,authenticated,service_role;
grant usage on schema adme_teams to authenticated;
create table adme_teams.teams(
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(btrim(name))between 2 and 60),
 created_by uuid references public.profiles(id)on delete set null,
 create_key uuid not null,
 created_at timestamptz not null default now(),
 unique(created_by,create_key)
);
create table adme_teams.members(
 team_id uuid not null references adme_teams.teams(id)on delete cascade,
 user_id uuid not null references public.profiles(id)on delete cascade,
 role text not null check(role in('admin','member')),
 joined_at timestamptz not null default now(),
 primary key(team_id,user_id)
);
create index team_members_user on adme_teams.members(user_id);
create table adme_teams.invites(
 id uuid primary key default gen_random_uuid(),
 team_id uuid not null references adme_teams.teams(id)on delete cascade,
 email text not null check(email=lower(btrim(email))and length(email)between 3 and 254),
 role text not null check(role in('admin','member')),
 token_hash bytea not null unique check(octet_length(token_hash)=32),
 request_key uuid not null,
 created_by uuid references public.profiles(id)on delete set null,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 used_at timestamptz,
 used_by uuid references public.profiles(id)on delete set null,
 unique(team_id,request_key)
);
alter table adme_teams.teams enable row level security;
alter table adme_teams.members enable row level security;
alter table adme_teams.invites enable row level security;
revoke all on all tables in schema adme_teams from public,anon,authenticated,service_role;

create function adme_teams.actor()returns uuid language plpgsql volatile security definer set search_path=''as $$
begin
 perform adme_privacy.enforce_actor();
 if auth.uid()is null or public.my_role()is distinct from 'brand'then raise insufficient_privilege;end if;
 return auth.uid();
end;$$;

create function adme_teams.create_team(p_name text,p_key uuid)returns uuid language plpgsql security definer set search_path=''as $$
declare v uuid:=adme_teams.actor();t adme_teams.teams;
begin
 if p_key is null or p_name is null or length(btrim(p_name))not between 2 and 60 then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(hashtextextended('teams:create:'||v::text,0));
 select * into t from adme_teams.teams where created_by=v and create_key=p_key;
 if found then
 if t.name<>btrim(p_name)then raise unique_violation;end if;
 return t.id;end if;
 if(select count(*)from adme_teams.members where user_id=v)>=5 then raise check_violation using message='team limit';end if;
 perform adme_ops.require_quota('team_create',v::text,10,3600);
 insert into adme_teams.teams(name,created_by,create_key)values(btrim(p_name),v,p_key)returning * into t;
 insert into adme_teams.members(team_id,user_id,role)values(t.id,v,'admin');
 return t.id;
end;$$;

create function adme_teams.page()returns jsonb language plpgsql security definer set search_path=''as $$
declare v uuid:=adme_teams.actor();
begin
 perform adme_ops.require_quota('team_read',v::text,120,60);
 return coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'role',m.role,
 'members',(select jsonb_agg(jsonb_build_object('id',x.user_id,'name',coalesce(p.name,'이름 없음'),'role',x.role,'self',x.user_id=v)
 order by x.role,x.joined_at,x.user_id)from adme_teams.members x join public.profiles p on p.id=x.user_id where x.team_id=t.id),
 'invites',case when m.role='admin'then coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'email',i.email,'role',i.role,'expiresAt',i.expires_at)
 order by i.created_at,i.id)from adme_teams.invites i where i.team_id=t.id and i.used_at is null and i.expires_at>now()),'[]'::jsonb)else '[]'::jsonb end)
 order by t.created_at,t.id)from adme_teams.members m join adme_teams.teams t on t.id=m.team_id where m.user_id=v),'[]'::jsonb);
end;$$;

create function adme_teams.invite(p_team uuid,p_email text,p_role text,p_key uuid)returns jsonb language plpgsql security definer set search_path=''as $$
declare v uuid:=adme_teams.actor();addr text:=lower(btrim(p_email));i adme_teams.invites;token text:=encode(extensions.gen_random_bytes(32),'hex');
begin
 if p_team is null or p_key is null or p_role is null or p_role not in('admin','member')or addr is null
 or length(addr)>254 or addr!~'^[^@\s]+@[^@\s]+\.[^@\s]+$'then raise invalid_parameter_value;end if;
 perform 1 from adme_teams.teams where id=p_team for update;
 if not found or not exists(select 1 from adme_teams.members where team_id=p_team and user_id=v)then raise sqlstate 'PT404'using message='team unavailable';end if;
 if not exists(select 1 from adme_teams.members where team_id=p_team and user_id=v and role='admin')then raise insufficient_privilege;end if;
 select * into i from adme_teams.invites where team_id=p_team and request_key=p_key;
 if found then
 if i.email<>addr or i.role<>p_role or i.used_at is not null or i.expires_at<=now()then raise unique_violation;end if;
 -- Retry after a lost response: rotate, so only the link returned now works.
 update adme_teams.invites set token_hash=sha256(convert_to(token,'UTF8'))where id=i.id;
 return jsonb_build_object('id',i.id,'token',token,'expiresAt',i.expires_at);
 end if;
 if exists(select 1 from adme_teams.members m join auth.users u on u.id=m.user_id where m.team_id=p_team and lower(u.email)=addr)then raise unique_violation;end if;
 if(select count(*)from adme_teams.members where team_id=p_team)>=20
 or(select count(*)from adme_teams.invites where team_id=p_team and used_at is null and expires_at>now())>=50 then raise check_violation using message='team full';end if;
 perform adme_ops.require_quota('team_invite',v::text,30,3600);
 insert into adme_teams.invites(team_id,email,role,token_hash,request_key,created_by,expires_at)
 values(p_team,addr,p_role,sha256(convert_to(token,'UTF8')),p_key,v,now()+interval '24 hours')returning * into i;
 return jsonb_build_object('id',i.id,'token',token,'expiresAt',i.expires_at);
end;$$;

create function adme_teams.accept(p_token text)returns uuid language plpgsql security definer set search_path=''as $$
declare v uuid:=adme_teams.actor();i adme_teams.invites;addr text;confirmed timestamptz;
begin
 if p_token is null or p_token!~'^[a-f0-9]{64}$'then raise invalid_parameter_value;end if;
 perform adme_ops.require_quota('team_accept',v::text,20,60);
 select * into i from adme_teams.invites where token_hash=sha256(convert_to(p_token,'UTF8'))for update;
 if found and i.used_at is not null and i.used_by=v then return i.team_id;end if;
 select lower(email),email_confirmed_at into addr,confirmed from auth.users where id=v;
 -- One answer for unknown, used, expired and someone else's invite: the link alone reveals nothing.
 if not found or i.id is null or i.used_at is not null or i.expires_at<=now()or addr is distinct from i.email or confirmed is null then
 raise sqlstate 'PT404'using message='invite unavailable';end if;
 perform 1 from adme_teams.teams where id=i.team_id for update;
 if not exists(select 1 from adme_teams.members where team_id=i.team_id and user_id=v)then
 if(select count(*)from adme_teams.members where team_id=i.team_id)>=20 then raise check_violation using message='team full';end if;
 insert into adme_teams.members(team_id,user_id,role)values(i.team_id,v,i.role);
 end if;
 update adme_teams.invites set used_at=now(),used_by=v where id=i.id;
 return i.team_id;
end;$$;

create function adme_teams.remove(p_team uuid,p_member uuid)returns void language plpgsql security definer set search_path=''as $$
declare v uuid:=adme_teams.actor();mine text;theirs text;
begin
 if p_team is null or p_member is null then raise invalid_parameter_value;end if;
 -- The team row lock serializes removals, so two admins cannot remove each other at once.
 perform 1 from adme_teams.teams where id=p_team for update;
 select role into mine from adme_teams.members where team_id=p_team and user_id=v;
 if mine is null then
 if p_member=v then return;end if;
 raise sqlstate 'PT404'using message='team unavailable';end if;
 if p_member<>v and mine<>'admin'then raise insufficient_privilege;end if;
 select role into theirs from adme_teams.members where team_id=p_team and user_id=p_member;
 if theirs is null then return;end if;
 -- A sole member may leave (the trigger dissolves the team); otherwise one admin must remain.
 if theirs='admin'and(select count(*)from adme_teams.members where team_id=p_team and role='admin')=1
 and(select count(*)from adme_teams.members where team_id=p_team)>1 then
 raise check_violation using message='last admin';end if;
 delete from adme_teams.members where team_id=p_team and user_id=p_member;
end;$$;

-- Account deletion cascades members: keep each remaining team manageable instead of orphaned.
create function adme_teams.keep_admin()returns trigger language plpgsql security definer set search_path=''as $$
begin
 if not exists(select 1 from adme_teams.members where team_id=old.team_id)then
 delete from adme_teams.teams where id=old.team_id;
 elsif not exists(select 1 from adme_teams.members where team_id=old.team_id and role='admin')then
 update adme_teams.members set role='admin'where(team_id,user_id)=(select team_id,user_id from adme_teams.members where team_id=old.team_id order by joined_at,user_id limit 1);
 end if;
 return null;
end;$$;
create trigger team_members_keep_admin after delete on adme_teams.members for each row execute function adme_teams.keep_admin();

create function public.team_create(p_name text,p_key uuid)returns uuid language sql security invoker set search_path=''as $$select adme_teams.create_team($1,$2);$$;
create function public.team_page()returns jsonb language sql security invoker set search_path=''as $$select adme_teams.page();$$;
create function public.team_invite(p_team uuid,p_email text,p_role text,p_key uuid)returns jsonb language sql security invoker set search_path=''as $$select adme_teams.invite($1,$2,$3,$4);$$;
create function public.team_accept(p_token text)returns uuid language sql security invoker set search_path=''as $$select adme_teams.accept($1);$$;
create function public.team_remove(p_team uuid,p_member uuid)returns void language sql security invoker set search_path=''as $$select adme_teams.remove($1,$2);$$;
revoke all on all functions in schema adme_teams from public,anon,authenticated,service_role;
revoke all on function public.team_create(text,uuid),public.team_page(),public.team_invite(uuid,text,text,uuid),public.team_accept(text),public.team_remove(uuid,uuid)from public,anon,authenticated,service_role;
grant execute on function adme_teams.create_team(text,uuid),adme_teams.page(),adme_teams.invite(uuid,text,text,uuid),adme_teams.accept(text),adme_teams.remove(uuid,uuid),
 public.team_create(text,uuid),public.team_page(),public.team_invite(uuid,text,text,uuid),public.team_accept(text),public.team_remove(uuid,uuid)to authenticated;
notify pgrst,'reload schema';
commit;
