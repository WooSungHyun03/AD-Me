-- Company information on advertiser profiles (job-site style) with details for the example advertisers.
begin;

create function adme_creator.valid_company_details(p jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare k text; v jsonb; item jsonb;
begin
 if p is null or jsonb_typeof(p)<>'object' then return false; end if;
 for k,v in select * from jsonb_each(p) loop
  if k in('tagline','location') then
   if jsonb_typeof(v)<>'string' or length(btrim(v#>>'{}')) not between 1 and 80 or not adme_creator.safe_public_text(v#>>'{}') then return false; end if;
  elsif k='founded' then
   if jsonb_typeof(v)<>'number' or (v#>>'{}')::numeric<>trunc((v#>>'{}')::numeric) or (v#>>'{}')::numeric not between 1900 and 2100 then return false; end if;
  elsif k='size' then
   if jsonb_typeof(v)<>'string' or (v#>>'{}') not in('1~10명','11~50명','51~200명','201~1000명','1000명 이상') then return false; end if;
  elsif k='website' then
   if jsonb_typeof(v)<>'string' or (v#>>'{}') !~ '^https://[A-Za-z0-9.-]+(/[A-Za-z0-9._~:/?#@!$&()*+,;=%-]*)?$' or length(v#>>'{}')>200 then return false; end if;
  elsif k in('values','wanted','benefits') then
   if jsonb_typeof(v)<>'array' or jsonb_array_length(v)>5 then return false; end if;
   for item in select * from jsonb_array_elements(v) loop
    if jsonb_typeof(item)<>'string' or length(btrim(item#>>'{}')) not between 2 and 80 or not adme_creator.safe_public_text(item#>>'{}') then return false; end if;
   end loop;
  else return false; end if;
 end loop;
 return true;
end $$;
revoke all on function adme_creator.valid_company_details(jsonb) from public,anon,authenticated,service_role;
grant execute on function adme_creator.valid_company_details(jsonb) to anon,authenticated;

alter table public.brand_profiles add column details jsonb not null default '{}'::jsonb;
alter table public.brand_profiles add constraint brand_profiles_details_valid check(adme_creator.valid_company_details(details));
grant select(details) on public.brand_profiles to anon,authenticated;
grant insert(details),update(details) on public.brand_profiles to authenticated;

update public.brand_profiles b set details=v.details
from (values
  ($n$모브 스킨 스튜디오$n$,$d${"tagline": "민감한 날에도 편안한 데일리 스킨케어", "founded": 2019, "size": "11~50명", "location": "서울 성동구", "values": ["성분을 숨기지 않아요", "피부 고민을 단정하지 않아요", "사용 후기를 그대로 전해요"], "wanted": ["스킨케어 루틴을 보여주는 뷰티 채널", "피부 톤별 사용 경험을 기록하는 채널", "솔직한 장단점 설명이 가능한 채널"], "benefits": ["제품 무상 제공", "촬영 가이드와 성분 자료 제공", "후기 영상의 자유로운 편집"]}$d$::jsonb),
  ($n$위브 린넨$n$,$d${"tagline": "자연 소재로 만드는 사계절 린넨 의류", "founded": 2017, "size": "11~50명", "location": "경기 성남시", "values": ["세탁 후 모습까지 보여줘요", "소재 정보를 투명하게 공개해요", "오래 입는 옷을 만들어요"], "wanted": ["기본 아이템 스타일링 채널", "빈티지와 믹스매치를 다루는 패션 채널"], "benefits": ["의류 무상 제공", "사이즈 상담", "룩북 촬영용 스튜디오 지원"]}$d$::jsonb),
  ($n$오트모닝$n$,$d${"tagline": "바쁜 아침을 위한 귀리 간편식", "founded": 2020, "size": "11~50명", "location": "서울 마포구", "values": ["원재료와 알레르기 정보를 숨기지 않아요", "간편하지만 성의 있게 만들어요"], "wanted": ["아침 루틴과 직장인 브이로그 채널", "간편 레시피를 만드는 요리 채널"], "benefits": ["제품 무상 제공", "레시피 자료 제공", "후속 협업 우선 제안"]}$d$::jsonb),
  ($n$키랩 데스크$n$,$d${"tagline": "작업 시간을 편하게 만드는 데스크 기어", "founded": 2018, "size": "51~200명", "location": "경기 판교", "values": ["오래 써도 편한 설계", "솔직한 장기 후기를 환영해요"], "wanted": ["키보드와 책상 환경을 리뷰하는 테크 채널", "재택근무 셋업 채널"], "benefits": ["제품 무상 제공 후 반납 없음", "제품 개선 의견 반영", "장기 사용 후기 협업"]}$d$::jsonb),
  ($n$플로우 웰니스$n$,$d${"tagline": "무리하지 않는 홈트레이닝 용품", "founded": 2019, "size": "11~50명", "location": "서울 송파구", "values": ["초보자 눈높이의 사용법", "부상 예방을 먼저 안내해요"], "wanted": ["초보자용 운동 루틴 채널", "스트레칭과 요가 콘텐츠 채널"], "benefits": ["용품 무상 제공", "운동 가이드 자료 제공", "시리즈 협업 가능"]}$d$::jsonb),
  ($n$캐리데이$n$,$d${"tagline": "가볍게 떠나는 여행 짐 정리 용품", "founded": 2016, "size": "11~50명", "location": "부산 해운대구", "values": ["짐을 줄여주는 설계", "수납의 즐거움을 전해요"], "wanted": ["여행 브이로그 채널", "짐 싸기와 정리 콘텐츠 채널"], "benefits": ["제품 무상 제공", "여행 코스 협찬 상담", "브이로그 삽입 협업"]}$d$::jsonb),
  ($n$포즈 라이트$n$,$d${"tagline": "눈이 편한 라이트와 작은 가구", "founded": 2018, "size": "11~50명", "location": "서울 영등포구", "values": ["은은한 빛을 중요하게 생각해요", "작은 공간을 위한 디자인"], "wanted": ["인테리어와 방 꾸미기 채널", "공부·작업 공간 소개 채널"], "benefits": ["제품 무상 제공", "공간 배치 상담", "촬영용 소품 지원"]}$d$::jsonb),
  ($n$노트플랜$n$,$d${"tagline": "기록하는 습관을 돕는 학습 노트", "founded": 2017, "size": "11~50명", "location": "대전 유성구", "values": ["쓰기 편한 종이를 고집해요", "계획과 회고를 함께 담아요"], "wanted": ["공부법과 다이어리 꾸미기 채널", "학습 도구 리뷰 채널"], "benefits": ["제품 무상 제공", "학습 템플릿 공유", "독자 이벤트 공동 진행"]}$d$::jsonb),
  ($n$아침결 커피$n$,$d${"tagline": "집에서도 카페처럼, 약배전 원두 브랜드", "founded": 2018, "size": "11~50명", "location": "서울 성수동", "values": ["산지의 향을 살려요", "추출 방법을 함께 나눠요"], "wanted": ["커피와 홈카페 콘텐츠 채널", "직장 브이로그 채널"], "benefits": ["원두 무상 제공", "추출 도구 대여", "정기 협업 우선 제안"]}$d$::jsonb),
  ($n$멍냥 산책소$n$,$d${"tagline": "보호자와 반려동물 모두 편한 산책 용품", "founded": 2019, "size": "11~50명", "location": "경기 고양시", "values": ["반려동물의 안전이 먼저", "밤길에도 잘 보이게"], "wanted": ["반려동물 일상 채널", "산책 코스 브이로그 채널"], "benefits": ["제품 무상 제공", "사이즈 상담", "착용 촬영 가이드"]}$d$::jsonb),
  ($n$느린숲 캠핑$n$,$d${"tagline": "혼자서도 설치하는 가벼운 캠핑 장비", "founded": 2016, "size": "51~200명", "location": "강원 춘천시", "values": ["자연에 흔적을 남기지 않아요", "처음 하는 사람을 위한 설계"], "wanted": ["캠핑과 백패킹 채널", "캠핑 요리 채널"], "benefits": ["장비 무상 제공", "캠핑장 이용 협찬 상담", "후기 영상 협업"]}$d$::jsonb),
  ($n$오늘의 팬$n$,$d${"tagline": "가볍고 닦기 쉬운 주방 도구", "founded": 2015, "size": "51~200명", "location": "서울 구로구", "values": ["매일 쓰는 도구를 가볍게", "설거지를 줄이는 설계"], "wanted": ["자취 요리와 레시피 채널", "주방 정리 콘텐츠 채널"], "benefits": ["제품 무상 제공", "레시피 협업", "시리즈 촬영 지원"]}$d$::jsonb),
  ($n$잔향 공방$n$,$d${"tagline": "가까이 있을 때 은은한 향을 조향해요", "founded": 2020, "size": "1~10명", "location": "서울 연남동", "values": ["강하지 않은 향을 좋아해요", "시향부터 천천히 권해요"], "wanted": ["감성 일상과 뷰티 채널", "향과 취향을 이야기하는 채널"], "benefits": ["시향 키트 무상 제공", "조향 과정 공개 협업", "향 취향 상담"]}$d$::jsonb),
  ($n$온빛 아이웨어$n$,$d${"tagline": "가벼운 착용감의 데일리 선글라스", "founded": 2018, "size": "11~50명", "location": "서울 강남구", "values": ["치수를 자세히 공개해요", "얼굴형에 맞는 선택을 도와요"], "wanted": ["패션 스타일링 채널", "여행과 일상 브이로그 채널"], "benefits": ["제품 무상 제공", "착용 가이드", "룩북 촬영 협업"]}$d$::jsonb),
  ($n$발걸음 러닝랩$n$,$d${"tagline": "처음 달리는 사람의 발에 맞춘 러닝용품", "founded": 2017, "size": "11~50명", "location": "서울 마포구", "values": ["기록보다 꾸준함을 응원해요", "발 모양을 연구해요"], "wanted": ["러닝과 운동 일상 채널", "초보 러너 챌린지 채널"], "benefits": ["러닝화 무상 제공", "러닝 모임 연계", "한 달 챌린지 협업"]}$d$::jsonb),
  ($n$플레이모먼트$n$,$d${"tagline": "오래 쥐어도 편한 게임 주변기기", "founded": 2016, "size": "51~200명", "location": "경기 판교", "values": ["장르를 가리지 않는 설계", "솔직한 리뷰를 환영해요"], "wanted": ["게임 플레이와 리뷰 채널", "라이브 방송 스트리머"], "benefits": ["제품 무상 제공", "제품 개선 의견 반영", "라이브 협업"]}$d$::jsonb),
  ($n$새벽오븐 베이커리$n$,$d${"tagline": "밤새 발효한 반죽을 새벽에 굽는 동네 빵집", "founded": 2014, "size": "11~50명", "location": "서울 서촌", "values": ["원재료와 알레르기를 숨기지 않아요", "집에서도 갓 구운 식감"], "wanted": ["먹방과 ASMR 채널", "홈카페 콘텐츠 채널"], "benefits": ["제품 무상 제공", "레시피 자료 제공", "시즌 메뉴 협업"]}$d$::jsonb),
  ($n$둘레바퀴$n$,$d${"tagline": "출퇴근과 동네 나들이를 위한 생활 자전거", "founded": 2015, "size": "11~50명", "location": "경기 수원시", "values": ["안전 장비를 함께 권해요", "장바구니를 싣는 프레임"], "wanted": ["도시 일상과 출퇴근 브이로그 채널", "자전거 여행 채널"], "benefits": ["자전거 대여 협찬", "안전 장비 제공", "주행 코스 상담"]}$d$::jsonb),
  ($n$하루옷장$n$,$d${"tagline": "옷장을 비워도 입을 옷이 남는 기본 아이템", "founded": 2019, "size": "11~50명", "location": "서울 동대문구", "values": ["세탁 후에도 형태가 유지돼요", "여러 방식의 코디를 제안해요"], "wanted": ["룩북과 스타일링 채널", "패션 일상 채널"], "benefits": ["의류 무상 제공", "사이즈 상담", "룩북 시리즈 협업"]}$d$::jsonb),
  ($n$과수원 한그릇$n$,$d${"tagline": "제철 과일을 가장 맛있는 때에 보내는 산지 직송", "founded": 2016, "size": "11~50명", "location": "경북 영주시", "values": ["못난이 과일도 숨기지 않아요", "남은 과일 활용법까지 나눠요"], "wanted": ["요리와 아침 식사 채널", "건강한 식탁 콘텐츠 채널"], "benefits": ["과일 박스 무상 제공", "레시피 협업", "시즌별 후속 제안"]}$d$::jsonb)
) as v(brand_name,details)
where b.brand_name=v.brand_name and b.details='{}'::jsonb
 and exists(select 1 from auth.users u where u.id=b.owner_id and u.raw_app_meta_data->>'adme_public_example'='true');

notify pgrst,'reload schema';
commit;
