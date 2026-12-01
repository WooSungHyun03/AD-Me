begin;
create or replace function adme_ops.capture_application_channel()
returns trigger language plpgsql security definer set search_path=''
as $$
declare channel jsonb;
begin
 if new.channel_snapshot is not null then return new; end if;
 select jsonb_build_object('channelId',ch.channel_id,'name',ch.title,'avatar',ch.metadata->'avatar',
   'subscribers',ch.subscriber_count,'url','https://www.youtube.com/channel/'||ch.channel_id,'verified',cl.verified_at is not null)
 into channel from adme_ops.channel_claims cl join adme_ops.channels ch using(channel_id)
 where cl.owner_id=new.creator_user_id and cl.consent_at is not null
 order by (cl.verified_at is not null) desc,cl.created_at desc limit 1;
 if channel is null then raise exception 'YOUTUBE_CHANNEL_REQUIRED' using errcode='42501'; end if;
 new.channel_snapshot:=channel; return new;
end $$;
create or replace function adme_ops.capture_private_application_channel()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if new.channel_snapshot is null then
  select jsonb_build_object('channelId',ch.channel_id,'name',ch.title,'avatar',ch.metadata->'avatar',
   'subscribers',ch.subscriber_count,'url','https://www.youtube.com/channel/'||ch.channel_id,'verified',cl.verified_at is not null)
  into new.channel_snapshot from adme_ops.channel_claims cl join adme_ops.channels ch using(channel_id)
  where cl.owner_id=new.owner_id and cl.consent_at is not null
  order by (cl.verified_at is not null) desc,cl.created_at desc limit 1;
  if new.status='submitted' and new.channel_snapshot is null then raise exception 'YOUTUBE_CHANNEL_REQUIRED' using errcode='42501'; end if;
 end if;
 return new;
end $$;
notify pgrst,'reload schema';
commit;
