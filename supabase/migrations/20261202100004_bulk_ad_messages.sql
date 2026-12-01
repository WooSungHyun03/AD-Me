begin;
create schema if not exists adme_bulk;
grant usage on schema adme_bulk to authenticated;
create table adme_bulk.sends(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
 send_key uuid not null, body text not null, campaign_id uuid references public.campaigns(id) on delete set null,
 requested integer not null, delivered integer not null default 0, skipped integer not null default 0,
 created_at timestamptz not null default now(), unique(owner_id,send_key), check(length(body) between 1 and 3000), check(requested between 1 and 50)
);
create table adme_bulk.recipients(
 send_id uuid not null references adme_bulk.sends(id) on delete cascade,
 creator_id text not null, status text not null check(status in('delivered','blocked','duplicate','self','not_contactable')),
 thread_id uuid, message_id uuid, primary key(send_id,creator_id)
);
alter table adme_bulk.sends enable row level security;
alter table adme_bulk.recipients enable row level security;
create policy bulk_sends_owner_read on adme_bulk.sends for select to authenticated using(owner_id=auth.uid());
create policy bulk_recipients_owner_read on adme_bulk.recipients for select to authenticated using(exists(select 1 from adme_bulk.sends s where s.id=send_id and s.owner_id=auth.uid()));
revoke all on adme_bulk.sends,adme_bulk.recipients from public,anon,service_role;
grant select on adme_bulk.sends,adme_bulk.recipients to authenticated;

create function adme_bulk.send(p_key uuid,p_creator_refs text[],p_body text,p_campaign uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); send_id uuid; ref text; creator public.creators; thread uuid; message uuid; delivered_count integer:=0; skipped_count integer:=0; status_value text; seen text[]:='{}'; seen_creators text[]:='{}'; campaign_owner uuid; message_body text;
begin
 if actor is null or public.my_role() is distinct from 'brand' or not public.account_access() then raise insufficient_privilege; end if;
 if not exists(select 1 from public.brand_profiles b where b.owner_id=actor and b.published) then raise exception 'ADVERTISER_REGISTRATION_REQUIRED' using errcode='42501'; end if;
 if p_key is null or p_body is null or length(btrim(p_body)) not between 1 and 3000 or coalesce(array_length(p_creator_refs,1),0) not between 1 and 50 then raise invalid_parameter_value; end if;
 if p_campaign is not null then select owner_id into campaign_owner from public.campaigns where id=p_campaign and status in('draft','published','closed'); if campaign_owner is distinct from actor then raise insufficient_privilege; end if; end if;
 select id into send_id from adme_bulk.sends where owner_id=actor and send_key=p_key;
 if send_id is not null then return (select jsonb_build_object('id',s.id,'delivered',s.delivered,'skipped',s.skipped,'replayed',true) from adme_bulk.sends s where s.id=send_id); end if;
 message_body:=btrim(p_body)||case when p_campaign is null then '' else E'\n\n캠페인 확인: /jobs/'||p_campaign::text end;
 if length(message_body)>3000 then raise invalid_parameter_value; end if;
 insert into adme_bulk.sends(owner_id,send_key,body,campaign_id,requested) values(actor,p_key,btrim(p_body),p_campaign,array_length(p_creator_refs,1)) returning id into send_id;
 foreach ref in array p_creator_refs loop
  if ref=any(seen) then status_value:='duplicate'; else
   seen:=array_append(seen,ref);
   select * into creator from public.creators c where c.id=adme_creator.resolve_reference(ref) and c.published and c.owner_id is not null and adme_privacy.actor_active(c.owner_id) and c.profile->>'owner_consent'='true' for share;
   if not found then status_value:='not_contactable';
   elsif creator.id=any(seen_creators) then status_value:='duplicate';
   elsif creator.owner_id=actor then status_value:='self';
   else
    seen_creators:=array_append(seen_creators,creator.id);
    if public.contact_denied(actor,creator.owner_id) is not null then status_value:='blocked';
    else
     begin
      insert into adme_messaging.direct_threads(context,context_id,owner_id,requester_id)
       values('creator',adme_creator.public_reference(creator.id),creator.owner_id,actor) on conflict(context,context_id,owner_id,requester_id) do nothing;
      select t.id into thread from adme_messaging.direct_threads t
       where t.context='creator' and t.context_id=adme_creator.public_reference(creator.id) and t.owner_id=creator.owner_id and t.requester_id=actor;
      insert into adme_messaging.direct_messages(thread_id,sender_id,idempotency_key,body)
       values(thread,actor,md5(p_key::text||':'||creator.id)::uuid,message_body) returning id into message;
      update adme_messaging.direct_threads set last_message_at=now() where id=thread;
      if adme_release.billing_enabled() or adme_release.private_test_buyer(actor) then perform adme_ops.marketplace_credit(actor,'bulk_message',send_id::text||':'||creator.id,jsonb_build_object('messageId',message,'threadId',thread)); end if;
      status_value:='delivered'; delivered_count:=delivered_count+1;
     exception when insufficient_privilege then status_value:='blocked'; when others then raise;
     end;
    end if;
   end if;
  end if;
  insert into adme_bulk.recipients(send_id,creator_id,status,thread_id,message_id) values(send_id,ref,status_value,case when status_value='delivered' then thread end,case when status_value='delivered' then message end) on conflict do nothing;
  if status_value<>'delivered' then skipped_count:=skipped_count+1; end if;
 end loop;
 update adme_bulk.sends set delivered=delivered_count,skipped=skipped_count where id=send_id;
 return jsonb_build_object('id',send_id,'delivered',delivered_count,'skipped',skipped_count,'replayed',false);
