-- Reconstruction release: exact observed production 152 -> 161 baseline, one atomic transaction.
-- Back up the hosted database and verify this baseline before running. No keys or provider setup in this packet.
begin;
set local lock_timeout='5s';
set local statement_timeout='120s';
select pg_advisory_xact_lock(hashtext('adme-reconstruction-20261130'));
do $$begin
 if(select count(*)from supabase_migrations.schema_migrations)<>152 or exists(select 1 from unnest(array['202611190004','202611190005','202611190006','202611190007','20261119020024','20261119021446','20261119022445','202611200006','202611200007','202611200008','202611200010','202611200011','202611200012','20261120001223','20261120001231','202611200013','202611200014','20261120001432','202611200015','202611200016','202611200017','20261120001744','202611200018','20261120001857','202611200019','202611200020','202611200021','202611200022','202611200023','202611200024','202611200025','202611200026','202611200027','202611200028','202611210035','202611210036','202611210037','202611210038','202611210039','202611210040','202611210041','202611210042','202611210043','202611210044','202611210045','202611210046','202611210047','202611210048','202611210049','202611210050','202611210051','202611210052','202611210053','202611210054','202611210055','202611210056','202611210057','202611210058','202611210059','202611210060','202611220061','202611220062','202611220063','202611220064','202611220065','202611220066','202611220067','202611220068','20261122115851','20261122120059','20261122225053','20261122231018','20261122231403','20261122231628','202611230075','202611230076','202611230077','20261123041044','20261123041046','20261123041047','20261123041051','20261123041054','20261123041057','20261123041058','20261123041101','20261123041102','20261123041105','20261123041106','20261123041109','20261123041111','20261123041113','20261123041115','20261123041117','20261123041118','20261123041120','20261123041122','20261123041124','20261123041126','20261123041128','20261123041130','20261123041131','20261123041133','20261123041135','20261123055918','20261123110001','20261123112401','20261123113123','20261123114341','20261123114636','20261123121526','20261123122650','20261123123531','20261123125600','20261124020115','20261124021507','20261124022829','20261124073053','20261124074917','20261124080724','20261124124402','20261124125948','20261124133155','20261124133707','20261125120000','20261125130000','20261125150000','20261125160000','20261125170000','20261125180000','20261125190000','20261125200000','20261125210000','20261125220000','20261125230000','20261125240000','20261126100000','20261126110000','20261126120000','20261126130000','20261127100000','20261127110000','20261129100000','20261129104923','20261129111825','20261130100000','20261130101000','20261130102000','20261130103000','20261130104000','20261130105000','20261130106000','20261130107000']::text[])v where not exists(select 1 from supabase_migrations.schema_migrations m where m.version=v))then raise exception 'STOP: expected reviewed 152-migration baseline through 20261130107000';end if;
 if(select md5(replace(prosrc,E'\r\n',E'\n'))from pg_proc where oid='adme_ops.marketplace_board(uuid)'::regprocedure) is distinct from '266fd2eb87d1caf60761f305ad7e3778'then raise exception 'STOP: marketplace board differs from reviewed baseline';end if;
 if to_regclass('adme_ops.campaign_showcases')is not null or to_regclass('adme_upload.account_avatars')is not null then raise exception 'STOP: partial reconstruction already exists';end if;
 if not exists(select 1 from pg_db_role_setting s join pg_roles r on r.oid=s.setrole cross join lateral unnest(s.setconfig)cfg(value)where r.rolname='authenticator'and cfg.value='pgrst.db_pre_request=adme_privacy.enforce_actor')then raise exception 'STOP: existing actor hook must remain enforced';end if;
end;$$;
create temporary table reconstruction_original_state on commit drop as select
 (select md5(coalesce(jsonb_agg(to_jsonb(c)order by id)::text,'[]'))from public.campaigns c) campaigns,
 (select md5(coalesce(jsonb_agg(to_jsonb(p)order by id)::text,'[]'))from public.profiles p) profiles,
 (select md5(coalesce(jsonb_agg(to_jsonb(o)order by id)::text,'[]'))from public.orders o) orders,
 (select md5(coalesce(jsonb_agg(to_jsonb(u)order by id)::text,'[]'))from auth.users u) accounts,
 (select row_to_json(b)::text from adme_release.billing_boundary b) billing,
 (select row_to_json(b)::text from adme_release.catalog_boundary b) catalog;

-- SOURCE 20261130110000_restore_account_column_privileges.sql
-- R001: restore only the caller-facing columns removed by hosted reconciliation.
-- Row policies and deletion guards remain authoritative; private claim proof stays closed.
grant update (name, analytics_opt_out) on public.profiles to authenticated;
grant select (id, creator_id, claimant_id, method, status, expires_at, created_at, reviewed_at)
  on public.creator_claims to authenticated;
notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261130110000','restore_account_column_privileges',array[$reconstruction_source_20261130110000$-- R001: restore only the caller-facing columns removed by hosted reconciliation.
-- Row policies and deletion guards remain authoritative; private claim proof stays closed.
begin;
grant update (name, analytics_opt_out) on public.profiles to authenticated;
grant select (id, creator_id, claimant_id, method, status, expires_at, created_at, reviewed_at)
  on public.creator_claims to authenticated;
notify pgrst, 'reload schema';
commit;
$reconstruction_source_20261130110000$]);

-- SOURCE 20261130111000_saved_youtube_projection.sql
-- R003: resolve each saved ID through the public source gateway, without a first-page cap.
create function public.my_saved_youtube_channels() returns jsonb
language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'channel_id', s.channel_id,
    'channel', public.featured_youtube('',s.channel_id,1)->0
  ) order by s.channel_id),'[]'::jsonb)
  from public.saved_youtube_channels s
  where s.owner_id=auth.uid() and public.account_access();
$$;
revoke all on function public.my_saved_youtube_channels() from public, anon, authenticated, service_role;
grant execute on function public.my_saved_youtube_channels() to authenticated;
notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261130111000','saved_youtube_projection',array[$reconstruction_source_20261130111000$-- R003: resolve each saved ID through the public source gateway, without a first-page cap.
begin;
create function public.my_saved_youtube_channels() returns jsonb
language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'channel_id', s.channel_id,
    'channel', public.featured_youtube('',s.channel_id,1)->0
  ) order by s.channel_id),'[]'::jsonb)
  from public.saved_youtube_channels s
  where s.owner_id=auth.uid() and public.account_access();
$$;
revoke all on function public.my_saved_youtube_channels() from public, anon, authenticated, service_role;
grant execute on function public.my_saved_youtube_channels() to authenticated;
notify pgrst, 'reload schema';
commit;
$reconstruction_source_20261130111000$]);

-- SOURCE 20261130112000_private_account_avatars.sql
-- R007: private account avatars reuse the verified-image and deletion quarantine lifecycle.
alter table adme_upload.files drop constraint files_purpose_check;
alter table adme_upload.files add constraint files_purpose_check check(purpose in('brand_logo','message_image','profile_avatar'));
alter table adme_upload.files drop constraint files_check;
alter table adme_upload.files add constraint files_check check((purpose in('brand_logo','profile_avatar') and proposal_id is null)or(purpose='message_image' and proposal_id is not null));
create table adme_upload.account_avatars(
 owner_id uuid primary key references public.profiles(id) on delete cascade,
 file_id uuid not null references adme_upload.files(id) on delete cascade
);
alter table adme_upload.account_avatars enable row level security;
revoke all on adme_upload.account_avatars from public,anon,authenticated,service_role;

