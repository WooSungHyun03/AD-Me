-- One account can now be both advertiser and creator (see 20261203900021_account_mode_switch.sql), so an account
-- could otherwise apply to its own campaign or propose to its own channel. Block it at the table, whatever path inserts.
-- (Direct threads already carry check(owner_id <> requester_id).)
create or replace function public.proposals_no_self()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.brand_id = new.creator_user_id then
    raise exception 'self_proposal_not_allowed' using errcode = '42501';
  end if;
  return new;
end
$$;

drop trigger if exists proposals_no_self on public.proposals;
create trigger proposals_no_self
  before insert on public.proposals
  for each row execute function public.proposals_no_self();
