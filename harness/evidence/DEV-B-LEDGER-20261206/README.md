# DEV-B 장부 정리 (2026-12-06)

`harness/handoff/runtime-status.json`에서 DEV-B 담당 OPEN 32건을 각 티켓의 기존 증빙과 현재 코드의 CI 결과로 다시 판정했다. 코드 변경은 없다.

## 근거
- 기준 소스: `1c4e0a01334e321a681082463a0b13e616167525` (PR #4 브랜치 `dev-b/be-celeb-prototype`).
- CI `AD Me validation` 실행 47374092346(push)·47374102019(pull_request): 두 실행 모두 success.
  - `checks`: lint·typecheck·vitest 전체·build 통과.
  - `migrations`(`tests/ci-db.sh`): 빈 로컬 Supabase에 전체 마이그레이션과 `docs/handoff/pending-sql` 적용 → E2E 280·279 통과(재시도 통과 flaky 1·2: recommendation-policy, privacy-session, proposal-cancel), 건너뜀 7(CI에서 의도적으로 건너뛰는 account-email·free-campaign-journey 등) → DB 직접 테스트 28종 전부 PASS → 복구 훈련 PASS.
- 범위: 격리 로컬 DB와 합성 데이터만이다. 운영 DB·운영 URL·실제 공급자(Toss·메일·YouTube) 검증은 하지 않았고 주장하지 않는다.

## 판정
LOCAL_VERIFIED는 "구현과 격리 로컬 검증 완료, 외부·운영 게이트 남음"이며 DONE/VERIFIED가 아니다.

| 티켓 | 새 상태 | 현재 코드에서 통과한 테스트 | 남은 게이트(기존 증빙 기준) |
|---|---|---|---|
| D006 | LOCAL_VERIFIED | analytics.mjs, e2e/analytics | 운영 DB 적용 |
| D011 | LOCAL_VERIFIED | onboarding.test, e2e/onboarding | 운영 배포 후 확인. 이전 증빙의 `src/app/dashboard/page.tsx`는 `(hub)/page.tsx` 체크리스트로 바뀌었고 같은 테스트가 통과 |
| D015 | LOCAL_VERIFIED | consent.mjs, e2e/consent | 운영 DB 적용, 실제 메일 발송(U007) |
| D026 | LOCAL_VERIFIED | profile-fields.mjs, e2e/profile-fields, matching·creator-public-profile 단위 | 운영 DB 적용 |
| D027 | LOCAL_VERIFIED | uploads.mjs, uploads.test, e2e/uploads | 운영 Storage 버킷·정책(U004/U006) |
| D032 | LOCAL_VERIFIED | similar.test, e2e/similar | 운영 배포 확인 |
| D033 | LOCAL_VERIFIED | search.mjs, youtube-directory-api·search 단위, e2e/sequential-dev-a(D033)·service | 운영 데이터 회귀, 운영 규모 성능 |
| D036 | LOCAL_VERIFIED | lists.mjs, lists-public-refs.mjs, e2e/lists | 운영 DB 적용(U004) |
| D038 | LOCAL_VERIFIED | csv-import.test, e2e/csv-import | 운영 배포 확인 |
| D040 | LOCAL_VERIFIED | notes.mjs, e2e/compare | 운영 DB 적용. 팀 메모는 범위 밖(본인 메모만) |
| D044 | LOCAL_VERIFIED | matching.test(+스냅샷), e2e/matching-policy·sequential-dev-a(D044) | 실제 출처·동의 데이터 회귀 |
| D046 | LOCAL_VERIFIED | feedback.mjs, matching-eval.test, e2e/match-feedback | 운영 DB 적용·배포 |
| D052 | LOCAL_VERIFIED | notifications.mjs, e2e/notifications | 운영 두 역할 실시간 수신(U005/U019) |
| D053 | LOCAL_VERIFIED | email-outbox.mjs, email.test, e2e/unsubscribe | 실제 메일 공급자(U007/U006) |
| D056 | LOCAL_VERIFIED | pipeline.test, e2e/pipeline | 운영 배포 확인 |
| D058 | LOCAL_VERIFIED | reports.mjs, admin-support·reviews 단위, e2e/reports·safety | 운영 DB 적용. 이전 증빙의 "DEV-A 합의 대기"는 2026-12-04 팀장 확인(DEV-A 협의 불필요)으로 해소, 추천안(공존) 유지 |
| D061 | LOCAL_VERIFIED | selection-review.mjs, e2e/selection-review | 운영 DB 적용 |
| D062 | LOCAL_VERIFIED | contact-guard.mjs, safety.mjs, e2e/safety | 운영 배포 확인 |
| D063 | LOCAL_VERIFIED | ops-metrics.mjs, e2e/help | 운영 DB 적용 |
| D069 | LOCAL_VERIFIED | usage-ledger.mjs, e2e/entitlements | 실제 TEST 결제(D066), DEV-A D067 |
| D072 | LOCAL_VERIFIED | fees.test, test-cancel.mjs | 운영 배포 확인 |
| D077 | LOCAL_VERIFIED | web-security.test, e2e/csp | CSP 상태에서 Toss 결제창 실제 확인(U015/U006) |
| D078 | LOCAL_VERIFIED | log-redaction·secret-scan·email 단위 | 운영 키 교체·배포 로그 검사(U006) |
| D079 | LOCAL_VERIFIED | retention.mjs, privacy-retention·account-deletion-contract 단위, e2e/retention, 복구 훈련 | 운영 DB 적용, 정기 실행(cron), 실제 백업 복구 |
| D083 | LOCAL_VERIFIED | seo.test, e2e/seo | 운영 URL robots·sitemap(D088) |
| D086 | LOCAL_VERIFIED | ops.mjs, observability·alert-drill 단위, e2e/health | 외부 알림 연결(U018) |
| D017 | BLOCKED_EXTERNAL | ingestion-policy.test | U001 약관·권리 검토 전까지 YouTube·TikTok 정책 pending, 실제 수집 근거 없음 |
| D023 | BLOCKED_EXTERNAL | tiktok.test | U013 TikTok 앱 승인, DEV-A D018 |
| D066 | BLOCKED_EXTERNAL | e2e/billing-fail(키 없는 경로만) | 로컬 Toss TEST 키 없음(U015/U019). 2026-11-30 운영자 TEST 결제 1건 DONE 기록은 있으나 이 티켓의 로컬 완주 검증은 아님 |
| D068 | BLOCKED_EXTERNAL | test-cancel.mjs, e2e/billing-cancel(키 없는 경로) | 실제 Toss TEST 취소(U015/U006) |
| D088 | PARTIAL_VERIFIED | release-smoke.test | 2026-11-30 운영 스모크·TEST 결제 확인 기록 있음. 배포 커밋 독립 확인과 이번 PR 배포 후 재검증 남음 |
| D070 | OPEN 유지 | 해당 테스트 없음 | HOT 부스트가 `9e535ca`에서 판매 종료되고 promotion 테스트·슬롯이 제거됨. 티켓 폐기 또는 범위 변경은 팀 결정 필요 |

## 바뀌지 않은 것
- 기존 LOCAL_VERIFIED 8건, PARTIAL_VERIFIED 5건, DEV-A 항목은 건드리지 않았다.
- 이전 증빙 파일은 수정하지 않았다.