do $$
declare body text;
begin
 body:=pg_get_functiondef('adme_upload.reserve(uuid,text,uuid,text,text,integer)'::regprocedure);
 if strpos(body, '(p_purpose=''brand_logo'' and p_proposal is null and public.my_role()=''brand'')')=0 then raise exception 'Unexpected reserve contract';end if;
 execute replace(body,'(p_purpose=''brand_logo'' and p_proposal is null and public.my_role()=''brand'')',
 '(p_purpose=''brand_logo'' and p_proposal is null and public.my_role()=''brand'')or(p_purpose=''profile_avatar'' and p_proposal is null and public.account_access())');
 body:=pg_get_functiondef('adme_upload.storage_write(text)'::regprocedure);
 if strpos(body,'(f.purpose=''brand_logo'' and public.my_role()=''brand'')')=0 then raise exception 'Unexpected storage write contract';end if;
 execute replace(body,'(f.purpose=''brand_logo'' and public.my_role()=''brand'')',
 '(f.purpose=''brand_logo'' and public.my_role()=''brand'')or(f.purpose=''profile_avatar'' and public.account_access())');
 body:=pg_get_functiondef('adme_upload.storage_read(text)'::regprocedure);
 if strpos(body,'(f.purpose=''brand_logo'' and f.owner_id=auth.uid() and public.my_role()=''brand'')')=0 then raise exception 'Unexpected storage read contract';end if;
 execute replace(body,'(f.purpose=''brand_logo'' and f.owner_id=auth.uid() and public.my_role()=''brand'')',
 '(f.purpose=''brand_logo'' and f.owner_id=auth.uid() and public.my_role()=''brand'')or(f.purpose=''profile_avatar'' and f.owner_id=auth.uid() and public.account_access())');
 body:=pg_get_functiondef('adme_upload.access_file(uuid)'::regprocedure);
 if strpos(body,'(f.purpose=''brand_logo'' and f.owner_id=auth.uid() and public.my_role()=''brand'')')=0 then raise exception 'Unexpected image access contract';end if;
 execute replace(body,'(f.purpose=''brand_logo'' and f.owner_id=auth.uid() and public.my_role()=''brand'')',
 '(f.purpose=''brand_logo'' and f.owner_id=auth.uid() and public.my_role()=''brand'')or(f.purpose=''profile_avatar'' and f.owner_id=auth.uid() and public.account_access())');
end;
$$;
create function public.my_account_avatar() returns uuid
language sql stable security definer set search_path='' as $$
 select a.file_id from adme_upload.account_avatars a join adme_upload.files f on f.id=a.file_id
 where a.owner_id=auth.uid() and public.account_access() and f.state='verified' and f.purpose='profile_avatar';
$$;
create function public.set_account_avatar(p_file uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.account_access() then raise insufficient_privilege;end if;
 perform 1 from public.profiles where id=auth.uid() for update;
 if p_file is null then delete from adme_upload.account_avatars where owner_id=auth.uid();return;end if;
 if not exists(select 1 from adme_upload.files where id=p_file and owner_id=auth.uid() and purpose='profile_avatar' and state='verified') then raise insufficient_privilege;end if;
 insert into adme_upload.account_avatars(owner_id,file_id) values(auth.uid(),p_file)
 on conflict(owner_id) do update set file_id=excluded.file_id;
end;
$$;
revoke all on function public.my_account_avatar(),public.set_account_avatar(uuid) from public,anon,authenticated,service_role;
grant execute on function public.my_account_avatar(),public.set_account_avatar(uuid) to authenticated;
notify pgrst,'reload schema';

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261130112000','private_account_avatars',array[$reconstruction_source_20261130112000$-- R007: private account avatars reuse the verified-image and deletion quarantine lifecycle.
begin;
alter table adme_upload.files drop constraint files_purpose_check;
alter table adme_upload.files add constraint files_purpose_check check(purpose in('brand_logo','message_image','profile_avatar'));
alter table adme_upload.files drop constraint files_check;
alter table adme_upload.files add constraint files_check check((purpose in('brand_logo','profile_avatar') and proposal_id is null)or(purpose='message_image' and proposal_id is not null));
create table adme_upload.account_avatars(
 owner_id uuid primary key references public.profiles(id) on delete cascade,
 file_id uuid not null references adme_upload.files(id) on delete cascade
);
alter table adme_upload.account_avatars enable row level security;
revoke all on adme_upload.account_avatars from public,anon,authenticated,service_role;

do $$
declare body text;
begin
 body:=pg_get_functiondef('adme_upload.reserve(uuid,text,uuid,text,text,integer)'::regprocedure);
 if strpos(body, '(p_purpose=''brand_logo'' and p_proposal is null and public.my_role()=''brand'')')=0 then raise exception 'Unexpected reserve contract';end if;
 execute replace(body,'(p_purpose=''brand_logo'' and p_proposal is null and public.my_role()=''brand'')',
 '(p_purpose=''brand_logo'' and p_proposal is null and public.my_role()=''brand'')or(p_purpose=''profile_avatar'' and p_proposal is null and public.account_access())');
 body:=pg_get_functiondef('adme_upload.storage_write(text)'::regprocedure);
 if strpos(body,'(f.purpose=''brand_logo'' and public.my_role()=''brand'')')=0 then raise exception 'Unexpected storage write contract';end if;
 execute replace(body,'(f.purpose=''brand_logo'' and public.my_role()=''brand'')',
 '(f.purpose=''brand_logo'' and public.my_role()=''brand'')or(f.purpose=''profile_avatar'' and public.account_access())');
 body:=pg_get_functiondef('adme_upload.storage_read(text)'::regprocedure);
 if strpos(body,'(f.purpose=''brand_logo'' and f.owner_id=auth.uid() and public.my_role()=''brand'')')=0 then raise exception 'Unexpected storage read contract';end if;
 execute replace(body,'(f.purpose=''brand_logo'' and f.owner_id=auth.uid() and public.my_role()=''brand'')',
 '(f.purpose=''brand_logo'' and f.owner_id=auth.uid() and public.my_role()=''brand'')or(f.purpose=''profile_avatar'' and f.owner_id=auth.uid() and public.account_access())');
 body:=pg_get_functiondef('adme_upload.access_file(uuid)'::regprocedure);
 if strpos(body,'(f.purpose=''brand_logo'' and f.owner_id=auth.uid() and public.my_role()=''brand'')')=0 then raise exception 'Unexpected image access contract';end if;
 execute replace(body,'(f.purpose=''brand_logo'' and f.owner_id=auth.uid() and public.my_role()=''brand'')',
 '(f.purpose=''brand_logo'' and f.owner_id=auth.uid() and public.my_role()=''brand'')or(f.purpose=''profile_avatar'' and f.owner_id=auth.uid() and public.account_access())');
end;
$$;
create function public.my_account_avatar() returns uuid
language sql stable security definer set search_path='' as $$
 select a.file_id from adme_upload.account_avatars a join adme_upload.files f on f.id=a.file_id
 where a.owner_id=auth.uid() and public.account_access() and f.state='verified' and f.purpose='profile_avatar';
$$;
create function public.set_account_avatar(p_file uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.account_access() then raise insufficient_privilege;end if;
 perform 1 from public.profiles where id=auth.uid() for update;
 if p_file is null then delete from adme_upload.account_avatars where owner_id=auth.uid();return;end if;
 if not exists(select 1 from adme_upload.files where id=p_file and owner_id=auth.uid() and purpose='profile_avatar' and state='verified') then raise insufficient_privilege;end if;
 insert into adme_upload.account_avatars(owner_id,file_id) values(auth.uid(),p_file)
 on conflict(owner_id) do update set file_id=excluded.file_id;
end;
$$;
revoke all on function public.my_account_avatar(),public.set_account_avatar(uuid) from public,anon,authenticated,service_role;
grant execute on function public.my_account_avatar(),public.set_account_avatar(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
$reconstruction_source_20261130112000$]);

-- SOURCE 20261130113000_marketplace_directory_search.sql
-- R005: full-database campaign and advertiser search with scoped public projections.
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

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261130113000','marketplace_directory_search',array[$reconstruction_source_20261130113000$-- R005: full-database campaign and advertiser search with scoped public projections.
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
$reconstruction_source_20261130113000$]);

-- SOURCE 20261130113100_campaign_route_kind.sql
-- R005/R012: keep legacy and marketplace detail/application contracts distinct.
do $$
declare body text:=pg_get_functiondef('adme_ops.marketplace_board(uuid)'::regprocedure);
begin
 if strpos(body,'j.expires_at,c.recruit_until')=0 then raise exception 'Unexpected marketplace projection';end if;
 execute replace(body,'j.expires_at,c.recruit_until','j.campaign_id is not null as is_marketplace,j.expires_at,c.recruit_until');
