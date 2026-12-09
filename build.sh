#!/usr/bin/env bash
set -euo pipefail
HERE=$(cd -- "$(dirname -- "$0")" && pwd)
ROOT=${1:-"$HERE/work/romcal"}
COMMIT=e41d89b4946e6f73ef927cc4a1c9ec084e9400a5
if [[ ! -d "$ROOT/.git" ]]; then
  mkdir -p "$(dirname "$ROOT")"
  git clone --no-checkout https://github.com/romcal/romcal.git "$ROOT"
  git -C "$ROOT" checkout --detach "$COMMIT"
fi
node --test "$HERE/apply.test.mjs"
node "$HERE/apply.mjs" "$ROOT"
cd "$ROOT"
npm ci --no-audit
npm run build
npm run typecheck -w=@internal/rite-roman1969
npm run test:without-coverage -w=@internal/rite-roman1969 -- --runInBand paris-local-corrections.test.ts
