-- One account, two modes: any signed-in non-staff account can act as advertiser ('brand') or creator ('creator').
-- profiles.role stays the single "active mode" that the existing RLS policies read through public.my_role(),
-- so no policy has to change. Owned data (campaigns, creator profile, passes) is keyed by user id and survives a switch.
-- Staff ('admin') accounts are never switched. The role column is not client-writable; this is the only way to change it.
create or replace function public.switch_my_mode(p_mode text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_current text;
begin
  if v_uid is null or not public.account_access() then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_mode is null or p_mode not in ('brand', 'creator') then
    raise exception 'invalid_mode' using errcode = '22023';
  end if;
  select role into v_current from public.profiles where id = v_uid for update;
  if v_current is null then
    raise exception 'profile_missing' using errcode = 'P0002';
  end if;
  if v_current not in ('brand', 'creator') then
    raise exception 'mode_not_switchable' using errcode = '42501';
  end if;
  if v_current <> p_mode then
    update public.profiles set role = p_mode where id = v_uid;
  end if;
  return p_mode;
end
$$;

revoke all on function public.switch_my_mode(text) from public, anon;
grant execute on function public.switch_my_mode(text) to authenticated;
