-- R005: full-database campaign and advertiser search with scoped public projections.
begin;
create or replace function adme_ops.marketplace_board(p_id uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(result) order by result.created_at desc,result.id),'[]'::jsonb) from (
 select c.id,c.brief,
   case when c.status='published' and j.expires_at<=now() then 'closed' else c.status end as status,
   j.expires_at,c.recruit_until,c.capacity,public.campaign_selected(c.id) as selected_count,
   adme_ops.campaign_accepting_at(c,statement_timestamp()) as accepting,
   coalesce(c.owner_id=auth.uid(),false) as owned,
   exists(select 1 from public.proposals p where p.campaign_id=c.id and p.creator_user_id=auth.uid() and p.kind='application') as applied,
   case when c.is_demo and c.seed_id like 'public-example-%' then b.brand_name end as example_brand,
   c.is_demo and coalesce(c.seed_id like 'public-example-%',false) as is_example,
   b.id as brand_id,b.brand_name,c.created_at
 from public.campaigns c left join adme_ops.job_posts j on j.campaign_id=c.id
 left join public.brand_profiles b on b.owner_id=c.owner_id and b.published
   and adme_creator.safe_public_text(b.brand_name) and adme_creator.safe_public_text(b.industry) and adme_creator.safe_public_text(b.introduction)
 where (p_id is null or c.id=p_id) and (
   c.owner_id=auth.uid() or (
    c.moderation_status='allowed' and adme_privacy.actor_active(c.owner_id) and (
     (c.status='published' and (j.campaign_id is null or j.expires_at>now()) and (not c.is_demo or adme_release.demo_catalog_enabled()))
     or (c.is_demo and c.seed_id like 'public-example-%' and c.status='closed' and b.id is not null)
    )
   )
 )
 ) result;
$$;

create function public.campaign_directory_page(p_filters jsonb default '{}'::jsonb,p_cursor text default null,p_limit int default 12)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare f jsonb:=jsonb_build_object('query','','category','','brand','','minBudget',null,'maxBudget',null,'open',false,'sort','latest')||coalesce(p_filters,'{}'::jsonb);
 signature text; cur jsonb; cursor_k numeric; cursor_id uuid; low bigint; high bigint; result jsonb;
begin
 if jsonb_typeof(p_filters)<>'object' or exists(select 1 from jsonb_object_keys(f) k where k not in('query','category','brand','minBudget','maxBudget','open','sort'))
 or jsonb_typeof(f->'query')<>'string' or length(f->>'query')>120
 or jsonb_typeof(f->'category')<>'string' or length(f->>'category')>80
 or jsonb_typeof(f->'brand')<>'string' or length(f->>'brand')>120
 or jsonb_typeof(f->'open')<>'boolean' or f->>'sort' not in('latest','deadline','budget_low','budget_high')
 or p_limit is null or p_limit not between 1 and 50 then raise invalid_parameter_value;end if;
 begin
 low:=(f->>'minBudget')::bigint;high:=(f->>'maxBudget')::bigint;
 if (low is not null and low not between 0 and 100000000)or(high is not null and high not between 0 and 100000000)or low>high then raise invalid_parameter_value;end if;
 exception when others then raise invalid_parameter_value;end;
 signature:=md5(f::text);
 if p_cursor is not null then
  if length(p_cursor)>1500 then raise invalid_parameter_value;end if;
  begin
   cur:=convert_from(decode(p_cursor,'base64'),'UTF8')::jsonb;
   if cur->>'v' is distinct from '1' or cur->>'h' is distinct from signature then raise invalid_parameter_value;end if;
   cursor_k:=(cur->>'k')::numeric;cursor_id:=(cur->>'id')::uuid;
   if cursor_k is null or cursor_id is null then raise invalid_parameter_value;end if;
  exception when others then raise invalid_parameter_value;end;
 end if;
 perform adme_ops.require_quota('campaign_directory',coalesce(auth.uid()::text,'anonymous'),case when auth.uid()is null then 300 else 120 end,60);
 with visible as materialized(
  select value row,(value->>'id')::uuid id,
   case f->>'sort' when 'deadline' then coalesce(extract(epoch from least((value->>'expires_at')::timestamptz,(value->>'recruit_until')::timestamptz,(value->'brief'->'terms'->'recruitment'->>'end')::timestamptz)),999999999999)
    when 'budget_low' then (value->'brief'->>'budget_krw')::numeric when 'budget_high' then -(value->'brief'->>'budget_krw')::numeric
    else -extract(epoch from (value->>'created_at')::timestamptz) end k
  from jsonb_array_elements(adme_ops.marketplace_board())
 ),filtered as materialized(
  select * from visible where
   (f->>'query'='' or position(lower(f->>'query') in lower(concat_ws(' ',row->'brief'->>'title',row->'brief'->>'product',row->'brief'->>'category',row->'brief'->>'target_audience',row->'brief'->>'goal',row->>'brand_name')))>0)
   and(f->>'category'=''or row->'brief'->>'category'=f->>'category')
   and(f->>'brand'=''or row->>'brand_id'=f->>'brand'or row->>'brand_name'=f->>'brand')
   and(low is null or(row->'brief'->>'budget_krw')::bigint>=low)and(high is null or(row->'brief'->>'budget_krw')::bigint<=high)
   and(not(f->>'open')::boolean or(row->>'accepting')::boolean)
 ),page as(
  select *,row_number()over(order by k,id)rn from filtered where p_cursor is null or(k,id)>(cursor_k,cursor_id) order by k,id limit p_limit+1
 )select jsonb_build_object('version',1,'items',coalesce((select jsonb_agg(row order by rn)from page where rn<=p_limit),'[]'::jsonb),
  'total',(select count(*)from filtered),
  'categories',coalesce((select jsonb_agg(category order by category)from(select distinct row->'brief'->>'category' category from visible)x),'[]'::jsonb),
  'brands',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name)order by name)from(select distinct row->>'brand_id' id,row->>'brand_name' name from visible where row->>'brand_id'is not null)x),'[]'::jsonb),
  'nextCursor',case when exists(select 1 from page where rn>p_limit)then(select replace(encode(convert_to(jsonb_build_object('v',1,'h',signature,'k',k,'id',id)::text,'UTF8'),'base64'),chr(10),'')from page where rn=p_limit)else null end
 )into result;return result;
