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
TIMING_TEST_DIR=$(mktemp -d)
trap 'rm -rf "$TIMING_TEST_DIR"' EXIT
javac -d "$TIMING_TEST_DIR" "$HERE/android/app/src/main/java/fr/selrak/liturgicalwallpaper/AutomationTiming.java" "$HERE/android/AutomationTimingTest.java"
java -cp "$TIMING_TEST_DIR" fr.selrak.liturgicalwallpaper.AutomationTimingTest
javac -d "$TIMING_TEST_DIR" "$HERE/android/app/src/main/java/fr/selrak/liturgicalwallpaper/NotificationPolicy.java" "$HERE/android/NotificationPolicyTest.java"
java -cp "$TIMING_TEST_DIR" fr.selrak.liturgicalwallpaper.NotificationPolicyTest
npm ci --prefix "$HERE/android/calendar-vendor" --ignore-scripts --no-audit --no-fund
node --check "$HERE/android/app/src/main/assets/app.js"
node --check "$HERE/android/app/src/main/assets/calendar-model.js"
node --check "$HERE/android/app/src/main/assets/guide-model.js"
node --test "$HERE/android/guide.test.cjs" "$HERE/android/calendar.test.cjs" "$HERE/android/model.test.cjs" "$HERE/romcal-extensions/vespers.test.mjs"
node "$HERE/android/build-engine.mjs" "$ROOT"
FLAT="$HERE/android/calendar-vendor/node_modules/flatpickr"
ASSETS="$HERE/android/app/build/generated/romcalAssets"
cp "$FLAT/dist/flatpickr.min.js" "$ASSETS/flatpickr.js"
cp "$FLAT/dist/flatpickr.min.css" "$ASSETS/flatpickr.css"
cp "$FLAT/dist/l10n/fr.js" "$ASSETS/flatpickr-fr.js"
cp "$FLAT/LICENSE.md" "$ASSETS/flatpickr-LICENSE.md"
gradle --version
gradle -p "$HERE/android" --no-daemon :app:assembleDebug :app:lintDebug
mkdir -p "$HERE/out"
if $COMPILE_ONLY; then
  cp "$HERE/android/app/build/outputs/apk/debug/app-debug.apk" "$HERE/out/internal-build.apk"
else
  LW_SIGNING_CONFIG="$SIGNING_CONFIG" bash "$HERE/android/sign-apk.sh" "$HERE/android/app/build/outputs/apk/debug/app-debug.apk" "$HERE/out/LiturgicalWallpaper-v0.12.3.apk"
fi
