# AD Me 통합 검수 — 2026-11-29

## 판정

**NO-GO — 신버전 운영 반영 및 유료 출시 미완료.** 로컬 코드의 여러 결함은 수정했고 격리 환경에서 테스트했다. 그러나 운영 사이트는 `origin/main`의 현재 코드와 일치하지 않으며 운영 DB 백업 및 39개 이상 미적용 마이그레이션의 안전한 적용 증거가 없다. Figma OAuth도 사용할 수 없어 전체 원본 대조를 완료하지 못했다. 이 상태로는 배포 완료 또는 상용 출시라고 판단할 수 없다.

## 검토 기준 및 티켓 상태

- 최신 검토 기준: `origin/main` `68a5460547edbf82afa6357a48224ce609c1dc03`에서 시작했고, 정리 중 추가된 문서 전용 D071 증빙 커밋 `9651901`도 통합했다.
- 원장에는 DEV-A 36건, DEV-B 47건, 운영 32건, 총 115건이 기록되어 있다. 원장 기존 분류는 `TESTED 66`, `VERIFIED 2`, `IN_PROGRESS 18`, `BLOCKED 29`다. TESTED는 이전 티켓의 지정된 격리 증빙만 뜻하며 운영 인증이 아니다.
- 티켓 전부의 완료 표시는 코드·운영환경에서 하나씩 재현하지 않았다. 이 문서는 2026-11-29에 직접 재실행한 검사와 확인 가능한 외부 상태를 분리한다. 원장 상태를 이 보고서만으로 승격하지 않는다.
- 최신 `main`에는 D071 팀 역할·초대 취소·캠페인 연동, D084 Hydration 및 복구 드릴 수정이 포함되어 있다. 이를 반영해 최신 main 위에서 로컬 검수를 시작했다.

## 직접 재현한 운영 문제

| 구역 | 확인 결과 | 의미 |
|---|---|---|
| 공개 웹 | `/`, `/creators`, `/pricing`, `/dashboard`, `/api/health`, `/api/creators?limit=1` 모두 HTTP 200 | 페이지 접근은 되지만 기능이 정상이라는 증거는 아니다. |
| 공개 크리에이터 API | `total: 0`, 빈 목록 | 운영에는 현재 검색 가능한 공개 크리에이터가 없다. |
| 운영 요금제 문구 | `/pricing` HTML에 `무료 베타` 2회 | 소스 수정은 했지만 해당 수정이 아직 운영에 반영되지 않았다. |
| 아이콘 | `/favicon.ico`, `/apple-touch-icon.png`, `/site.webmanifest` 모두 404 | 운영 favicon은 아직 누락 상태다. 이번 변경에 로고 파생 favicon과 manifest를 추가했다. |
| 운영 코드/DB | 공개 운영 앱은 최신 main보다 뒤처져 있고 릴리스 패킷은 DB 백업 후 39개 migration 적용을 요구 | 배포 및 DB 변경을 보류해야 한다. |
| GitHub CI | 최신 main의 여러 검증 실행이 진행 중이었고, 실패한 실행은 Playwright 보존기간 테스트가 현재 정책 파일에 없는 “종료 후 3년”을 기대했다. | 현재 개인정보 정책은 기간 미확정이라고 명시한다. E2E를 승인되지 않은 기간을 요구하지 않고 현재 공개 고지/가로 넘침을 확인하도록 수정했다. 수정 커밋의 GitHub CI는 아직 실행 전이다. |

## 이번 로컬 수정

- Figma 퍼플·라벤더 색 토큰을 공통 테마와 시장 화면에 적용하고 초록/라임 잔재의 상당수를 정리했다. 의미 상태의 성공 색은 보존했다.
- 홈페이지 Hero 제목을 어두운 고대비로 바꿨다. 데스크톱 Playwright 캡처에서 제목과 이미지가 읽히며 주 인물 얼굴이 보인다. 캡처는 `output/playwright/home-desktop.png`, 모바일은 `output/playwright/home-mobile.png`에 있다. 이는 Figma 원본과의 전수 비교가 아니다.
- SSR 인증 프로필을 헤더에 전달하고 세션 변경 시 사용자·역할 메뉴를 동기화하는 API/UI를 추가했다. 로그아웃, 워크스페이스·알림 메뉴를 포함한다.
- 로고를 바탕으로 favicon, Apple Touch Icon, Web App Manifest를 추가했다.
- 공개 요금제의 `무료 베타` 문구를 일반 기본 이용 문구로 교체하고 운영에서 테스트 결제 상품 노출을 막는 기존 service-mode gate를 유지했다. 라이브 가격/판매 조건은 승인되지 않았으므로 판매 준비 완료로 표시하지 않는다.
- 캠페인 결과물 검토 폼의 Hydration 이전 입력 손실을 방지하고, 로컬 E2E가 인증 요청 제한에 걸리던 문제를 격리 QA 전용 rate-window reset으로 수정했다. reset 도구는 `dev-a-db` 컨테이너만 사용한다.
- 로컬 Supabase TLS 프록시의 WebSocket 업그레이드 처리 및 E2E 테스트 격리 보조를 보완했다.

