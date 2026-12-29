#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
command -v magick > /dev/null || { echo "ImageMagick (magick) is required on PATH" >&2; exit 1; }
mkdir -p output/models
export HF_HOME="$PWD/output/cache/hf" TORCH_HOME="$PWD/output/cache/torch" XDG_CACHE_HOME="$PWD/output/cache" PIP_CACHE_DIR="$PWD/output/cache/pip" PYTHONDONTWRITEBYTECODE=1
if [[ ! -x output/venv/bin/python ]]; then
  python3.12 -m venv output/venv
  output/venv/bin/python -m pip --disable-pip-version-check -q install -r requirements.txt
fi
PYTHON=output/venv/bin/python
"$PYTHON" -m pip --disable-pip-version-check freeze > output/dependencies.txt
diff requirements.txt output/dependencies.txt > /dev/null || { echo "venv does not match requirements.txt" >&2; exit 1; }
# Fetch and verify here: the library itself only checks MD5, and never rechecks what it downloads
while read -r _ name; do
  [[ -f output/models/$name ]] || curl -sSfL -A vcr-fixture -o "output/models/$name" \
    "https://cai-watermark.adobe.net/watermarking/trustmark-models/$name"
done < models.sha256
(cd output/models && shasum -a 256 -c ../../models.sha256 > /dev/null) || { echo "model hash mismatch" >&2; exit 1; }
cp output/models/* "$("$PYTHON" -c 'import importlib.util,os;print(os.path.dirname(importlib.util.find_spec("trustmark").origin))')/models/"
"$PYTHON" check.py output/run-a > /dev/null
"$PYTHON" check.py output/run-b > /dev/null
diff output/run-a/result.json output/run-b/result.json > /dev/null || { echo "two runs differ" >&2; exit 1; }
"$PYTHON" probe.py output/probe > /dev/null
if [[ ${1:-} == --record ]]; then
  mkdir -p expected && cp output/run-a/result.json expected/checks.json && cp output/probe/probes.json expected/probes.json
fi
diff expected/checks.json output/run-a/result.json
diff expected/probes.json output/probe/probes.json
"$PYTHON" -c 'import json;[print("KNOWN FAIL:",k) for k,v in json.load(open("expected/checks.json"))["checks"].items() if not v]'
echo "trustmark-payload-survival: OK"
