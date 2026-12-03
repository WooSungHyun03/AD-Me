-- Read-only supplemental verification. Each query must return zero rows.
select '20261130118000' as missing_version where not exists(select 1 from supabase_migrations.schema_migrations where version='20261130118000');
select 'public board includes a campaign without a public brand' as violation
where exists(
 select 1 from public.campaigns c
 where c.id='901c0aae-cdd9-472b-8b99-496ad3578380'
   and c.status='published'
   and not exists(select 1 from public.brand_profiles b where b.owner_id=c.owner_id and b.published)
   and exists(select 1 from jsonb_array_elements(public.marketplace_board(null)) row where row->>'id'=c.id::text)
);
select 'public campaigns projection lacks advertiser-profile guard' as violation
where position('adme_privacy.actor_active(c.owner_id) and b.id is not null and (' in pg_get_functiondef('adme_ops.marketplace_board(uuid)'::regprocedure))=0;
