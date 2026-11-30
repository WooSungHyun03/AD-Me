# AD Me 전체 회귀 검수 및 출시 상태 — 2026-11-30

## 판정

**이번 배포와 확인된 공개 경로는 완료, 전체 서비스 출시 가능 여부는 미확정.** 운영 DB 백업·복제·두 단계 migration·사후 검증, GitHub push, Vercel Production alias 반영과 실제 브라우저 공개 경로 확인을 완료했다. GitHub 일반 checks는 통과했으며 migration/E2E job은 마지막 확인 시 계속 실행 중이었다. 실제 고객 계정의 인증·결제·양방향 채팅, 대량 YouTube 수집/Local AI 운영은 완전 검증하지 않았다.

## 기준 및 Git 조사

- 프로젝트: `WooSungHyun03/AD-Me`, `origin/main` 시작 SHA `9b36ee96785ad885c6fd0ff8c2cde1fd4727bf70`.
- 작업 시작 시 `git fetch --all --prune`를 실행했다. 원격 `dev-b/week-2026-11-23`, `codex/dev-a-p0-20261120`, `codex/dev-a-p0-continue`에는 시작점 기준 미병합 커밋이 없었다. 로컬의 `design/claude-reconstruction` 워크트리도 확인했으며 원격 미병합 변경은 발견하지 못했다. 보존된 이전 stash는 적용하지 않았다.
- 기준 SHA `9b36ee9`의 GitHub checks는 `checks` 성공, `migrations` 실패였다. 새 커밋 `644c931`에서 GitHub `checks`는 성공했으나 `migrations`는 E2E 7건 실패로 종료했다. 세부 원인과 수정은 R029에 기록했으며, 수정 커밋의 재실행이 성공하기 전까지 CI 전체 통과로 기록하지 않는다.
- 운영 도메인은 Vercel `ad-me` 프로젝트에 연결되어 있다. 당시 기존 배포는 오래된 SHA였고 `/brands`는 404를 반환했다. 운영 배포 이후 `dpl_FDGrfyUUoAEAFfsLKXGSuZHRFW97` (Production URL `ad-npz9yow69-sunghyuns-projects-da008879.vercel.app`)가 `READY`이며 `be-celeb.org` 별칭을 가리킴을 확인했다. CLI 배포는 깨끗한 `644c9319e546113130650739575b1d0bf9625ad8` worktree에서 수행했다.

## 기존 요구사항별 독립 상태

| 요구 영역 | 확인 상태 | 이번 조치 / 남은 확인 |
|---|---|---|
| 실제 광고주·모집 캠페인과 기획 예시 구분 | 개선 | 허구의 상품/브랜드 캠페인은 기획 예시이고 모집 종료로 표시. 실제 고객이나 결제 회원으로 가장하는 데이터를 만들지 않음. |
| 홈/캠페인 이미지 | 수정 | 합성 인물 이미지를 제거하고 Unsplash 참고 이미지로 교체. 출처·저작자·링크·라이선스를 `docs/licenses/stock-images.json`에 기록. 실제 운영 브라우저 데스크톱·모바일 캡처와 손상 이미지 0건 확인. |
| 프로필·검색·캠페인·결제·채팅·관리자 | 미전수 | 기존 코드와 이전 E2E 증거만으로 운영 전체 기능을 통과 처리하지 않는다. 사용자 계정으로 실제 양방향 메시지·결제 재실행은 이번 회귀 범위에서 하지 않음. |
| 광고주/크리에이터/관리자 권한과 RLS | 부분 검증 | 기존 격리 테스트를 유지. 이번 운영 릴리스 SQL의 보안 점검 위반 0행을 확인했으나 역할별 모든 UI/API 운영 시나리오 검증은 아님. |
| YouTube 데이터·Local AI·SMTP·Toss | 미전수 | 실제 수집량, 로컬 AI 운영 워커, 모든 공급자 장애 복구, 새 결제/취소는 이 세션에서 주장하지 않음. 기존 TEST 거래를 중복 생성하지 않음. |
| 정책 문구 | 보수적으로 구분 | 실재하지 않는 광고주·캠페인을 실제로 보이게 만들지 않음. 실제 모집이 아니므로 닫힌 기획 예시로 표시. |
| 전체 Figma 프레임 대조 | 부분 | 기존 Figma 참조(홈 `45:1260`)를 사용. 전 프레임과 모든 역할/상태의 픽셀 단위 비교는 미완료. |

