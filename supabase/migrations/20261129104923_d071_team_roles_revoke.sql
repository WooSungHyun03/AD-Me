-- D071: team admins change a member's role and revoke a pending invite. Same lock and last-admin rule as remove.
begin;
create function adme_teams.set_role(p_team uuid,p_member uuid,p_role text)returns void language plpgsql security definer set search_path=''as $$
declare v uuid:=adme_teams.actor();mine text;theirs text;
begin
 if p_team is null or p_member is null or p_role is null or p_role not in('admin','member')then raise invalid_parameter_value;end if;
 perform 1 from adme_teams.teams where id=p_team for update;
 select role into mine from adme_teams.members where team_id=p_team and user_id=v;
 if mine is null then raise sqlstate 'PT404'using message='team unavailable';end if;
 if mine<>'admin'then raise insufficient_privilege;end if;
 select role into theirs from adme_teams.members where team_id=p_team and user_id=p_member;
 if theirs is null then raise sqlstate 'PT404'using message='member unavailable';end if;
 if theirs=p_role then return;end if;
 if theirs='admin'and(select count(*)from adme_teams.members where team_id=p_team and role='admin')=1 then
 raise check_violation using message='last admin';end if;
 update adme_teams.members set role=p_role where team_id=p_team and user_id=p_member;
end;$$;

create function adme_teams.revoke_invite(p_team uuid,p_invite uuid)returns void language plpgsql security definer set search_path=''as $$
declare v uuid:=adme_teams.actor();mine text;
begin
 if p_team is null or p_invite is null then raise invalid_parameter_value;end if;
 perform 1 from adme_teams.teams where id=p_team for update;
 select role into mine from adme_teams.members where team_id=p_team and user_id=v;
 if mine is null then raise sqlstate 'PT404'using message='team unavailable';end if;
 if mine<>'admin'then raise insufficient_privilege;end if;
 -- Idempotent: an already revoked id is a no-op; a used invite stays as the record of who joined.
 delete from adme_teams.invites where id=p_invite and team_id=p_team and used_at is null;
end;$$;

create function public.team_set_role(p_team uuid,p_member uuid,p_role text)returns void language sql security invoker set search_path=''as $$select adme_teams.set_role($1,$2,$3);$$;
create function public.team_revoke_invite(p_team uuid,p_invite uuid)returns void language sql security invoker set search_path=''as $$select adme_teams.revoke_invite($1,$2);$$;
revoke all on function adme_teams.set_role(uuid,uuid,text),adme_teams.revoke_invite(uuid,uuid),
 public.team_set_role(uuid,uuid,text),public.team_revoke_invite(uuid,uuid)from public,anon,authenticated,service_role;
grant execute on function adme_teams.set_role(uuid,uuid,text),adme_teams.revoke_invite(uuid,uuid),
 public.team_set_role(uuid,uuid,text),public.team_revoke_invite(uuid,uuid)to authenticated;
notify pgrst,'reload schema';
commit;
