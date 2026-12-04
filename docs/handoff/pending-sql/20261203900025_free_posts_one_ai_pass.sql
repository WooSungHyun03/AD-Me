-- 1) Campaign and collaboration posting are free again (no pass, no credit).
-- 2) One AI pass: any of brand_ai / creator_ai / campaign_match unlocks every AI recommendation feature.
-- Patches the live function bodies in place and is safe to run twice. Needs 0018, 0020 and 0023.
do $do$
declare def text; patched text;
begin
 def:=pg_get_functiondef('adme_release.charge_campaign_publish()'::regprocedure);
 if position('if true or session_user' in def)=0 then
  patched:=replace(def,'if session_user in(''postgres'',''supabase_admin'') or new.is_demo','if true or session_user in(''postgres'',''supabase_admin'') or new.is_demo');
  if patched=def then raise exception 'charge_campaign_publish: expected statement not found'; end if;
  execute patched;
 end if;

 def:=pg_get_functiondef('adme_release.guard_collab_publish()'::regprocedure);
 if position('free-collab-post' in def)=0 then
  patched:=replace(def,'if not (adme_release.billing_enabled() or adme_release.private_test_buyer(actor)) then return new; end if;','if true then return new; end if; -- free-collab-post');
  if patched=def then raise exception 'guard_collab_publish: expected statement not found'; end if;
  execute patched;
 end if;

 def:=pg_get_functiondef('adme_release.authorize_ai_run(uuid,text)'::regprocedure);
 if position('e.sku in(''brand_ai'',''creator_ai'',''campaign_match'')' in def)=0 then
  patched:=replace(def,'e.sku=sku_value','e.sku in(''brand_ai'',''creator_ai'',''campaign_match'')');
  patched:=replace(patched,'o.sku=sku_value','o.sku in(''brand_ai'',''creator_ai'',''campaign_match'')');
  if patched=def then raise exception 'authorize_ai_run: expected statement not found'; end if;
  execute patched;
 end if;

 def:=pg_get_functiondef('adme_release.authorize_feature(uuid,text)'::regprocedure);
 if position('p_sku=''campaign_match'' and e.sku' in def)=0 then
  patched:=replace(def,'e.sku=p_sku','(e.sku=p_sku or (p_sku=''campaign_match'' and e.sku in(''brand_ai'',''creator_ai'')))');
  patched:=replace(patched,'o.sku=p_sku','(o.sku=p_sku or (p_sku=''campaign_match'' and o.sku in(''brand_ai'',''creator_ai'')))');
  if patched=def then raise exception 'authorize_feature: expected statement not found'; end if;
  execute patched;
 end if;
end $do$;
