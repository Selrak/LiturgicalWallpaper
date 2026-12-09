#!/usr/bin/env bash
set -euo pipefail
HERE=$(cd -- "$(dirname -- "$0")" && pwd)
SIGNING_CONFIG=${LW_SIGNING_CONFIG:-}
unset LW_SIGNING_CONFIG
COMMIT=$(tr -d '[:space:]' < "$HERE/romcal-revision.txt")
ROOT=$(mkdir -p "$(dirname "${1:-"$HERE/work/romcal-$COMMIT"}")" && cd "$(dirname "${1:-"$HERE/work/romcal-$COMMIT"}")" && pwd)/$(basename "${1:-"$HERE/work/romcal-$COMMIT"}")
bash "$HERE/build.sh" "$ROOT"
node --check "$HERE/android/app/src/main/assets/app.js"
node --test "$HERE/android/model.test.cjs"
node "$HERE/android/build-engine.mjs" "$ROOT"
gradle --version
gradle -p "$HERE/android" --no-daemon :app:assembleDebug :app:lintDebug
mkdir -p "$HERE/out"
LW_SIGNING_CONFIG="$SIGNING_CONFIG" bash "$HERE/android/sign-apk.sh" "$HERE/android/app/build/outputs/apk/debug/app-debug.apk" "$HERE/out/LiturgicalWallpaper-v0.2.0.apk"