end;
$$;
notify pgrst,'reload schema';

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261130113100','campaign_route_kind',array[$reconstruction_source_20261130113100$-- R005/R012: keep legacy and marketplace detail/application contracts distinct.
begin;
do $$
declare body text:=pg_get_functiondef('adme_ops.marketplace_board(uuid)'::regprocedure);
begin
 if strpos(body,'j.expires_at,c.recruit_until')=0 then raise exception 'Unexpected marketplace projection';end if;
 execute replace(body,'j.expires_at,c.recruit_until','j.campaign_id is not null as is_marketplace,j.expires_at,c.recruit_until');
end;
$$;
notify pgrst,'reload schema';
commit;
$reconstruction_source_20261130113100$]);

-- SOURCE 20261130114000_creator_collaboration_capabilities.sql
-- R006: public reference capability flags, never account IDs or contact values.
create function public.creator_collaboration_capabilities(p_refs text[]) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare result jsonb;
begin
 if p_refs is null or cardinality(p_refs)>200 or exists(select 1 from unnest(p_refs)r where r is null or length(r)not between 1 and 100)then raise invalid_parameter_value;end if;
 perform adme_ops.require_quota('creator_capabilities',coalesce(auth.uid()::text,'anonymous'),case when auth.uid()is null then 300 else 120 end,60);
 select coalesce(jsonb_agg(jsonb_build_object('id',ref,'verified',verified,
  'contactAvailable',coalesce(verified and c.profile->>'is_available'='true' and public.my_role()='brand' and auth.uid()<>c.owner_id and not public.contact_denied(auth.uid(),c.owner_id),false)
 )order by ref),'[]'::jsonb)into result
 from unnest(p_refs)ref join public.creators c on c.id=adme_creator.resolve_reference(ref)
 cross join lateral(select exists(select 1 from adme_ops.channel_claims claim join adme_ops.channels ch on ch.channel_id=claim.channel_id
  where claim.owner_id=c.owner_id and claim.verified_at is not null and claim.consent_at is not null and ch.review='accepted'and adme_ops.channel_fresh(ch.channel_id))verified)x
 where adme_creator.catalog_dto(c)is not null and not coalesce((c.profile->>'is_demo')::boolean,false)
  and adme_privacy.actor_active(c.owner_id);
 return result;
end;
$$;
revoke all on function public.creator_collaboration_capabilities(text[]) from public,anon,authenticated,service_role;
grant execute on function public.creator_collaboration_capabilities(text[]) to anon,authenticated;
notify pgrst,'reload schema';

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261130114000','creator_collaboration_capabilities',array[$reconstruction_source_20261130114000$-- R006: public reference capability flags, never account IDs or contact values.
begin;
create function public.creator_collaboration_capabilities(p_refs text[]) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare result jsonb;
begin
 if p_refs is null or cardinality(p_refs)>200 or exists(select 1 from unnest(p_refs)r where r is null or length(r)not between 1 and 100)then raise invalid_parameter_value;end if;
 perform adme_ops.require_quota('creator_capabilities',coalesce(auth.uid()::text,'anonymous'),case when auth.uid()is null then 300 else 120 end,60);
 select coalesce(jsonb_agg(jsonb_build_object('id',ref,'verified',verified,
  'contactAvailable',coalesce(verified and c.profile->>'is_available'='true' and public.my_role()='brand' and auth.uid()<>c.owner_id and not public.contact_denied(auth.uid(),c.owner_id),false)
 )order by ref),'[]'::jsonb)into result
 from unnest(p_refs)ref join public.creators c on c.id=adme_creator.resolve_reference(ref)
 cross join lateral(select exists(select 1 from adme_ops.channel_claims claim join adme_ops.channels ch on ch.channel_id=claim.channel_id
  where claim.owner_id=c.owner_id and claim.verified_at is not null and claim.consent_at is not null and ch.review='accepted'and adme_ops.channel_fresh(ch.channel_id))verified)x
 where adme_creator.catalog_dto(c)is not null and not coalesce((c.profile->>'is_demo')::boolean,false)
  and adme_privacy.actor_active(c.owner_id);
 return result;
end;
$$;
revoke all on function public.creator_collaboration_capabilities(text[]) from public,anon,authenticated,service_role;
grant execute on function public.creator_collaboration_capabilities(text[]) to anon,authenticated;
notify pgrst,'reload schema';
commit;
$reconstruction_source_20261130114000$]);

