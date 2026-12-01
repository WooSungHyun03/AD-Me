-- Fill the presentation directory using the existing marked demonstration accounts only.
-- Twenty advertisers with matching account names, ten creator collaboration calls and
-- ten example creator profiles (some shown as 인증 or 인증+HOT). Idempotent.
begin;
alter table adme_ops.campaign_showcases drop constraint campaign_showcases_image_key_check;
alter table adme_ops.campaign_showcases add constraint campaign_showcases_image_key_check
 check(image_key in('beauty','fashion','food','tech','fitness','travel','home','education','coffee','pet','camping','kitchen','perfume','eyewear','running','gaming','bakery','bicycle','apparel','fruit'));

create function adme_ops.publish_demo_directory() returns jsonb
language plpgsql security definer set search_path='' as $fn$
declare adv jsonb:='[{"key": "coffee", "name": "아침결 커피", "industry": "푸드", "intro": "작은 로스터리에서 시작한 원두 브랜드입니다. 산지의 향을 살린 약배전 원두를 주 단위로 볶아 보내고, 집에서도 카페처럼 내릴 수 있는 방법을 함께 나눕니다. 바쁜 아침에 오 분만 내어 향을 즐기는 습관을 만드는 것이 우리의 목표입니다", "brief": {"title": "내 책상 위 홈카페, 아침 오 분 드립 루틴", "product": "아침결 싱글오리진 드립백 12입", "category": "푸드", "format": "숏폼", "budget_krw": 700000, "goal": "드립백을 내리는 과정과 향의 차이를 자연스럽게 보여주어 홈카페 입문자에게 쉬운 시작을 제안합니다", "target_audience": "집이나 사무실에서 커피를 즐기는 성인"}, "story": {"introduction": "작은 로스터리에서 시작한 원두 브랜드입니다. 산지의 향을 살린 약배전 원두를 주 단위로 볶아 보내고, 집에서도 카페처럼 내릴 수 있는 방법을 함께 나눕니다. 바쁜 아침에 오 분만 내어 향을 즐기는 습관을 만드는 것이 우리의 목표입니다", "requirements": ["커피, 일상, 직장 브이로그를 직접 제작하는 본인 채널", "추출 과정을 가까이에서 촬영할 수 있는 크리에이터", "카페인 효능이나 건강 효과를 단정하지 않기"], "guide": ["물 온도와 따르는 순서를 화면 자막으로 안내", "향과 맛은 개인의 느낌으로 표현", "영상 초반과 설명란에 광고 사실 표시"], "deliverables": ["숏폼 2편 · 각 30~60초", "드립 과정 사진 4장", "게시 전 초안 확인 1회"], "timeline": ["지원 접수 12월 13일까지", "12월 15일 선정 결과 안내", "선정 후 2주 동안 콘텐츠 제작과 초안 확인", "초안 확인 후 1주 안에 게시"], "application": "지원서를 제출하면 워크스페이스의 지원 내역에서 확인할 수 있습니다. 모집 마감 전까지 취소하거나 다시 제출할 수 있습니다"}, "deadline": "2026-12-13 23:59:59+09"}, {"key": "pet", "name": "멍냥 산책소", "industry": "라이프스타일", "intro": "반려동물과 걷는 시간이 가장 즐거워야 한다고 믿는 용품 브랜드입니다. 손에 부담이 적은 리드줄과 밤길에도 잘 보이는 하네스를 만들며, 보호자와 반려동물 모두 편안한 산책 문화를 이야기합니다", "brief": {"title": "우리 동네 산책 코스와 반사 하네스 사용기", "product": "멍냥 반사 하네스와 3m 리드줄 세트", "category": "라이프스타일", "format": "브이로그", "budget_krw": 900000, "goal": "실제 산책 장면에서 착용감과 밤길 가시성을 보여주어 안전한 산책 용품을 소개합니다", "target_audience": "반려견과 함께 생활하는 성인 보호자"}, "story": {"introduction": "반려동물과 걷는 시간이 가장 즐거워야 한다고 믿는 용품 브랜드입니다. 손에 부담이 적은 리드줄과 밤길에도 잘 보이는 하네스를 만들며, 보호자와 반려동물 모두 편안한 산책 문화를 이야기합니다", "requirements": ["반려동물 일상을 직접 촬영하는 본인 채널", "착용 장면을 낮과 저녁에 모두 담을 수 있는 크리에이터", "반려동물이 불편해하면 촬영을 멈추기"], "guide": ["사이즈 재는 방법을 먼저 소개", "낮과 저녁의 반사 모습을 비교 없이 있는 그대로 촬영", "훈련 효과를 보장하는 표현 금지"], "deliverables": ["YouTube 산책 브이로그 1편 · 5~8분", "착용 사진 3장", "설명란 사이즈 안내"], "timeline": ["지원 접수 12월 14일까지", "12월 16일 선정 결과 안내", "선정 후 2주 동안 콘텐츠 제작과 초안 확인", "초안 확인 후 1주 안에 게시"], "application": "지원서를 제출하면 워크스페이스의 지원 내역에서 확인할 수 있습니다. 모집 마감 전까지 취소하거나 다시 제출할 수 있습니다"}, "deadline": "2026-12-14 23:59:59+09"}, {"key": "camping", "name": "느린숲 캠핑", "industry": "여행", "intro": "짐은 가볍게, 머무는 시간은 길게를 말하는 캠핑 장비 브랜드입니다. 처음 캠핑을 시작하는 사람도 혼자 설치할 수 있는 텐트와 접이식 가구를 만들고, 자연에 흔적을 남기지 않는 방법을 함께 안내합니다", "brief": {"title": "혼자서도 십 분, 입문자의 첫 백패킹", "product": "느린숲 1인 백패킹 텐트", "category": "여행", "format": "언박싱 + 설치 가이드", "budget_krw": 1500000, "goal": "설치 과정을 처음부터 끝까지 보여주어 캠핑 입문자가 겪는 어려움을 덜어줍니다", "target_audience": "캠핑을 시작하려는 성인"}, "story": {"introduction": "짐은 가볍게, 머무는 시간은 길게를 말하는 캠핑 장비 브랜드입니다. 처음 캠핑을 시작하는 사람도 혼자 설치할 수 있는 텐트와 접이식 가구를 만들고, 자연에 흔적을 남기지 않는 방법을 함께 안내합니다", "requirements": ["캠핑이나 아웃도어 콘텐츠를 직접 제작하는 본인 채널", "허가된 장소에서 촬영할 수 있는 크리에이터", "화기 사용 규정을 지키기"], "guide": ["구성품 확인부터 철수까지 순서대로 촬영", "설치 시간은 편집 없이 실제 시간을 안내", "쓰레기를 되가져가는 장면 포함"], "deliverables": ["YouTube 설치 영상 1편 · 8~12분", "캠핑 사이트 사진 5장", "장비 목록 설명란"], "timeline": ["지원 접수 12월 15일까지", "12월 17일 선정 결과 안내", "선정 후 2주 동안 콘텐츠 제작과 초안 확인", "초안 확인 후 1주 안에 게시"], "application": "지원서를 제출하면 워크스페이스의 지원 내역에서 확인할 수 있습니다. 모집 마감 전까지 취소하거나 다시 제출할 수 있습니다"}, "deadline": "2026-12-15 23:59:59+09"}, {"key": "kitchen", "name": "오늘의 팬", "industry": "리빙", "intro": "매일 쓰는 조리도구일수록 가볍고 닦기 쉬워야 한다고 생각하는 주방 브랜드입니다. 인덕션과 가스레인지에서 모두 쓰는 팬과 도구를 만들고, 혼자 사는 사람의 간단한 한 끼 레시피를 모으고 있습니다", "brief": {"title": "자취방 원팬 요리, 설거지는 하나만", "product": "오늘의 팬 24cm 코팅 프라이팬", "category": "리빙", "format": "레시피 영상", "budget_krw": 800000, "goal": "한 개의 팬으로 만드는 요리를 통해 조리부터 세척까지의 편리함을 보여줍니다", "target_audience": "혼자 살거나 요리를 시작한 성인"}, "story": {"introduction": "매일 쓰는 조리도구일수록 가볍고 닦기 쉬워야 한다고 생각하는 주방 브랜드입니다. 인덕션과 가스레인지에서 모두 쓰는 팬과 도구를 만들고, 혼자 사는 사람의 간단한 한 끼 레시피를 모으고 있습니다", "requirements": ["요리 콘텐츠를 직접 제작하는 본인 채널", "조리와 세척 장면을 모두 담을 수 있는 크리에이터", "코팅 수명이나 건강 효과를 과장하지 않기"], "guide": ["재료와 분량을 자막으로 표시", "중약불 사용 등 관리 방법 안내", "실제 눌어붙음 여부를 숨기지 않기"], "deliverables": ["레시피 영상 1편 · 4~6분", "숏폼 1편 · 45초", "설명란 레시피"], "timeline": ["지원 접수 12월 16일까지", "12월 18일 선정 결과 안내", "선정 후 2주 동안 콘텐츠 제작과 초안 확인", "초안 확인 후 1주 안에 게시"], "application": "지원서를 제출하면 워크스페이스의 지원 내역에서 확인할 수 있습니다. 모집 마감 전까지 취소하거나 다시 제출할 수 있습니다"}, "deadline": "2026-12-16 23:59:59+09"}, {"key": "perfume", "name": "잔향 공방", "industry": "뷰티", "intro": "계절의 냄새를 작은 병에 담는 향 브랜드입니다. 강하게 퍼지기보다 가까이 있을 때 은은하게 남는 향을 조향하고, 자신에게 어울리는 향을 천천히 고를 수 있도록 시향 키트를 먼저 권합니다", "brief": {"title": "나의 계절을 닮은 향 찾기", "product": "잔향 시향 키트 5종", "category": "뷰티", "format": "브랜디드 영상", "budget_krw": 1100000, "goal": "다섯 가지 향을 장소와 기분에 비유해 소개하며 향 고르는 즐거움을 전달합니다", "target_audience": "향과 취향 콘텐츠에 관심 있는 성인"}, "story": {"introduction": "계절의 냄새를 작은 병에 담는 향 브랜드입니다. 강하게 퍼지기보다 가까이 있을 때 은은하게 남는 향을 조향하고, 자신에게 어울리는 향을 천천히 고를 수 있도록 시향 키트를 먼저 권합니다", "requirements": ["뷰티, 패션, 감성 일상 채널을 직접 운영하는 크리에이터", "향의 느낌을 말로 풀어 설명할 수 있는 분", "지속 시간이나 호감 상승 효과를 보장하지 않기"], "guide": ["착향 부위와 시간을 안내", "향은 개인차가 있음을 함께 설명", "피부 이상 시 사용 중단 안내"], "deliverables": ["YouTube 영상 1편 · 4~7분", "무드 사진 3장", "광고 고지 설명란"], "timeline": ["지원 접수 12월 17일까지", "12월 19일 선정 결과 안내", "선정 후 2주 동안 콘텐츠 제작과 초안 확인", "초안 확인 후 1주 안에 게시"], "application": "지원서를 제출하면 워크스페이스의 지원 내역에서 확인할 수 있습니다. 모집 마감 전까지 취소하거나 다시 제출할 수 있습니다"}, "deadline": "2026-12-17 23:59:59+09"}, {"key": "eyewear", "name": "온빛 아이웨어", "industry": "패션", "intro": "얼굴에 얹는 시간이 긴 만큼 가벼움을 먼저 생각하는 아이웨어 브랜드입니다. 아시아인의 얼굴 비율을 고려한 선글라스를 만들고, 온라인에서도 크기를 가늠할 수 있도록 상세한 치수를 공개합니다", "brief": {"title": "얼굴형별로 써 보는 데일리 선글라스", "product": "온빛 라이트 선글라스 3컬러", "category": "패션", "format": "스타일링 영상", "budget_krw": 1300000, "goal": "세 가지 색상을 다양한 착장과 함께 보여주고 착용감과 크기 선택 기준을 안내합니다", "target_audience": "선글라스를 일상에서 착용하는 성인"}, "story": {"introduction": "얼굴에 얹는 시간이 긴 만큼 가벼움을 먼저 생각하는 아이웨어 브랜드입니다. 아시아인의 얼굴 비율을 고려한 선글라스를 만들고, 온라인에서도 크기를 가늠할 수 있도록 상세한 치수를 공개합니다", "requirements": ["패션 스타일링 콘텐츠를 직접 제작하는 본인 채널", "야외 촬영이 가능한 크리에이터", "자외선 차단 수치는 제공 자료만 인용"], "guide": ["정면과 측면 착용 모습을 함께 촬영", "치수와 무게를 자막으로 표시", "타 브랜드와 비교 평가 금지"], "deliverables": ["착장 영상 1편 · 5~8분", "착용 사진 6장", "치수 안내 설명란"], "timeline": ["지원 접수 12월 18일까지", "12월 20일 선정 결과 안내", "선정 후 2주 동안 콘텐츠 제작과 초안 확인", "초안 확인 후 1주 안에 게시"], "application": "지원서를 제출하면 워크스페이스의 지원 내역에서 확인할 수 있습니다. 모집 마감 전까지 취소하거나 다시 제출할 수 있습니다"}, "deadline": "2026-12-18 23:59:59+09"}, {"key": "running", "name": "발걸음 러닝랩", "industry": "운동", "intro": "기록보다 꾸준함을 응원하는 러닝 용품 브랜드입니다. 처음 달리는 사람의 발 모양과 걸음을 연구해 편안한 러닝화와 양말을 만들고, 지역 러너들이 함께 달리는 작은 모임을 열고 있습니다", "brief": {"title": "퇴근 후 3km, 초보 러너의 첫 한 달", "product": "발걸음 데일리 러닝화", "category": "운동", "format": "챌린지 브이로그", "budget_krw": 1200000, "goal": "한 달 동안의 달리기 기록을 통해 초보자의 현실적인 변화를 담습니다", "target_audience": "운동을 시작하려는 20~40대"}, "story": {"introduction": "기록보다 꾸준함을 응원하는 러닝 용품 브랜드입니다. 처음 달리는 사람의 발 모양과 걸음을 연구해 편안한 러닝화와 양말을 만들고, 지역 러너들이 함께 달리는 작은 모임을 열고 있습니다", "requirements": ["러닝이나 운동 일상을 직접 기록하는 본인 채널", "야외 촬영과 주 2회 이상 달리기가 가능한 분", "부상 예방이나 체중 감량 효과를 단정하지 않기"], "guide": ["착화 첫날의 느낌부터 솔직하게 기록", "준비 운동 장면 포함", "통증이 있으면 중단 안내"], "deliverables": ["YouTube 챌린지 영상 1편", "주간 기록 숏폼 3편", "착화 사진 3장"], "timeline": ["지원 접수 12월 19일까지", "12월 21일 선정 결과 안내", "선정 후 2주 동안 콘텐츠 제작과 초안 확인", "초안 확인 후 1주 안에 게시"], "application": "지원서를 제출하면 워크스페이스의 지원 내역에서 확인할 수 있습니다. 모집 마감 전까지 취소하거나 다시 제출할 수 있습니다"}, "deadline": "2026-12-19 23:59:59+09"}, {"key": "gaming", "name": "플레이모먼트", "industry": "게임", "intro": "오래 쥐어도 손이 편한 게임 주변기기를 만드는 브랜드입니다. 버튼 감도와 그립을 이용자의 의견으로 다듬고, 콘솔과 PC를 오가는 게이머를 위한 연결 방식을 고민합니다", "brief": {"title": "한 판 더, 손이 편한 패드 일주일 사용기", "product": "플레이모먼트 무선 컨트롤러", "category": "게임", "format": "제품 리뷰", "budget_krw": 1600000, "goal": "여러 장르를 플레이하며 그립감, 버튼 입력, 연결 과정을 소개합니다", "target_audience": "게임을 즐기는 성인"}, "story": {"introduction": "오래 쥐어도 손이 편한 게임 주변기기를 만드는 브랜드입니다. 버튼 감도와 그립을 이용자의 의견으로 다듬고, 콘솔과 PC를 오가는 게이머를 위한 연결 방식을 고민합니다", "requirements": ["게임 플레이 콘텐츠를 직접 제작하는 본인 채널", "화면과 손 조작을 함께 녹화할 수 있는 크리에이터", "측정하지 않은 입력 지연 수치 언급 금지"], "guide": ["장르 2종 이상에서 사용", "충전과 페어링 과정 포함", "아쉬운 점도 함께 설명"], "deliverables": ["리뷰 영상 1편 · 8~12분", "플레이 숏폼 2편", "설명란 지원 기기 안내"], "timeline": ["지원 접수 12월 20일까지", "12월 22일 선정 결과 안내", "선정 후 2주 동안 콘텐츠 제작과 초안 확인", "초안 확인 후 1주 안에 게시"], "application": "지원서를 제출하면 워크스페이스의 지원 내역에서 확인할 수 있습니다. 모집 마감 전까지 취소하거나 다시 제출할 수 있습니다"}, "deadline": "2026-12-20 23:59:59+09"}, {"key": "bakery", "name": "새벽오븐 베이커리", "industry": "푸드", "intro": "밤사이 발효한 반죽을 새벽에 굽는 동네 빵집에서 출발한 브랜드입니다. 냉동 상태로 보내도 집에서 갓 구운 식감을 낼 수 있는 빵을 만들고, 원재료와 알레르기 정보를 숨김없이 적습니다", "brief": {"title": "에어프라이어 팔 분, 우리 집 갓 구운 빵", "product": "새벽오븐 냉동 소금빵 8입", "category": "푸드", "format": "먹방 · ASMR", "budget_krw": 600000, "goal": "굽는 과정의 소리와 단면을 담아 집에서 즐기는 빵의 매력을 전달합니다", "target_audience": "간식과 홈카페를 즐기는 성인"}, "story": {"introduction": "밤사이 발효한 반죽을 새벽에 굽는 동네 빵집에서 출발한 브랜드입니다. 냉동 상태로 보내도 집에서 갓 구운 식감을 낼 수 있는 빵을 만들고, 원재료와 알레르기 정보를 숨김없이 적습니다", "requirements": ["음식, ASMR 콘텐츠를 직접 제작하는 본인 채널", "조리 과정 근접 촬영이 가능한 크리에이터", "알레르기 원료를 반드시 안내"], "guide": ["해동과 조리 시간을 실제 기준으로 설명", "과도한 음향 보정 지양", "보관 방법 안내"], "deliverables": ["ASMR 영상 1편 · 3~6분", "단면 사진 3장", "설명란 알레르기 표시"], "timeline": ["지원 접수 12월 21일까지", "12월 23일 선정 결과 안내", "선정 후 2주 동안 콘텐츠 제작과 초안 확인", "초안 확인 후 1주 안에 게시"], "application": "지원서를 제출하면 워크스페이스의 지원 내역에서 확인할 수 있습니다. 모집 마감 전까지 취소하거나 다시 제출할 수 있습니다"}, "deadline": "2026-12-21 23:59:59+09"}, {"key": "bicycle", "name": "둘레바퀴", "industry": "라이프스타일", "intro": "출퇴근과 동네 나들이에 어울리는 생활 자전거를 만드는 브랜드입니다. 장바구니를 싣고도 안정적인 프레임을 설계하며, 안전모와 야간 조명 착용을 함께 권합니다", "brief": {"title": "자전거로 바꾼 일주일 출근길", "product": "둘레바퀴 시티 자전거", "category": "라이프스타일", "format": "브이로그", "budget_krw": 2000000, "goal": "실제 출퇴근 경로에서 승차감과 수납, 주의할 점을 보여줍니다", "target_audience": "자전거 출퇴근에 관심 있는 성인"}, "story": {"introduction": "출퇴근과 동네 나들이에 어울리는 생활 자전거를 만드는 브랜드입니다. 장바구니를 싣고도 안정적인 프레임을 설계하며, 안전모와 야간 조명 착용을 함께 권합니다", "requirements": ["도시 일상이나 출퇴근 브이로그를 직접 제작하는 본인 채널", "안전 장비를 착용하고 촬영할 수 있는 크리에이터", "주행 중 휴대전화 조작 금지"], "guide": ["교통 법규를 지키는 장면만 사용", "오르막과 비 오는 날의 한계도 안내", "주차와 보관 방법 소개"], "deliverables": ["YouTube 브이로그 1편 · 8~10분", "주행 사진 4장", "안전 안내 설명란"], "timeline": ["지원 접수 12월 21일까지", "12월 23일 선정 결과 안내", "선정 후 2주 동안 콘텐츠 제작과 초안 확인", "초안 확인 후 1주 안에 게시"], "application": "지원서를 제출하면 워크스페이스의 지원 내역에서 확인할 수 있습니다. 모집 마감 전까지 취소하거나 다시 제출할 수 있습니다"}, "deadline": "2026-12-21 23:59:59+09"}, {"key": "apparel", "name": "하루옷장", "industry": "패션", "intro": "옷장을 비워도 입을 옷이 남는 기본 아이템을 만드는 의류 브랜드입니다. 같은 셔츠를 여러 방식으로 입는 법을 제안하고, 세탁 후에도 형태가 유지되는 원단을 고릅니다", "brief": {"title": "셔츠 한 벌로 다섯 가지 코디", "product": "하루옷장 옥스퍼드 셔츠", "category": "패션", "format": "룩북 · 스타일링", "budget_krw": 950000, "goal": "한 벌의 활용을 통해 간결한 옷 입기를 제안합니다", "target_audience": "기본 아이템을 찾는 20~30대"}, "story": {"introduction": "옷장을 비워도 입을 옷이 남는 기본 아이템을 만드는 의류 브랜드입니다. 같은 셔츠를 여러 방식으로 입는 법을 제안하고, 세탁 후에도 형태가 유지되는 원단을 고릅니다", "requirements": ["패션 룩북을 직접 촬영하는 본인 채널", "다섯 가지 착장을 구성할 수 있는 크리에이터", "체형 보정 효과를 단정하지 않기"], "guide": ["착용 사이즈와 신체 정보를 선택적으로 안내", "세탁 후 모습 포함", "자연광 촬영 권장"], "deliverables": ["룩북 영상 1편 · 4~6분", "착장 사진 5장", "사이즈 안내 설명란"], "timeline": ["지원 접수 12월 22일까지", "12월 24일 선정 결과 안내", "선정 후 2주 동안 콘텐츠 제작과 초안 확인", "초안 확인 후 1주 안에 게시"], "application": "지원서를 제출하면 워크스페이스의 지원 내역에서 확인할 수 있습니다. 모집 마감 전까지 취소하거나 다시 제출할 수 있습니다"}, "deadline": "2026-12-22 23:59:59+09"}, {"key": "fruit", "name": "과수원 한그릇", "industry": "푸드", "intro": "제철 과일을 가장 맛있는 때에 보내는 산지 직송 브랜드입니다. 모양이 조금 달라도 맛이 좋은 과일을 함께 담고, 남은 과일을 활용하는 방법도 나눕니다", "brief": {"title": "제철 과일 박스로 일주일 아침 만들기", "product": "과수원 한그릇 제철 과일 박스", "category": "푸드", "format": "레시피 · 언박싱", "budget_krw": 750000, "goal": "박스 구성과 보관, 간단한 아침 메뉴를 보여주며 제철의 즐거움을 전달합니다", "target_audience": "건강한 식탁에 관심 있는 성인"}, "story": {"introduction": "제철 과일을 가장 맛있는 때에 보내는 산지 직송 브랜드입니다. 모양이 조금 달라도 맛이 좋은 과일을 함께 담고, 남은 과일을 활용하는 방법도 나눕니다", "requirements": ["요리나 일상 콘텐츠를 직접 제작하는 본인 채널", "일주일 사용 과정을 기록할 수 있는 크리에이터", "질병 예방이나 다이어트 효과 표현 금지"], "guide": ["받은 상태를 있는 그대로 촬영", "과일별 보관 방법 안내", "못난이 과일도 숨기지 않기"], "deliverables": ["언박싱 영상 1편", "레시피 숏폼 3편", "구성 사진 3장"], "timeline": ["지원 접수 12월 22일까지", "12월 24일 선정 결과 안내", "선정 후 2주 동안 콘텐츠 제작과 초안 확인", "초안 확인 후 1주 안에 게시"], "application": "지원서를 제출하면 워크스페이스의 지원 내역에서 확인할 수 있습니다. 모집 마감 전까지 취소하거나 다시 제출할 수 있습니다"}, "deadline": "2026-12-22 23:59:59+09"}]'::jsonb;
 posts jsonb:='[{"persona": "소담한 부엌", "title": "자취요리 채널과 같은 재료로 두 가지 요리 하실 분", "description": "같은 장보기 목록을 들고 각자 다른 요리를 만드는 영상을 함께 찍고 싶어요. 서로의 채널에 한 편씩 올리고 마지막에 맛을 바꿔 평가해요", "categories": ["푸드", "라이프스타일"], "format": "레시피 영상", "until": "2026-12-15"}, {"persona": "걷는 민트", "title": "주말 당일치기 여행 브이로그 함께 촬영해요", "description": "서울 근교 한 곳을 정해 각자의 시선으로 하루를 기록합니다. 한 명은 먹거리, 한 명은 풍경을 맡는 방식도 좋아요", "categories": ["여행", "라이프스타일"], "format": "브이로그", "until": "2026-12-16"}, {"persona": "픽셀 토끼", "title": "협동 게임 스트리밍 파트너를 찾습니다", "description": "두 명이 하는 협동 게임을 처음 보는 상태로 함께 클리어해 보는 시리즈입니다. 말이 많지 않아도 괜찮고 편하게 웃으며 하실 분이면 좋아요", "categories": ["게임", "엔터테인먼트"], "format": "라이브 방송", "until": "2026-12-17"}, {"persona": "책상 연구원", "title": "데스크 셋업 바꿔 보기 콜라보", "description": "서로의 책상을 예산을 정해 바꿔 주는 기획이에요. 구매 목록과 배치 과정을 각 채널에서 다른 관점으로 보여줍니다", "categories": ["테크", "라이프스타일"], "format": "제품 리뷰", "until": "2026-12-18"}, {"persona": "온기 요가", "title": "아침 스트레칭 챌린지 같이 하실 크리에이터", "description": "일주일 동안 같은 시간에 각자 루틴을 올리고 마지막 날 합동 영상을 만들어요. 초보자 눈높이에 맞춘 설명이 가능하면 좋겠습니다", "categories": ["피트니스", "라이프스타일"], "format": "숏폼", "until": "2026-12-19"}, {"persona": "옷장 탐험가", "title": "빈티지 숍 투어 함께 가실 분", "description": "정해진 금액으로 각자 한 벌을 완성해 보는 영상입니다. 촬영 가능한 매장을 미리 확인하고 진행해요", "categories": ["패션", "여행"], "format": "브이로그", "until": "2026-12-19"}, {"persona": "맑은 거울", "title": "퍼스널컬러가 다른 두 사람의 메이크업 비교", "description": "같은 제품을 서로 다른 톤에 맞게 바르는 방법을 보여주는 콘텐츠예요. 결과를 우열 없이 각자의 느낌으로 소개합니다", "categories": ["뷰티", "패션"], "format": "튜토리얼", "until": "2026-12-20"}, {"persona": "공부하는 고래", "title": "스터디 위드 미 합동 라이브", "description": "각자의 공부 공간을 나눠 보여주며 정해진 시간 동안 함께 집중하는 방송이에요. 쉬는 시간에 공부법을 이야기해요", "categories": ["교육", "라이프스타일"], "format": "라이브 방송", "until": "2026-12-20"}, {"persona": "노래하는 골목", "title": "거리 공연 커버 영상 협업", "description": "보컬이나 연주 채널과 한 곡을 함께 편곡해 촬영하고 싶어요. 저작권 안내를 확인한 곡으로만 진행합니다", "categories": ["엔터테인먼트"], "format": "커버 영상", "until": "2026-12-21"}, {"persona": "캠핑하는 수달", "title": "캠핑 요리 대결 콘텐츠 파트너", "description": "허가된 캠핑장에서 제한 시간 안에 각자 한 그릇을 완성해요. 화기 안전 수칙을 지키며 촬영합니다", "categories": ["여행", "푸드"], "format": "브이로그", "until": "2026-12-22"}]'::jsonb;
 entry jsonb; target record; made_adv integer:=0; made_posts integer:=0;