## 운영 DB 릴리스 — 완료 증거

1. 운영 DB 백업을 `output/production-backup-20261130/`에 저장하고 로컬 전용 권한으로 보관했다. 이 디렉터리는 저장소에서 제외한다. 데이터 덤프는 공개 로그에 출력하지 않았다.
2. 백업의 schema/data를 격리 로컬 Postgres 복제본으로 복구했다. 복제본의 migration ledger는 운영에서 읽기 전용으로 확인한 실제 152개 버전 집합을 그대로 사용했다. 로컬 코드의 다른 migration 식별자를 운영 ledger에 억지로 맞추지 않았다.
3. `deliverables/reconstruction-20261130/apply.sql`을 복제본에서 적용하고 `verify.sql`을 실행했다. 152→161행, 패킷 내 새 버전 9개, 검증 결과 4개 조회 모두 0행.
4. 운영 적용 직전 원격 DB의 버전 집합을 재확인: 152행, 최신 `20261130107000`, 예상 버전 집합 차이 0.
5. 운영 패킷을 한 트랜잭션으로 실행해 9개 릴리스 항목을 적용했다. 반환된 seed 함수 결과 8건은 기존 기획 showcase 행수이며 광고주/채널/결제 고객 수가 아니다.
6. 운영 `verify.sql`: `missing_version`, `kind/object`, `definer_without_search_path`, `table_without_rls` 위반이 모두 0행.
7. Vercel Production의 `ADME_PRODUCTION_SCHEMA_SHA256`을 161개 릴리스 스키마 지문으로 갱신했고 201a37f가 Production에 배포됐다. 이후 공개 광고주가 없는 게시 공고를 숨기는 문제가 발견되어, 161개 migration 전체를 정확히 대조한 뒤 추가 백업·복제 리허설을 진행하고 20261130118000을 운영에 적용했다. 현재 지문은 162개 migration 기준이며 후속 배포 `dpl_FDGrfyUUoAEAFfsLKXGSuZHRFW97`가 READY다. 비밀값은 이 문서와 콘솔에 남기지 않았다.

상세 릴리스 정의와 해시는 [매니페스트](../../deliverables/reconstruction-20261130/manifest.json), [적용 SQL](../../deliverables/reconstruction-20261130/apply.sql), [읽기 전용 검증 SQL](../../deliverables/reconstruction-20261130/verify.sql)에 기록되어 있다.

## 코드 변경 및 검증

- 홈의 생성형 인물 배너를 제품 검색 화면을 표현하는 CSS 기반 미리보기로 교체. 다른 인물 생성 이미지를 제품·타이포그래피 패널로 교체.
- 캠페인 참고 이미지를 로컬 최적화 WebP로 저장하고 사진 출처 링크/저작자/`참고 이미지` 표시를 추가.
- 기획 예시 캠페인은 현재 모집/지원 접수로 오인되지 않게 목록·상세에서 닫힌 예시임을 표시.
- 기획 프로필에서 사실 확인되지 않은 팔로워 수·광고 단가를 표시하지 않도록 조정.
- 격리 QA 설정이 `.env.local`의 실제 환경값이나 다른 Supabase 컨테이너를 우선하지 않도록 `local-qa.mjs`의 계정 탐색과 프라이버시 테스트를 공유 헬퍼로 통일. `BASE_URL` Playwright 설정 추가.
- `npm run lint`: 통과.
- `npm run typecheck`: 통과.
- `npm test`: 103개 파일 / 619개 테스트 통과.
- `npm run build`: 통과, Next.js 정적 페이지 105개 생성.
- `tests/privacy.mjs`: 격리 QA 환경에서 비밀보호 내보내기·만료·재인증·rate-limit 시나리오 통과.
- GitHub 기준 SHA CI에는 모바일 E2E 로그인 리다이렉트 실패 3건 및 migration gate 실패가 남아 있었다. 새 커밋 CI의 결과는 push 후 별도로 기록한다.

## 3차 검수 루프 기록

