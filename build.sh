#!/usr/bin/env bash
set -euo pipefail
HERE=$(cd -- "$(dirname -- "$0")" && pwd)
COMMIT=$(tr -d '[:space:]' < "$HERE/romcal-revision.txt")
[[ "$COMMIT" =~ ^[0-9a-f]{40}$ ]] || { echo "Invalid Romcal revision" >&2; exit 1; }
CHECKOUT_ONLY=false
if [[ "${1:-}" == "--checkout-only" ]]; then CHECKOUT_ONLY=true; shift; fi
if ! $CHECKOUT_ONLY; then
  if [[ -d "$HERE/work/toolchain/bin" ]]; then
    export PATH="$HERE/work/toolchain/bin:$PATH"
    export npm_config_cache="${npm_config_cache:-$HERE/work/toolchain/npm-cache}"
  fi
  for tool in node npm; do
    if ! command -v "$tool" >/dev/null 2>&1; then
      echo "Outil manquant : $tool. Ajoutez Node.js 24 LTS et npm au PATH (voir README.md)." >&2
      exit 1
    fi
  done
fi
ROOT=${1:-"$HERE/work/romcal-$COMMIT"}
if [[ ! -d "$ROOT/.git" ]]; then
  mkdir -p "$(dirname "$ROOT")"
  git clone --no-checkout https://github.com/romcal/romcal.git "$ROOT"
  if ! git -C "$ROOT" cat-file -e "$COMMIT^{commit}" 2>/dev/null; then
    git -C "$ROOT" fetch --no-tags origin "$COMMIT" || git -C "$ROOT" fetch --no-tags origin refs/pull/1274/head
  fi
  git -C "$ROOT" checkout --detach "$COMMIT"
fi
[[ "$(git -C "$ROOT" rev-parse HEAD)" == "$COMMIT" ]] || { echo "Wrong Romcal checkout; use a new directory" >&2; exit 1; }
if $CHECKOUT_ONLY; then exit 0; fi
node --test "$HERE/apply.test.mjs"
node "$HERE/apply.mjs" "$ROOT"
cd "$ROOT"
npm ci --no-audit
npm run build
npm run typecheck -w=@internal/rite-roman1969
npm run test:without-coverage -w=@internal/rite-roman1969 -- --runInBand paris-local-corrections.test.ts impeded-solemnities.test.ts occurrence-transfers.test.ts transfer-resolution.test.ts