-- SOURCE 20261130115000_curated_campaign_showcases.sql
-- R008: additive editorial projection. Original synthetic campaigns/accounts are retained.
create table adme_ops.campaign_showcases(
 campaign_id uuid primary key references public.campaigns(id) on delete cascade,
 advertiser_name text not null,brief jsonb not null,story jsonb not null,
 image_key text not null check(image_key in('beauty','fashion','food','tech','fitness','travel','home','education')),
 version integer not null default 1 check(version=1)
);
alter table adme_ops.campaign_showcases enable row level security;
revoke all on adme_ops.campaign_showcases from public,anon,authenticated,service_role;
-- Only the database operator can apply this fixed editorial projection to existing marked fixtures.
create function adme_ops.seed_campaign_showcases() returns integer language plpgsql security definer set search_path='' as $$
declare payload jsonb:='[{"imageKey":"beauty","advertiser":"모브 스킨 스튜디오 · 시연","title":"나의 저녁 루틴에 담는 가벼운 수분 레이어링","product":"모브 데일리 세럼 30ml와 수분 크림 50ml","category":"뷰티","format":"브랜디드 영상 + Shorts","budget_krw":1200000,"goal":"세럼과 크림을 함께 사용하는 저녁 루틴을 보여주고 제형·발림성·마무리감을 구체적인 사용 경험으로 전달합니다.","target_audience":"단순한 스킨케어 루틴에 관심 있는 20~30대","introduction":"향과 패키지보다 일상에서의 사용성을 중심에 둔 가상 스킨케어 브랜드입니다. 펌프형 세럼과 튜브형 크림을 하루의 마무리 장면에 담는 콘셉트입니다.","requirements":["뷰티 또는 일상 루틴을 직접 촬영하는 본인 소유 YouTube 채널","제품을 사용한 감상을 자신의 언어로 설명할 수 있는 크리에이터","효능·치료·피부 개선을 단정하는 표현 및 보정된 전후 비교 금지"],"guide":["세안 후 사용하는 순서와 각 제형의 질감을 자연광에서 촬영","제품의 장점과 개인에게 아쉬웠던 점을 균형 있게 설명","개인차가 있는 사용 경험임을 명시하고 광고 사실을 영상 초반과 설명란에 표시"],"deliverables":["YouTube 루틴 영상 1편 · 4~6분","세럼과 크림 사용 순서를 담은 Shorts 1편 · 30~45초","제목·설명란·광고 고지 확인용 초안 1회"],"timeline":["기획 예시: 12월 1~7일 모집 → 12월 8일 선정","12월 9~16일 제작 → 12월 18~20일 게시","모든 일정은 시연 설명용이며 실제 모집·선정·게시는 진행하지 않습니다"],"application":"시연 지원서는 본인 계정에만 저장됩니다. 실제 광고주에게 발송되지 않으며 계약·선정·지급으로 이어지지 않습니다."},{"imageKey":"fashion","advertiser":"위브 린넨 · 시연","title":"출근 가방 하나로 완성하는 일주일의 스타일","product":"위브 내추럴 린넨 토트백","category":"패션","format":"스타일링 영상","budget_krw":800000,"goal":"수납 구성과 출근·주말 스타일링을 함께 보여주어 린넨 토트백의 실제 활용 장면을 전달합니다.","target_audience":"편안한 출근복과 가벼운 가방을 찾는 20~40대","introduction":"자연스러운 소재와 반복해서 입고 드는 일상을 제안하는 가상 패션 브랜드입니다. 내부 포켓과 짧은 손잡이를 갖춘 린넨 가방이 이번 기획의 주인공입니다.","requirements":["패션·출근 기록·라이프스타일 콘텐츠를 운영하는 본인 채널","서로 다른 착장 3가지를 직접 촬영할 수 있는 크리에이터","명품 대체품 등 다른 브랜드와 오인시키는 표현 금지"],"guide":["노트북·파우치·텀블러를 넣는 수납 장면과 착용 크기를 함께 제시","출근과 주말 두 상황에서 원단의 질감과 가방 형태를 촬영","제품 크기와 관리 방법은 제공된 사양과 대조"],"deliverables":["YouTube 착장 영상 1편 · 5~8분","가방 수납 구성 이미지 3장","광고 고지와 제품 사양을 포함한 설명란 초안"],"timeline":["기획 예시: 12월 1~7일 모집 → 12월 8일 선정","12월 9~16일 제작 → 12월 18~20일 게시","모든 일정은 시연 설명용이며 실제 모집·선정·게시는 진행하지 않습니다"],"application":"시연 지원서는 본인 계정에만 저장됩니다. 실제 광고주에게 발송되지 않으며 계약·선정·지급으로 이어지지 않습니다."},{"imageKey":"food","advertiser":"오트모닝 · 시연","title":"바쁜 아침에도 즐거운 세 가지 그래놀라 볼","product":"오트모닝 오리지널 그래놀라 300g","category":"푸드","format":"레시피 영상","budget_krw":600000,"goal":"우유·요거트·과일을 곁들이는 세 가지 조합으로 아침 식탁에서의 활용성을 소개합니다.","target_audience":"간편한 아침 식사와 홈카페를 즐기는 성인","introduction":"구운 곡물의 식감과 간단한 한 끼 구성을 연구하는 가상 식품 브랜드입니다. 원재료와 알레르기 표시를 정확히 안내하는 레시피 콘텐츠를 기획합니다.","requirements":["음식 조리 또는 홈카페 콘텐츠를 직접 제작하는 본인 채널","원재료·알레르기·보관 안내를 확인할 수 있는 크리에이터","다이어트 효과·건강 개선·질환 예방 표현 금지"],"guide":["세 가지 조합의 재료와 분량을 화면에 명료하게 표시","한 숟가락의 식감과 준비 시간을 실제 촬영 기준으로 설명","알레르기 유발 원료와 개인별 섭취 주의사항은 제품 표기에 근거"],"deliverables":["YouTube 레시피 영상 1편 · 4~7분","세 가지 조합을 정리한 설명란 레시피","식품 표시와 광고 고지를 확인하는 초안 1회"],"timeline":["기획 예시: 12월 1~7일 모집 → 12월 8일 선정","12월 9~16일 제작 → 12월 18~20일 게시","모든 일정은 시연 설명용이며 실제 모집·선정·게시는 진행하지 않습니다"],"application":"시연 지원서는 본인 계정에만 저장됩니다. 실제 광고주에게 발송되지 않으며 계약·선정·지급으로 이어지지 않습니다."},{"imageKey":"tech","advertiser":"키랩 데스크 · 시연","title":"작은 책상에 여유를 더하는 컴팩트 키보드","product":"키랩 75 데스크 키보드","category":"IT·테크","format":"제품 리뷰","budget_krw":1500000,"goal":"키 배열·연결·타건감을 실제 작업 흐름에서 소개하고 작은 책상에서의 활용성을 전달합니다.","target_audience":"집과 사무실에서 문서 작업을 하는 성인 사용자","introduction":"집중하기 좋은 작업 공간을 제안하는 가상 데스크 기기 브랜드입니다. 컴팩트 배열의 키보드를 업무와 취미 두 장면에서 사용해 보는 기획입니다.","requirements":["IT 기기 리뷰 또는 데스크 셋업을 운영하는 본인 채널","연결 과정과 타건음을 직접 녹화할 수 있는 크리에이터","실측하지 않은 성능·배터리 수치 및 경쟁 제품 우월성 단정 금지"],"guide":["구성품과 키 배열, 첫 연결 과정을 순서대로 보여주기","타건음은 녹음 환경을 함께 안내하고 주관적 취향과 사양을 구분","문서 작성과 단축키 사용 장면을 한 가지씩 포함"],"deliverables":["YouTube 리뷰 영상 1편 · 6~10분","연결·타건 장면의 Shorts 1편 · 30~45초","확인한 사양과 미확인 항목을 구분한 설명란"],"timeline":["기획 예시: 12월 1~7일 모집 → 12월 8일 선정","12월 9~16일 제작 → 12월 18~20일 게시","모든 일정은 시연 설명용이며 실제 모집·선정·게시는 진행하지 않습니다"],"application":"시연 지원서는 본인 계정에만 저장됩니다. 실제 광고주에게 발송되지 않으며 계약·선정·지급으로 이어지지 않습니다."},{"imageKey":"fitness","advertiser":"플로우 웰니스 · 시연","title":"하루의 틈에 만드는 10분 밴드 루틴","product":"플로우 루프 밴드 3단계 세트","category":"운동","format":"홈트 루틴 영상","budget_krw":750000,"goal":"세 가지 저항 강도를 고르는 방법과 초보자가 따라 할 수 있는 짧은 사용 루틴을 소개합니다.","target_audience":"집에서 가볍게 움직이는 습관을 시작하려는 성인","introduction":"짧게 움직이는 일상을 제안하는 가상 운동 소품 브랜드입니다. 무리한 전후 비교 대신 자세와 안전한 사용법을 중심에 둡니다.","requirements":["운동 루틴을 직접 시연하는 본인 채널","자세·강도 선택·중단 기준을 설명할 수 있는 크리에이터","통증 치료·체중 감량 보장·의학적 효능 주장 금지"],"guide":["운동 공간과 밴드 손상 여부를 확인하는 준비 장면 포함","쉬운 강도부터 소개하고 무리하지 않는 대체 동작 안내","통증이나 불편함이 있을 때 중단하라는 안전 안내 포함"],"deliverables":["YouTube 10분 루틴 영상 1편","강도 선택과 보관법을 설명하는 Shorts 1편","준비·동작·정리 순서를 적은 설명란"],"timeline":["기획 예시: 12월 1~7일 모집 → 12월 8일 선정","12월 9~16일 제작 → 12월 18~20일 게시","모든 일정은 시연 설명용이며 실제 모집·선정·게시는 진행하지 않습니다"],"application":"시연 지원서는 본인 계정에만 저장됩니다. 실제 광고주에게 발송되지 않으며 계약·선정·지급으로 이어지지 않습니다."},{"imageKey":"travel","advertiser":"캐리데이 · 시연","title":"2박 3일을 가볍게 담는 여행 짐 꾸리기","product":"캐리데이 컴팩트 캐리어와 파우치 세트","category":"여행","format":"패킹 가이드","budget_krw":1800000,"goal":"짧은 여행의 준비물을 실제로 수납하며 내부 구성과 이동 장면을 소개합니다.","target_audience":"가까운 도시로 짧은 여행을 계획하는 성인","introduction":"여행 전 준비를 단순하게 만드는 가상 여행 소품 브랜드입니다. 과장된 내구성 실험 대신 크기·분리 수납·손잡이의 실제 사용 장면을 보여줍니다.","requirements":["여행 기록이나 패킹 콘텐츠를 제작하는 본인 채널","사용 중인 짐과 수납 과정을 직접 촬영할 수 있는 크리에이터","항공사별 기내 반입 가능 여부를 일괄 보장하는 표현 금지"],"guide":["2박 3일 준비물 목록과 수납 전후 모습을 차례로 촬영","수납칸·손잡이·바퀴 사용감을 실제 환경과 함께 소개","수하물 규정은 이용 항공사에 별도 확인하도록 안내"],"deliverables":["YouTube 패킹 영상 1편 · 6~9분","준비물 체크리스트 이미지 1장","제품 외형 치수와 광고 고지를 담은 설명란"],"timeline":["기획 예시: 12월 1~7일 모집 → 12월 8일 선정","12월 9~16일 제작 → 12월 18~20일 게시","모든 일정은 시연 설명용이며 실제 모집·선정·게시는 진행하지 않습니다"],"application":"시연 지원서는 본인 계정에만 저장됩니다. 실제 광고주에게 발송되지 않으며 계약·선정·지급으로 이어지지 않습니다."},{"imageKey":"home","advertiser":"포즈 라이트 · 시연","title":"책 읽는 저녁을 위한 작은 빛 한 자리","product":"포즈 포터블 테이블 램프","category":"리빙","format":"공간 스타일링","budget_krw":650000,"goal":"침대 옆·책상·거실 세 공간에서 조명의 배치와 밝기 조절 경험을 소개합니다.","target_audience":"작은 공간을 차분하게 꾸미고 싶은 성인","introduction":"하루를 쉬어 가는 작은 공간을 제안하는 가상 리빙 브랜드입니다. 휴대형 램프의 크기와 배치 방법을 생활 장면에 담습니다.","requirements":["인테리어 또는 집에서의 일상을 제작하는 본인 채널","낮과 저녁의 조명 차이를 직접 촬영할 수 있는 크리에이터","실측하지 않은 조도·배터리 지속 시간·수면 개선 주장 금지"],"guide":["같은 공간의 낮과 저녁 장면을 과도한 색 보정 없이 제시","밝기 조절과 충전 과정을 실제 사용 순서로 소개","제품의 안전·충전 안내를 확인하고 촬영"],"deliverables":["YouTube 공간 기록 영상 1편 · 4~7분","세 가지 배치 장면 사진 3장","사용 환경과 광고 고지를 포함한 설명란"],"timeline":["기획 예시: 12월 1~7일 모집 → 12월 8일 선정","12월 9~16일 제작 → 12월 18~20일 게시","모든 일정은 시연 설명용이며 실제 모집·선정·게시는 진행하지 않습니다"],"application":"시연 지원서는 본인 계정에만 저장됩니다. 실제 광고주에게 발송되지 않으며 계약·선정·지급으로 이어지지 않습니다."},{"imageKey":"education","advertiser":"노트플랜 · 시연","title":"이번 주를 한눈에 정리하는 나만의 공부 계획","product":"노트플랜 위클리 플래너와 스터디 노트","category":"교육","format":"계획 루틴 영상","budget_krw":500000,"goal":"주간 계획부터 하루의 회고까지 노트를 활용하는 과정을 보여주고 꾸준히 기록하는 방법을 소개합니다.","target_audience":"스스로 학습 일정을 관리하는 성인 학습자","introduction":"기록과 작은 실천을 돕는 가상 문구 브랜드입니다. 학습 성과를 보장하는 대신 계획을 세우고 조정하는 개인의 과정을 담습니다.","requirements":["공부 기록·독서·계획 루틴을 제작하는 본인 채널","개인정보를 가린 실제 필기 장면을 촬영할 수 있는 크리에이터","성적 상승·합격·시간 절약 효과를 보장하는 표현 금지"],"guide":["한 주 목표·하루 할 일·회고를 작성하는 세 단계 포함","지나치게 완벽한 계획보다 수정하는 과정을 자연스럽게 표현","개인 일정·학교·연락처 등 식별 정보는 가려서 촬영"],"deliverables":["YouTube 계획 루틴 영상 1편 · 4~6분","위클리 페이지 작성 Shorts 1편","자신만의 기록 팁과 광고 고지를 포함한 설명란"],"timeline":["기획 예시: 12월 1~7일 모집 → 12월 8일 선정","12월 9~16일 제작 → 12월 18~20일 게시","모든 일정은 시연 설명용이며 실제 모집·선정·게시는 진행하지 않습니다"],"application":"시연 지원서는 본인 계정에만 저장됩니다. 실제 광고주에게 발송되지 않으며 계약·선정·지급으로 이어지지 않습니다."}]'::jsonb; entry jsonb; target record; changed integer:=0;
begin
 for target in
  select *,row_number()over(order by seed_id,id) n from(
   select distinct on(c.owner_id)c.id,c.owner_id,c.seed_id,c.brief
   from public.campaigns c join public.brand_profiles b on b.owner_id=c.owner_id and b.published
   join auth.users u on u.id=c.owner_id
   where c.is_demo and c.seed_id like 'public-example-%' and c.status='closed'
    and u.raw_app_meta_data->>'adme_public_example'='true'
   order by c.owner_id,c.seed_id,c.id
  )x order by seed_id,id limit 8
 loop
  entry:=payload->(target.n::integer-1);
  insert into adme_ops.campaign_showcases(campaign_id,advertiser_name,brief,story,image_key)
  values(target.id,entry->>'advertiser',target.brief||jsonb_build_object(
   'title',entry->>'title','product',entry->>'product','category',entry->>'category','format',entry->>'format',
   'budget_krw',(entry->>'budget_krw')::integer,'goal',entry->>'goal','target_audience',entry->>'target_audience'
  )-'terms',jsonb_build_object('introduction',entry->>'introduction','requirements',entry->'requirements','guide',entry->'guide',
   'deliverables',entry->'deliverables','timeline',entry->'timeline','application',entry->>'application'),entry->>'imageKey')
  on conflict(campaign_id)do update set advertiser_name=excluded.advertiser_name,brief=excluded.brief,story=excluded.story,image_key=excluded.image_key;
  changed:=changed+1;
 end loop;
 return changed;
