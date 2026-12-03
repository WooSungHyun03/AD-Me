#!/usr/bin/env bash
# Registers the Google OAuth client with the production project and redeploys.
# Run this yourself: the client ID and secret are typed here (secret hidden) and never stored in the repo.
#   scripts/setup-google-oauth.sh          register the values, redeploy, then check
#   scripts/setup-google-oauth.sh --check  only check whether production is ready
set -euo pipefail
SITE="${SITE:-https://be-celeb.org}"
SCOPE=(--scope team_DZjzOMGaSURMH3q0KktVzcUJ)

check() {
  local body
  body="$(curl -fsS "$SITE/api/youtube/oauth/status")" || { echo "상태 확인에 실패했습니다: $SITE"; return 1; }
  echo "$body"
  if grep -q '"configured":true' <<<"$body"; then
    echo "OK: Google 본인인증이 켜져 있습니다. 크리에이터가 /settings/youtube 에서 사용할 수 있어요"
  else
    echo "아직 설정되지 않았습니다 (배포가 끝나기까지 1~2분 걸릴 수 있어요)"; return 1
  fi
}

if [[ "${1:-}" == "--check" ]]; then check; exit $?; fi

echo "Google Cloud 콘솔에서 만든 웹 애플리케이션 OAuth 클라이언트 값을 입력하세요."
echo "승인된 리디렉션 URI가 아래와 정확히 같아야 합니다:"
curl -fsS "$SITE/api/youtube/oauth/status" | sed -n 's/.*"redirectUri":"\([^"]*\)".*/  \1/p'
read -r -p "클라이언트 ID: " client_id
read -r -s -p "클라이언트 보안 비밀(입력해도 보이지 않아요): " client_secret; echo
[[ -n "$client_id" && -n "$client_secret" ]] || { echo "두 값 모두 필요합니다"; exit 1; }

put() { # add, or update when the variable already exists
  printf '%s' "$2" | npx --yes vercel@latest env add "$1" production "${SCOPE[@]}" >/dev/null 2>&1 ||
  printf '%s' "$2" | npx --yes vercel@latest env update "$1" production --yes "${SCOPE[@]}" >/dev/null
}
put GOOGLE_OAUTH_CLIENT_ID "$client_id"
put GOOGLE_OAUTH_CLIENT_SECRET "$client_secret"
unset client_id client_secret
echo "환경 변수를 등록했습니다. 새 배포를 시작합니다..."
npx --yes vercel@latest redeploy "$SITE" "${SCOPE[@]}" || echo "자동 재배포에 실패했어요. Vercel 대시보드 > Deployments 에서 최신 배포를 Redeploy 해주세요"
for _ in $(seq 1 30); do sleep 10; if check; then exit 0; fi; done
echo "시간 안에 확인하지 못했어요. 잠시 후 'scripts/setup-google-oauth.sh --check' 로 다시 확인해주세요"; exit 1
