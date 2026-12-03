-- R006: public reference capability flags, never account IDs or contact values.
begin;
create function public.creator_collaboration_capabilities(p_refs text[]) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare result jsonb;
begin
 if p_refs is null or cardinality(p_refs)>200 or exists(select 1 from unnest(p_refs)r where r is null or length(r)not between 1 and 100)then raise invalid_parameter_value;end if;
 perform adme_ops.require_quota('creator_capabilities',coalesce(auth.uid()::text,'anonymous'),case when auth.uid()is null then 300 else 120 end,60);
 select coalesce(jsonb_agg(jsonb_build_object('id',ref,'verified',verified,
  'contactAvailable',coalesce(verified and c.profile->>'is_available'='true' and public.my_role()='brand' and auth.uid()<>c.owner_id and not public.contact_denied(auth.uid(),c.owner_id),false)
 )order by ref),'[]'::jsonb)into result
 from unnest(p_refs)ref join public.creators c on c.id=adme_creator.resolve_reference(ref)
 cross join lateral(select exists(select 1 from adme_ops.channel_claims claim join adme_ops.channels ch on ch.channel_id=claim.channel_id
  where claim.owner_id=c.owner_id and claim.verified_at is not null and claim.consent_at is not null and ch.review='accepted'and adme_ops.channel_fresh(ch.channel_id))verified)x
 where adme_creator.catalog_dto(c)is not null and not coalesce((c.profile->>'is_demo')::boolean,false)
  and adme_privacy.actor_active(c.owner_id);
 return result;
end;
$$;
revoke all on function public.creator_collaboration_capabilities(text[]) from public,anon,authenticated,service_role;
grant execute on function public.creator_collaboration_capabilities(text[]) to anon,authenticated;
notify pgrst,'reload schema';
commit;
