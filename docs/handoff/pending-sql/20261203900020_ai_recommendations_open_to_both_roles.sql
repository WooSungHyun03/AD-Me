-- AI recommendations are open to advertiser AND creator accounts: the role checks of the two recommendation pipelines
-- are widened in place (live function bodies are patched, each with a STOP guard). Needs 0018 and 0019 applied. Idempotent.
-- NOT in supabase/migrations on purpose (schema fingerprint); apply by hand in the SQL editor.
begin;

do $do$
declare d text; r record; hits int; patched int:=0; pairs text[][]:=array[
 array['adme_creator_match','create_run','public.my_role() is distinct from ''creator''','public.my_role() not in(''creator'',''brand'')'],
 array['adme_creator_match','get_run','public.my_role() is distinct from ''creator''','public.my_role() not in(''creator'',''brand'')'],
 array['adme_brand_recommendations','create_request','public.my_role() is distinct from ''brand''','public.my_role() not in(''brand'',''creator'')'],
 array['adme_brand_recommendations','get_request','public.my_role() is distinct from ''brand''','public.my_role() not in(''brand'',''creator'')'],
 array['adme_release','authorize_feature','if role_value is distinct from ''creator'' then raise insufficient_privilege; end if;','if role_value is distinct from ''creator'' then if role_value=''brand'' then return true; end if; raise insufficient_privilege; end if;'],
 array['adme_release','authorize_ai_run','(p_kind=''brand_recommendation'' and role_value<>''brand'')','false']
]; i int;
begin
 for i in 1..array_length(pairs,1) loop
  hits:=0;
  for r in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname=pairs[i][1] and p.proname=pairs[i][2] loop
   hits:=hits+1;
   d:=pg_get_functiondef(r.oid);
   if position(pairs[i][3] in d)>0 then execute replace(d,pairs[i][3],pairs[i][4]); patched:=patched+1;
   elsif position(pairs[i][4] in d)=0 then raise exception 'STOP: %.% changed',pairs[i][1],pairs[i][2]; end if;
  end loop;
  if hits=0 then raise exception 'STOP: %.% missing',pairs[i][1],pairs[i][2]; end if;
 end loop;
 raise notice 'patched % function(s)',patched;
end $do$;

notify pgrst,'reload schema';
commit;
