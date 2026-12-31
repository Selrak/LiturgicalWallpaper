#!/usr/bin/env bash
# Verify the merged, packaged manifest before sending an APK to the signing job.
set -euo pipefail
edition=$1
apk=$2
root=$(cd -- "$(dirname -- "$0")/.." && pwd)
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$root/work/toolchain/android-sdk}}
aapt="$sdk/build-tools/36.0.0/aapt"
package=$(sed -n "s/^ *applicationId '\([^']*\)'.*/\1/p" "$root/android/app/build.gradle")
version=$(sed -n "s/^ *versionName '\([^']*\)'.*/\1/p" "$root/android/app/build.gradle")
code=$(sed -n 's/^ *versionCode \([0-9][0-9]*\).*/\1/p' "$root/android/app/build.gradle")
[[ -n "$package" && -n "$version" && -n "$code" ]] || exit 1
case "$edition" in
  local) package+=.oneui; version+=$(sed -n "s/^ *versionNameSuffix '\(-oneui\.[0-9]*\)'.*/\1/p" "$root/android/app/build.gradle") ;;
  complete) version+=-complete ;;
  standard) ;;
  *) exit 2 ;;
esac
badging=$("$aapt" dump badging "$apk")
actual=$(head -n1 <<<"$badging")
[[ $actual == *"name='$package' versionCode='$code' versionName='$version'"* ]] || { echo "Identité inattendue : $actual" >&2; exit 1; }
manifest=$("$aapt" dump xmltree "$apk" AndroidManifest.xml)
if [[ $edition == standard ]]; then
  if grep -Eq 'BIND_ACCESSIBILITY_SERVICE|GuideExperiment|android.accessibilityservice.AccessibilityService' <<<"$manifest"; then
    echo "La variante classique contient un service d’accessibilité." >&2
    exit 1
  fi
else
  grep -Fq 'android.permission.BIND_ACCESSIBILITY_SERVICE' <<<"$manifest"
  grep -Fq 'GuideExperiment' <<<"$manifest"
  grep -Fq 'android.accessibilityservice.AccessibilityService' <<<"$manifest"
fi
echo "Édition $edition validée : $package $version ($code)"
