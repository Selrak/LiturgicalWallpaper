#!/usr/bin/env bash
# Installs an APK on an Android emulator and drives the real app.
# Usage: bash test-emulator.sh [--window] [--zone NAME]... [APK]     (default: most recent APK in out/)
#        --zone runs the short common tests plus that area; without it, the whole suite. See TESTS.md.
#        Zones: socle essai rotation sauvegarde widgets mesure
#        bash test-emulator.sh [--window] --upgrade OLD.apk NEW.apk...   (data kept by each update)
# Reuses the emulator if it already runs, otherwise starts it and stops it at the end.
# Never touches a phone. The app is reinstalled: its data on the emulator is erased.
set -euo pipefail
HERE=$(cd -- "$(dirname -- "$0")" && pwd)
WINDOW=(-no-window)
SUITE=emulator
SOCLE='version de l’APK|calendrier embarqué|image partagée|fond du jour est|décocher|tâche du jour|notification de la célébration|aucun plantage'
ONLY=
while [[ "${1:-}" == --* ]]; do
  case "$1" in
    --window) WINDOW=();;
    --upgrade) SUITE=upgrade;;
    --zone)
      shift
      case "${1:-}" in
        socle) zone=;;
        essai) zone='l’essai';;
        rotation) zone='album tourne';;
        sauvegarde) zone='sauvegarde restaure';;
        widgets) zone='les widgets';;
        mesure) zone='guide le déblocage|capture de repères';;
        *) echo "Zone inconnue : ${1:-aucune}. Voir TESTS.md." >&2; exit 2;;
      esac
      ONLY="${ONLY:-$SOCLE}${zone:+|$zone}";;
    *) echo "Option inconnue : $1" >&2; exit 2;;
  esac
  shift
done
[[ $SUITE == emulator || $# -ge 2 ]] || { echo "Au moins deux APK attendus." >&2; exit 2; }
[[ $# -gt 0 ]] || set -- "$(ls -t "$HERE"/out/LiturgicalWallpaper-v*.apk 2>/dev/null | head -1)"
for apk in "$@"; do [[ -f "$apk" ]] || { echo "APK absent : ${apk:-aucun dans out/}" >&2; exit 1; }; done
[[ -d "$HERE/work/toolchain/bin" ]] && export PATH="$HERE/work/toolchain/bin:$PATH"
AVD=${LW_AVD:-s25_android17}
SDK=
for dir in "${ANDROID_HOME:-}" "${ANDROID_SDK_ROOT:-}" "$HOME/Library/Android/sdk"; do
  if [[ -n "$dir" && -x "$dir/emulator/emulator" ]]; then SDK=$dir; break; fi
done
if [[ -z "$SDK" ]] || ! "$SDK/emulator/emulator" -list-avds | grep -qx "$AVD"; then
  echo "Émulateur $AVD absent. Voir README.md, « Tester sur l’émulateur »." >&2; exit 1
fi
export ANDROID_HOME=$SDK
PORT=5580; export ANDROID_SERIAL=emulator-$PORT
ready(){ [[ "$(adb -s "$ANDROID_SERIAL" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == 1 ]]; }
if ! ready; then
  mkdir -p "$HERE/work/emulator"
  "$SDK/emulator/emulator" -avd "$AVD" -port "$PORT" ${WINDOW[@]+"${WINDOW[@]}"} \
    -no-audio -no-boot-anim -no-snapshot -timezone Europe/Paris >"$HERE/work/emulator/emulator.log" 2>&1 </dev/null &
  EMULATOR=$!
  # Stop only the emulator started here.
  trap 'adb -s "$ANDROID_SERIAL" emu kill >/dev/null 2>&1 || kill "$EMULATOR" 2>/dev/null || true; wait "$EMULATOR" 2>/dev/null || true' EXIT
  for ((i=0;i<${LW_BOOT_SECONDS:-120};i++)); do
    ready && break
    kill -0 "$EMULATOR" 2>/dev/null || { echo "L’émulateur s’est arrêté, voir work/emulator/emulator.log" >&2; exit 1; }
    sleep 1
  done
  ready || { echo "Émulateur non prêt après ${LW_BOOT_SECONDS:-120} s." >&2; exit 1; }
fi
echo "Tests sur $ANDROID_SERIAL ($AVD) : $(for apk in "$@"; do basename "$apk"; done | paste -sd' ' -)"
# Keep the Mac from idle sleep, which would freeze the emulator (a closed lid still does).
AWAKE=(); command -v caffeinate >/dev/null && AWAKE=(caffeinate -i)
LW_APK=$1 LW_APKS=$(printf '%s\n' "$@") ${AWAKE[@]+"${AWAKE[@]}"} node --test ${ONLY:+--test-name-pattern="$ONLY"} "$HERE/android/test-tools/$SUITE.test.mjs"
