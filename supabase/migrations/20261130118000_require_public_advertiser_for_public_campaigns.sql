-- Public campaign listings require a published, safe advertiser profile.
-- Owners still retain access to their own unpublished campaigns.
-- This prevents unverified owner-only campaign drafts from appearing as public ads.
do $$
declare body text;
begin
 body:=pg_get_functiondef('adme_ops.marketplace_board(uuid)'::regprocedure);
 if strpos(body,'adme_privacy.actor_active(c.owner_id) and (')=0
   or strpos(body,'left join public.brand_profiles b on b.owner_id=c.owner_id and b.published')=0
 then raise exception 'Unexpected marketplace public projection; review before applying';end if;
 body:=replace(body,'adme_privacy.actor_active(c.owner_id) and (','adme_privacy.actor_active(c.owner_id) and b.id is not null and (');
 execute body;
end;
$$;
notify pgrst,'reload schema';