1. **요구/변경 확인:** 첨부 요구와 최신 main/팀원 브랜치를 대조. merge 누락 발견 없음. 이미지, 정책 표현과 외부 migration ledger 차이를 재현.
2. **수정/독립 검증:** 자산·문구·QA helper 수정, lint/typecheck/unit/build, 프라이버시 QA 수행. 운영 DB는 백업 복제본에서 릴리스 재현 후 운영 버전 집합을 재확인하고 적용.
3. **실제 시연/배포 검증:** 배포 전. fresh CI, 운영 SHA, 배포 URL별 화면/콘솔/모바일, 로그인 양역할 채팅까지 아직 완료로 처리하지 않는다.

## 배포 및 브라우저 스모크

- 실제 운영 URL: `/`, `/creators`, `/jobs`, `/brands`, `/pricing`, `/favicon.ico`, `/robots.txt`, `/api/health` 모두 HTTP 200. `/brands` 기존 404를 배포로 해결했다.
- Chromium 데스크톱(1440px) 및 모바일(390px)에서 홈·캠페인 목록·캠페인 상세를 직접 열고 캡처했다. 홈과 캠페인 목록은 `scrollWidth === viewport`이고 페이지 오류/깨진 이미지가 0건. 목록은 `모집 중` 0개, 종료된 기획 예시 8개.
- 보호된 `/dashboard`, `/campaigns/new`, `/notifications`, `/settings` 경로도 비로그인 컨텍스트에서 시도했다. 세션이 없는 계정의 UI와 저장 작업을 대신 시험하지 않았으며, 인증 이후 계정 기능 검증은 남아 있다.
- 캡처: [home desktop](../../harness/evidence/FINAL_AUDIT_20261130/live/home-desktop.png), [home mobile](../../harness/evidence/FINAL_AUDIT_20261130/live/home-mobile.png), [campaign list desktop](../../harness/evidence/FINAL_AUDIT_20261130/live/campaigns-desktop.png), [campaign list mobile](../../harness/evidence/FINAL_AUDIT_20261130/live/campaigns-mobile.png), [campaign detail desktop](../../harness/evidence/FINAL_AUDIT_20261130/live/campaign-detail-desktop.png), [campaign detail mobile](../../harness/evidence/FINAL_AUDIT_20261130/live/campaign-detail-mobile.png).

## YouTube 공개 데이터 및 소유 채널 검수

- 운영 `/creators`의 공식 YouTube 공개 채널 카운터는 91개다. 사용자가 과거 요청한 1,000개 목표는 현재 미달이며, 임의 채널 ID를 만들거나 데이터로 채우지 않았다.
- 공개 검색에서 `겜브링`을 입력하면 전체 91개 중 1개 채널이 반환된다. 상세는 채널명/ID, YouTube 원본 링크, 구독자, 최근 영상 5개, 영상 조회수·좋아요, 갱신 시각, 소유권 미확인 상태를 표시한다. 검색 결과와 공개 데이터 연결은 브라우저에서 확인했다.
- 사용자가 제공한 `@괘변브레이커` URL은 운영 검색에서 0개 채널이고 YouTube 직접 방문도 HTTP 404다. 보유된 YouTube API 키로 공식 `channels.list` `forHandle` 조회를 두 형식(@ 포함/미포함)으로 했지만 채널 항목이 없다. 임의 ID로 연결하지 않았다. 정확한 URL/채널 ID와 OAuth 소유권 승인이 있어야 계정 연결이 가능하다.
- 이 검수에서 공개 수집·정렬·필터 외 인증된 계정의 즐겨찾기, 관리자 조회, 지원/채팅/결제는 실행하지 않았다. 이는 공개 채널 회원 인증을 우회하지 않기 위해서다.

## 추가 발견 및 2차 운영 수정

- `https://be-celeb.org/jobs`에서 브랜드 프로필이 게시되지 않은 일반 캠페인이 `모집 중`으로 표시되고 본문 상품명과 실제 검증 상태가 일치하지 않았다. 이 계정에 공개 브랜드 프로필이 없고, Instagram 결과물 문구가 포함된 것을 확인했다. 이 캠페인을 실제 광고주/모집으로 단정하지 않는다.
- 새 마이그레이션 `20261130118000_require_public_advertiser_for_public_campaigns.sql`은 소유자가 아닌 공개 요청에 대해 게시·안전성 검사 외에 공개 광고주 프로필 존재를 추가 요구한다. 소유자 자신의 캠페인 접근은 유지한다.
- 백업 복제본에서 대상 캠페인이 공개 `marketplace_board`에서 사라지고 소유자 RPC에서는 남으며, 기존 8개 닫힌 기획 예시는 유지됨을 재현했다. 운영에서는 같은 캠페인의 목록 제외와 migration 162행을 확인했다. 운영 검증 SQL은 3개 결과 세트 모두 0행이다.
- 이 수정은 광고주의 신원·상품·계약 사실을 검증하는 절차를 대체하지 않는다. 유효한 브랜드 프로필 제출 전 공개 검색에 노출하지 않는 방어선이다.

