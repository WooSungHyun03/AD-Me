-- Rename the 20 example advertisers to realistic company names.
-- The app already shows the new names through src/lib/brand-identity.ts (a no-op once this runs), so this
-- is optional and can be applied at any time. Idempotent: re-running changes nothing.
-- NOT in supabase/migrations on purpose (schema fingerprint); apply by hand in the SQL editor.
--
-- Old -> new:
--   모브 스킨 스튜디오 -> 다온코스메틱
--   위브 린넨 -> 소담패브릭
--   오트모닝 -> 한결푸드
--   키랩 데스크 -> 에이치원테크
--   플로우 웰니스 -> 바른핏헬스
--   캐리데이 -> 가온트래블
--   포즈 라이트 -> 루미노리빙
--   노트플랜 -> 스터디온
--   아침결 커피 -> 다린커피로스터스
--   멍냥 산책소 -> 포근펫케어
--   느린숲 캠핑 -> 솔숲아웃도어
--   오늘의 팬 -> 도담키친웨어
--   잔향 공방 -> 향온퍼퓸
--   온빛 아이웨어 -> 루센아이웨어
--   발걸음 러닝랩 -> 스텝업스포츠
--   플레이모먼트 -> 모먼트게임즈
--   새벽오븐 베이커리 -> 밀온베이커리
--   둘레바퀴 -> 페달링크모빌리티
--   하루옷장 -> 모던로브어패럴
--   과수원 한그릇 -> 청과담농원
--
-- Campaign titles/products that mention the old names are still translated by the app; extend this file
-- with a campaigns update only after checking the stored column layout in production.
begin;
with renames(old_name, new_name) as (values
    ('모브 스킨 스튜디오', '다온코스메틱'),
    ('위브 린넨', '소담패브릭'),
    ('오트모닝', '한결푸드'),
    ('키랩 데스크', '에이치원테크'),
    ('플로우 웰니스', '바른핏헬스'),
    ('캐리데이', '가온트래블'),
    ('포즈 라이트', '루미노리빙'),
    ('노트플랜', '스터디온'),
    ('아침결 커피', '다린커피로스터스'),
    ('멍냥 산책소', '포근펫케어'),
    ('느린숲 캠핑', '솔숲아웃도어'),
    ('오늘의 팬', '도담키친웨어'),
    ('잔향 공방', '향온퍼퓸'),
    ('온빛 아이웨어', '루센아이웨어'),
    ('발걸음 러닝랩', '스텝업스포츠'),
    ('플레이모먼트', '모먼트게임즈'),
    ('새벽오븐 베이커리', '밀온베이커리'),
    ('둘레바퀴', '페달링크모빌리티'),
    ('하루옷장', '모던로브어패럴'),
    ('과수원 한그릇', '청과담농원')
)
update public.brand_profiles b
   set brand_name = r.new_name,
       updated_at = now()
  from renames r
 where b.brand_name = r.old_name;

-- Introductions that mention an old name (longest names first).
do $$
declare r record;
begin
  for r in
    select * from (values
    ('모브 스킨 스튜디오', '다온코스메틱'),
    ('위브 린넨', '소담패브릭'),
    ('오트모닝', '한결푸드'),
    ('키랩 데스크', '에이치원테크'),
    ('플로우 웰니스', '바른핏헬스'),
    ('캐리데이', '가온트래블'),
    ('포즈 라이트', '루미노리빙'),
    ('노트플랜', '스터디온'),
    ('아침결 커피', '다린커피로스터스'),
    ('멍냥 산책소', '포근펫케어'),
    ('느린숲 캠핑', '솔숲아웃도어'),
    ('오늘의 팬', '도담키친웨어'),
    ('잔향 공방', '향온퍼퓸'),
    ('온빛 아이웨어', '루센아이웨어'),
    ('발걸음 러닝랩', '스텝업스포츠'),
    ('플레이모먼트', '모먼트게임즈'),
    ('새벽오븐 베이커리', '밀온베이커리'),
    ('둘레바퀴', '페달링크모빌리티'),
    ('하루옷장', '모던로브어패럴'),
    ('과수원 한그릇', '청과담농원')
    ) as t(old_name, new_name) order by length(old_name) desc
  loop
    update public.brand_profiles
       set introduction = replace(introduction, r.old_name, r.new_name)
     where position(r.old_name in introduction) > 0;
  end loop;
end $$;
commit;
