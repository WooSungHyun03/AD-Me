-- Job-listing style details for collaboration calls and campaigns, plus the creator spotlight.
begin;

create function adme_creator.valid_posting_details(p jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare k text; v jsonb; item jsonb;
begin
 if p is null or jsonb_typeof(p)<>'object' then return false; end if;
 for k,v in select * from jsonb_each(p) loop
  if k in('requirements','preferred','process','deliverables','benefits') then
   if jsonb_typeof(v)<>'array' or jsonb_array_length(v)>8 then return false; end if;
   for item in select * from jsonb_array_elements(v) loop
    if jsonb_typeof(item)<>'string' or length(btrim(item#>>'{}')) not between 2 and 160
       or not adme_creator.safe_public_text(item#>>'{}') then return false; end if;
   end loop;
  elsif k in('intro','schedule','apply') then
   if jsonb_typeof(v)<>'string' or length(v#>>'{}')>1500 or not adme_creator.safe_public_text(v#>>'{}') then return false; end if;
  elsif k='headcount' then
   if jsonb_typeof(v)<>'number' or (v#>>'{}')::numeric<>trunc((v#>>'{}')::numeric) or (v#>>'{}')::numeric not between 1 and 100 then return false; end if;
  else return false; end if;
 end loop;
 return true;
end $$;
revoke all on function adme_creator.valid_posting_details(jsonb) from public,anon,authenticated,service_role;
grant execute on function adme_creator.valid_posting_details(jsonb) to anon,authenticated;

alter table public.creator_collabs add column details jsonb not null default '{}'::jsonb;
alter table public.creator_collabs add constraint creator_collabs_details_valid check(adme_creator.valid_posting_details(details));
grant select(details) on public.creator_collabs to anon,authenticated;
grant insert(details),update(details) on public.creator_collabs to authenticated;
alter table public.campaigns add constraint campaigns_details_valid
 check(not(brief ? 'details') or adme_creator.valid_posting_details(brief->'details'));

-- Public identity of whoever posted a collaboration call.
create function public.creator_collab_poster(p_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'name',coalesce(nullif(cr.profile->>'name',''),'크리에이터'),
  'ref',case when cr.id is null then null else adme_creator.public_reference(cr.id) end,
  'verified',coalesce((public.creator_service_badges(array[adme_creator.public_reference(cr.id)])->adme_creator.public_reference(cr.id)->>'verified')::boolean,false),
  'hot',coalesce((public.creator_service_badges(array[adme_creator.public_reference(cr.id)])->adme_creator.public_reference(cr.id)->>'hot')::boolean,false),
  'categories',coalesce(cr.profile->'categories','[]'::jsonb),
  'example',coalesce(adme_creator.example_creator(cr),false))
 from public.creator_collabs c
 left join public.creators cr on cr.owner_id=c.owner_id and cr.published and cr.moderation_status='allowed'
 where c.id=p_id
$$;
revoke all on function public.creator_collab_poster(uuid) from public;
grant execute on function public.creator_collab_poster(uuid) to anon,authenticated;

-- Verified creators (HOT first), spotlighted above the channel directory.
create function public.featured_creators(p_limit integer default 12) returns jsonb
language sql stable security definer set search_path='' as $$
 with ranked as (
  select adme_creator.catalog_dto(c) dto,
   (public.creator_service_badges(array[adme_creator.public_reference(c.id)])->adme_creator.public_reference(c.id)) badge
  from public.creators c
  where c.published and c.moderation_status='allowed' and c.owner_id is not null
 ), picked as (
  select dto,coalesce((badge->>'verified')::boolean,false) verified,coalesce((badge->>'hot')::boolean,false) hot
  from ranked where dto is not null and coalesce((badge->>'verified')::boolean,false)
  order by coalesce((badge->>'hot')::boolean,false) desc,dto->>'name' limit greatest(1,least(coalesce(p_limit,12),24))
 )
 select coalesce(jsonb_agg(jsonb_build_object('creator',dto,'verified',verified,'hot',hot) order by hot desc,dto->>'name'),'[]'::jsonb) from picked
$$;
revoke all on function public.featured_creators(integer) from public;
grant execute on function public.featured_creators(integer) to anon,authenticated;

-- Details for the example collaboration calls (keyed by title; only fills empty details).
update public.creator_collabs c set details=d.details::jsonb
from (values
 ('자취요리 채널과 같은 재료로 두 가지 요리 하실 분','{"headcount":1,"requirements":["요리나 자취 일상 콘텐츠를 직접 제작하는 YouTube 채널","최근 3개월 안에 영상을 꾸준히 올린 채널","장보기 목록을 함께 정하고 촬영 일정을 맞출 수 있는 분"],"preferred":["구독자 규모가 비슷한 채널","1인분 레시피를 짧게 편집해 본 경험"],"process":["기획 통화 한 번으로 장보기 목록과 요리 두 가지를 정합니다","각자 자기 채널에서 촬영하고 마지막에 서로의 요리를 맛보는 장면을 교차 편집합니다","업로드 전 서로 초안을 확인합니다"],"deliverables":["각자 채널에 영상 1편씩","설명란에 서로의 채널 링크와 협업 표기"],"benefits":["서로의 구독자에게 채널을 소개할 수 있어요","재료비는 각자 부담합니다"],"schedule":"12월 중 기획, 촬영 1주, 업로드는 합의한 같은 주","apply":"채팅 문의로 채널 링크와 만들고 싶은 요리 아이디어를 보내주세요"}'),
 ('주말 당일치기 여행 브이로그 함께 촬영해요','{"headcount":1,"requirements":["여행·일상 브이로그를 직접 촬영하는 YouTube 채널","주말에 서울 근교로 하루 이동이 가능한 분"],"preferred":["풍경이나 먹거리 촬영에 강점이 있는 분","드론·짐벌 등 장비를 가지고 계신 분"],"process":["한 명은 먹거리, 한 명은 풍경을 맡아 하루를 기록합니다","이동 경로와 점심 장소는 미리 공유합니다","편집은 각자의 스타일로 진행합니다"],"deliverables":["각자 채널에 브이로그 1편","썸네일에 서로의 채널명 표기"],"benefits":["교통비와 식비는 나누어 부담합니다"],"schedule":"12월 둘째~셋째 주 주말 중 하루","apply":"채팅 문의로 채널 링크와 가능한 날짜를 알려주세요"}'),
 ('협동 게임 스트리밍 파트너를 찾습니다','{"headcount":1,"requirements":["게임 방송이나 플레이 영상을 올리는 채널","2인 협동 게임을 함께 즐길 수 있는 분"],"preferred":["처음 보는 게임을 같이 배우는 콘셉트를 좋아하는 분","음성 대화가 편한 분"],"process":["게임은 함께 투표해서 정합니다","각자 방송하고 다시보기에 서로를 언급합니다"],"deliverables":["라이브 방송 3회 이상","하이라이트 영상 1편"],"benefits":["서로의 시청자에게 채널을 알릴 수 있어요"],"schedule":"12월 동안 주 1회 저녁","apply":"채팅 문의로 채널 링크와 주로 하는 게임을 알려주세요"}'),
 ('데스크 셋업 바꿔 보기 콜라보','{"headcount":1,"requirements":["책상 환경·테크 제품을 다루는 YouTube 채널","정해진 예산으로 제품을 직접 고를 수 있는 분"],"preferred":["정리·수납 콘텐츠 경험"],"process":["서로의 책상 사진을 공유하고 예산을 정합니다","구매 목록과 배치 과정을 각자 다른 관점으로 소개합니다"],"deliverables":["각자 채널에 영상 1편","구매 목록 설명란 정리"],"benefits":["제품 비용은 각자 정한 예산 안에서 부담합니다"],"schedule":"12월 중순 촬영, 하순 업로드","apply":"채팅 문의로 채널 링크와 책상 사진 설명을 보내주세요"}'),
 ('아침 스트레칭 챌린지 같이 하실 크리에이터','{"headcount":2,"requirements":["운동·건강 루틴 콘텐츠를 만드는 채널","일주일 동안 같은 시간에 영상을 올릴 수 있는 분"],"preferred":["초보자 눈높이의 설명이 가능한 분"],"process":["일주일 동안 각자 루틴을 올리고 서로 댓글로 응원합니다","마지막 날 합동 영상을 만듭니다"],"deliverables":["루틴 숏폼 7편","합동 영상 1편"],"benefits":["챌린지 해시태그로 함께 노출됩니다"],"schedule":"12월 셋째 주 7일간","apply":"채팅 문의로 채널 링크와 가능한 시간대를 알려주세요"}'),
 ('빈티지 숍 투어 함께 가실 분','{"headcount":1,"requirements":["패션·스타일링 콘텐츠를 만드는 채널","촬영이 허락된 매장 방문이 가능한 분"],"preferred":["빈티지 의류에 관심이 많은 분"],"process":["정해진 금액으로 각자 한 벌을 완성합니다","촬영 가능한 매장은 미리 확인해 공유합니다"],"deliverables":["룩 완성 영상 1편","착장 사진 3장"],"benefits":["구매 비용은 각자 부담합니다"],"schedule":"12월 셋째 주 주말","apply":"채팅 문의로 채널 링크와 좋아하는 스타일을 알려주세요"}'),
 ('퍼스널컬러가 다른 두 사람의 메이크업 비교','{"headcount":1,"requirements":["뷰티·메이크업 콘텐츠를 만드는 채널","같은 제품을 서로 다른 톤에 적용해 보여줄 수 있는 분"],"preferred":["톤별 색상 비교 경험"],"process":["같은 제품을 각자의 톤에 맞게 바르고 결과를 우열 없이 소개합니다"],"deliverables":["각자 채널에 튜토리얼 1편"],"benefits":["제품은 각자 보유한 것을 사용합니다"],"schedule":"12월 중순","apply":"채팅 문의로 채널 링크와 퍼스널컬러를 알려주세요"}'),
 ('스터디 위드 미 합동 라이브','{"headcount":1,"requirements":["공부·자기계발 방송을 하는 채널","정해진 시간에 라이브가 가능한 분"],"preferred":["공부법 이야기를 좋아하는 분"],"process":["각자 공부 공간을 보여주며 정해진 시간 함께 집중합니다","쉬는 시간에 공부법을 이야기합니다"],"deliverables":["합동 라이브 1회 이상"],"benefits":["서로의 시청자와 함께 공부할 수 있어요"],"schedule":"12월 20일 전후 저녁","apply":"채팅 문의로 채널 링크와 가능한 시간을 알려주세요"}'),
 ('거리 공연 커버 영상 협업','{"headcount":1,"requirements":["보컬이나 연주 영상을 올리는 채널","저작권을 확인한 곡으로 진행할 수 있는 분"],"preferred":["편곡 경험이 있는 분"],"process":["곡은 함께 정하고 편곡을 나눕니다","촬영 장소는 허가를 받은 곳으로 합니다"],"deliverables":["커버 영상 1편을 양쪽 채널에 게시"],"benefits":["촬영 장소와 장비는 각자 준비합니다"],"schedule":"12월 중 촬영","apply":"채팅 문의로 채널 링크와 하고 싶은 곡을 보내주세요"}'),
 ('캠핑 요리 대결 콘텐츠 파트너','{"headcount":1,"requirements":["캠핑·아웃도어 콘텐츠를 만드는 채널","허가된 캠핑장에서 촬영할 수 있는 분"],"preferred":["캠핑 요리 경험이 있는 분"],"process":["제한 시간 안에 각자 한 그릇을 완성합니다","화기 안전 수칙을 지키며 촬영합니다"],"deliverables":["대결 영상 1편","요리 사진 3장"],"benefits":["캠핑장 이용료는 나누어 부담합니다"],"schedule":"12월 주말 중 하루","apply":"채팅 문의로 채널 링크와 가능한 날짜를 알려주세요"}')
) as d(title,details)
where c.title=d.title and c.details='{}'::jsonb;

notify pgrst,'reload schema';
commit;