## 회귀 실패와 후속 수정 — R029

- GitHub run `46410098498`의 migration job은 250개 브라우저 테스트 중 7개가 실패했다. migration reset, 직접 DB 보안 검사, 복구 훈련은 완료했으나 E2E 전체는 실패 상태다.
- 실패는 구 UI 문구를 기대하던 demo-boundary 및 campaign showcase 검사, 더는 홈에 쓰지 않는 애니메이션을 요구한 검사, ownerless 가상 `creator-001`이 공개 목록에 있다고 가정한 즐겨찾기 검사에서 발생했다. 라이브 페이지 추가 점검에서는 모든 캠페인이 닫혀 있는데 상단 고정 문구는 계속 협업을 모집한다고 표현하는 모순도 발견했다.
- `/campaigns/[id]` 기획 페이지에서 모집이 없음을 명시하는 문구로 교체했다. `/jobs`의 고정 "OPEN FOR COLLABORATION" 문구도 실제 상태와 충돌해 "CAMPAIGN DIRECTORY"로 바꿨다. 테스트는 현재 문구와 UI를 검증한다. 저장 목록 검증은 공개 카탈로그 조건을 충족하는 소유자 연결 YouTube 프로필을 만든 뒤 공개 참조 저장·대시보드 조회·해제를 검증하게 바꿨다. 테스트를 skip하거나 제거하지 않았다.
- 수정 후 lint, typecheck, 619 unit tests, production build, migration/static check, production-readiness, secret scan은 통과했다.
- Figma `45:1260`의 홈 화면은 인물 중심의 생성 이미지와 움직이는 인사이트 카드를 사용한다. 현재 코드는 사용자의 이미지 품질 요구에 맞춰 제품 검색 UI를 CSS로 표현하고 모션을 제거했다. 기존 Figma 이미지의 기계적인 복제보다 생성 인물의 부자연스러움 제거를 우선한 의도된 차이로 기록한다. 390px 운영 브라우저에서 홈 레이아웃 폭 390px, 크리에이터·광고주·요금제 화면도 가로 넘침 0을 확인했다. 크리에이터 목록의 지연 로딩 이미지는 전체 스크롤 후 손상 이미지 0개, 브라우저 콘솔 오류/경고 0개였다.
- 로컬 Playwright는 구 버전 `dev-a-db`와 이미 떠 있는 별도 QA 앱을 사용하게 되어 실패했다. 이 결과는 현재 코드의 성공 또는 실패 증거로 사용하지 않는다. 새 GitHub migration/E2E job 결과가 최종 재검증 게이트다.

## 최신 재검수 결과 — 2026-11-30