end;$$;
revoke all on function adme_ops.seed_campaign_showcases() from public,anon,authenticated,service_role;
select adme_ops.seed_campaign_showcases();
do $$
declare body text:=pg_get_functiondef('adme_ops.marketplace_board(uuid)'::regprocedure);
begin
 if strpos(body,'select c.id,c.brief,')=0 or strpos(body,'b.id as brand_id,b.brand_name,c.created_at')=0
 or strpos(body,'from public.campaigns c left join adme_ops.job_posts')=0 or strpos(body,'and b.id is not null)')=0
 then raise exception 'Unexpected board projection; review before applying';end if;
 body:=replace(body,'select c.id,c.brief,','select c.id,coalesce(showcase.brief,c.brief) as brief,c.is_demo,showcase.image_key,showcase.story,');
 body:=replace(body,'from public.campaigns c left join adme_ops.job_posts','from public.campaigns c left join adme_ops.campaign_showcases showcase on showcase.campaign_id=c.id left join adme_ops.job_posts');
 body:=replace(body,'then b.brand_name end as example_brand','then coalesce(showcase.advertiser_name,b.brand_name) end as example_brand');
 body:=replace(body,'b.id as brand_id,b.brand_name,c.created_at','b.id as brand_id,coalesce(showcase.advertiser_name,b.brand_name) as brand_name,c.created_at');
 body:=replace(body,'and b.id is not null)','and b.id is not null and (p_id is not null or not exists(select 1 from adme_ops.campaign_showcases) or showcase.campaign_id is not null))');
 execute body;
end;$$;
do $$
declare body text:=pg_get_functiondef('public.brand_directory_page(jsonb,text,integer)'::regprocedure);
begin
 if strpos(body,'select b.id,b.brand_name,b.industry,b.introduction,b.updated_at,')=0
 or strpos(body,'from public.brand_profiles b join auth.users u')=0
 or strpos(body,'where b.published and adme_privacy.actor_active(b.owner_id)')=0
 then raise exception 'Unexpected advertiser projection; review before applying';end if;
 body:=replace(body,'select b.id,b.brand_name,b.industry,b.introduction,b.updated_at,',
  'select b.id,coalesce(showcase.advertiser_name,b.brand_name) as brand_name,coalesce(showcase.brief->>''category'',b.industry) as industry,coalesce(showcase.story->>''introduction'',b.introduction) as introduction,b.updated_at,');
 body:=replace(body,'from public.brand_profiles b join auth.users u',
  'from public.brand_profiles b left join lateral(select s.* from adme_ops.campaign_showcases s join public.campaigns c on c.id=s.campaign_id where c.owner_id=b.owner_id order by s.campaign_id limit 1)showcase on true join auth.users u');
 body:=replace(body,'where b.published and adme_privacy.actor_active(b.owner_id)',
  'where b.published and adme_privacy.actor_active(b.owner_id) and (coalesce(u.raw_app_meta_data->>''adme_public_example'',''false'')<>''true'' or not exists(select 1 from adme_ops.campaign_showcases) or showcase.campaign_id is not null)');
 execute body;
