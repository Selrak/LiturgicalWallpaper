#!/usr/bin/env bash
# Same build and tests as CI, signed with the local copy of the permanent key, installed over ADB.
# The signed APK must pass test-emulator.sh before it reaches the phone.
# Usage: bash install-local.sh [--probe] [--no-install] [--no-emulator] [--zone NAME]...
# --zone: common emulator tests plus the modified area (TESTS.md). Without it, the whole suite.
# --zone sauvegarde also checks the update from the version installed on the phone.
# The key stays in LW_SIGNING_FILE (default ~/.config/liturgical-wallpaper/signing-secret.json, mode 600)
# and is only passed to android/sign-apk.sh, never to the Gradle or npm processes.
set -euo pipefail
HERE=$(cd -- "$(dirname -- "$0")" && pwd)
SECRET=${LW_SIGNING_FILE:-$HOME/.config/liturgical-wallpaper/signing-secret.json}
PROBE=false; INSTALL=true; EMULATOR=true; ZONES=(); DATA=false
while [[ $# -gt 0 ]]; do
  case "$1" in
    --probe) PROBE=true;; --no-install) INSTALL=false;; --no-emulator) EMULATOR=false;;
    --zone)
      shift
      case "${1:-}" in socle|essai|rotation|sauvegarde|widgets|mesure) ;; *) echo "Zone inconnue : ${1:-aucune}" >&2; exit 2;; esac
      ZONES+=(--zone "$1"); [[ $1 != sauvegarde ]] || DATA=true;;
    *) echo "Option inconnue : $1" >&2; exit 2;;
  esac
  shift
done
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
if $EMULATOR && ! $PROBE; then bash "$HERE/test-emulator.sh" ${ZONES[@]+"${ZONES[@]}"} "$APK"; fi
if $INSTALL; then
  # The emulator may stay connected: the delivery always targets the phone.
  if [[ -z "${ANDROID_SERIAL:-}" ]]; then
    phones=$(adb devices | awk '$2=="device" && $1 !~ /^emulator-/ {print $1}')
    [[ -n "$phones" && "$phones" != *$'\n'* ]] || { echo "Un seul téléphone attendu, sinon préciser ANDROID_SERIAL. Visibles : ${phones:-aucun}" >&2; exit 1; }
    export ANDROID_SERIAL=$phones
  fi
  if $EMULATOR && ! $PROBE && $DATA; then
    # Stored data changed: replay the phone's own update first, with the exact APK it runs.
    installed=$(adb -s "$ANDROID_SERIAL" shell pm path fr.selrak.liturgicalwallpaper | sed -n 's/^package://p' | tr -d '\r')
    [[ -n "$installed" ]] || { echo "Version installée introuvable sur le téléphone." >&2; exit 1; }
    mkdir -p "$HERE/work/emulator"
    adb -s "$ANDROID_SERIAL" pull "$installed" "$HERE/work/emulator/installed.apk"
    bash "$HERE/test-emulator.sh" --upgrade "$HERE/work/emulator/installed.apk" "$APK"
  fi
  # -r keeps the app data; Android refuses the update if the certificate differs.
  adb -s "$ANDROID_SERIAL" install -r "$APK"
fi
