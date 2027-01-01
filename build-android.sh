#!/usr/bin/env bash
set -euo pipefail
HERE=$(cd -- "$(dirname -- "$0")" && pwd)
COMPILE_ONLY=false
if [[ "${1:-}" == "--compile-only" ]]; then COMPILE_ONLY=true; shift; fi
SIGNING_CONFIG=${LW_SIGNING_CONFIG:-}
unset LW_SIGNING_CONFIG
if ! $COMPILE_ONLY && [[ -z "$SIGNING_CONFIG" ]]; then echo "Configure LW_SIGNING_CONFIG before a delivery build." >&2; exit 1; fi
TOOLCHAIN="$HERE/work/toolchain"
if [[ -d "$TOOLCHAIN/bin" ]]; then
  export PATH="$TOOLCHAIN/bin:$PATH"
  export GRADLE_USER_HOME="${GRADLE_USER_HOME:-$TOOLCHAIN/gradle-user}"
  export ANDROID_USER_HOME="${ANDROID_USER_HOME:-$TOOLCHAIN/android-user}"
fi
if [[ -z "${ANDROID_HOME:-}${ANDROID_SDK_ROOT:-}" && -d "$TOOLCHAIN/android-sdk" ]]; then
  export ANDROID_HOME="$TOOLCHAIN/android-sdk"
fi
for tool in java javac gradle; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "Outil manquant : $tool. Ajoutez le JDK 17 et Gradle 8.13 au PATH (voir README.md)." >&2
    exit 1
  fi
done
COMMIT=$(tr -d '[:space:]' < "$HERE/romcal-revision.txt")
ROOT=$(mkdir -p "$(dirname "${1:-"$HERE/work/romcal-$COMMIT"}")" && cd "$(dirname "${1:-"$HERE/work/romcal-$COMMIT"}")" && pwd)/$(basename "${1:-"$HERE/work/romcal-$COMMIT"}")
bash "$HERE/build.sh" "$ROOT"
TIMING_TEST_DIR=$(mktemp -d)
trap 'rm -rf "$TIMING_TEST_DIR"' EXIT
javac -d "$TIMING_TEST_DIR" "$HERE/android/app/src/main/java/fr/selrak/liturgicalwallpaper/WebSource.java" "$HERE/android/WebSourceTest.java"
java -cp "$TIMING_TEST_DIR" fr.selrak.liturgicalwallpaper.WebSourceTest
javac -d "$TIMING_TEST_DIR" "$HERE/android/app/src/main/java/fr/selrak/liturgicalwallpaper/AutomationTiming.java" "$HERE/android/AutomationTimingTest.java"
java -cp "$TIMING_TEST_DIR" fr.selrak.liturgicalwallpaper.AutomationTimingTest
javac -d "$TIMING_TEST_DIR" "$HERE/android/app/src/main/java/fr/selrak/liturgicalwallpaper/NotificationPolicy.java" "$HERE/android/NotificationPolicyTest.java"
java -cp "$TIMING_TEST_DIR" fr.selrak.liturgicalwallpaper.NotificationPolicyTest
javac -d "$TIMING_TEST_DIR" "$HERE/android/app/src/main/java/fr/selrak/liturgicalwallpaper/BackupFormat.java" "$HERE/android/BackupFormatTest.java"
java -cp "$TIMING_TEST_DIR" fr.selrak.liturgicalwallpaper.BackupFormatTest
javac -d "$TIMING_TEST_DIR" "$HERE/android/app/src/main/java/fr/selrak/liturgicalwallpaper/StoragePolicy.java" "$HERE/android/StoragePolicyTest.java"
java -cp "$TIMING_TEST_DIR" fr.selrak.liturgicalwallpaper.StoragePolicyTest
javac -d "$TIMING_TEST_DIR" "$HERE/android/app/src/main/java/fr/selrak/liturgicalwallpaper/WallpaperRulePolicy.java" "$HERE/android/WallpaperRulePolicyTest.java"
java -cp "$TIMING_TEST_DIR" fr.selrak.liturgicalwallpaper.WallpaperRulePolicyTest
javac -d "$TIMING_TEST_DIR" "$HERE/android/app/src/main/java/fr/selrak/liturgicalwallpaper/FramingEdges.java" "$HERE/android/FramingEdgesTest.java"
python3 -B -m unittest discover -s "$HERE/android/test-tools" -p 'test_*.py'
python3 "$HERE/android/test-tools/framing_adb.py" fixture "$TIMING_TEST_DIR/framing.png"
java -cp "$TIMING_TEST_DIR" fr.selrak.liturgicalwallpaper.FramingEdgesTest "$TIMING_TEST_DIR/framing.png"
npm ci --prefix "$HERE/android/calendar-vendor" --ignore-scripts --no-audit --no-fund
node --check "$HERE/android/app/src/main/assets/app.js"
node --check "$HERE/android/app/src/main/assets/web-import.js"
node --check "$HERE/android/app/src/main/assets/visual-search.js"
node --check "$HERE/android/app/src/main/assets/calendar-model.js"
node --check "$HERE/android/app/src/main/assets/guide-model.js"
node --check "$HERE/android/app/src/main/assets/guide-suggestions.js"
node --check "$HERE/android/app/src/main/assets/framing-model.js"
node --check "$HERE/android/app/src/main/assets/fill-model.js"
node --test "$HERE/android/dialog.test.cjs" "$HERE/android/web-import.test.cjs" "$HERE/android/version.test.cjs" "$HERE/android/emulator-zones.test.cjs" "$HERE/android/framing.test.cjs" "$HERE/android/fill.test.cjs" "$HERE/android/guide.test.cjs" "$HERE/android/guide-suggestions.test.cjs" "$HERE/android/calendar.test.cjs" "$HERE/android/model.test.cjs" "$HERE/android/album.test.cjs" "$HERE/android/linked.test.cjs" "$HERE/android/storage.test.cjs" "$HERE/romcal-extensions/vespers.test.mjs"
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
  APK="$HERE/android/app/build/outputs/apk/debug/app-debug.apk"
  NAME=$(bash "$HERE/android/apk-name.sh" "$APK")
  LW_SIGNING_CONFIG="$SIGNING_CONFIG" bash "$HERE/android/sign-apk.sh" "$APK" "$HERE/out/$NAME.apk"
fi
