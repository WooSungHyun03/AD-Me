-- Remove the HOT boost, keep verification as the only creator badge, and give example creators full profiles.
begin;

-- HOT is no longer sold. Existing orders and entitlements stay readable.
do $do$
declare d text; needle text:=$q$if p_sku not in('brand_ai','bulk_message','job_post','collab_post','creator_hot','creator_ai')then$q$; needle2 text:=$q$if p_sku in('brand_ai','bulk_message','job_post','collab_post','creator_hot','creator_ai')then$q$;
begin
 d:=pg_get_functiondef('adme_release.marketplace_order75(text)'::regprocedure);
 if position(needle in d)=0 or position(needle2 in d)=0 then raise exception 'STOP: marketplace order catalogue changed'; end if;
 d:=replace(d,needle,$q$if p_sku not in('brand_ai','bulk_message','job_post','collab_post','creator_ai')then$q$);
 d:=replace(d,needle2,$q$if p_sku in('brand_ai','bulk_message','job_post','collab_post','creator_ai')then$q$);
 execute d;
end $do$;

create or replace function public.creator_service_badges(p_creator_refs text[]) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(requested.ref,jsonb_build_object(
  'verified',coalesce(adme_creator.example_creator(c) and c.profile->>'example_badge' in('verified','hot'),false)
   or exists(select 1 from adme_ops.channel_claims cl where cl.owner_id=c.owner_id and cl.verified_at is not null and cl.consent_at is not null))),'{}'::jsonb)
 from unnest(coalesce(p_creator_refs,'{}')) as requested(ref)
 join public.creators c on c.id=adme_creator.resolve_reference(requested.ref)
 where c.published and c.owner_id is not null
$$;

create or replace function public.creator_collab_poster(p_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'name',coalesce(nullif(cr.profile->>'name',''),'크리에이터'),
  'ref',case when cr.id is null then null else adme_creator.public_reference(cr.id) end,
  'verified',coalesce((public.creator_service_badges(array[adme_creator.public_reference(cr.id)])->adme_creator.public_reference(cr.id)->>'verified')::boolean,false),
  'categories',coalesce(cr.profile->'categories','[]'::jsonb),
  'example',coalesce(adme_creator.example_creator(cr),false))
 from public.creator_collabs c
 left join public.creators cr on cr.owner_id=c.owner_id and cr.published and cr.moderation_status='allowed'
 where c.id=p_id
$$;

-- Verified creators (profile cards placed first in the public channel list).
drop function public.featured_creators(integer);
create function public.featured_creators(p_limit integer default 12) returns jsonb
language sql stable security definer set search_path='' as $$
 with picked as (
  select adme_creator.catalog_dto(c) dto,
   (select cl.channel_id from adme_ops.channel_claims cl where cl.owner_id=c.owner_id and cl.verified_at is not null and cl.consent_at is not null limit 1) channel_id
  from public.creators c
  where c.published and c.moderation_status='allowed' and c.owner_id is not null
   and (public.creator_service_badges(array[adme_creator.public_reference(c.id)])->adme_creator.public_reference(c.id)->>'verified')::boolean
 )
 select coalesce(jsonb_agg(jsonb_build_object('creator',dto,'channelId',channel_id) order by coalesce((dto->>'followers')::numeric,0) desc,dto->>'name'),'[]'::jsonb)
 from (select * from picked where dto is not null order by coalesce((dto->>'followers')::numeric,0) desc limit greatest(1,least(coalesce(p_limit,24),48))) r
$$;
revoke all on function public.featured_creators(integer) from public;
grant execute on function public.featured_creators(integer) to anon,authenticated;

-- Full profile content for the marked example creators (clearly labelled in the app).
create table adme_creator.example_profiles(
 creator_id text primary key references public.creators(id) on delete cascade,
 details jsonb not null check(jsonb_typeof(details)='object')
);
alter table adme_creator.example_profiles enable row level security;
revoke all on adme_creator.example_profiles from public,anon,authenticated,service_role;

create function public.example_creator_profile(p_ref text) returns jsonb
language sql stable security definer set search_path='' as $$
 select e.details from public.creators c
 join adme_creator.example_profiles e on e.creator_id=c.id
 where c.id=adme_creator.resolve_reference(p_ref) and c.published and adme_creator.example_creator(c)
$$;
revoke all on function public.example_creator_profile(text) from public;
grant execute on function public.example_creator_profile(text) to anon,authenticated;

