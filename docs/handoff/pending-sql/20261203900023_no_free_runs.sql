-- No free allowances: every AI recommendation, bulk send, campaign/collaboration post and new conversation needs a purchase.
-- Patches the live function bodies in place (aborts if an expected statement is missing). Needs 0018 and 0020.
-- The billing boundary stays as it was: while billing is disabled (adme_release.billing_enabled() false) nothing can be bought,
-- so those calls are still let through; turn TEST billing on (adme_release.set_test_billing) to make purchase mandatory.
do $do$
declare def text; patched text;
begin
 -- AI recommendation runs (advertiser + creator partner search)
 def:=pg_get_functiondef('adme_release.authorize_ai_run(uuid,text)'::regprocedure);
 patched:=regexp_replace(def,'if used>=[0-9]+ then raise sqlstate ''PT402''','if true then raise sqlstate ''PT402''');
 if patched=def then raise exception 'authorize_ai_run: free-run check not found'; end if;
 execute patched;

 -- campaign_match / bulk_apply: no free runs and no unconditional pass for advertisers
 def:=pg_get_functiondef('adme_release.authorize_feature(uuid,text)'::regprocedure);
 patched:=replace(def,'if role_value is distinct from ''creator'' then if role_value=''brand'' then return true; end if; raise insufficient_privilege; end if;','if role_value is null or role_value not in(''creator'',''brand'') then raise insufficient_privilege; end if;');
 patched:=replace(patched,'if used>=free_runs then','if true then');
 if patched=def or position('if true then' in patched)=0 then raise exception 'authorize_feature: expected statements not found'; end if;
 execute patched;

 -- 30-day free campaign post
 def:=pg_get_functiondef('adme_release.charge_campaign_publish()'::regprocedure);
 patched:=replace(def,'if exists(select 1 from adme_release.free_service_uses where owner_id=new.owner_id and sku=''job_post'' and created_at>now()-interval ''30 days'') then','if true then');
 if patched=def then raise exception 'charge_campaign_publish: free post check not found'; end if;
 execute patched;

 -- 30-day free collaboration post
 def:=pg_get_functiondef('adme_release.guard_collab_publish()'::regprocedure);
 patched:=replace(def,'if exists(select 1 from adme_release.free_service_uses where owner_id=actor and sku=''collab_post'' and created_at>now()-interval ''30 days'') then','if true then');
 if patched=def then raise exception 'guard_collab_publish: free post check not found'; end if;
 execute patched;

 -- 20 free new conversations per 30 days
 def:=pg_get_functiondef('adme_ops.charge_new_conversation()'::regprocedure);
 patched:=replace(def,'free_per_period constant integer:=20;','free_per_period constant integer:=0;');
 if patched=def then raise exception 'charge_new_conversation: free allowance not found'; end if;
 execute patched;
end $do$;
