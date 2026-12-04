# QA 발견 사항 — 2026-12-04 예외 입력·광클 테스트

로컬 dev 서버 + 로컬 Supabase(`supabase_db_AD-Me`), Playwright(Chrome) 자동 조작. 브랜치 `dev-b/be-celeb-prototype` @ `a52210a`.
크래시·무응답·XSS·권한 우회는 발견되지 않음. QA-001·002는 2026-12-04 수정함(아래 '조치' 참조).

## QA-001 선정 검토 "항목 추가" 더블클릭 시 중복 생성 — 우선순위 1

- 위치: `src/components/selection-review.tsx` `ChecklistEditor` (항목 추가 → `POST /api/notes/checklist`)
- 재현: 본인 캠페인 상세 → 선정 검토 → 항목 입력 → "항목 추가" 더블클릭
- 결과: 같은 label의 `review_checklist_items` 2행 (5연타 시 5행). 일반 더블클릭으로 매번 재현.
- 원인: 버튼에 진행 중(busy) 상태가 없어 클릭마다 요청 전송. 서버에도 중복 방지 없음.
- 영향: 체크 항목이 늘어 선정 승인 조건이 불필요하게 늘어남.
- 수정 방향: 요청 중 버튼 비활성화(ref 기반 가드) + 서버 측 동일 label 중복 방지 검토.

## QA-002 "캠페인 저장" 빠른 연타 시 캠페인 중복 생성 — 우선순위 2

- 위치: `src/components/campaign-form.tsx` `submit()` (41–86행) → `POST /api/campaigns`
- 재현: `/campaigns/new` 작성 후 "캠페인 저장" 버튼을 매우 빠르게 5회 클릭
- 결과: 같은 제목 캠페인 4개 생성. 일반 더블클릭(3회 시도)은 1개로 정상.
- 원인: `pending` state가 렌더에 반영되기 전 클릭이 모두 제출됨. API에 멱등 키 없음.
- 영향: 느린 네트워크·터치 연타 시 동일 캠페인 중복 공개 가능.
- 수정 방향: ref 기반 즉시 가드 + 요청별 멱등 키(clientKey) 서버 검증.

## 조치 (2026-12-04)

- QA-001·002: ref 기반 즉시 가드 추가(`selection-review.tsx`, `campaign-form.tsx`; 캠페인은 저장 성공 후 이동 중에도 잠금 유지). 재현 스크립트 재실행 결과 캠페인 5연타 1개(2회), 체크 항목 5연타·더블클릭 각 1개.
- 같은 유형: AI 초안 더블클릭 시 한도 이중 차감(`ai-studio.tsx`), 즐겨찾기 더블클릭 시 저장→해제 및 네트워크 오류 무응답(`catalog.tsx`), 프로필 삭제 네트워크·비JSON 응답 무응답(`profile-form.tsx`) 수정.
- QA-003 모집 인원 미적용: DEV-A·DEV-B가 `transition_proposal`을 각자 재정의해 적용 순서에 따라 한쪽 검사가 사라짐(로컬은 인원 제한·차단 확인·알림 이벤트 누락). `20261204000001_reconcile_function_overrides.sql`로 양쪽 규칙 병합, HOT 카탈로그·`moderate_entity`도 최종 정의 고정. 로컬 롤백 트랜잭션에서 정원 1 캠페인 두 번째 수락이 `capacity_full`로 거부됨을 확인. **호스티드 DB 적용은 USER 작업.**
- 미해결: 캠페인 폼에서 모집 마감·선정 인원 입력칸이 사라져 `tests/e2e/recruiting.spec.ts` 실패(병합 유실 추정). `tests/recruiting.mjs`는 동의 메타데이터·DEV-A 공개 절차 이전 픽스처라 실행 불가.

## 참고 (치명적 아님)

- `/campaigns/new` 작성 중 새로고침 시 입력값 유실, 이탈 경고 없음.
- 캠페인 텍스트에 NUL(`\u0000`) 포함 시 `POST /api/campaigns` 503 + "캠페인을 저장하지 못했습니다." — 입력 오류(422)로 안내하는 편이 정확.
