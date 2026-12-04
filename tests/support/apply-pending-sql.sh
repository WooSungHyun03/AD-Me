#!/usr/bin/env bash
# The app depends on SQL kept outside supabase/migrations (docs/handoff/pending-sql, see STATUS.md), so every
# disposable local DB rebuilt from migrations needs it too. 0014 is superseded by 0018; 0015 seeds example
# advertisers that reference hosted-only product rows.
set -euo pipefail
cd "$(dirname "$0")/../.."
for f in docs/handoff/pending-sql/2026*.sql; do
  case "$f" in *900014_*|*900015_*) continue ;; esac
  docker exec -i "${ADME_DB_CONTAINER:-supabase_db_AD-Me}" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -qAt < "$f" > /dev/null
done
