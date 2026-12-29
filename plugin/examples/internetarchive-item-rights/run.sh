#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output
[[ -x output/venv/bin/ia ]] || {
  python3.12 -m venv output/venv
  output/venv/bin/pip -q --disable-pip-version-check install -r requirements.txt
}
# Unreachable archive.org must fail: several probes below expect empty success.
curl -fsS --max-time 30 -o /dev/null https://archive.org/metadata/Ap11KSC69P632 ||
  { echo "FAIL: archive.org unreachable; nothing verified" >&2; exit 1; }
output/venv/bin/python -I check.py
if [[ "${1:-}" == "--record" ]]; then cp output/checks.json expected/checks.json; echo "recorded expected/"; exit 0; fi
diff -u expected/checks.json output/checks.json
echo "OK: internetarchive-item-rights"
