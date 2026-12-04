-- Every account can buy every pass: the purchase no longer depends on the account's current mode (role).
-- Patches the live function bodies in place (aborts if an expected statement is missing).
do $do$
declare def text; patched text;
begin
 def:=pg_get_functiondef('adme_release.marketplace_order75(text)'::regprocedure);
 patched:=replace(def,'if not found or public.my_role()is distinct from item.role then raise insufficient_privilege;end if;','if not found then raise insufficient_privilege;end if;');
 if patched<>def then execute patched; end if;
 if pg_get_functiondef('adme_release.marketplace_order75(text)'::regprocedure) like '%item.role%' then raise exception 'marketplace_order75: role check still present'; end if;

 -- The older order function is only patched where it still carries the role check (it may already be replaced in production).
 if to_regprocedure('adme_release.create_order_legacy(text)') is not null then
  def:=pg_get_functiondef('adme_release.create_order_legacy(text)'::regprocedure);
  patched:=regexp_replace(def,'\s*or\s+(public\.)?my_role\(\)\s*(<>|is distinct from)\s*item\.role','','i');
  if patched<>def then execute patched; end if;
 end if;
end $do$;
