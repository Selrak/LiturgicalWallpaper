#!/usr/bin/env bash
set -euo pipefail
HERE=$(cd -- "$(dirname -- "$0")" && pwd)
COMPILE_ONLY=false
if [[ "${1:-}" == "--compile-only" ]]; then COMPILE_ONLY=true; shift; fi
SIGNING_CONFIG=${LW_SIGNING_CONFIG:-}
unset LW_SIGNING_CONFIG
if ! $COMPILE_ONLY && [[ -z "$SIGNING_CONFIG" ]]; then echo "Configure LW_SIGNING_CONFIG before a delivery build." >&2; exit 1; fi
COMMIT=$(tr -d '[:space:]' < "$HERE/romcal-revision.txt")
ROOT=$(mkdir -p "$(dirname "${1:-"$HERE/work/romcal-$COMMIT"}")" && cd "$(dirname "${1:-"$HERE/work/romcal-$COMMIT"}")" && pwd)/$(basename "${1:-"$HERE/work/romcal-$COMMIT"}")
bash "$HERE/build.sh" "$ROOT"
node --check "$HERE/android/app/src/main/assets/app.js"
node --test "$HERE/android/model.test.cjs" "$HERE/romcal-extensions/vespers.test.mjs"
node "$HERE/android/build-engine.mjs" "$ROOT"
gradle --version
gradle -p "$HERE/android" --no-daemon :app:assembleDebug :app:lintDebug
mkdir -p "$HERE/out"
if $COMPILE_ONLY; then
  cp "$HERE/android/app/build/outputs/apk/debug/app-debug.apk" "$HERE/out/internal-build.apk"
else
  LW_SIGNING_CONFIG="$SIGNING_CONFIG" bash "$HERE/android/sign-apk.sh" "$HERE/android/app/build/outputs/apk/debug/app-debug.apk" "$HERE/out/LiturgicalWallpaper-v0.9.0.apk"
fi