- 원격을 다시 fetch한 뒤 `main`과 `origin/main`은 `1d02f5fb47424df6529cfb2657523db8f1e920e8`에서 일치했다. 배포 기록은 Vercel Production `dpl_4Etmnqk2toSa8LHn3FpNyPVqTdrw`, 상태 `READY/PROMOTED`, `be-celeb.org` alias와 Git SHA가 일치한다.
- GitHub run `46418641096`의 `checks` job은 완료·성공했다(비밀값 스캔, Python/Harness 검증, lint, typecheck, 도메인 경계, 619 unit tests, production build 포함). 이 run의 `migrations` job은 최신 변경으로 대체되었다. 7건의 이전 브라우저 회귀 원인을 고친 커밋은 `6120444`; 공개 캠페인 디렉터리의 모집 문구 정합성 수정은 `1d02f5f`다.
- 실제 Chromium 운영 브라우저로 홈을 다시 열어 타이틀, AD Me 원본 로고 로드, 데스크톱 폭 `1280/1280`, 콘솔 이상 유무를 확인하고 캡처했다. 갱신 캡처: [home regression](../../harness/evidence/FINAL_AUDIT_20261130/live/home-regression-latest.png), [campaign desktop](../../harness/evidence/FINAL_AUDIT_20261130/live/campaigns-desktop.png), [campaign mobile](../../harness/evidence/FINAL_AUDIT_20261130/live/campaigns-mobile.png). 기존 전체 홈·상세 캡처는 위의 live evidence 링크에 있다.
- 공개 URL 스모크에서 `/`, `/creators`, `/brands`, `/jobs`, `/campaigns`, `/pricing`, `/recommendations`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/compare`, `/brand/products`, `/lists`, `/matches`, `/notifications`, `/settings`, `/settings/youtube`, `/admin` 및 관련 하위 경로가 HTTP 200을 반환했다. 이 중 보호 페이지 세 개(`/dashboard`, `/admin`, `/campaigns/new`)는 비로그인 Playwright 세션에서 실제 `/login`으로 이동했다. HTTP 200은 인증 이후 기능 검증을 의미하지 않는다.
- 최신 공개 캠페인 페이지는 8개의 `기획 예시 · 모집 종료`만 보이며 모집 중 캠페인은 없다. 이전의 상단 “OPEN FOR COLLABORATION” 문구를 “CAMPAIGN DIRECTORY”로 고쳐 상태와 모순을 제거했다. 모바일 `/jobs`는 가로 폭 390px 안에 맞고 모든 예시를 종료 상태로 표시한다.
- Google Docs는 현재 연결된 문서 제공 도구에서 열리지 않아, 이번 재검수에서 해당 문서의 본문·첨부 이미지를 독립 확인한 것으로 간주하지 않는다. Figma 전체 24개 이상 화면의 세 차례 대조, 로그인한 브랜드/크리에이터/관리자 역할, 실시간 2계정 채팅, 결제·지원·HOT 처리도 미완료다.

## 남은 출시 제한

- 상용 라이브 결제 판매는 승인 근거가 별도 확인되지 않아 출시 완료로 처리하지 않는다. 기존 내부 TEST 결제 경로도 실판매처럼 표현하면 안 된다.
- 대량 YouTube 수집, 정책 약정/쿼터, 채널 소유권, Local AI worker, 모니터링/알림, 이메일 end-to-end, 실제 두 계정 실시간 채팅은 각각의 실운영 증거가 필요하다.
- 회원이 아닌 가상의 광고주/인플루언서를 실재 고객처럼 공개하거나, 가상 캠페인을 계속 모집 중인 실제 광고처럼 표기하는 것은 학교 시연이라도 허위 표시가 될 수 있어 하지 않는다.
- 따라서 이 보고서의 “통과”는 표시된 해당 테스트/SQL에 한정된다. 제품 전체의 무결점 또는 상용 출시 승인을 뜻하지 않는다.

## 후속 CI 회귀 조사 및 권한 복구 — 2026-11-30

- 독립적으로 GitHub run `46418641096`의 `checks`는 통과했지만 `migrations`는 실패한 것을 확인했다. E2E 실패는 저장 후보가 공개 카탈로그 DTO 조건을 충족하지 않아 대시보드에 나오지 않은 1건, CI의 별도 캠페인 fixture 4개까지 세던 showcase 총 개수 단정 2건, 권한 거부 요청 중 transient `ECONNRESET` 1건이었다. DB privacy 검사도 grant reconciliation 이후 `privacy_exports` 권한 부족으로 실패했다.
- 테스트를 삭제하거나 skip하지 않고 저장 fixture를 실제 공개 catalog 조건에 맞게 구성하고, 안전 DTO RPC와 대시보드 결과를 검사하도록 했다. 캠페인 E2E는 공개 marketplace 전체 대신 표시된 showcase 8건만 검사한다. 403 검사는 연결 reset에만 최대 두 번 재시도하고, 최종 응답은 여전히 403이어야 통과한다.
- `20261130119000_restore_privacy_export_read_columns.sql`은 인증 사용자의 `id`, `user_id`, `expires_at`, `consumed_at`, `created_at`에만 SELECT를 다시 허용한다. 테이블 단위 SELECT와 `token_hash`는 계속 거부된다. migration release manifest에 항목을 추가했다.
- 운영 적용 전 2026-11-30에 roles/schema/data 백업을 `output/production-backup-20261130-pre-119000/`에 생성했다(세 파일 모두 non-zero). 백업은 공개 저장소에 포함되지 않도록 로컬 제외 상태다. `supabase db push`는 저장소에 없는 기존 remote migration ID를 보고 중단하므로 그 기록들을 되돌리거나 무시하지 않았다. Supabase Management API로 신규 additive SQL만 적용하고, 새 버전 `20261130119000` 하나만 migration ledger에 기록했다. 적용 전 운영 권한은 table/column 모두 거부였고, 적용 후 안전 열 5개는 허용, table-level SELECT와 `token_hash`는 거부임을 확인했다.
- 같은 migration을 운영 DB 복원 clone에서도 재현해 동일한 grants 결과를 얻었다. 현재 저장소 지문은 163 migrations, SHA-256 `11714e10e4958ab83afe96e805d161c93396a17178baf2b738e16d519f5574e3`다. Production DB에는 163번째 migration이 적용됐지만 Vercel production fingerprint 갱신과 새 앱 배포는 아직 대기 중이며, 기존 production 앱은 새 deployment 검증 전까지 최신 코드로 간주하지 않는다.
- 수정 후 `npm run lint`, `npm run typecheck`, `npm test`(103 files / 619 tests), `npm run build`, `git diff --check`, `python3 harness/migration_check.py`(163개 migration)가 통과했다. 비밀 스캐너를 포함한 전체 단위 테스트 1회에서 동시 실행 중 일시 실패가 있었으나 스캐너 단독 8 tests와 연속 전체 실행 619 tests가 통과했다. 새 GitHub migration/E2E job 결과는 아직 없으므로 R029/R032는 완료 처리하지 않는다.
- 운영 DB 대시보드 및 `/api/health` 확인은 필요하나, 이 migration은 안전한 열 권한만 보정한다. 인증 사용자 기준 privacy export E2E는 fresh GitHub migration job이 추가로 통과해야 검증 완료다.


## 공통 상태 색상 재정리 — R031

- 소스 전수 검색에서 `--lime`/`.lime`이 성공 상태뿐 아니라 저장 아이콘에 재사용되는 것을 발견했다. 저장 표시의 녹색을 라벤더로 변경하고, 성공 배지는 `status-success` 및 `--status-success-bg`로 이름을 분리했다. 성공 상태에 쓰이는 의미 색은 유지했다.
- 현재 홈에서 사용하지 않는 이전 `art-note`, `steps` 스타일도 제거했다. 단순 문자열 확인 기준으로 이 CSS 클래스 참조는 남아 있지 않다.
- 코드 변경 후 `npm run lint`, `npm run typecheck`, `npm test`(103 files / 619 tests), `npm run build`가 통과했다. 전체 테스트의 첫 회 실행에서 비밀 스캐너 환경 테스트 1건이 간헐 실패했고, 해당 파일 단독 8 tests 및 전체 재실행 619 tests는 통과했다. 이 테스트 안정성은 최신 CI 결과로 추가 확인한다.
- CSS/상태 변경은 `1671c121511d7a6219e52462bff8fc5a19053319`로 `origin/main`에 반영했고, Vercel Production `dpl_AwBPdzFLCoygebq3p6nRvTjPJnYi`가 `READY`로 `be-celeb.org` alias 및 같은 Git SHA를 제공하는 것을 확인했다. 운영 `/jobs`의 최신 모바일 뷰포트 캡처는 [campaign mobile latest](../../harness/evidence/FINAL_AUDIT_20261130/live/campaigns-mobile-latest.png)다. 저장 토글은 로그인한 실제 사용자의 화면에서 확인하지 못했다.
- 최신 GitHub run `46422487956`은 일반 `checks` job 성공, 격리 DB/migration/E2E job 실행 중이다. 따라서 전체 CI 성공 여부는 아직 미확정이고 R029/R031을 완료로 표시하지 않는다.

## 2026-11-30 공개 브라우저 재검수 및 최신 CI — 진행 중

- 최신 `origin/main`은 `1909a47771eaf706effae73aa13352502fa10031`이다. GitHub run `46439002101`의 `checks`는 성공했으며, 격리 migration/E2E job은 아직 실행 중이다. 전체 CI 성공이나 출시 승인을 뜻하지 않는다.
- Vercel production alias `be-celeb.org`는 여전히 `e478fa79484c684ba2ec41d71e453b7882f82680` 배포를 가리킨다. 최신 커밋 `1909a47`용 deployment는 build log가 “Production release blocked: the migration fingerprint has not been verified against production”을 반환해 취소됐다. 운영 fingerprint는 CI와 DB 확인 후에만 갱신한다.
- 비로그인 운영 브라우저에서 홈, `/creators`, YouTube 공개 채널 상세, `/brands`, `/jobs`, `/pricing`을 확인했다. YouTube 페이지는 공개 구독자 수와 최근 공개 영상 5개 평균 조회수를 보였고, 광고 이력은 공개 출처 검증 자료가 없다고 표시했다. 요금제는 무료 기본 이용과 유료 이용권 출시 예정가를 공개하며 구매 버튼은 노출하지 않았다.
- 운영 `/jobs`에는 현재 `기획 예시 · 모집 종료`만 있으며 실제 모집 중 캠페인은 없다. 기존 카드 설명이 길고 반복되어 R029에서 카드별 안내를 제거하고, 전체 결과가 닫힌 예시일 때 목록 상단에 실제 모집이 없음을 한 번 명시하도록 수정했다. 상세에는 실제 모집·계약·지급이 진행되지 않는다고 표시한다. 허구 광고주/공고를 실제 모집으로 보이게 하는 표시는 적용하지 않았다.
- 캡처: [production home desktop](../../harness/evidence/FINAL_AUDIT_20261130/live/production-home-desktop-sha-e478fa7.png), [jobs mobile 390px](../../harness/evidence/FINAL_AUDIT_20261130/live/production-jobs-mobile-390px-sha-e478fa7.png), [creators mobile 390px](../../harness/evidence/FINAL_AUDIT_20261130/live/production-creators-mobile-390px-sha-e478fa7.png). 두 모바일 목록의 측정 폭은 각각 390/390px였다. 이 캡처들은 새 변경 이전의 운영 SHA `e478fa7` 화면이다.
- CI `46429706760` 실패 목록에서 캠페인 상세 안내 문구가 테스트 기대값과 다른 점, campaign-terms 테스트의 공유 계정 로그인 실패, 저장 후보 카드 부재를 확인했다. R029에서 실제 상세 안내를 정합화하고 campaign terms 테스트 계정을 매 사례 새로 만들게 했으며, lists 테스트에는 `my_saved_lists` DTO와 dashboard URL 검사를 추가해 실패 지점을 분리했다. 해당 브라우저 수정은 GitHub run `46439002101` 결과가 나와야 완료 판정한다.
- 브라우저 수동 테스트 중 `.env.local`의 Supabase가 운영 URL인 것을 발견했다. 해당 로컬 앱에서 테스트 계정 인증이 dashboard로 가지 않아 즉시 중단했으며, 운영 DB/계정은 수정하지 않았다. R033으로 Playwright webServer를 `localTestEnv()`로 고정하고 명시 허용 없는 원격 `BASE_URL`을 시작 전에 차단했다. 원격 target 거부 및 기본 설정의 250개 테스트 목록 출력을 확인했다.
- 개선한 목록 문구, `playwright.config.ts` 안전 가드, 최신 운영 캡처의 commit/deployment 반영은 아직 진행 중이다. 전체 CI, 운영 RLS/계정 권한의 로그인 E2E, 결제/채팅/관리자, Local AI 및 Google Docs 첨부자료 전수검토가 완료되지 않았으므로 최종 서비스 완성 판정은 보류한다.
- `git fetch origin` 후 확인한 DEV-A, DEV-B, external-setup 원격 브랜치는 모두 `origin/main`에 포함되어 있었고, main에 없는 고유 커밋은 0개였다.
- 회원가입 페이지에서 정책 버전 `beta-*`가 사용자에게 노출되는 것도 발견했다. 저장되는 `policyVersion`과 hash, 실제 약관 동의는 유지하고 legend만 일반 문구로 바꿨으며, consent E2E에는 beta 표기가 없고 필수 체크가 미리 선택되지 않았는지 확인을 추가했다.
- 운영 `/api/health`는 현재 `{"status":"ok"}`를 반환했다. 이 endpoint는 구성요소별 Local AI/YouTube/SMTP/Toss 상태를 검증하지 않으므로 공급자 준비 완료로 해석하지 않는다.
