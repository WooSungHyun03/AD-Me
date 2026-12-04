-- Repairs the worker "finish" chain in production. An earlier script was applied twice, so
-- ops_worker_finish_before_campaign_match held a copy of the message-draft handler and the chain looped
-- (message_draft -> campaign_match -> message_draft ...), which ends in "stack depth limit exceeded".
-- This restores the brand-recommendation handler that belongs at that position. Safe to run twice.
CREATE OR REPLACE FUNCTION adme_ops.ops_worker_finish_before_campaign_match(p_token text, p_id uuid, p_lease uuid, p_result jsonb, p_error text, p_elapsed integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j adme_ops.jobs; r adme_brand_recommendations.requests;
begin
  perform adme_ops.verify_worker(p_token);
  select * into j from adme_ops.jobs where id=p_id and kind='brand_recommendation' and status='running' and lease=p_lease and lease_until>now() for update;
  if found and p_error is null then
    select * into r from adme_brand_recommendations.requests where id=p_id;
    if not found or not adme_brand_recommendations.valid_output(p_result,r.source_version,r.source) then
      return adme_ops.ops_worker_finish_before_recommendation(p_token,p_id,p_lease,null,'RECOMMENDATION_INVALID_OUTPUT',p_elapsed);
    end if;
  end if;
  return adme_ops.ops_worker_finish_before_recommendation(p_token,p_id,p_lease,p_result,p_error,p_elapsed);
end; $function$

;