end;
$$;

create function public.brand_directory_page(p_filters jsonb default '{}'::jsonb,p_cursor text default null,p_limit int default 12)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare f jsonb:=jsonb_build_object('query','','industry','','sort','latest','id','')||coalesce(p_filters,'{}'::jsonb);
 signature text;cur jsonb;cursor_k numeric;cursor_name text;cursor_id uuid;result jsonb;
begin
 if jsonb_typeof(p_filters)<>'object'or exists(select 1 from jsonb_object_keys(f)k where k not in('query','industry','sort','id'))
 or jsonb_typeof(f->'query')<>'string'or length(f->>'query')>120
 or jsonb_typeof(f->'industry')<>'string'or length(f->>'industry')>80
 or jsonb_typeof(f->'id')<>'string'or length(f->>'id')>36
 or f->>'sort'not in('latest','name')or p_limit is null or p_limit not between 1 and 50 then raise invalid_parameter_value;end if;
 signature:=md5(f::text);
 if p_cursor is not null then
  if length(p_cursor)>1500 then raise invalid_parameter_value;end if;
  begin
   cur:=convert_from(decode(p_cursor,'base64'),'UTF8')::jsonb;
   if cur->>'v'is distinct from'1'or cur->>'h'is distinct from signature then raise invalid_parameter_value;end if;
   cursor_k:=(cur->>'k')::numeric;cursor_name:=cur->>'n';cursor_id:=(cur->>'id')::uuid;
   if cursor_k is null or cursor_name is null or cursor_id is null then raise invalid_parameter_value;end if;
  exception when others then raise invalid_parameter_value;end;
 end if;
 perform adme_ops.require_quota('brand_directory',coalesce(auth.uid()::text,'anonymous'),case when auth.uid()is null then 300 else 120 end,60);
 with campaigns as materialized(
  select value row from jsonb_array_elements(adme_ops.marketplace_board()) where value->>'status'='published'or(value->>'is_example')::boolean
 ),visible as materialized(
  select b.id,b.brand_name,b.industry,b.introduction,b.updated_at,
   coalesce(u.raw_app_meta_data->>'adme_public_example','false')='true' as is_example,
   (select count(*)from campaigns where row->>'brand_id'=b.id::text) as campaign_count,
   coalesce((select jsonb_agg(product order by product)from(select distinct row->'brief'->>'product' product from campaigns where row->>'brand_id'=b.id::text)x),'[]'::jsonb) as products,
   coalesce((select string_agg(concat_ws(' ',row->'brief'->>'title',row->'brief'->>'product'),' ')from campaigns where row->>'brand_id'=b.id::text),'') as campaign_text,
   case when f->>'sort'='latest'then -extract(epoch from b.updated_at)else 0 end k
  from public.brand_profiles b join auth.users u on u.id=b.owner_id
  where b.published and adme_privacy.actor_active(b.owner_id)
   and adme_creator.safe_public_text(b.brand_name)and adme_creator.safe_public_text(b.industry)and adme_creator.safe_public_text(b.introduction)
 ),filtered as materialized(
  select * from visible where(f->>'query'=''or position(lower(f->>'query')in lower(concat_ws(' ',brand_name,industry,introduction,campaign_text)))>0)
   and(f->>'industry'=''or industry=f->>'industry')and(f->>'id'=''or id::text=f->>'id')
 ),page as(
  select *,row_number()over(order by k,brand_name collate "C",id)rn from filtered
  where p_cursor is null or(k,brand_name collate "C",id)>(cursor_k,cursor_name collate "C",cursor_id)
  order by k,brand_name collate "C",id limit p_limit+1
 )select jsonb_build_object('version',1,'items',coalesce((select jsonb_agg(jsonb_build_object(
   'id',id,'brandName',brand_name,'industry',industry,'introduction',introduction,'isExample',is_example,
   'campaignCount',campaign_count,'products',products,'logoAvailable',public.brand_logo_available(id)
  )order by rn)from page where rn<=p_limit),'[]'::jsonb),
  'total',(select count(*)from filtered),
  'industries',coalesce((select jsonb_agg(industry order by industry)from(select distinct industry from visible)x),'[]'::jsonb),
  'nextCursor',case when exists(select 1 from page where rn>p_limit)then(select replace(encode(convert_to(jsonb_build_object('v',1,'h',signature,'k',k,'n',brand_name,'id',id)::text,'UTF8'),'base64'),chr(10),'')from page where rn=p_limit)else null end
 )into result;return result;
end;
$$;
revoke all on function public.campaign_directory_page(jsonb,text,integer),public.brand_directory_page(jsonb,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.campaign_directory_page(jsonb,text,integer),public.brand_directory_page(jsonb,text,integer) to anon,authenticated;
notify pgrst,'reload schema';
commit;