begin
 -- Existing showcase advertisers: the account and public profile carry the advertiser's name,
 -- and the copy follows the no-terminal-period rule.
 update adme_ops.campaign_showcases s set
  brief=s.brief||jsonb_build_object('goal',rtrim(s.brief->>'goal','.')),
  story=s.story||jsonb_build_object('introduction',rtrim(s.story->>'introduction','.'),'application',rtrim(s.story->>'application','.'));

 for entry in select value from jsonb_array_elements(adv) loop
  continue when exists(select 1 from adme_ops.campaign_showcases where image_key=entry->>'key');
  -- The next demonstration advertiser account without a showcase, with an applicable campaign.
  select c.id,c.owner_id,c.brief into target from public.campaigns c
   join public.brand_profiles b on b.owner_id=c.owner_id
   join auth.users u on u.id=c.owner_id and u.raw_app_meta_data->>'adme_public_example'='true'
   join public.profiles p on p.id=c.owner_id and p.role='brand'
   join adme_ops.job_posts jp on jp.campaign_id=c.id
   where c.is_demo and c.seed_id like 'public-example-%' and c.status='closed'
    and not exists(select 1 from adme_ops.campaign_showcases s join public.campaigns o on o.id=s.campaign_id where o.owner_id=c.owner_id)
   order by p.name,c.seed_id,c.id limit 1;
  exit when target.id is null;
  insert into adme_ops.campaign_showcases(campaign_id,advertiser_name,brief,story,image_key,recruit_until)
  values(target.id,entry->>'name',(target.brief-'terms')||(entry->'brief'),entry->'story',entry->>'key',(entry->>'deadline')::timestamptz);
  made_adv:=made_adv+1;
 end loop;

 update public.brand_profiles b set brand_name=s.advertiser_name,industry=s.brief->>'category',
   introduction=s.story->>'introduction',published=true
  from adme_ops.campaign_showcases s join public.campaigns c on c.id=s.campaign_id
  join auth.users u on u.id=c.owner_id and u.raw_app_meta_data->>'adme_public_example'='true'
  where b.owner_id=c.owner_id;
 update public.profiles p set name=s.advertiser_name
  from adme_ops.campaign_showcases s join public.campaigns c on c.id=s.campaign_id
  join auth.users u on u.id=c.owner_id and u.raw_app_meta_data->>'adme_public_example'='true'
  where p.id=c.owner_id;

 -- Remaining demonstration accounts become creator personas with one open call each.
 for entry in select value from jsonb_array_elements(posts) loop
  continue when exists(select 1 from public.creator_collabs where title=entry->>'title');
  select p.id into target from public.profiles p
   join auth.users u on u.id=p.id and u.raw_app_meta_data->>'adme_public_example'='true'
   where not exists(select 1 from adme_ops.campaign_showcases s join public.campaigns c on c.id=s.campaign_id where c.owner_id=p.id)
    and not exists(select 1 from public.creator_collabs x where x.owner_id=p.id)
   order by p.name,p.id limit 1;
  exit when target.id is null;
  update public.brand_profiles set published=false where owner_id=target.id;
  update public.profiles set role='creator',name=entry->>'persona' where id=target.id;
  insert into public.creator_collabs(owner_id,title,description,categories,format,recruit_until)
  values(target.id,entry->>'title',entry->>'description',
   array(select jsonb_array_elements_text(entry->'categories')),entry->>'format',(entry->>'until')::date);
  made_posts:=made_posts+1;
 end loop;
 return jsonb_build_object('advertisers',made_adv,'posts',made_posts);