end;$$;
notify pgrst,'reload schema';

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261130115000','curated_campaign_showcases',array[$reconstruction_source_20261130115000$-- R008: additive editorial projection. Original synthetic campaigns/accounts are retained.
begin;
create table adme_ops.campaign_showcases(
 campaign_id uuid primary key references public.campaigns(id) on delete cascade,
 advertiser_name text not null,brief jsonb not null,story jsonb not null,
 image_key text not null check(image_key in('beauty','fashion','food','tech','fitness','travel','home','education')),
 version integer not null default 1 check(version=1)
);
alter table adme_ops.campaign_showcases enable row level security;
revoke all on adme_ops.campaign_showcases from public,anon,authenticated,service_role;
-- Only the database operator can apply this fixed editorial projection to existing marked fixtures.
create function adme_ops.seed_campaign_showcases() returns integer language plpgsql security definer set search_path='' as $$
declare payload jsonb:='[{"imageKey":"beauty","advertiser":"모브 스킨 스튜디오 · 시연","title":"나의 저녁 루틴에 담는 가벼운 수분 레이어링","product":"모브 데일리 세럼 30ml와 수분 크림 50ml","category":"뷰티","format":"브랜디드 영상 + Shorts","budget_krw":1200000,"goal":"세럼과 크림을 함께 사용하는 저녁 루틴을 보여주고 제형·발림성·마무리감을 구체적인 사용 경험으로 전달합니다.","target_audience":"단순한 스킨케어 루틴에 관심 있는 20~30대","introduction":"향과 패키지보다 일상에서의 사용성을 중심에 둔 가상 스킨케어 브랜드입니다. 펌프형 세럼과 튜브형 크림을 하루의 마무리 장면에 담는 콘셉트입니다.","requirements":["뷰티 또는 일상 루틴을 직접 촬영하는 본인 소유 YouTube 채널","제품을 사용한 감상을 자신의 언어로 설명할 수 있는 크리에이터","효능·치료·피부 개선을 단정하는 표현 및 보정된 전후 비교 금지"],"guide":["세안 후 사용하는 순서와 각 제형의 질감을 자연광에서 촬영","제품의 장점과 개인에게 아쉬웠던 점을 균형 있게 설명","개인차가 있는 사용 경험임을 명시하고 광고 사실을 영상 초반과 설명란에 표시"],"deliverables":["YouTube 루틴 영상 1편 · 4~6분","세럼과 크림 사용 순서를 담은 Shorts 1편 · 30~45초","제목·설명란·광고 고지 확인용 초안 1회"],"timeline":["기획 예시: 12월 1~7일 모집 → 12월 8일 선정","12월 9~16일 제작 → 12월 18~20일 게시","모든 일정은 시연 설명용이며 실제 모집·선정·게시는 진행하지 않습니다"],"application":"시연 지원서는 본인 계정에만 저장됩니다. 실제 광고주에게 발송되지 않으며 계약·선정·지급으로 이어지지 않습니다."},{"imageKey":"fashion","advertiser":"위브 린넨 · 시연","title":"출근 가방 하나로 완성하는 일주일의 스타일","product":"위브 내추럴 린넨 토트백","category":"패션","format":"스타일링 영상","budget_krw":800000,"goal":"수납 구성과 출근·주말 스타일링을 함께 보여주어 린넨 토트백의 실제 활용 장면을 전달합니다.","target_audience":"편안한 출근복과 가벼운 가방을 찾는 20~40대","introduction":"자연스러운 소재와 반복해서 입고 드는 일상을 제안하는 가상 패션 브랜드입니다. 내부 포켓과 짧은 손잡이를 갖춘 린넨 가방이 이번 기획의 주인공입니다.","requirements":["패션·출근 기록·라이프스타일 콘텐츠를 운영하는 본인 채널","서로 다른 착장 3가지를 직접 촬영할 수 있는 크리에이터","명품 대체품 등 다른 브랜드와 오인시키는 표현 금지"],"guide":["노트북·파우치·텀블러를 넣는 수납 장면과 착용 크기를 함께 제시","출근과 주말 두 상황에서 원단의 질감과 가방 형태를 촬영","제품 크기와 관리 방법은 제공된 사양과 대조"],"deliverables":["YouTube 착장 영상 1편 · 5~8분","가방 수납 구성 이미지 3장","광고 고지와 제품 사양을 포함한 설명란 초안"],"timeline":["기획 예시: 12월 1~7일 모집 → 12월 8일 선정","12월 9~16일 제작 → 12월 18~20일 게시","모든 일정은 시연 설명용이며 실제 모집·선정·게시는 진행하지 않습니다"],"application":"시연 지원서는 본인 계정에만 저장됩니다. 실제 광고주에게 발송되지 않으며 계약·선정·지급으로 이어지지 않습니다."},{"imageKey":"food","advertiser":"오트모닝 · 시연","title":"바쁜 아침에도 즐거운 세 가지 그래놀라 볼","product":"오트모닝 오리지널 그래놀라 300g","category":"푸드","format":"레시피 영상","budget_krw":600000,"goal":"우유·요거트·과일을 곁들이는 세 가지 조합으로 아침 식탁에서의 활용성을 소개합니다.","target_audience":"간편한 아침 식사와 홈카페를 즐기는 성인","introduction":"구운 곡물의 식감과 간단한 한 끼 구성을 연구하는 가상 식품 브랜드입니다. 원재료와 알레르기 표시를 정확히 안내하는 레시피 콘텐츠를 기획합니다.","requirements":["음식 조리 또는 홈카페 콘텐츠를 직접 제작하는 본인 채널","원재료·알레르기·보관 안내를 확인할 수 있는 크리에이터","다이어트 효과·건강 개선·질환 예방 표현 금지"],"guide":["세 가지 조합의 재료와 분량을 화면에 명료하게 표시","한 숟가락의 식감과 준비 시간을 실제 촬영 기준으로 설명","알레르기 유발 원료와 개인별 섭취 주의사항은 제품 표기에 근거"],"deliverables":["YouTube 레시피 영상 1편 · 4~7분","세 가지 조합을 정리한 설명란 레시피","식품 표시와 광고 고지를 확인하는 초안 1회"],"timeline":["기획 예시: 12월 1~7일 모집 → 12월 8일 선정","12월 9~16일 제작 → 12월 18~20일 게시","모든 일정은 시연 설명용이며 실제 모집·선정·게시는 진행하지 않습니다"],"application":"시연 지원서는 본인 계정에만 저장됩니다. 실제 광고주에게 발송되지 않으며 계약·선정·지급으로 이어지지 않습니다."},{"imageKey":"tech","advertiser":"키랩 데스크 · 시연","title":"작은 책상에 여유를 더하는 컴팩트 키보드","product":"키랩 75 데스크 키보드","category":"IT·테크","format":"제품 리뷰","budget_krw":1500000,"goal":"키 배열·연결·타건감을 실제 작업 흐름에서 소개하고 작은 책상에서의 활용성을 전달합니다.","target_audience":"집과 사무실에서 문서 작업을 하는 성인 사용자","introduction":"집중하기 좋은 작업 공간을 제안하는 가상 데스크 기기 브랜드입니다. 컴팩트 배열의 키보드를 업무와 취미 두 장면에서 사용해 보는 기획입니다.","requirements":["IT 기기 리뷰 또는 데스크 셋업을 운영하는 본인 채널","연결 과정과 타건음을 직접 녹화할 수 있는 크리에이터","실측하지 않은 성능·배터리 수치 및 경쟁 제품 우월성 단정 금지"],"guide":["구성품과 키 배열, 첫 연결 과정을 순서대로 보여주기","타건음은 녹음 환경을 함께 안내하고 주관적 취향과 사양을 구분","문서 작성과 단축키 사용 장면을 한 가지씩 포함"],"deliverables":["YouTube 리뷰 영상 1편 · 6~10분","연결·타건 장면의 Shorts 1편 · 30~45초","확인한 사양과 미확인 항목을 구분한 설명란"],"timeline":["기획 예시: 12월 1~7일 모집 → 12월 8일 선정","12월 9~16일 제작 → 12월 18~20일 게시","모든 일정은 시연 설명용이며 실제 모집·선정·게시는 진행하지 않습니다"],"application":"시연 지원서는 본인 계정에만 저장됩니다. 실제 광고주에게 발송되지 않으며 계약·선정·지급으로 이어지지 않습니다."},{"imageKey":"fitness","advertiser":"플로우 웰니스 · 시연","title":"하루의 틈에 만드는 10분 밴드 루틴","product":"플로우 루프 밴드 3단계 세트","category":"운동","format":"홈트 루틴 영상","budget_krw":750000,"goal":"세 가지 저항 강도를 고르는 방법과 초보자가 따라 할 수 있는 짧은 사용 루틴을 소개합니다.","target_audience":"집에서 가볍게 움직이는 습관을 시작하려는 성인","introduction":"짧게 움직이는 일상을 제안하는 가상 운동 소품 브랜드입니다. 무리한 전후 비교 대신 자세와 안전한 사용법을 중심에 둡니다.","requirements":["운동 루틴을 직접 시연하는 본인 채널","자세·강도 선택·중단 기준을 설명할 수 있는 크리에이터","통증 치료·체중 감량 보장·의학적 효능 주장 금지"],"guide":["운동 공간과 밴드 손상 여부를 확인하는 준비 장면 포함","쉬운 강도부터 소개하고 무리하지 않는 대체 동작 안내","통증이나 불편함이 있을 때 중단하라는 안전 안내 포함"],"deliverables":["YouTube 10분 루틴 영상 1편","강도 선택과 보관법을 설명하는 Shorts 1편","준비·동작·정리 순서를 적은 설명란"],"timeline":["기획 예시: 12월 1~7일 모집 → 12월 8일 선정","12월 9~16일 제작 → 12월 18~20일 게시","모든 일정은 시연 설명용이며 실제 모집·선정·게시는 진행하지 않습니다"],"application":"시연 지원서는 본인 계정에만 저장됩니다. 실제 광고주에게 발송되지 않으며 계약·선정·지급으로 이어지지 않습니다."},{"imageKey":"travel","advertiser":"캐리데이 · 시연","title":"2박 3일을 가볍게 담는 여행 짐 꾸리기","product":"캐리데이 컴팩트 캐리어와 파우치 세트","category":"여행","format":"패킹 가이드","budget_krw":1800000,"goal":"짧은 여행의 준비물을 실제로 수납하며 내부 구성과 이동 장면을 소개합니다.","target_audience":"가까운 도시로 짧은 여행을 계획하는 성인","introduction":"여행 전 준비를 단순하게 만드는 가상 여행 소품 브랜드입니다. 과장된 내구성 실험 대신 크기·분리 수납·손잡이의 실제 사용 장면을 보여줍니다.","requirements":["여행 기록이나 패킹 콘텐츠를 제작하는 본인 채널","사용 중인 짐과 수납 과정을 직접 촬영할 수 있는 크리에이터","항공사별 기내 반입 가능 여부를 일괄 보장하는 표현 금지"],"guide":["2박 3일 준비물 목록과 수납 전후 모습을 차례로 촬영","수납칸·손잡이·바퀴 사용감을 실제 환경과 함께 소개","수하물 규정은 이용 항공사에 별도 확인하도록 안내"],"deliverables":["YouTube 패킹 영상 1편 · 6~9분","준비물 체크리스트 이미지 1장","제품 외형 치수와 광고 고지를 담은 설명란"],"timeline":["기획 예시: 12월 1~7일 모집 → 12월 8일 선정","12월 9~16일 제작 → 12월 18~20일 게시","모든 일정은 시연 설명용이며 실제 모집·선정·게시는 진행하지 않습니다"],"application":"시연 지원서는 본인 계정에만 저장됩니다. 실제 광고주에게 발송되지 않으며 계약·선정·지급으로 이어지지 않습니다."},{"imageKey":"home","advertiser":"포즈 라이트 · 시연","title":"책 읽는 저녁을 위한 작은 빛 한 자리","product":"포즈 포터블 테이블 램프","category":"리빙","format":"공간 스타일링","budget_krw":650000,"goal":"침대 옆·책상·거실 세 공간에서 조명의 배치와 밝기 조절 경험을 소개합니다.","target_audience":"작은 공간을 차분하게 꾸미고 싶은 성인","introduction":"하루를 쉬어 가는 작은 공간을 제안하는 가상 리빙 브랜드입니다. 휴대형 램프의 크기와 배치 방법을 생활 장면에 담습니다.","requirements":["인테리어 또는 집에서의 일상을 제작하는 본인 채널","낮과 저녁의 조명 차이를 직접 촬영할 수 있는 크리에이터","실측하지 않은 조도·배터리 지속 시간·수면 개선 주장 금지"],"guide":["같은 공간의 낮과 저녁 장면을 과도한 색 보정 없이 제시","밝기 조절과 충전 과정을 실제 사용 순서로 소개","제품의 안전·충전 안내를 확인하고 촬영"],"deliverables":["YouTube 공간 기록 영상 1편 · 4~7분","세 가지 배치 장면 사진 3장","사용 환경과 광고 고지를 포함한 설명란"],"timeline":["기획 예시: 12월 1~7일 모집 → 12월 8일 선정","12월 9~16일 제작 → 12월 18~20일 게시","모든 일정은 시연 설명용이며 실제 모집·선정·게시는 진행하지 않습니다"],"application":"시연 지원서는 본인 계정에만 저장됩니다. 실제 광고주에게 발송되지 않으며 계약·선정·지급으로 이어지지 않습니다."},{"imageKey":"education","advertiser":"노트플랜 · 시연","title":"이번 주를 한눈에 정리하는 나만의 공부 계획","product":"노트플랜 위클리 플래너와 스터디 노트","category":"교육","format":"계획 루틴 영상","budget_krw":500000,"goal":"주간 계획부터 하루의 회고까지 노트를 활용하는 과정을 보여주고 꾸준히 기록하는 방법을 소개합니다.","target_audience":"스스로 학습 일정을 관리하는 성인 학습자","introduction":"기록과 작은 실천을 돕는 가상 문구 브랜드입니다. 학습 성과를 보장하는 대신 계획을 세우고 조정하는 개인의 과정을 담습니다.","requirements":["공부 기록·독서·계획 루틴을 제작하는 본인 채널","개인정보를 가린 실제 필기 장면을 촬영할 수 있는 크리에이터","성적 상승·합격·시간 절약 효과를 보장하는 표현 금지"],"guide":["한 주 목표·하루 할 일·회고를 작성하는 세 단계 포함","지나치게 완벽한 계획보다 수정하는 과정을 자연스럽게 표현","개인 일정·학교·연락처 등 식별 정보는 가려서 촬영"],"deliverables":["YouTube 계획 루틴 영상 1편 · 4~6분","위클리 페이지 작성 Shorts 1편","자신만의 기록 팁과 광고 고지를 포함한 설명란"],"timeline":["기획 예시: 12월 1~7일 모집 → 12월 8일 선정","12월 9~16일 제작 → 12월 18~20일 게시","모든 일정은 시연 설명용이며 실제 모집·선정·게시는 진행하지 않습니다"],"application":"시연 지원서는 본인 계정에만 저장됩니다. 실제 광고주에게 발송되지 않으며 계약·선정·지급으로 이어지지 않습니다."}]'::jsonb; entry jsonb; target record; changed integer:=0;
begin
 for target in
  select *,row_number()over(order by seed_id,id) n from(
   select distinct on(c.owner_id)c.id,c.owner_id,c.seed_id,c.brief
   from public.campaigns c join public.brand_profiles b on b.owner_id=c.owner_id and b.published
   join auth.users u on u.id=c.owner_id
   where c.is_demo and c.seed_id like 'public-example-%' and c.status='closed'
    and u.raw_app_meta_data->>'adme_public_example'='true'
   order by c.owner_id,c.seed_id,c.id
  )x order by seed_id,id limit 8
 loop
  entry:=payload->(target.n::integer-1);
  insert into adme_ops.campaign_showcases(campaign_id,advertiser_name,brief,story,image_key)
  values(target.id,entry->>'advertiser',target.brief||jsonb_build_object(
   'title',entry->>'title','product',entry->>'product','category',entry->>'category','format',entry->>'format',
   'budget_krw',(entry->>'budget_krw')::integer,'goal',entry->>'goal','target_audience',entry->>'target_audience'
  )-'terms',jsonb_build_object('introduction',entry->>'introduction','requirements',entry->'requirements','guide',entry->'guide',
   'deliverables',entry->'deliverables','timeline',entry->'timeline','application',entry->>'application'),entry->>'imageKey')
  on conflict(campaign_id)do update set advertiser_name=excluded.advertiser_name,brief=excluded.brief,story=excluded.story,image_key=excluded.image_key;
  changed:=changed+1;
 end loop;
 return changed;
