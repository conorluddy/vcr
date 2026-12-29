#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output expected
export TORCH_HOME="$PWD/output/torch" XDG_CACHE_HOME="$PWD/output/cache" PIP_CACHE_DIR="$PWD/output/pip-cache"
export PYTHONDONTWRITEBYTECODE=1
CKPT="$TORCH_HOME/hub/checkpoints/beat_this-final0.ckpt"
CKPT_SHA256=8c328b45f59d8dd3dff219253ff6a8d6482be57d0133a29140e2febbf8eb8331
if [[ ! -x output/venv/bin/python ]]; then
  python3.12 -m venv output/venv
  output/venv/bin/python -m pip --disable-pip-version-check -q install -r requirements.txt
fi
PYTHON=output/venv/bin/python
"$PYTHON" -m pip --disable-pip-version-check freeze > output/dependencies.txt
diff requirements.txt output/dependencies.txt > /dev/null || { echo "venv does not match requirements.txt" >&2; exit 1; }
if [[ ! -f "$CKPT" ]]; then
  mkdir -p "$(dirname "$CKPT")"
  curl -sSfL -A generic-client -o "$CKPT" https://cloud.cp.jku.at/public.php/dav/files/7ik4RrBKTS273gp/final0.ckpt
fi
echo "$CKPT_SHA256  $CKPT" | shasum -a 256 -c - > /dev/null || { echo "checkpoint hash mismatch: delete $CKPT" >&2; exit 1; }
rm -rf output/run-a output/run-b
"$PYTHON" tracks.py output/audio
for run in run-a run-b; do
  output/venv/bin/beat_this output/audio/click-{a,b,c}.wav -o "output/$run" --model final0 --gpu=-1
done
"$PYTHON" check.py output/run-a output/run-b > output/checks.json
"$PYTHON" probes.py output/probes > output/probes.json
if [[ "${1:-}" == "--record" ]]; then cp output/checks.json output/probes.json expected/; echo "recorded expected/"; exit 0; fi
diff expected/checks.json output/checks.json
diff expected/probes.json output/probes.json
if grep -q false output/checks.json; then echo "KNOWN FAIL: see false entries in expected/checks.json"; fi
echo "OK: beat-this-click-track"
