#!/usr/bin/env bash
# Same build and tests as CI, signed with the local copy of the permanent key, installed over ADB.
# The signed APK must pass test-emulator.sh before it reaches the phone.
# Usage: bash install-local.sh [--probe] [--no-install] [--no-emulator]
# The key stays in LW_SIGNING_FILE (default ~/.config/liturgical-wallpaper/signing-secret.json, mode 600)
# and is only passed to android/sign-apk.sh, never to the Gradle or npm processes.
set -euo pipefail
HERE=$(cd -- "$(dirname -- "$0")" && pwd)
SECRET=${LW_SIGNING_FILE:-$HOME/.config/liturgical-wallpaper/signing-secret.json}
PROBE=false; INSTALL=true; EMULATOR=true
for arg in "$@"; do case "$arg" in --probe) PROBE=true;; --no-install) INSTALL=false;; --no-emulator) EMULATOR=false;; *) echo "Option inconnue : $arg" >&2; exit 2;; esac; done
[[ -f "$SECRET" ]] || { echo "Clé locale absente : $SECRET" >&2; exit 1; }
[[ "$(stat -f %Lp "$SECRET" 2>/dev/null || stat -c %a "$SECRET")" == 600 ]] || { echo "Droits attendus 600 sur $SECRET" >&2; exit 1; }
if $PROBE; then
  LW_SIGNING_CONFIG=$(cat "$SECRET") bash "$HERE/notification-probe/build.sh"
  APK=$(ls -t "$HERE"/notification-probe/out/Test-Notification-liturgique-*.apk | head -1)
else
  LW_SIGNING_CONFIG=$(cat "$SECRET") bash "$HERE/build-android.sh"
  NAME=$(bash "$HERE/android/apk-name.sh" "$HERE/android/app/build/outputs/apk/debug/app-debug.apk")
  APK="$HERE/out/$NAME.apk"
fi
shasum -a 256 "$APK"
if $EMULATOR && ! $PROBE; then bash "$HERE/test-emulator.sh" "$APK"; fi
if $INSTALL; then
  # The emulator may stay connected: the delivery always targets the phone.
  if [[ -z "${ANDROID_SERIAL:-}" ]]; then
    phones=$(adb devices | awk '$2=="device" && $1 !~ /^emulator-/ {print $1}')
    [[ -n "$phones" && "$phones" != *$'\n'* ]] || { echo "Un seul téléphone attendu, sinon préciser ANDROID_SERIAL. Visibles : ${phones:-aucun}" >&2; exit 1; }
    export ANDROID_SERIAL=$phones
  fi
  # -r keeps the app data; Android refuses the update if the certificate differs.
  adb -s "$ANDROID_SERIAL" install -r "$APK"
  if ! $PROBE && [[ "$APK" == *-oneui.*.apk && "$(git -C "$HERE" branch --show-current)" == essai/reperes-one-ui ]]; then
    # Charles retests activation on this branch after every ADB delivery.
    python3 -B "$HERE/android/test-tools/reset_trial_accessibility.py" "$ANDROID_SERIAL"
  fi
fi
