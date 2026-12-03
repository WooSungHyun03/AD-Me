-- Recommendations use the advertiser's product/audience words, and verified example creators are eligible.
begin;

-- Only short words, at most two per candidate, ever reach the model.
create function adme_brand_recommendations.safe_keywords(p_keywords jsonb,p_id text) returns jsonb
language sql immutable set search_path='' as $$
 select coalesce(jsonb_agg(w order by ord),'[]'::jsonb) from (
  select v w,min(ord) ord from jsonb_array_elements_text(case when jsonb_typeof(p_keywords->p_id)='array' then p_keywords->p_id else '[]'::jsonb end) with ordinality as t(v,ord)
  where v ~ '^[가-힣A-Za-z][가-힣A-Za-z ·_-]{0,49}$' and length(v)>=2 group by v order by min(ord) limit 2
 ) k
$$;
revoke all on function adme_brand_recommendations.safe_keywords(jsonb,text) from public,anon,authenticated,service_role;

do $do$
declare d text; a text; b text; c text;
begin
 d:=pg_get_functiondef('adme_brand_recommendations.create_request(text[],text[],text,integer,text,text,text,text[])'::regprocedure);
 a:=$q$'categories',adme_creator_affinity.safe_tags(dto->'categories'),$q$;
 b:=$q$'categories',jsonb_build_array(p_category),$q$;
 c:=$q$coalesce(profile->>'is_demo','false')='false' and profile->>'is_available'='true'$q$;
 if position(a in d)=0 or position(b in d)=0 or position(c in d)=0 or position('p_preferences text[])' in d)=0 then raise exception 'STOP: recommendation request definition changed'; end if;
 d:=replace(d,'p_preferences text[])','p_preferences text[], p_keywords jsonb DEFAULT ''{}''::jsonb)');
 d:=replace(d,a,$q$'categories',adme_creator_affinity.safe_tags(dto->'categories')||adme_brand_recommendations.safe_keywords(p_keywords,adme_creator.public_reference(c.id)),$q$);
 d:=replace(d,b,$q$'categories',jsonb_build_array(p_category)||adme_brand_recommendations.safe_keywords(p_keywords,ch.channel_id),$q$);
 d:=replace(d,c,$q$(coalesce(profile->>'is_demo','false')='false' or adme_creator.example_creator(creators)) and profile->>'is_available'='true'$q$);
 execute d;
end $do$;

drop function public.brand_recommendation_create(text[],text[],text,integer,text,text,text,text[]);
drop function adme_brand_recommendations.create_request(text[],text[],text,integer,text,text,text,text[]);
create function public.brand_recommendation_create(p_refs text[],p_channels text[],p_category text,p_budget integer,p_category_policy text,p_budget_policy text,p_format text,p_preferences text[],p_keywords jsonb default '{}'::jsonb)
returns uuid language sql set search_path='' as $$select adme_brand_recommendations.create_request($1,$2,$3,$4,$5,$6,$7,$8,$9);$$;
revoke all on function adme_brand_recommendations.create_request(text[],text[],text,integer,text,text,text,text[],jsonb),public.brand_recommendation_create(text[],text[],text,integer,text,text,text,text[],jsonb) from public,anon,authenticated,service_role;
grant execute on function adme_brand_recommendations.create_request(text[],text[],text,integer,text,text,text,text[],jsonb),public.brand_recommendation_create(text[],text[],text,integer,text,text,text,text[],jsonb) to authenticated;

notify pgrst,'reload schema';
commit;
