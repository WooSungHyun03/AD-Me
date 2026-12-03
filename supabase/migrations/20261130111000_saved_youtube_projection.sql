-- R003: resolve each saved ID through the public source gateway, without a first-page cap.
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
