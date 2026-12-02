-- PENDING (not in supabase/migrations on purpose: adding it there changes the production schema fingerprint
-- and blocks Vercel builds until the SQL is applied and ADME_PRODUCTION_SCHEMA_SHA256 is updated).
-- The app already hides planning/example creators (publicCreators filters is_demo, /creators no longer calls
-- featured_creators). This SQL makes the database agree: it unpublishes them. Reversible: set published=true.
begin;
update public.creators c
   set published = false
 where c.published
   and adme_creator.example_creator(c);
commit;
