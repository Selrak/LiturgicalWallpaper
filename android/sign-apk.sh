#!/usr/bin/env bash
set -euo pipefail
HERE=$(cd -- "$(dirname -- "$0")" && pwd)
APK=$1
OUT=$2
EXPECTED=$(tr -d '[:space:]' < "$HERE/signing-cert.sha256")
[[ "$EXPECTED" =~ ^[0-9a-f]{64}$ ]] || { echo "Invalid pinned signing fingerprint" >&2; exit 1; }
if [[ -z "${LW_SIGNING_CONFIG:-}" ]]; then
  echo "ERROR: configure the GitHub Actions secret LW_SIGNING_CONFIG (or local environment variable). No signed APK will be delivered." >&2
  exit 1
fi
umask 077
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
python3 - "$TMP" <<'PY'
import os,json,base64,sys
from pathlib import Path
c=json.loads(os.environ["LW_SIGNING_CONFIG"])
p=Path(sys.argv[1])
(p/"key.p12").write_bytes(base64.b64decode(c["keystore"],validate=True))
(p/"password").write_text(c["password"])
PY
unset LW_SIGNING_CONFIG
export LW_SIGNING_PASSWORD=$(cat "$TMP/password")
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
[[ -n "$SDK" ]] || { echo "Android SDK path required" >&2; exit 1; }
SIGNER="$SDK/build-tools/36.0.0/apksigner"
# The build APK uses an ephemeral debug cert; apksigner replaces it with the project key.
"$SIGNER" sign --ks "$TMP/key.p12" --ks-type PKCS12 --ks-key-alias liturgicalwallpaper --ks-pass env:LW_SIGNING_PASSWORD --key-pass env:LW_SIGNING_PASSWORD --out "$TMP/signed.apk" "$APK"
unset LW_SIGNING_PASSWORD
REPORT=$("$SIGNER" verify --verbose --print-certs "$TMP/signed.apk")
printf '%s\n' "$REPORT"
ACTUAL=$(printf '%s\n' "$REPORT" | sed -n 's/^Signer #[0-9][0-9]* certificate SHA-256 digest: //p' | tr 'A-F' 'a-f')
[[ "$ACTUAL" == "$EXPECTED" ]] || { echo "ERROR: APK signing certificate mismatch or unexpected signer count" >&2; exit 1; }
cp "$TMP/signed.apk" "$OUT"
echo "APK signed and verified against the pinned project certificate."
