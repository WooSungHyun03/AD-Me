# AD Me 운영 QA 점검표 (재개용)

기준: https://be-celeb.org/ · 갱신: 2026-12-03 · 작업 브랜치는 origin/main(03221c0)으로 빨리감기 완료
(이전 브랜치는 main보다 50커밋 뒤처져 있어 운영과 코드가 달랐음 → 반드시 main 기준으로 수정)

상태: PASS(조작+결과 확인) / FAIL / BLOCKED(계정 필요) / TODO / WAIT(운영 재검증 대기)

## A. 공개 화면 (비로그인) — 스윕: 3 너비 × 28 URL, 캡처 `qa/shots/`
| ID | URL | 상태 | 비고 |
|---|---|---|---|
| P01 | / | PASS(로드·가로스크롤 없음) | 1440 PNG 직접 검수 완료 |
| P02 | /creators | PASS | 검색·무결과·구독자 필터·주제+정렬·상세 진입·뒤로가기 복원 조작 완료 |
| P03 | /creators/youtube, /creators/collab, /creators/registered | 로드만 확인 | 조작 TODO |
| P04 | /jobs (/campaigns → /jobs 리다이렉트) | 로드만 확인 | 390 PNG 확인(축소), 필터 조작 TODO |
| P05 | /brands, /collabs, /pricing, /recommendations(/explore 리다이렉트), /compare | 로드만 확인 | 조작 TODO |
| P06 | /about /help /privacy /terms /licenses | 로드만 확인 | |
| P07 | /login /signup /forgot-password | 로드만 확인 | 폼 검증 TODO |
| P08 | 상세: creators/youtube/[id], brands/[id], jobs/[id] | 로드만 확인 | 전체 링크 순회 TODO |
| P09 | /dashboard /chats /settings /admin (비로그인) | PASS | 모두 /login 으로 이동 |
| P10 | 없는 주소 | PASS | 404 화면 + 404 상태 |

## B. 역할별 (BLOCKED: 테스트 계정/로그인 필요)
인플루언서 · 광고주 · 관리자 전 항목, 캠페인 작성→지원→상태변경, Toss 테스트 결제, Google/YouTube 인증, 관리자 메뉴.

## C. 발견 사항
| ID | 심각도 | 내용 | 상태 |
|---|---|---|---|
| F01 | 낮음 | 브랜드명 링크(.discovery-text-link) 터치 높이 23px | 코드 수정함(미커밋), WAIT |
| F02 | 낮음 | /creators 상세에 목록으로 돌아가는 링크 없음(브라우저 뒤로가기는 정상) | TODO |
| F03 | 정보 | 콘솔: CSP가 eval 차단 알림 1건, 미사용 preload CSS 경고 2건 | 기능 영향 없음 |
| F04 | 정보 | 구독자 최소>최대 입력 시 두 값을 맞바꿔 적용(의도된 동작) | 버그 아님 |
| F05 | 정보 | /jobs 는 seo.ts 에서 의도적으로 색인 제외 | 버그 아님 |

## E. 한 계정 두 모드 (2026-12-03, 운영 검증)
| ID | 항목 | 상태 | 증거 |
|---|---|---|---|
| M01 | 가입 화면에 역할 선택 없음, 안내 문구 표시 (390/1440) | PASS | after_signup-one-account-390.png 직접 확인 |
| M02 | 헤더 전환 버튼으로 광고주→인플루언서 전환, 워크스페이스 메뉴 변경 | PASS | 사이드바: 지원·제안/일괄 발송/저장·후보/광고 이력 제출 |
| M03 | 인플루언서→광고주 복귀, 같은 경로 복귀 시 헤더 즉시 갱신 | PASS (수정 후) | 60c7bf0 배포 후 재검증 |
| M04 | 광고주 전용 화면(/campaigns/new, /brand/products)에서 인플루언서 모드일 때 전환 안내 | PASS | 전환 후 /campaigns/new 로 복귀 |
| M05 | 관리자 화면 접근 제한 | PASS | /admin: 관리자 권한이 필요합니다 |
| M06 | 자기 캠페인에 자기 지원 차단(DB 트리거) | 적용 확인 | proposals_no_self 활성; 실제 INSERT 거부 시험은 미실행 |
| M07 | 모바일 메뉴의 전환 버튼 | BLOCKED | Chrome 창이 390px로 줄지 않음(뷰포트 1854) |
| M08 | YouTube 채널 인증 | BLOCKED | /settings/youtube: 현재 채널 연결과 확인 요청을 제공하지 않습니다 (Google 인증 사용자 단계) |

## F. 수정 요약
| 심각도 | 내용 | 원인 | 파일 | 운영 재검증 |
|---|---|---|---|---|
| 낮음 | 워크스페이스 탭 줄 세로 스크롤바 | overflow-x:auto + margin-bottom:-1px | workspace.css | PASS |
| 낮음 | 브랜드명 링크 터치 높이 | 23px | marketplace-theme.css | 코드 반영, 모바일 미확인 |
| 중간 | 한 계정 두 모드 기능 | profiles.role 단일 값 | actions.ts, mode-switch.tsx, figma-navigation.tsx, auth-form.tsx, SQL 900021 | PASS |
| 중간 | 자기 제안 가능성(두 모드 도입 부작용) | proposal_allowed에 소유자 비교 없음 | SQL 900022 | 트리거 활성 확인 |
| 낮음 | 모드 전환 후 헤더가 이전 모드로 남음 | useState(initialUser) 1회 복사 | figma-navigation.tsx | PASS |
| 낮음 | 가입 동의 문구 단어 중간 줄바꿈 | word-break 기본값 | detail-v2.css | 배포됨, 재촬영 미실행 |
| 정보 | 배포 차단 원인: supabase/migrations 지문 | vercel.json ignoreCommand | SQL을 docs/handoff/pending-sql 로 이동 | PASS |

## G. Lighthouse (모바일, 운영)
/creators A11y100/BP100/SEO100 · /jobs 100/100/69(의도된 noindex) · /signup 100/100/66(의도된 noindex)

## H. 커버리지(현재)
공개 URL 28 × 3 너비 캡처 · 이미지 직접 검수 3장(홈 1440, /jobs 390, 가입 390) · 실제 조작: /creators 6 시나리오 + 모드 전환 6회 + 권한 3건 · 차단 2 · 미실행: 인플루언서 모드 모바일, 관리자 메뉴, 결제(TEST) 흐름, 캠페인 작성→지원 흐름, 성능 트레이스
