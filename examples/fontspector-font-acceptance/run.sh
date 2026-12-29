#!/usr/bin/env bash
# Judge good fonts and deliberately broken copies with fontspector, and diff the verdicts against expected/.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
VERSION=1.9.3
ASSET="fontspector-$VERSION-x86_64-unknown-linux-gnu.tar.gz"
SHA256=4e2c04c91ed9961786e038dca51ce793ab730596255807eeb13e8fa55ac3ca52
[[ -d node_modules/@fontsource/inter ]] || { echo "Run pnpm install at the repository root first." >&2; exit 1; }
[[ "$(uname -sm)" == "Linux x86_64" ]] || { echo "Only the Linux x86_64 release binary is pinned here." >&2; exit 1; }
mkdir -p output expected
BIN="output/fontspector-$VERSION/fontspector"
if [[ ! -x "$BIN" ]]; then
  mkdir -p "$(dirname "$BIN")"
  curl -fsSL -o output/release.tar.gz "https://github.com/fonttools/fontspector/releases/download/fontspector-v$VERSION/$ASSET"
  echo "$SHA256  output/release.tar.gz" | sha256sum --check --quiet
  tar -xzf output/release.tar.gz -C "$(dirname "$BIN")" --strip-components=1
fi
if ! cmp -s requirements.txt output/venv/requirements.txt; then
  PYTHON="$(command -v python3.12 || command -v python3.13 || command -v python3)"
  rm -rf output/venv && "$PYTHON" -m venv output/venv
  output/venv/bin/pip install --quiet --disable-pip-version-check -r requirements.txt > output/pip.log 2>&1 || { cat output/pip.log >&2; exit 1; }
  cp requirements.txt output/venv/requirements.txt
fi
rm -rf output/fonts output/config output/result.json
output/venv/bin/python check.py "$PWD/$BIN" > output/checks.log 2> output/check.err || { cat output/checks.log output/check.err >&2; exit 1; }
output/venv/bin/python sheet.py
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "fontspector-font-acceptance: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
grep '^FAIL' output/checks.log | sed 's/^FAIL/KNOWN FAIL/' || true
echo "fontspector-font-acceptance: OK"