## 자동화 검증

| 검사 | 결과 |
|---|---|
| `npm run typecheck` | 통과 |
| `npm run lint` | 통과 |
| `npm test` | 100개 파일, 609개 테스트 통과 |
| 로컬 보안/권한 검사 | 14/14 통과 (격리 DB: 관리자·RLS·테넌트·연락처 권한) |
| `python3 harness/secret_scan.py` | 2,023개 파일 검사, 비밀키/비공개 파일 패턴 없음 |
| `python3 harness/migration_check.py` | 144개 migration 정적 검사 통과 |
| Playwright 전체 | 수정 후 230개 중 226 통과, 4 건너뜀, 실패 0 (`12.2m`). 재사용 QA 계정의 rate-window 소진을 막기 위해 명시적 `ADME_LOCAL_QA=1` 및 Supabase loopback이 동시에 확인될 때만 로컬 E2E 서버가 budget RPC를 생략한다. 운영 호출과 DB quota 로직은 유지된다. |
| Production build | `npm run build` 성공, 98 라우트 타입 검사/생성 완료 |
| Local security | `npm run test:security:local` 14/14 통과 (관리자 MFA, 서비스 권한, 계정·캠페인·연락처 격리 및 권한 거부) |

## 페이지 검증 범위

- 전체 로컬 브라우저 E2E: 데스크톱·모바일 프로젝트에서 230개 사례를 실행했다. 이전 요약 기준 225 pass, 1 fail, 4 skipped였고 실패는 공유 로컬 Auth rate-window 잔존이었다. 로컬 전용 reset을 추가하고 실패 테스트는 별도 통과했다. 수정 후 전체 회귀 결과가 나올 때까지 전체 E2E를 통과 처리하지 않는다.
- 홈: 이전 운영 화면 [before](../../harness/evidence/FINAL_AUDIT_20261129/production-home-before.png), 수정 후 [데스크톱](../../harness/evidence/FINAL_AUDIT_20261129/home-desktop.png), [모바일](../../harness/evidence/FINAL_AUDIT_20261129/home-mobile.png) 캡처를 저장했다. 퍼플/라벤더 테마, Hero 헤드라인 대비, 20% 이미지 포지션 및 모바일 인물 전체 노출을 직접 확인했다.
- 검색/목록, 결제 경계, 캠페인, 채팅, 운영 보안: E2E와 기존 격리 DB 테스트 범위만 확인했다. 운영 데이터 저장·실계정 시나리오는 아님.
- 실제 Figma 49개 페이지 프레임 전수 렌더 대조는 수행하지 못했다. 기존 매핑은 49 프레임, 상태는 verified slice 9 / partial 28 / pending 12. Figma 연동 OAuth가 `UNAUTHORIZED`였으며 실제 MCP 세션을 열지 못했다.

## 데이터, AI, 결제, 계정

- 운영 YouTube Creator API가 현재 `total: 0`을 반환하므로 운영 크리에이터 수집은 **0명 확인**이다. 1,000명 수집이나 운영 DB 입력은 수행하지 않았다. API 키가 있어도 YouTube API 정책에 맞는 30일 이내 갱신·삭제와 필요한 소유자 권한을 갖춘 수집 경로가 확인되지 않았다.
- 요청한 채널 handle을 공식 API에서 조회했을 때 제공된 한글 핸들과 철자가 다른 후보가 반환됐다(후보 ID `UCbj1sqhh79HkqImBUQ3rU2Q`, 제목 `궤변 브레이커`). 소유자가 같은지 확인할 수 없어서 계정에 연결하거나 인증된 채널로 표시하지 않았다. 본인 소유권은 정식 OAuth로 확인되어야 한다.
- Local AI는 RTX 4080 16GB에서 Ollama와 `qwen3:1.7b-q4_K_M`, `embeddinggemma:latest`가 로컬 서비스로 실행되고, 합성 추론 HTTP 200을 확인했다. Vercel 운영에서 동일 모델 추론이 동작한다는 증거는 없으며 운영 통합으로 세지 않는다.
- 검증용 여러 HOT 멤버십, 30개 광고주 계정, 100개 캠페인은 운영 DB에 만들지 않았다. 거짓 결제/사칭 공고 금지와 운영 DB 백업 미확보 때문이며 격리 데이터 생성도 이번 세션에서 완료하지 않았다.
- 신규 광고주 계정을 만들지 않았다. 운영자는 공개 가입 화면에서 본인이 계정과 비밀번호를 생성해야 하며, 임의 초기 비밀번호를 만들어 전달하지 않는다.
- 실제 Toss TEST 승인 및 환불·중복 승인 확인은 이 감사에서 수행하지 않았다. 운영 판매는 비활성 정책을 유지해야 한다. 상용 상품 가격도 최종 승인된 정책이 아니다.

