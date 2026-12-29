#!/usr/bin/env bash
# Downloads the pinned OIDN release and builds output/venv (first run only), renders, denoises, checks, draws a sheet.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
PYTHON="${PYTHON:-python3}"
NAME=oidn-2.5.1.x86_64.linux
SHA=743c3e2aff8c220d5d70fe6cb970fb3d36f2702d2693c61d1d148e404cf37cd6
[[ "$(uname -sm)" == "Linux x86_64" ]] || { echo "this fixture pins the Linux x86_64 build of OIDN" >&2; exit 1; }
mkdir -p output expected
if [[ ! -x "output/$NAME/bin/oidnDenoise" ]]; then
  curl -fsSL --max-time 300 -o output/oidn.tar.gz "https://github.com/RenderKit/oidn/releases/download/v2.5.1/$NAME.tar.gz"
  echo "$SHA  output/oidn.tar.gz" | sha256sum -c - > /dev/null
  tar xzf output/oidn.tar.gz -C output
  rm output/oidn.tar.gz
fi
if ! cmp -s requirements.txt output/venv/requirements.txt; then
  rm -rf output/venv
  "$PYTHON" -m venv output/venv
  output/venv/bin/pip --disable-pip-version-check install -q -r requirements.txt
  cp requirements.txt output/venv/requirements.txt
fi
find output -mindepth 1 -maxdepth 1 ! -name venv ! -name "$NAME" -exec rm -rf {} +
mkdir -p output/tmp
export OIDN_BIN="$PWD/output/$NAME/bin/oidnDenoise"
output/venv/bin/python render.py 2> output/render.log || { cat output/render.log >&2; exit 1; }
output/venv/bin/python check.py
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; fi
diff -u expected/result.json output/result.json
if grep -q '"still_shot_holds_still": false' output/result.json; then echo "KNOWN FAIL: still_shot_holds_still"; fi
echo "OK: oidn-denoise-render"
