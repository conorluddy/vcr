#!/usr/bin/env bash
# Judge right and deliberately wrong masters with MediaConch policies, and diff the verdicts against expected/.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
for tool in ffmpeg ffprobe python3; do command -v "$tool" > /dev/null || { echo "Needs $tool." >&2; exit 1; }; done
mkdir -p output/home expected
./build.sh
export HOME="$PWD/output/home"   # mediaconch writes a configuration and data folder under HOME
rm -rf output/reports output/defects output/result.json
python3 check.py > output/checks.log 2> output/check.err || { cat output/checks.log output/check.err >&2; exit 1; }
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "mediaconch-delivery-policy: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
grep '^FAIL' output/checks.log | sed 's/^FAIL/KNOWN FAIL/' || true
echo "mediaconch-delivery-policy: OK"