do $do$
declare r record; cid text;
begin
 for r in select * from (values
  ($n$소담한 부엌$n$,$p${"followers": 128000, "metrics_source": "synthetic_demo_not_verified", "price_min_krw": 400000, "price_max_krw": 900000, "is_available": true, "vibes": ["친근함", "자연스러움"], "formats": ["숏폼", "튜토리얼"], "example_badge": "verified"}$p$::jsonb,$d${"headline": "혼자 먹어도 근사한 한 끼, 자취 요리 전문 채널", "intro": ["자취 7년 차의 부엌에서 매주 두 편의 레시피를 올립니다. 재료는 마트에서 구할 수 있는 것만 쓰고, 설거지를 줄이는 방법까지 함께 보여줘요.", "제품을 소개할 때도 실제로 요리에 써 본 과정을 그대로 보여주는 것을 원칙으로 합니다."], "strengths": ["1인분 레시피 기획과 촬영", "조리 과정 근접 촬영", "제품을 요리에 자연스럽게 녹이는 구성"], "contents": [{"title": "원팬 파스타 세 가지", "summary": "한 개의 팬으로 만드는 파스타 3종을 재료비와 함께 소개", "format": "숏폼"}, {"title": "편의점 재료로 차리는 주말 브런치", "summary": "누구나 구할 수 있는 재료로 만든 브런치 레시피", "format": "튜토리얼"}, {"title": "자취방 주방 도구 정리법", "summary": "작은 주방을 넓게 쓰는 수납과 도구 선택 팁", "format": "브이로그"}], "collaborations": [{"brand": "오늘의 팬", "summary": "프라이팬 사용 후기 영상 1편과 숏폼 2편"}, {"brand": "과수원 한그릇", "summary": "제철 과일 박스로 만든 일주일 아침 시리즈"}], "rates": [{"label": "숏폼 1편", "price": 400000}, {"label": "레시피 영상 1편", "price": 900000}], "stats": {"subscribers": 128000, "avgViews": 41000, "uploadsPerMonth": 8, "joined": "2019"}, "response": "보통 하루 안에 답장해요"}$d$::jsonb),
  ($n$걷는 민트$n$,$p${"followers": 86000, "metrics_source": "synthetic_demo_not_verified", "price_min_krw": 500000, "price_max_krw": 1200000, "is_available": true, "vibes": ["청량함", "자연스러움"], "formats": ["브이로그"], "example_badge": "verified"}$p$::jsonb,$d${"headline": "가까운 곳을 천천히 걷는 당일치기 여행 기록", "intro": ["주말마다 대중교통으로 갈 수 있는 곳을 찾아 하루를 기록합니다. 화려한 연출보다 걷는 속도로 보이는 풍경과 동네의 맛을 담아요.", "여행 용품과 숙소·카페 협업은 직접 써 본 뒤 솔직하게 소개합니다."], "strengths": ["브이로그 촬영과 편집", "여행 동선 기획", "장소의 분위기를 살리는 영상미"], "contents": [{"title": "서울 근교 당일치기 코스 5곳", "summary": "기차와 버스로 다녀온 근교 여행지를 코스로 정리", "format": "브이로그"}, {"title": "혼자 걷기 좋은 둘레길", "summary": "초보도 쉽게 걷는 둘레길과 준비물 소개", "format": "브이로그"}, {"title": "여행 가방 하나로 끝내기", "summary": "당일치기에 꼭 필요한 짐만 챙기는 방법", "format": "브이로그"}], "collaborations": [{"brand": "느린숲 캠핑", "summary": "백패킹 장비 사용 후기 영상 1편"}, {"brand": "둘레바퀴", "summary": "자전거로 떠난 하루 여행 브이로그"}], "rates": [{"label": "브이로그 1편", "price": 900000}, {"label": "숏폼 1편", "price": 500000}], "stats": {"subscribers": 86000, "avgViews": 27000, "uploadsPerMonth": 5, "joined": "2020"}, "response": "이틀 안에 답장해요"}$d$::jsonb),
  ($n$픽셀 토끼$n$,$p${"followers": 212000, "metrics_source": "synthetic_demo_not_verified", "price_min_krw": 600000, "price_max_krw": 1500000, "is_available": true, "vibes": ["유머러스", "발랄함"], "formats": ["제품 리뷰", "라이브 방송"], "example_badge": "verified"}$p$::jsonb,$d${"headline": "처음 해보는 게임을 같이 웃으며 배우는 채널", "intro": ["협동 게임과 인디 게임을 주로 다룹니다. 잘하는 모습보다 같이 헤매는 과정을 보여드려요.", "주변기기와 게임 관련 제품은 장르별로 직접 써 보고 아쉬운 점까지 말씀드립니다."], "strengths": ["라이브 방송 진행", "제품 리뷰와 비교 영상", "시청자와 소통하는 커뮤니티 운영"], "contents": [{"title": "친구 없이 하는 협동 게임", "summary": "혼자서도 즐기는 협동 게임 소개와 플레이", "format": "라이브 방송"}, {"title": "컨트롤러 일주일 사용기", "summary": "여러 장르로 써 본 그립감과 연결 방식 후기", "format": "제품 리뷰"}, {"title": "인디 게임 숨은 명작 모음", "summary": "플레이 시간이 짧은 인디 게임 추천", "format": "라이브 방송"}], "collaborations": [{"brand": "플레이모먼트", "summary": "무선 컨트롤러 리뷰 영상과 라이브 2회"}], "rates": [{"label": "제품 리뷰 1편", "price": 1200000}, {"label": "라이브 방송 1회", "price": 900000}], "stats": {"subscribers": 212000, "avgViews": 63000, "uploadsPerMonth": 12, "joined": "2018"}, "response": "하루 안에 답장해요"}$d$::jsonb),
  ($n$책상 연구원$n$,$p${"followers": 154000, "metrics_source": "synthetic_demo_not_verified", "price_min_krw": 600000, "price_max_krw": 1400000, "is_available": true, "vibes": ["전문적", "미니멀"], "formats": ["제품 리뷰", "언박싱"], "example_badge": "verified"}$p$::jsonb,$d${"headline": "책상 위 도구를 직접 써 보고 정리하는 테크 채널", "intro": ["키보드, 거치대, 조명처럼 책상에서 매일 쓰는 제품을 한 달 이상 써 본 뒤 후기를 올립니다.", "장점만 말하지 않고 쓰면서 불편했던 점까지 함께 정리하는 것이 채널의 원칙이에요."], "strengths": ["제품 장기 사용 후기", "언박싱과 구성 비교", "책상 배치 영상 연출"], "contents": [{"title": "키보드 한 달 사용기", "summary": "타이핑 소리와 키감, 불편했던 점을 정리", "format": "제품 리뷰"}, {"title": "작은 책상 정리 아이디어", "summary": "수납과 케이블 정리로 넓게 쓰는 방법", "format": "언박싱"}, {"title": "재택근무 조명 비교", "summary": "세 가지 조명을 같은 환경에서 비교", "format": "제품 리뷰"}], "collaborations": [{"brand": "키랩 데스크", "summary": "컴팩트 키보드 장기 사용 후기"}, {"brand": "포즈 라이트", "summary": "데스크 조명 비교 영상"}], "rates": [{"label": "제품 리뷰 1편", "price": 1200000}, {"label": "언박싱 1편", "price": 600000}], "stats": {"subscribers": 154000, "avgViews": 52000, "uploadsPerMonth": 6, "joined": "2019"}, "response": "이틀 안에 답장해요"}$d$::jsonb),
  ($n$온기 요가$n$,$p${"followers": 47000, "metrics_source": "synthetic_demo_not_verified", "price_min_krw": 250000, "price_max_krw": 600000, "is_available": true, "vibes": ["건강미", "친근함"], "formats": ["숏폼", "튜토리얼"], "example_badge": "verified"}$p$::jsonb,$d${"headline": "처음 시작하는 사람을 위한 짧은 아침 스트레칭", "intro": ["요가 강사 경력을 바탕으로 10분 안에 끝나는 아침 루틴을 올립니다. 동작마다 무리하지 않는 방법을 먼저 알려드려요.", "운동용품은 초보자도 쓰기 쉬운지를 기준으로 소개합니다."], "strengths": ["초보자 눈높이의 동작 설명", "숏폼 루틴 콘텐츠", "운동용품 사용법 안내"], "contents": [{"title": "10분 아침 스트레칭", "summary": "일어나자마자 따라 하는 기본 루틴", "format": "숏폼"}, {"title": "거북목 풀어주는 동작 3가지", "summary": "책상에서 바로 할 수 있는 스트레칭", "format": "튜토리얼"}, {"title": "요가 매트 고르는 법", "summary": "두께와 재질별 차이를 직접 비교", "format": "튜토리얼"}], "collaborations": [{"brand": "플로우 웰니스", "summary": "밴드 운동 3단계 루틴 숏폼 시리즈"}], "rates": [{"label": "숏폼 1편", "price": 250000}, {"label": "튜토리얼 1편", "price": 600000}], "stats": {"subscribers": 47000, "avgViews": 15000, "uploadsPerMonth": 10, "joined": "2021"}, "response": "하루 안에 답장해요"}$d$::jsonb),
  ($n$옷장 탐험가$n$,$p${"followers": 93000, "metrics_source": "synthetic_demo_not_verified", "price_min_krw": 400000, "price_max_krw": 1000000, "is_available": true, "vibes": ["힙함", "도회적"], "formats": ["브이로그", "화보"], "example_badge": "verified"}$p$::jsonb,$d${"headline": "오래 입는 옷과 빈티지, 옷장 속 이야기", "intro": ["빈티지 숍을 돌며 한 벌을 고르고, 가진 옷과 섞어 입는 방법을 보여줍니다.", "새 옷 협업은 세탁 후 모습과 활용도까지 확인한 뒤 소개해요."], "strengths": ["스타일링과 룩북 촬영", "빈티지·중고 패션 큐레이션", "착장 사진 촬영"], "contents": [{"title": "셔츠 한 벌로 다섯 가지 코디", "summary": "기본 셔츠를 다르게 입는 방법", "format": "브이로그"}, {"title": "빈티지 숍 투어", "summary": "정해진 예산으로 한 벌 완성하기", "format": "브이로그"}, {"title": "세탁 후에도 예쁜 옷 고르기", "summary": "원단별 관리법과 선택 기준", "format": "화보"}], "collaborations": [{"brand": "하루옷장", "summary": "옥스퍼드 셔츠 룩북 영상"}, {"brand": "온빛 아이웨어", "summary": "선글라스 얼굴형별 스타일링"}], "rates": [{"label": "브이로그 1편", "price": 900000}, {"label": "화보 촬영 1회", "price": 500000}], "stats": {"subscribers": 93000, "avgViews": 30000, "uploadsPerMonth": 6, "joined": "2020"}, "response": "이틀 안에 답장해요"}$d$::jsonb),
  ($n$맑은 거울$n$,$p${"followers": 175000, "metrics_source": "synthetic_demo_not_verified", "price_min_krw": 500000, "price_max_krw": 1300000, "is_available": true, "vibes": ["맑음", "청아함"], "formats": ["튜토리얼", "제품 리뷰"], "example_badge": "verified"}$p$::jsonb,$d${"headline": "피부 톤에 맞는 데일리 메이크업을 차근차근", "intro": ["퍼스널컬러 진단 경험을 바탕으로 톤별 데일리 메이크업을 보여드립니다. 제품은 발색과 지속력을 시간대별로 기록해요.", "피부 고민을 단정 짓는 표현은 쓰지 않고, 사용 경험만 솔직하게 전합니다."], "strengths": ["톤별 메이크업 튜토리얼", "발색 비교 촬영", "제품 사용 경험 기록"], "contents": [{"title": "봄웜 vs 가을웜 같은 제품 비교", "summary": "같은 제품을 서로 다른 톤에 발라 비교", "format": "튜토리얼"}, {"title": "출근 전 10분 메이크업", "summary": "바쁜 아침에 쓰는 최소 단계 루틴", "format": "튜토리얼"}, {"title": "립 제품 하루 사용기", "summary": "시간대별 발색 변화 기록", "format": "제품 리뷰"}], "collaborations": [{"brand": "잔향 공방", "summary": "향 시향 키트 소개 영상"}, {"brand": "모브 스킨 스튜디오", "summary": "데일리 스킨케어 루틴 영상"}], "rates": [{"label": "튜토리얼 1편", "price": 1000000}, {"label": "제품 리뷰 1편", "price": 800000}], "stats": {"subscribers": 175000, "avgViews": 58000, "uploadsPerMonth": 7, "joined": "2018"}, "response": "하루 안에 답장해요"}$d$::jsonb),
  ($n$공부하는 고래$n$,$p${"followers": 64000, "metrics_source": "synthetic_demo_not_verified", "price_min_krw": 200000, "price_max_krw": 500000, "is_available": true, "vibes": ["미니멀", "친근함"], "formats": ["라이브 방송"], "example_badge": ""}$p$::jsonb,$d${"headline": "같이 집중하는 공부 방송과 공부법", "intro": ["정해진 시간 동안 함께 공부하는 라이브를 진행합니다. 쉬는 시간에는 공부법과 시간 관리 이야기를 나눠요."], "strengths": ["라이브 방송 운영", "공부 환경 촬영", "학습 도구 소개"], "contents": [{"title": "2시간 같이 공부해요", "summary": "조용히 함께 집중하는 스터디 라이브", "format": "라이브 방송"}, {"title": "시험 기간 시간표 짜기", "summary": "과목별 시간 배분 방법", "format": "라이브 방송"}], "collaborations": [{"brand": "노트플랜", "summary": "학습 노트 사용 후기 라이브"}], "rates": [{"label": "라이브 방송 1회", "price": 400000}], "stats": {"subscribers": 64000, "avgViews": 21000, "uploadsPerMonth": 9, "joined": "2021"}, "response": "이틀 안에 답장해요"}$d$::jsonb),
  ($n$노래하는 골목$n$,$p${"followers": 38000, "metrics_source": "synthetic_demo_not_verified", "price_min_krw": 200000, "price_max_krw": 500000, "is_available": true, "vibes": ["청아함", "자연스러움"], "formats": ["숏폼"], "example_badge": ""}$p$::jsonb,$d${"headline": "동네의 소리와 함께 부르는 커버 노래", "intro": ["골목과 공원에서 어쿠스틱 반주로 커버 곡을 부릅니다. 저작권을 확인한 곡만 올립니다."], "strengths": ["야외 라이브 영상", "어쿠스틱 편곡", "숏폼 커버 콘텐츠"], "contents": [{"title": "퇴근길 골목 어쿠스틱", "summary": "저녁 골목에서 부른 커버 영상", "format": "숏폼"}, {"title": "공원 벤치 라이브", "summary": "한 곡을 한 번에 담은 영상", "format": "숏폼"}], "collaborations": [], "rates": [{"label": "숏폼 1편", "price": 250000}], "stats": {"subscribers": 38000, "avgViews": 12000, "uploadsPerMonth": 6, "joined": "2022"}, "response": "사흘 안에 답장해요"}$d$::jsonb),
  ($n$캠핑하는 수달$n$,$p${"followers": 71000, "metrics_source": "synthetic_demo_not_verified", "price_min_krw": 350000, "price_max_krw": 800000, "is_available": true, "vibes": ["유머러스", "자연스러움"], "formats": ["브이로그", "언박싱"], "example_badge": ""}$p$::jsonb,$d${"headline": "초보 캠퍼의 눈높이로 보는 장비와 캠핑 요리", "intro": ["캠핑을 시작한 지 2년, 장비를 하나씩 사고 써 본 기록을 올립니다. 허가된 캠핑장에서만 촬영하고 쓰레기는 되가져옵니다."], "strengths": ["캠핑 장비 사용 후기", "캠핑 요리 촬영", "설치 과정 영상"], "contents": [{"title": "혼자서 십 분, 텐트 설치", "summary": "초보도 따라 하는 설치 과정", "format": "브이로그"}, {"title": "캠핑 요리 한 그릇", "summary": "제한 시간 안에 만든 한 끼", "format": "브이로그"}], "collaborations": [{"brand": "느린숲 캠핑", "summary": "1인 텐트 설치 영상"}], "rates": [{"label": "브이로그 1편", "price": 700000}, {"label": "언박싱 1편", "price": 350000}], "stats": {"subscribers": 71000, "avgViews": 24000, "uploadsPerMonth": 5, "joined": "2022"}, "response": "이틀 안에 답장해요"}$d$::jsonb)
 ) as v(persona,profile_patch,details) loop
  select c.id into cid from public.creators c where c.profile->>'name'=r.persona and adme_creator.example_creator(c) limit 1;
  continue when cid is null;
  update public.creators set profile=profile||r.profile_patch where id=cid;
  insert into adme_creator.example_profiles(creator_id,details) values(cid,r.details)
   on conflict(creator_id) do update set details=excluded.details;
 end loop;
end $do$;

notify pgrst,'reload schema';
commit;
