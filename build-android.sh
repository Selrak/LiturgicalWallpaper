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
javac -d "$TIMING_TEST_DIR" "$HERE/android/app/src/main/java/fr/selrak/liturgicalwallpaper/AutomationTiming.java" "$HERE/android/AutomationTimingTest.java"
java -cp "$TIMING_TEST_DIR" fr.selrak.liturgicalwallpaper.AutomationTimingTest
node --check "$HERE/android/app/src/main/assets/app.js"
node --test "$HERE/android/model.test.cjs" "$HERE/romcal-extensions/vespers.test.mjs"
node "$HERE/android/build-engine.mjs" "$ROOT"
gradle --version
gradle -p "$HERE/android" --no-daemon :app:assembleDebug :app:lintDebug
mkdir -p "$HERE/out"
if $COMPILE_ONLY; then
  cp "$HERE/android/app/build/outputs/apk/debug/app-debug.apk" "$HERE/out/internal-build.apk"
else
  LW_SIGNING_CONFIG="$SIGNING_CONFIG" bash "$HERE/android/sign-apk.sh" "$HERE/android/app/build/outputs/apk/debug/app-debug.apk" "$HERE/out/LiturgicalWallpaper-v0.9.1.apk"
fi