end;$fn$;
revoke all on function adme_ops.publish_demo_directory() from public,anon,authenticated,service_role;
-- Marked example profiles stay listable even while the fixture catalogue is off.
create function adme_creator.example_creator(p_row public.creators) returns boolean
language sql stable security definer set search_path='' as $$
 select p_row.owner_id is not null and p_row.profile->'is_demo'='true'::jsonb
  and exists(select 1 from auth.users u where u.id=p_row.owner_id and u.raw_app_meta_data->>'adme_public_example'='true')
$$;
create function adme_creator.example_reference(p_ref text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.creators c where c.id=adme_creator.resolve_reference(p_ref) and adme_creator.example_creator(c))
$$;
revoke all on function adme_creator.example_creator(public.creators),adme_creator.example_reference(text) from public,anon,authenticated,service_role;
grant execute on function adme_creator.example_reference(text) to anon,authenticated;

do $patch$
declare body text; needle text;
begin
 body:=pg_get_functiondef('adme_creator.catalog_dto(public.creators)'::regprocedure);
 needle:='or adme_release.demo_catalog_enabled())';
 if position(needle in body)=0 then raise exception 'STOP: catalogue demo gate changed'; end if;
 execute replace(body,needle,'or adme_release.demo_catalog_enabled() or adme_creator.example_creator(p_row))');
 body:=pg_get_functiondef((select p.oid from pg_proc p where p.pronamespace='adme_creator'::regnamespace and p.proname='filtered_page'));
 needle:='(p_demo or d->''is_demo''=''false''::jsonb)';
 if position(needle in body)=0 then raise exception 'STOP: catalogue filter demo gate changed'; end if;
 execute replace(body,needle,'(p_demo or d->''is_demo''=''false''::jsonb or adme_creator.example_reference(d->>''seed_id''))');
 -- Example badges are display flags on example profiles: no channel claim or purchase is fabricated.
 body:=pg_get_functiondef('public.creator_service_badges(text[])'::regprocedure);
 needle:='''verified'',exists(';
 if position(needle in body)=0 or position('''hot'',exists(' in body)=0 then raise exception 'STOP: creator badge rule changed'; end if;
 body:=replace(body,needle,'''verified'',coalesce(adme_creator.example_creator(c) and c.profile->>''example_badge'' in(''verified'',''hot''),false) or exists(');
 execute replace(body,'''hot'',exists(','''hot'',coalesce(adme_creator.example_creator(c) and c.profile->>''example_badge''=''hot'',false) or exists(');
end $patch$;

create function adme_ops.publish_demo_creators() returns integer
language plpgsql security definer set search_path='' as $fn$
declare people jsonb:='[{"persona": "소담한 부엌", "bio": "혼자 먹는 한 끼를 정성스럽게 만드는 자취 요리 채널입니다", "vibes": ["친근함", "자연스러움"], "formats": ["숏폼", "튜토리얼"], "min": 300000, "max": 600000, "badge": "hot"}, {"persona": "걷는 민트", "bio": "가까운 곳을 천천히 걸으며 기록하는 당일치기 여행 채널입니다", "vibes": ["청량함", "자연스러움"], "formats": ["브이로그"], "min": 400000, "max": 800000, "badge": "hot"}, {"persona": "픽셀 토끼", "bio": "협동 게임과 인디 게임을 편하게 즐기는 게임 채널입니다", "vibes": ["유머러스", "발랄함"], "formats": ["라이브 방송", "제품 리뷰"], "min": 350000, "max": 700000, "badge": "verified"}, {"persona": "책상 연구원", "bio": "책상 위 도구와 작업 환경을 직접 써 보고 정리하는 테크 채널입니다", "vibes": ["전문적", "미니멀"], "formats": ["제품 리뷰", "언박싱"], "min": 500000, "max": 900000, "badge": "hot"}, {"persona": "온기 요가", "bio": "처음 시작하는 사람을 위한 짧은 아침 루틴을 안내합니다", "vibes": ["건강미", "친근함"], "formats": ["숏폼", "튜토리얼"], "min": 300000, "max": 500000, "badge": "verified"}, {"persona": "옷장 탐험가", "bio": "빈티지 숍과 오래 입는 옷 이야기를 담는 패션 채널입니다", "vibes": ["힙함", "도회적"], "formats": ["브이로그", "화보"], "min": 400000, "max": 700000, "badge": "verified"}, {"persona": "맑은 거울", "bio": "피부 톤에 맞는 데일리 메이크업을 차근차근 보여줍니다", "vibes": ["맑음", "청아함"], "formats": ["튜토리얼", "제품 리뷰"], "min": 350000, "max": 650000, "badge": "verified"}, {"persona": "공부하는 고래", "bio": "함께 집중하는 공부 방송과 공부법을 나눕니다", "vibes": ["미니멀", "친근함"], "formats": ["라이브 방송"], "min": 200000, "max": 400000, "badge": ""}, {"persona": "노래하는 골목", "bio": "동네의 소리와 함께 커버 곡을 부르는 음악 채널입니다", "vibes": ["청아함", "자연스러움"], "formats": ["숏폼"], "min": 250000, "max": 500000, "badge": ""}, {"persona": "캠핑하는 수달", "bio": "초보 캠퍼의 눈높이에서 장비와 요리를 기록합니다", "vibes": ["유머러스", "자연스러움"], "formats": ["브이로그", "언박싱"], "min": 400000, "max": 800000, "badge": ""}]'::jsonb;
 entry jsonb; owner_value uuid; made integer:=0;
begin
 for entry in select value from jsonb_array_elements(people) loop
  select p.id into owner_value from public.profiles p
   join auth.users u on u.id=p.id and u.raw_app_meta_data->>'adme_public_example'='true'
   where p.role='creator' and p.name=entry->>'persona'
    and not exists(select 1 from public.creators c where c.owner_id=p.id) limit 1;
  continue when owner_value is null;
  insert into public.creators(id,owner_id,published,claim_status,profile)
  select 'user-'||owner_value,owner_value,true,'unclaimed',jsonb_build_object(
   'name',entry->>'persona','handle','adme_example_'||substr(replace(owner_value::text,'-',''),1,8),'bio',entry->>'bio',
   'categories',coalesce((select to_jsonb(x.categories) from public.creator_collabs x where x.owner_id=owner_value limit 1),'["라이프스타일"]'::jsonb),
   'vibes',entry->'vibes','formats',entry->'formats','platforms','["youtube"]'::jsonb,
   'price_min_krw',entry->'min','price_max_krw',entry->'max','followers',0,'metrics_source','unavailable',
   'is_available',true,'is_demo',true,'owner_consent',true,'example_badge',entry->>'badge');
  made:=made+1;
 end loop;
 return made;
end;$fn$;
revoke all on function adme_ops.publish_demo_creators() from public,anon,authenticated,service_role;

select adme_ops.publish_demo_directory();
select adme_ops.publish_demo_creators();
notify pgrst,'reload schema';
commit;
