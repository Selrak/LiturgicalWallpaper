#!/usr/bin/env bash
# Read the packaged version, including any Gradle variant suffix.
set -euo pipefail
HERE=$(cd -- "$(dirname -- "$0")" && pwd)
SDK=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HERE/../work/toolchain/android-sdk}}
VERSION=$("$SDK/build-tools/36.0.0/aapt" dump badging "$1" | sed -n "1s/.*versionName='\([^']*\)'.*/\1/p")
if [[ ! "$VERSION" =~ ^[0-9][0-9A-Za-z._+-]*$ ]]; then
  echo "Version Android absente ou invalide." >&2
  exit 1
fi
echo "LiturgicalWallpaper-v$VERSION"