end;$$;
revoke all on function adme_ops.seed_campaign_showcases() from public,anon,authenticated,service_role;
select adme_ops.seed_campaign_showcases();
do $$
declare body text:=pg_get_functiondef('adme_ops.marketplace_board(uuid)'::regprocedure);
begin
 if strpos(body,'select c.id,c.brief,')=0 or strpos(body,'b.id as brand_id,b.brand_name,c.created_at')=0
 or strpos(body,'from public.campaigns c left join adme_ops.job_posts')=0 or strpos(body,'and b.id is not null)')=0
 then raise exception 'Unexpected board projection; review before applying';end if;
 body:=replace(body,'select c.id,c.brief,','select c.id,coalesce(showcase.brief,c.brief) as brief,c.is_demo,showcase.image_key,showcase.story,');
 body:=replace(body,'from public.campaigns c left join adme_ops.job_posts','from public.campaigns c left join adme_ops.campaign_showcases showcase on showcase.campaign_id=c.id left join adme_ops.job_posts');
 body:=replace(body,'then b.brand_name end as example_brand','then coalesce(showcase.advertiser_name,b.brand_name) end as example_brand');
 body:=replace(body,'b.id as brand_id,b.brand_name,c.created_at','b.id as brand_id,coalesce(showcase.advertiser_name,b.brand_name) as brand_name,c.created_at');
 body:=replace(body,'and b.id is not null)','and b.id is not null and (p_id is not null or not exists(select 1 from adme_ops.campaign_showcases) or showcase.campaign_id is not null))');
 execute body;
