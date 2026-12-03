-- Operator confirmed YouTube derived-metric approval and requested shared internal activity.
begin;
grant insert(channel_id) on public.saved_youtube_channels to authenticated;

insert into adme_release.private_test_buyers(owner_id)
select id from auth.users where email_confirmed_at is not null on conflict do nothing;
create function adme_release.enroll_confirmed_test_buyer() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.email_confirmed_at is not null then
  insert into adme_release.private_test_buyers(owner_id)values(new.id)on conflict do nothing;
 end if;
 return new;
end;
$$;
revoke all on function adme_release.enroll_confirmed_test_buyer() from public,anon,authenticated,service_role;
create trigger confirmed_internal_checkout after insert or update of email_confirmed_at on auth.users
for each row execute function adme_release.enroll_confirmed_test_buyer();
create function public.private_test_checkout_available() returns boolean
language sql stable security invoker set search_path='' as $$
select auth.uid() is not null and public.account_access() and adme_release.private_test_buyer(auth.uid());
$$;
revoke all on function public.private_test_checkout_available() from public,anon,authenticated,service_role;
grant execute on function public.private_test_checkout_available() to authenticated;

create function adme_ops.video_view_summary(p_videos jsonb) returns jsonb
language sql immutable set search_path='' as $$
 select jsonb_build_object('average_views',floor(avg(views)),'view_sample_size',count(*))
 from (
  select (v->>'views')::numeric as views
  from jsonb_array_elements(case when jsonb_typeof(p_videos)='array' then p_videos else '[]'::jsonb end) v
  where jsonb_typeof(v->'views')='number' and (v->>'views') ~ '^[0-9]{1,16}$'
  order by v->>'publishedAt' desc nulls last limit 20
 ) sample;
$$;
revoke all on function adme_ops.video_view_summary(jsonb) from public,anon,authenticated,service_role;
create or replace function public.featured_youtube(p_query text default '',p_id text default null,p_limit int default 24)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(entry||adme_ops.video_view_summary(ch.videos) order by position),'[]'::jsonb)
 from jsonb_array_elements(adme_ops.featured_youtube(p_query,p_id,p_limit)) with ordinality items(entry,position)
 join adme_ops.channels ch on ch.channel_id=entry->>'channel_id';
$$;
do $$
declare definition text:=pg_get_functiondef('adme_ops.youtube_directory_page(jsonb,text,integer)'::regprocedure);
begin
 if strpos(definition,'''[]''::jsonb videos')=0 then raise exception 'Unexpected channel directory projection';end if;
 execute replace(definition,'''[]''::jsonb videos',
 '(adme_ops.video_view_summary(ch.videos)->>''average_views'')::numeric average_views,
 (adme_ops.video_view_summary(ch.videos)->>''view_sample_size'')::integer view_sample_size,
 ''[]''::jsonb videos');
end;
$$;
notify pgrst,'reload schema';
commit;
