# 배포 의존성·자산 출처 검토

## 패키지

[dependencies.csv](dependencies.csv)는 잠금 파일의 직접·간접·플랫폼별 항목 506개를 포함한다. 같은 패키지의 다른 버전과 설치 경로를 별도로 기록한다.

- `python -X utf8 scripts/inventory-licenses.py`로 잠금 파일과 정확한 설치 버전을 대조했다. `EXACT_INSTALLED_NOTICES` 393개와 패키지 내부 고지 파일 533개의 원문·SHA-256을 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)에 보존했다. [기계 판독 요약](inventory-summary.json)
- `NOTICE_UNVERIFIED`, `TARGET_ARTIFACT_UNVERIFIED` 113개는 출시 전 확인 대상이다. 현재 Windows 설치에 없는 Linux·다른 플랫폼 바이너리의 권리를 확인했다고 표시하지 않았다. 다른 버전의 라이선스를 누락 항목에 대입하지 않았다.
- npm 모듈을 저장소에 직접 반입하거나 수정한 기록은 없다. 아카이브에서 찾은 파일명과 별도로, 최종 배포 번들에 필요한 라이선스와 고지 본문이 포함되는지 확인해야 한다.
- MIT·ISC·BSD 계열 항목은 재배포 시 원문과 저작권 고지를 유지한다. Apache-2.0 항목은 해당 LICENSE와 제공된 NOTICE 및 수정 고지를 확인한다. MPL 항목과 LGPL 표기가 있는 libvips 계열은 실제 배포물에 포함되는 형태와 별도 의무를 확인한 뒤 반출한다.
- Supabase Edge Function의 별도 Deno import `npm:@supabase/supabase-js@2`는 이 npm 잠금 파일 범위 밖이다. Edge 배포에 들어가는 정확한 버전과 번들 고지는 별도로 확인한다.

## 자산 및 데이터

