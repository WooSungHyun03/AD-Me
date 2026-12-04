-- DEV-A (12-digit) and DEV-B (14-digit) migrations both redefine these functions, so whichever applied last
-- silently erased the other side's checks. This file is the single final definition for each, in any apply order.

-- 1. transition_proposal: DEV-B rules (cancel, block/contact check, verified creator, capacity under row lock,
--    proposal_events for notifications) + DEV-A rules (versioned delivery review, per-user quota).
create or replace function public.transition_proposal(p_id uuid, p_action text) returns text
language plpgsql security definer set search_path=public as $$
declare p proposals; r text; starter text; cap int; reason text;
begin
  select * into p from proposals where id = p_id for update;
  if not found or auth.uid() is null or auth.uid() not in (p.brand_id, p.creator_user_id) then raise exception 'forbidden'; end if;
  r := case when auth.uid() = p.brand_id then 'brand' else 'creator' end;
  starter := case when p.kind = 'proposal' then 'brand' else 'creator' end;
  if p_action in ('submitted','completed','revision_requested') and (adme_delivery.enabled()
     or coalesce((select managed from adme_delivery.rooms where proposal_id = p.id), false)) then
    raise exception 'versioned review required' using errcode = '40001';
  end if;
  if not ((p.status = 'pending' and p_action in ('accepted','rejected') and r <> starter)
    or (p.status = 'pending' and p_action = 'cancelled' and r = starter)
    or (p.status in ('accepted','revision_requested') and p_action = 'submitted' and r = 'creator'
        and exists(select 1 from messages where proposal_id = p.id and kind = 'deliverable'))
    or (p.status = 'submitted' and p_action in ('completed','revision_requested') and r = 'brand')) then
    raise exception 'invalid transition';
  end if;
  perform adme_ops.require_quota('delivery_legacy_transition', auth.uid()::text, 30, 3600);
  if p_action = 'accepted' then
    reason := contact_denied(auth.uid(), case when r = 'brand' then p.creator_user_id else p.brand_id end);
    if reason is not null then raise exception '%', reason; end if;
    if not exists(select 1 from creators c where c.id = p.creator_id and c.published and c.claim_status = 'verified'
                  and c.owner_id = p.creator_user_id) then
      raise exception 'creator_unavailable';
    end if;
    -- Campaign row lock serializes concurrent accepts so capacity cannot be exceeded.
    select capacity into cap from campaigns where id = p.campaign_id for update;
    if cap is not null and campaign_selected(p.campaign_id) >= cap then raise exception 'capacity_full'; end if;
  end if;
  update proposals set status = p_action, updated_at = now() where id = p.id;
  insert into proposal_events(proposal_id, actor_id, recipient_id, from_status, to_status)
  values (p.id, auth.uid(), case when r = 'brand' then p.creator_user_id else p.brand_id end, p.status, p_action);
  insert into audit_log(actor_id, entity_id, action) values (auth.uid(), p.id::text, p_action);
  return p_action;
end $$;

-- 2. HOT catalog: keep DEV-A's YouTube/moderation gates (active_hot_creators from 202611230075, restated so a
--    lexical-order apply cannot revert it to the DEV-B body) and add DEV-B's revoked/admin-grant handling.
create or replace function adme_creator.hot_catalog_legacy_ref()
returns table(creator_id text, profile jsonb, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id,adme_creator.catalog_dto(c),max(e.expires_at) from public.creators c
  join public.entitlements e on e.owner_id=c.owner_id left join public.orders o on o.id=e.order_id
  where c.published and c.moderation_status='allowed' and adme_creator.catalog_dto(c) is not null
    and e.sku='creator_hot' and e.revoked_at is null and e.starts_at<=now() and e.expires_at>now()
    and (e.order_id is null or o.status='paid')
  group by c.id,c.profile,c.published,c.moderation_status,c.owner_id,c.created_at order by max(e.expires_at) desc,c.id collate "C" limit 6;
$$;
create or replace function public.active_hot_creators()
returns table(creator_id text, profile jsonb, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
 select h.creator_id,h.profile,h.expires_at from adme_creator.hot_catalog()h
 join public.creators c on c.id=adme_creator.resolve_reference(h.creator_id)
 where adme_release.billing_enabled()and c.profile->'platforms'?'youtube'
 and exists(select 1 from adme_ops.channel_claims cl join adme_ops.channels ch using(channel_id)where cl.owner_id=c.owner_id and cl.verified_at is not null and cl.consent_at is not null and ch.review='accepted'and ch.fetched_at>now()-interval '30 days');
$$;

-- 3. The 3-arg moderate_entity stays DEV-A's deprecated stub: moderation goes through the audited,
--    reason-required admin_moderate_entity RPC (DEV-B's direct publish toggle skipped reason and audit).
create or replace function public.moderate_entity(p_kind text,p_id text,p_published boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  raise exception 'moderation reason required; upgrade client' using errcode='22023';
end;
$$;
