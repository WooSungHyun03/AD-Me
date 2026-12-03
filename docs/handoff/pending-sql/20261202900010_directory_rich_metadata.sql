-- APPLIED to hosted DB by hand on 2026-12-02 (kept here as the record; NOT in supabase/migrations on purpose:
-- it would change the production schema fingerprint). Makes youtube_directory_page return the channel
-- metadata the directory table shows (views, videoCount, createdAt, description, handle). Idempotent.
do $$declare definition text;
 previous text := $f$jsonb_build_object('avatar',ch.metadata->'avatar','topics',ch.metadata->'topics')metadata$f$;
 replacement text := $f$jsonb_build_object('avatar',ch.metadata->'avatar','topics',ch.metadata->'topics','handle',ch.metadata->'handle','description',left(ch.metadata->>'description',400),'createdAt',ch.metadata->'createdAt','views',ch.metadata->'views','videoCount',ch.metadata->'videoCount')metadata$f$;
begin
 definition:=pg_get_functiondef('adme_ops.youtube_directory_page(jsonb,text,integer)'::regprocedure);
 if strpos(definition,previous)=0 then
  if strpos(definition,replacement)>0 then return; end if;
  raise exception 'Expected directory metadata expression is missing';
 end if;
 execute replace(definition,previous,replacement);
end;$$;
notify pgrst,'reload schema';