end;$$;
do $$
declare body text:=pg_get_functiondef('public.brand_directory_page(jsonb,text,integer)'::regprocedure);
begin
 if strpos(body,'select b.id,b.brand_name,b.industry,b.introduction,b.updated_at,')=0
 or strpos(body,'from public.brand_profiles b join auth.users u')=0
 or strpos(body,'where b.published and adme_privacy.actor_active(b.owner_id)')=0
 then raise exception 'Unexpected advertiser projection; review before applying';end if;
 body:=replace(body,'select b.id,b.brand_name,b.industry,b.introduction,b.updated_at,',
  'select b.id,coalesce(showcase.advertiser_name,b.brand_name) as brand_name,coalesce(showcase.brief->>''category'',b.industry) as industry,coalesce(showcase.story->>''introduction'',b.introduction) as introduction,b.updated_at,');
 body:=replace(body,'from public.brand_profiles b join auth.users u',
  'from public.brand_profiles b left join lateral(select s.* from adme_ops.campaign_showcases s join public.campaigns c on c.id=s.campaign_id where c.owner_id=b.owner_id order by s.campaign_id limit 1)showcase on true join auth.users u');
 body:=replace(body,'where b.published and adme_privacy.actor_active(b.owner_id)',
  'where b.published and adme_privacy.actor_active(b.owner_id) and (coalesce(u.raw_app_meta_data->>''adme_public_example'',''false'')<>''true'' or not exists(select 1 from adme_ops.campaign_showcases) or showcase.campaign_id is not null)');
 execute body;
end;$$;
notify pgrst,'reload schema';
commit;
$reconstruction_source_20261130115000$]);

-- SOURCE 20261130116000_supported_test_product_purchases.sql
-- R010: stop selling unused plan benefits. Preserve historical products/orders/entitlements.
do $$
declare body text:=pg_get_functiondef('adme_release.marketplace_order75(text)'::regprocedure);
 needle text:='select *into item from public.products where sku=p_sku;';
begin
 if strpos(body,needle)=0 then raise exception 'Unexpected order function; review purchase gate';end if;
 execute replace(body,needle,
 'if p_sku not in(''search_run'',''job_post'',''job_application'',''creator_hot'')then raise exception ''PRODUCT_NOT_AVAILABLE''using errcode=''PT422'';end if; '||needle);
end;$$;
notify pgrst,'reload schema';

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261130116000','supported_test_product_purchases',array[$reconstruction_source_20261130116000$-- R010: stop selling unused plan benefits. Preserve historical products/orders/entitlements.
begin;
do $$
declare body text:=pg_get_functiondef('adme_release.marketplace_order75(text)'::regprocedure);
 needle text:='select *into item from public.products where sku=p_sku;';
begin
 if strpos(body,needle)=0 then raise exception 'Unexpected order function; review purchase gate';end if;
 execute replace(body,needle,
 'if p_sku not in(''search_run'',''job_post'',''job_application'',''creator_hot'')then raise exception ''PRODUCT_NOT_AVAILABLE''using errcode=''PT422'';end if; '||needle);
end;$$;
notify pgrst,'reload schema';
commit;
$reconstruction_source_20261130116000$]);

-- SOURCE 20261130117000_capability_contact_reason_contract.sql
-- R006 forward fix: the shared contact guard returns a nullable reason, not boolean.
do $$
declare body text:=pg_get_functiondef('public.creator_collaboration_capabilities(text[])'::regprocedure);
 needle text:='not public.contact_denied(auth.uid(),c.owner_id)';
begin
 if strpos(body,needle)=0 then raise exception 'Unexpected capability contact contract';end if;
 execute replace(body,needle,'public.contact_denied(auth.uid(),c.owner_id) is null');
end;$$;
notify pgrst,'reload schema';

insert into supabase_migrations.schema_migrations(version,name,statements)values('20261130117000','capability_contact_reason_contract',array[$reconstruction_source_20261130117000$-- R006 forward fix: the shared contact guard returns a nullable reason, not boolean.
begin;
do $$
declare body text:=pg_get_functiondef('public.creator_collaboration_capabilities(text[])'::regprocedure);
 needle text:='not public.contact_denied(auth.uid(),c.owner_id)';
begin
 if strpos(body,needle)=0 then raise exception 'Unexpected capability contact contract';end if;
 execute replace(body,needle,'public.contact_denied(auth.uid(),c.owner_id) is null');
end;$$;
notify pgrst,'reload schema';
commit;
$reconstruction_source_20261130117000$]);

do $$begin
 if(select campaigns from reconstruction_original_state)is distinct from(select md5(coalesce(jsonb_agg(to_jsonb(c)order by id)::text,'[]'))from public.campaigns c)
 or(select profiles from reconstruction_original_state)is distinct from(select md5(coalesce(jsonb_agg(to_jsonb(p)order by id)::text,'[]'))from public.profiles p)
 or(select orders from reconstruction_original_state)is distinct from(select md5(coalesce(jsonb_agg(to_jsonb(o)order by id)::text,'[]'))from public.orders o)
 or(select accounts from reconstruction_original_state)is distinct from(select md5(coalesce(jsonb_agg(to_jsonb(u)order by id)::text,'[]'))from auth.users u)
 or(select billing from reconstruction_original_state)is distinct from(select row_to_json(b)::text from adme_release.billing_boundary b)
 or(select catalog from reconstruction_original_state)is distinct from(select row_to_json(b)::text from adme_release.catalog_boundary b)
 then raise exception 'STOP: original records or release gates changed; entire batch rolled back';end if;
 if(select count(*)from supabase_migrations.schema_migrations)<>161 then raise exception 'STOP: unexpected final migration ledger';end if;
end;$$;
notify pgrst,'reload schema';
commit;