## 운영 DB 및 배포 차단

- Supabase 프로젝트 `ivtdfioypmzknlhinstg`는 CLI에서 ACTIVE_HEALTHY로 확인됐다. CLI 계정은 프로젝트 목록만 읽을 수 있었고, 운영 DB 연결 암호/URL 또는 대시보드 복구 백업 증거가 없었다.
- `docs/handoff/release-20261129/RELEASE_PACKET.md`는 DB 버전 `20261123100029`에서 `20261129104923`까지 39 migration이 더 필요하다고 기록한다. 이 감사는 원격 DB 원장에 직접 연결해 현재 행을 재조회하지 못했다.
- 운영 백업을 직접 만들거나 복구 테스트를 실행하지 않았으며, DB migration/app 배포를 하지 않았다. 파일 패킷은 백업 파일 또는 복원 가능한 대시보드 백업을 적용의 필수 선행조건으로 둔다.
- 운영 Vercel이 여전히 오래된 UI와 favicon 404를 제공해 이번 변경은 실제 서비스에 반영되지 않았다. GitHub Actions는 검증 전용으로 확인되었고 Vercel CLI 프로젝트 연결이나 성공한 최신 배포도 입증되지 않았다.

## 출시 상태와 남은 조건

1. 운영자는 Supabase에서 복원 가능한 백업의 시각·상태를 확인하거나 비밀정보를 저장소 밖의 기존 `.external-setup.local.env` 파일 `ADME_PRODUCTION_DATABASE_URL`로 제공해야 한다. 그 후에만 읽기 전용 migration preflight, 백업, 릴리스 패킷 절차를 재개한다.
2. 수정된 보존정책 E2E와 로컬 rate-window 보정이 들어간 커밋을 push한 뒤 GitHub CI가 성공해야 하며, 이 감사 세션의 전체 Playwright와 production build도 통과해야 한다.
3. Figma OAuth를 연결해야 49페이지 디자인 전수 비교를 완료할 수 있다.
4. 운영 YouTube API의 적법한 quota·정책과 채널 소유자 동의를 검증한 뒤 수집을 점진적으로 활성화한다. 구독자 등 비인가 데이터는 API 정책상 최신 데이터로 30일 이내 갱신하거나 삭제한다. 자세한 정책: [YouTube API Developer Policies](https://developers.google.com/youtube/terms/developer-policies), [Derived Metrics Policy](https://developers.google.com/youtube/terms/derived-metrics-policy).
5. 실제 라이브 결제 계약/운영 상점 및 사업/환불 고지가 준비되기 전에는 유료 판매와 고객용 구매 버튼을 활성화하지 않는다.

**최종 결론:** 이 수정은 코드·격리 테스트 검증이며 운영 배포가 아니다. 운영 배포 SHA는 확인되지 않았다. 코드 검수 커밋은 `4059a80d2477cf49008a3e5d551b34e2cb03bfde`다. 백업/DB 승인, 운영 Figma 대조, CI 및 실제 운영 smoke 확인 전 출시 불가.

## Push 이후 확인 — 2026-11-29

- 구현/검수 커밋 `4059a80d2477cf49008a3e5d551b34e2cb03bfde`를 `origin/main`에 직접 push하고 `git ls-remote`로 원격 SHA가 일치함을 확인했다.
- GitHub Actions run `46263355162`는 확인 시점에 검증 진행 중이었다. 성공 여부를 이 보고서는 주장하지 않는다.
- Vercel GitHub status는 `Canceled by Ignored Build Step`으로 성공 응답을 냈다. `vercel.json`의 ignore command가 운영 migration fingerprint 승인값이 없거나 일치하지 않을 때 배포를 skip하도록 설계되어 있다.
- push 이후 운영 URL은 여전히 favicon 세 경로 404, 크리에이터 API total 0 및 요금제의 이전 공개 HTML을 반환했다. 따라서 운영 배포 SHA는 새 코드 SHA가 아니며, 운영 서비스 반영은 미완료다.