end $$;
revoke all on function adme_bulk.send(uuid,text[],text,uuid) from public,anon,authenticated,service_role;
create function public.bulk_ad_message_send(p_key uuid,p_creator_refs text[],p_body text,p_campaign uuid default null) returns jsonb language sql security definer set search_path='' as $$select adme_bulk.send($1,$2,$3,$4)$$;
revoke all on function public.bulk_ad_message_send(uuid,text[],text,uuid) from public,anon,service_role;
grant execute on function public.bulk_ad_message_send(uuid,text[],text,uuid) to authenticated;
create function public.bulk_ad_message_history() returns jsonb language sql security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'body',s.body,'createdAt',s.created_at,'requested',s.requested,'delivered',s.delivered,'skipped',s.skipped,'campaignId',s.campaign_id) order by s.created_at desc),'[]'::jsonb) from adme_bulk.sends s where s.owner_id=auth.uid()
$$;
revoke all on function public.bulk_ad_message_history() from public,anon,service_role;
grant execute on function public.bulk_ad_message_history() to authenticated;
create function public.bulk_message_contactable_creators() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'name',c.profile->>'name','avatar',c.profile->>'avatar_url') order by c.id),'[]'::jsonb)
 from public.creators c where public.my_role()='brand' and public.account_access() and c.published and c.owner_id is not null
 and adme_privacy.actor_active(c.owner_id) and c.profile->>'owner_consent'='true' and c.profile->>'is_available'='true'
 and public.contact_denied(auth.uid(),c.owner_id) is null
$$;
revoke all on function public.bulk_message_contactable_creators() from public,anon,service_role;
grant execute on function public.bulk_message_contactable_creators() to authenticated;
-- The old compatibility wrapper blocked every real marketplace job application because it treated
-- the presence of a job_posts row as a locked campaign. Applications now use the free proposal path.
create or replace function public.create_creator_proposal(p_campaign uuid,p_creator text,p_kind text,p_brief text) returns uuid
language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(public.account_access(),false) then raise insufficient_privilege; end if;
 return adme_creator.create_proposal(p_campaign,p_creator,p_kind,p_brief);
end $$;
revoke all on function public.create_creator_proposal(uuid,text,text,text) from public,anon,service_role;
grant execute on function public.create_creator_proposal(uuid,text,text,text) to authenticated;
create function public.creator_service_badges(p_creator_refs text[]) returns jsonb
language sql stable security definer set search_path='' as $$
 -- Keys are the references the caller asked with (public references on every listing).
 select coalesce(jsonb_object_agg(requested.ref,jsonb_build_object(
  'verified',exists(select 1 from adme_ops.channel_claims cl where cl.owner_id=c.owner_id and cl.verified_at is not null and cl.consent_at is not null),
  'hot',exists(select 1 from public.entitlements e where e.owner_id=c.owner_id and e.sku='creator_hot' and e.revoked_at is null and e.starts_at<=now() and e.expires_at>now() and ((e.grant_reason='purchase' and exists(select 1 from public.orders o where o.id=e.order_id and o.status='paid')) or e.grant_reason='admin_grant'))
  )),'{}'::jsonb)
 from unnest(coalesce(p_creator_refs,'{}')) as requested(ref)
 join public.creators c on c.id=adme_creator.resolve_reference(requested.ref)
 where c.published and c.owner_id is not null
$$;
revoke all on function public.creator_service_badges(text[]) from public,service_role;
grant execute on function public.creator_service_badges(text[]) to anon,authenticated;
notify pgrst,'reload schema';
commit;
