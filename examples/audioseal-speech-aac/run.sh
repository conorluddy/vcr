#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
command -v ffmpeg > /dev/null || { echo "ffmpeg is required on PATH" >&2; exit 1; }
O=$PWD/output
mkdir -p "$O/models" "$O/cache/audioseal" "$O/tmp"
export AUDIOSEAL_CACHE_DIR="$O/cache" XDG_CACHE_HOME="$O/cache" HF_HOME="$O/cache/hf" TORCH_HOME="$O/cache/torch"
export PIP_CACHE_DIR="$O/cache/pip" TMPDIR="$O/tmp" PYTHONDONTWRITEBYTECODE=1
PYTHON="$O/venv/bin/python"
if [[ ! -x "$PYTHON" ]]; then
  python3.12 -m venv "$O/venv"
  "$PYTHON" -m pip --disable-pip-version-check -q install -r requirements.txt
fi
"$PYTHON" -m pip --disable-pip-version-check freeze | diff requirements.txt - || { echo "venv does not match requirements.txt" >&2; exit 1; }

# fetch <destination> <sha256> <url>
fetch() {
  [[ -f "$1" ]] || curl -fsSL --retry 3 -A vcr-evidence -o "$1" "$3"
  echo "$2  $1" | shasum -a 256 -c --status || { echo "sha256 mismatch: $1 (expected $2); delete it and rerun" >&2; exit 1; }
}
HF=https://huggingface.co/facebook/audioseal/resolve/3c19eba53390776cf2cc9ed5f6c9ac67ce72ecba
GH=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1
fetch "$O/models/generator_base.pth" 7a845b5fbe9364a63a3909d8ab3fe064d13a76ae4c2e983573e08c69b7b51748 "$HF/generator_base.pth"
fetch "$O/models/detector_base.pth" 8a78e8a83584113523e161fc599fcab10fd0e94c04d2eb9d2fa1e9ec91ab69d9 "$HF/detector_base.pth"
fetch "$O/models/kokoro-v1.0.onnx" beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a "$GH/kokoro-v1.0.onnx"
fetch "$O/models/voices-v1.0.bin" bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d "$GH/voices-v1.0.bin"
# audioseal looks up each checkpoint as sha1(URL path)[:24] in its cache directory.
cp "$O/models/generator_base.pth" "$O/cache/audioseal/0f195d476dd87ca1bd7b09e6"
cp "$O/models/detector_base.pth" "$O/cache/audioseal/94c8df0b1d5ea8e45af4c884"

"$PYTHON" synthesise.py "$O/models" "$O/speech"
"$PYTHON" measure.py "$O/speech" "$O/main"
"$PYTHON" check.py "$O/main" | tee "$O/check.log" || true
grep -q '^ok\|^FAIL' "$O/check.log" || { echo "checker produced nothing" >&2; exit 1; }

# Negative control: unmarked audio in the marked slot must fail.
"$PYTHON" measure.py "$O/speech" "$O/negative" --substitute
if "$PYTHON" check.py "$O/negative" > "$O/negative.log"; then echo "negative control passed: checker is blind" >&2; exit 1; fi
grep -q '^FAIL marked_detected_after_aac' "$O/negative.log" || { echo "negative control failed for the wrong reason" >&2; exit 1; }
echo "negative control: rejected, as required"

# Offline rerun, per process: dead proxies, which must also break a fresh download.
(
  export HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 NO_PROXY= no_proxy=
  export HTTPS_PROXY=http://127.0.0.1:9 HTTP_PROXY=http://127.0.0.1:9 ALL_PROXY=http://127.0.0.1:9
  export https_proxy=$HTTPS_PROXY http_proxy=$HTTP_PROXY all_proxy=$ALL_PROXY
  if curl -fsSL -o "$O/tmp/blocked" "$HF/detector_base.pth" 2> /dev/null; then echo "dead proxy did not block curl" >&2; exit 1; fi
  rm -rf "$O/tmp/empty-cache"
  if AUDIOSEAL_CACHE_DIR="$O/tmp/empty-cache" "$PYTHON" -c 'import seal; seal.load()' > "$O/blocked.log" 2>&1; then echo "dead proxy did not block the library download" >&2; exit 1; fi
  grep -q 'URLError\|Connection refused' "$O/blocked.log" || { cat "$O/blocked.log" >&2; exit 1; }
  "$PYTHON" synthesise.py "$O/models" "$O/speech-offline"
  "$PYTHON" measure.py "$O/speech-offline" "$O/offline"
  "$PYTHON" check.py "$O/offline" > "$O/offline.log" || true
)
diff "$O/main/checks.json" "$O/offline/checks.json" || { echo "offline rerun differs" >&2; exit 1; }
echo "offline rerun: same checks; fresh download blocked"

"$PYTHON" probes.py "$O/speech" "$O/probes" | tee "$O/probes.log"

if [[ "${1:-}" == "--record" ]]; then
  mkdir -p expected
  cp "$O/main/checks.json" expected/checks.json
  cp "$O/probes/probes.json" expected/probes.json
  echo "recorded expected/"
  exit 0
fi
diff expected/checks.json "$O/main/checks.json"
diff expected/probes.json "$O/probes/probes.json"
sed -n 's/^  "\(.*\)": false,\{0,1\}$/KNOWN FAIL \1/p' expected/checks.json
echo "audioseal-speech-aac: OK"
