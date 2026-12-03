-- Preserve campaign history and keep synthetic entries out of the production board.
begin;
create or replace function adme_ops.marketplace_board(p_id uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(result)),'[]') from (
 select c.id,c.brief,case when c.status='published' and j.expires_at<=now() then 'closed' else c.status end as status,
   j.expires_at,c.recruit_until,c.capacity,public.campaign_selected(c.id) as selected_count,
   adme_ops.campaign_accepting_at(c,statement_timestamp()) as accepting,
   coalesce(c.owner_id=auth.uid(),false) as owned,
   exists(select 1 from public.proposals p where p.campaign_id=c.id
     and p.creator_user_id=auth.uid() and p.kind='application') as applied,
   case when c.is_demo and c.seed_id like 'public-example-%' then b.brand_name end as example_brand,
   c.is_demo and coalesce(c.seed_id like 'public-example-%',false) as is_example
 from adme_ops.job_posts j join public.campaigns c on c.id=j.campaign_id
 left join public.brand_profiles b on b.owner_id=c.owner_id and b.published
 where (p_id is null or c.id=p_id) and
   (c.owner_id=auth.uid() or (c.status='published' and j.expires_at>now()
          and (not c.is_demo or adme_release.demo_catalog_enabled()))
    or (adme_release.demo_catalog_enabled() and c.is_demo and c.seed_id like 'public-example-%' and c.status='closed'
        and c.moderation_status='allowed' and b.id is not null))
 order by c.is_demo, c.created_at desc,c.id limit 180
 ) result;
$$;

-- Unpublish the previously provisioned fictional brand profiles by explicit provenance.
update public.brand_profiles b
set published=false
from auth.users u
where b.owner_id=u.id and b.published
  and u.raw_app_meta_data->>'adme_public_example'='true'
  and u.email like 'adme-public-example-%@example.com';
notify pgrst, 'reload schema';
commit;
