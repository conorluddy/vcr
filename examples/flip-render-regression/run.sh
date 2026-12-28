#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output/nvidia expected
rm -rf output/result.json output/measured.json output/contact.png output/cli output/cli.txt
# The copied requirements file marks a finished install, so a failed or outdated one is rebuilt.
if ! cmp -s requirements.txt output/venv/installed.txt; then
  rm -rf output/venv
  python="$(command -v python3.12 || command -v python3)"
  "$python" -c 'import sys; assert sys.version_info >= (3, 12), "Python 3.12 or newer is needed"'
  "$python" -m venv output/venv
  output/venv/bin/pip install -q --disable-pip-version-check -r requirements.txt
  cp requirements.txt output/venv/installed.txt
fi
# NVIDIA's own test pair and published error map, at the v1.7 commit.
base=https://raw.githubusercontent.com/NVlabs/flip/b475eb4bf394ab877c42166c9eb0a84a02cc5b14
while read -r sum path; do
  file="output/nvidia/$(basename "$path")"
  if ! echo "$sum  $file" | sha256sum -c --status 2>/dev/null; then curl -fsSL --retry 3 -o "$file" "$base/$path"; fi
  echo "$sum  $file" | sha256sum -c --quiet
done <<'FILES'
2ef97595be5d17ea33bddb272afcf67b76842d91c625611c249e455072d4d653 images/reference.png
554504b6c0183d66fb931a5f61b204ed805dfa81d3d5f28921cfcf38514243a3 images/test.png
ab3cd035de828d571c455bb8a4cd235fa1258aa8f7bd418f92a88e56f85823a7 src/tests/correct_ldrflip_cpp.png
FILES
output/venv/bin/python -B check.py
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "flip-render-regression: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "flip-render-regression: OK"
