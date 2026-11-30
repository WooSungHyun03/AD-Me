# AD Me 전체 회귀 검수 및 출시 상태 — 2026-11-30

## 판정

**배포 검증 진행 중 — 상용 출시 완료 판정은 보류.** 이번 세션에서 운영 DB 백업, 백업 복제본 재현, 릴리스 SQL 적용과 DB 사후 검증을 완료했다. 이미지와 공개 캠페인 예시 표시, 로컬 QA 경로를 개선하고 lint·typecheck·unit tests·production build를 통과했다. 변경사항은 아직 push/배포/실사이트 확인 전이므로 해당 단계는 성공으로 기록하지 않는다. 실제 고객·유료 판매·YouTube 대량 수집·양방향 운영 채팅까지 모두 검증했다는 뜻도 아니다.

## 기준 및 Git 조사

- 프로젝트: `WooSungHyun03/AD-Me`, `origin/main` 시작 SHA `9b36ee96785ad885c6fd0ff8c2cde1fd4727bf70`.
- 작업 시작 시 `git fetch --all --prune`를 실행했다. 원격 `dev-b/week-2026-11-23`, `codex/dev-a-p0-20261120`, `codex/dev-a-p0-continue`에는 시작점 기준 미병합 커밋이 없었다. 로컬의 `design/claude-reconstruction` 워크트리도 확인했으며 원격 미병합 변경은 발견하지 못했다. 보존된 이전 stash는 적용하지 않았다.
- 기준 SHA의 GitHub checks: `checks` 성공, `migrations` 실패. 이 변경 커밋 후 새 CI가 끝나기 전까지 CI 전체 성공은 주장하지 않는다.
- 운영 도메인은 Vercel `ad-me` 프로젝트에 연결되어 있다. 당시 기존 배포는 오래된 SHA였고 `/brands`는 404를 반환했다. 이번 변경 배포 후 이를 재확인한다.

## 기존 요구사항별 독립 상태

| 요구 영역 | 확인 상태 | 이번 조치 / 남은 확인 |
|---|---|---|
| 실제 광고주·모집 캠페인과 기획 예시 구분 | 개선 | 허구의 상품/브랜드 캠페인은 기획 예시이고 모집 종료로 표시. 실제 고객이나 결제 회원으로 가장하는 데이터를 만들지 않음. |
| 홈/캠페인 이미지 | 수정 | 합성 인물 이미지를 제거하고 Unsplash 참고 이미지로 교체. 출처·저작자·링크·라이선스를 `docs/licenses/stock-images.json`에 기록. 모바일 레이아웃의 로컬 캡처와 배포 후 스모크는 별도 확인. |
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
7. Vercel Production의 `ADME_PRODUCTION_SCHEMA_SHA256`을 매니페스트 `productionSchemaFingerprint`로 갱신했다. 비밀값은 이 문서와 콘솔에 남기지 않았다.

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

## 배포 후 갱신할 항목

- 원격 main SHA와 GitHub CI 각 job 결과
- Vercel Production Deployment SHA와 별칭 연결
- `https://be-celeb.org/`, `/creators`, `/jobs`, `/brands`, `/pricing`, `/robots.txt` HTTP 결과
- 실제 데스크톱/모바일 캡처와 브라우저 콘솔
- 실패 시 수정·재검증 결과

## 남은 출시 제한

- 상용 라이브 결제 판매는 승인 근거가 별도 확인되지 않아 출시 완료로 처리하지 않는다. 기존 내부 TEST 결제 경로도 실판매처럼 표현하면 안 된다.
- 대량 YouTube 수집, 정책 약정/쿼터, 채널 소유권, Local AI worker, 모니터링/알림, 이메일 end-to-end, 실제 두 계정 실시간 채팅은 각각의 실운영 증거가 필요하다.
- 회원이 아닌 가상의 광고주/인플루언서를 실재 고객처럼 공개하거나, 가상 캠페인을 계속 모집 중인 실제 광고처럼 표기하는 것은 학교 시연이라도 허위 표시가 될 수 있어 하지 않는다.
- 따라서 이 보고서의 “통과”는 표시된 해당 테스트/SQL에 한정된다. 제품 전체의 무결점 또는 상용 출시 승인을 뜻하지 않는다.
