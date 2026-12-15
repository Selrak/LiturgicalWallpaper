#!/usr/bin/env bash
set -euo pipefail
HERE=$(cd -- "$(dirname -- "$0")" && pwd)
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
javac -d "$TMP" "$HERE/app/src/main/java/fr/selrak/notificationprobe/ProbeModel.java" "$HERE/ProbeModelTest.java"
java -cp "$TMP" fr.selrak.notificationprobe.ProbeModelTest
gradle -p "$HERE" --no-daemon :app:assembleDebug :app:lintDebug
mkdir -p "$HERE/out"
if [[ "${1:-}" == "--compile-only" ]]; then
 cp "$HERE/app/build/outputs/apk/debug/app-debug.apk" "$HERE/out/internal-probe.apk"
else
 bash "$HERE/../android/sign-apk.sh" "$HERE/app/build/outputs/apk/debug/app-debug.apk" "$HERE/out/Test-Notification-liturgique-0.3.1.apk"
fi
