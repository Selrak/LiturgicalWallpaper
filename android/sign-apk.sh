#!/usr/bin/env bash
set -euo pipefail
APK=$1
OUT=$2
if [[ -z "${LW_SIGNING_CONFIG:-}" ]]; then
  echo "WARNING: no LW_SIGNING_CONFIG; temporary debug signature, not upgrade-stable."
  cp "$APK" "$OUT"
  exit 0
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
"$SIGNER" sign --ks "$TMP/key.p12" --ks-type PKCS12 --ks-key-alias liturgicalwallpaper --ks-pass env:LW_SIGNING_PASSWORD --key-pass env:LW_SIGNING_PASSWORD --out "$OUT" "$APK"
"$SIGNER" verify --print-certs "$OUT"
unset LW_SIGNING_PASSWORD
echo "APK signed with project key."
