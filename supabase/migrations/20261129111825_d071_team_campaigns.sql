-- D071 stage 1: a campaign owner links a campaign to one of their teams; team members read and edit it.
-- owner_id never changes (proposals, chat and passes stay with the owner); delete stays owner-only.
-- Leaving a team unlinks the leaver's campaigns, so access always follows current membership.
begin;
alter table public.campaigns add column team_id uuid references adme_teams.teams(id)on delete set null;
create index campaigns_team on public.campaigns(team_id)where team_id is not null;

create function adme_teams.member_of(p_team uuid)returns boolean language sql stable security definer set search_path=''as $$
 select p_team is not null and exists(select 1 from adme_teams.members where team_id=p_team and user_id=auth.uid());$$;
create function adme_teams.has_active_proposals(p_campaign uuid)returns boolean language sql stable security definer set search_path=''as $$
 select exists(select 1 from public.proposals where campaign_id=p_campaign and status not in('rejected','cancelled'));$$;

create policy campaigns_team_read on public.campaigns for select to authenticated using(adme_teams.member_of(team_id));
create policy campaigns_team_update on public.campaigns for update to authenticated
 using(adme_teams.member_of(team_id)and public.my_role()='brand')
 with check(adme_teams.member_of(team_id)and not is_demo and seed_id is null);

-- Table grants are broad (Supabase default), so the trigger is the boundary: no direct REST write may change the owner
-- (proposals, chat and passes follow it) or the team link (only team_link_campaign / the team FK may).
create function adme_teams.keep_campaign_owner()returns trigger language plpgsql set search_path=''as $$
begin
 if current_user in('authenticated','anon')and(
 (tg_op='INSERT'and new.team_id is not null)
 or(tg_op='UPDATE'and(new.owner_id is distinct from old.owner_id or new.team_id is distinct from old.team_id)))then
 raise insufficient_privilege;end if;
 return new;
end;$$;
create trigger campaigns_owner_fixed before insert or update of owner_id,team_id on public.campaigns for each row execute function adme_teams.keep_campaign_owner();

-- Same rules as 20261123100009, except the active-proposal check now sees proposals a team member cannot read.
create or replace function public.guard_campaign_status() returns trigger language plpgsql set search_path=public as $$
declare selected int;
begin
  if current_user not in ('authenticated','anon') then return new; end if;
  if tg_op = 'INSERT' then
    if new.status not in ('draft','published') then raise exception 'invalid_status'; end if;
  elsif new.status is distinct from old.status then
    if not ((old.status, new.status) in (('draft','published'),('draft','closed'),('published','closed'),('published','draft'),('closed','published'))) then
      raise exception 'invalid_transition';
    end if;
    if new.status = 'draft' and adme_teams.has_active_proposals(new.id) then
      raise exception 'has_active_proposals';
    end if;
  end if;
  if new.status = 'published' and new.recruit_until is not null and new.recruit_until <= now()
     and (tg_op = 'INSERT' or new.recruit_until is distinct from old.recruit_until or new.status is distinct from old.status) then
    raise exception 'deadline_passed';
  end if;
  if tg_op = 'UPDATE' and new.capacity is distinct from old.capacity and new.capacity is not null then
    selected := campaign_selected(new.id);
    if new.capacity < selected then raise exception 'capacity_below_selected'; end if;
  end if;
  return new;
end $$;

create function adme_teams.link_campaign(p_campaign uuid,p_team uuid)returns void language plpgsql security definer set search_path=''as $$
declare v uuid:=adme_teams.actor();c public.campaigns;
begin
 if p_campaign is null then raise invalid_parameter_value;end if;
 select * into c from public.campaigns where id=p_campaign for update;
 if not found or c.owner_id is distinct from v or c.is_demo or c.seed_id is not null then
 raise sqlstate 'PT404'using message='campaign unavailable';end if;
 if p_team is not null and not exists(select 1 from adme_teams.members where team_id=p_team and user_id=v)then
 raise sqlstate 'PT404'using message='team unavailable';end if;
 if c.team_id is not distinct from p_team then return;end if;
 update public.campaigns set team_id=p_team where id=p_campaign;
end;$$;

create function adme_teams.unlink_leaver()returns trigger language plpgsql security definer set search_path=''as $$
begin
 update public.campaigns set team_id=null where team_id=old.team_id and owner_id=old.user_id;
 return null;
end;$$;
create trigger team_members_unlink_campaigns after delete on adme_teams.members for each row execute function adme_teams.unlink_leaver();

-- page(): adds the team's campaigns (moderation-hidden ones only for their owner). Rest unchanged from 20261129100000.
create or replace function adme_teams.page()returns jsonb language plpgsql security definer set search_path=''as $$
declare v uuid:=adme_teams.actor();
begin
 perform adme_ops.require_quota('team_read',v::text,120,60);
 return coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'role',m.role,
 'members',(select jsonb_agg(jsonb_build_object('id',x.user_id,'name',coalesce(p.name,'이름 없음'),'role',x.role,'self',x.user_id=v)
 order by x.role,x.joined_at,x.user_id)from adme_teams.members x join public.profiles p on p.id=x.user_id where x.team_id=t.id),
 'invites',case when m.role='admin'then coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'email',i.email,'role',i.role,'expiresAt',i.expires_at)
 order by i.created_at,i.id)from adme_teams.invites i where i.team_id=t.id and i.used_at is null and i.expires_at>now()),'[]'::jsonb)else '[]'::jsonb end,
 'campaigns',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'title',coalesce(nullif(btrim(c.brief->>'title'),''),'제목 없음'),
 'status',c.status,'ownerName',coalesce(p.name,'이름 없음'),'mine',c.owner_id=v)order by c.created_at desc,c.id)
 from public.campaigns c left join public.profiles p on p.id=c.owner_id
 where c.team_id=t.id and(c.moderation_status='allowed'or c.owner_id=v)),'[]'::jsonb))
 order by t.created_at,t.id)from adme_teams.members m join adme_teams.teams t on t.id=m.team_id where m.user_id=v),'[]'::jsonb);
end;$$;

create function public.team_link_campaign(p_campaign uuid,p_team uuid)returns void language sql security invoker set search_path=''as $$select adme_teams.link_campaign($1,$2);$$;
revoke all on function adme_teams.member_of(uuid),adme_teams.has_active_proposals(uuid),adme_teams.keep_campaign_owner(),
 adme_teams.link_campaign(uuid,uuid),adme_teams.unlink_leaver(),public.team_link_campaign(uuid,uuid)from public,anon,authenticated,service_role;
grant execute on function adme_teams.member_of(uuid),adme_teams.has_active_proposals(uuid),adme_teams.keep_campaign_owner(),
 adme_teams.link_campaign(uuid,uuid),public.team_link_campaign(uuid,uuid)to authenticated;
notify pgrst,'reload schema';
commit;