| 자산 | 출처와 변경 | 사용 및 배포 검토 |
|---|---|---|
| `assets/brand/ad-me-logo.png`, `public/brand/ad-me-logo.png` | 프로젝트 제공 원본. 두 파일의 SHA-256 동일 | 프로젝트 브랜드 표시용. 제3자의 재사용 허락 범위는 확인 필요 |
| `public/brand/ad-me-logo-trimmed.png`, `ad-me-symbol.png`, `ad-me-wordmark.png` | 제공 로고의 표시용 크롭 | 원본과 동일한 검토 범위. 별도 일반 사용 라이선스 부여 기록 없음 |
| `public/favicon.ico`, `public/apple-touch-icon.png`, `public/brand/ad-me-symbol-purple.png` | Figma 원본 `public/brand/figma/logo.png`의 심볼에서 파생한 퍼플 브라우저 아이콘. `scripts/generate-brand-icons.mjs`로 재생성 | 프로젝트 브랜드 표시용. 원본과 동일한 권리 검토 범위 |
| `public/site.webmanifest` | 앱 표시 이름·아이콘 경로를 기록한 프로젝트 메타데이터 | 프로젝트 코드 |
| `public/brand/figma/logo.png` | Figma 원본 로고(SHARED_CONTRACT 지정), 2026-11-24 `59306d6` 반입. 제공 원본과 별도 파일 | 프로젝트 브랜드 표시용. 일반 재사용 라이선스 부여 기록 없음 |
| 이전 `public/brand/figma/hero.png`, `public/brand/figma/editorial.png`, `public/brand/figma/creator-editorial.png` → `assets/archive/figma/hero.png`, `assets/archive/figma/editorial.png`, `assets/archive/figma/creator-editorial.png` | Figma 시안에서 2026-11-24 `59306d6` 반입한 인물 사진형 이미지. 촬영·스톡·생성 여부, 저작권자, 초상권 동의 기록 없음 | RIGHTS_UNVERIFIED · 2026-11-30 공개 디렉터리와 모든 화면에서 제거하고 원본 바이트를 보관. 출처 확인 전 재사용 금지 |
| `public/campaigns/stock/beauty.webp`, `public/campaigns/stock/tech.webp`, `public/campaigns/stock/travel.webp`, `public/campaigns/stock/education.webp` | Unsplash 사진 페이지에서 내려받아 Sharp로 1280×800 WebP 최적화. 원본 URL·작가·페이지는 [자산 출처 원장](./stock-images.json)에 기록 | Unsplash License의 상업적 사용 허용 범위에 따라 사용. 제품·브랜드의 실제 사진으로 표현하지 않고 화면에 “참고 이미지” 표시. 출처 링크 제공 |
| `public/photos/hero-creator.webp`, `public/photos/auth-studio.webp`, `public/photos/creator-filming.webp`, `public/photos/brand-desk.webp`, `public/campaigns/stock/fashion-2.webp`, `public/campaigns/stock/food-2.webp`, `public/campaigns/stock/fitness-2.webp`, `public/campaigns/stock/home-2.webp` | 2026-12-01 StockSnap·rawpixel의 CC0/퍼블릭 도메인 실제 사진을 내려받아 Sharp WebP로 크롭·압축. 원본 주소와 작가는 [자산 출처 원장](./stock-images.json) | CC0·PDM. 홈·로그인·캠페인의 분위기 사진이며 특정 회원·브랜드·상품으로 표현하지 않는다. 인물의 추천·보증으로 해석되는 문구를 붙이지 않는다 |
| `public/brands/apparel.webp`, `public/brands/bakery.webp`, `public/brands/beauty.webp`, `public/brands/bicycle.webp`, `public/brands/camping.webp`, `public/brands/coffee.webp`, `public/brands/education.webp`, `public/brands/eyewear.webp`, `public/brands/fashion.webp`, `public/brands/fitness.webp`, `public/brands/food.webp`, `public/brands/fruit.webp`, `public/brands/gaming.webp`, `public/brands/home.webp`, `public/brands/kitchen.webp`, `public/brands/perfume.webp`, `public/brands/pet.webp`, `public/brands/running.webp`, `public/brands/tech.webp`, `public/brands/travel.webp`, `public/campaigns/stock/apparel.webp`, `public/campaigns/stock/bakery.webp`, `public/campaigns/stock/bicycle.webp`, `public/campaigns/stock/camping.webp`, `public/campaigns/stock/coffee.webp`, `public/campaigns/stock/eyewear.webp`, `public/campaigns/stock/fruit.webp`, `public/campaigns/stock/gaming.webp`, `public/campaigns/stock/kitchen.webp`, `public/campaigns/stock/perfume.webp`, `public/campaigns/stock/pet.webp`, `public/campaigns/stock/running.webp` | 2026-12-02 StockSnap·rawpixel CC0/퍼블릭 도메인 실제 사진을 WebP로 크롭·압축. 원본 주소와 작가는 [자산 출처 원장](./stock-images.json) | CC0·PDM. 광고주·캠페인의 분위기 사진이며 실제 상품·브랜드 사진으로 표현하지 않는다 |
| `public/brand-logos/barunfit-health.svg`, `public/brand-logos/cheonggwadam-farm.svg`, `public/brand-logos/daon-cosmetic.svg`, `public/brand-logos/darin-coffee.svg`, `public/brand-logos/dodam-kitchenware.svg`, `public/brand-logos/gaon-travel.svg`, `public/brand-logos/h1-tech.svg`, `public/brand-logos/hangyeol-food.svg`, `public/brand-logos/hyangon-perfume.svg`, `public/brand-logos/lucen-eyewear.svg`, `public/brand-logos/lumino-living.svg`, `public/brand-logos/milon-bakery.svg`, `public/brand-logos/modernrobe.svg`, `public/brand-logos/moment-games.svg`, `public/brand-logos/pedallink.svg`, `public/brand-logos/pogeun-petcare.svg`, `public/brand-logos/sodam-fabric.svg`, `public/brand-logos/solsup-outdoor.svg`, `public/brand-logos/stepup-sports.svg`, `public/brand-logos/studyon.svg` | 2026-12-02 이 저장소가 직접 만든 원본 플랫 SVG(기하 도형 심볼). `scripts/generate-brand-logos.mjs`로 재생성. 외부 이미지·실제 기업 상표를 사용하지 않음 | 예시 광고주 20곳의 로고. 가상 기업 표시이며 저작권은 프로젝트에 있고 제3자 권리 없음 |
| 삭제한 `public/brand/generated/*.webp`, `public/campaigns/showcase/*-v1.webp` | 2026-11-30 생성형 이미지 | 실제 회원·제품과 혼동할 수 있어 배포에서 제거 |
| `fixtures/*.demo.json`, `supabase/seed.sql`의 시연 자료 | 프로젝트가 만든 가상 자료 | DEMO 표시와 가상 인물·캠페인·이력 구분을 유지 |
| 아이콘과 글꼴 | Lucide 의존성, 로컬 시스템 글꼴 스택 | Lucide는 잠금 버전의 고지 확인 필요. 외부 웹폰트 파일은 번들에서 식별되지 않음 |
| 크리에이터 SNS 및 포트폴리오 | 이용자가 제출하는 원본 링크 | 동의 받은 공개 링크만 표시. 외부 콘텐츠 복사·재배포는 별도 허가 확인 |
| YouTube 삽입 재생 | 이용자가 요청한 공식 플레이어 | 재생 가능 콘텐츠 원본 링크 제공. 영상, 썸네일, 지표 사본을 저장하지 않음 |

실제 공급원 데이터를 출시 자산 목록에 추가할 때는 정확한 제공자·권리 근거·허용 필드·보존 정책을 D017 및 해당 U 증거와 함께 기록한다. 권리 근거 및 고지 본문이 확인되지 않은 신규 자산은 검토가 끝날 때까지 반출을 보류한다.

[Open Source Initiative 라이선스 목록](https://opensource.org/licenses/) · [YouTube 공식 플레이어](https://developers.google.com/youtube/player_parameters)
