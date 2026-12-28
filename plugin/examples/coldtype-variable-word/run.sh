#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output expected
rm -rf output/*.json output/*.png output/cli output/api output/home
python=$(command -v python3.13 || command -v python3.12 || command -v python3)
# The copied requirements file marks a finished install, so a failed or outdated one is rebuilt.
if ! cmp -s requirements.txt output/venv/installed.txt; then
  rm -rf output/venv
  "$python" -m venv output/venv
  output/venv/bin/pip install -q --disable-pip-version-check -r requirements.txt
  cp requirements.txt output/venv/installed.txt
fi
# Inter variable (OFL-1.1) from the npm tarball, unpacked only after its sha512 matches the registry's integrity value.
url=https://registry.npmjs.org/@fontsource-variable/inter/-/inter-6.0.1.tgz
integrity=VFakf7imBMTVCdtuReS2pq/Bg7oD+aN6iEl50LgA9Xtw8+IiI94JDRfTNhzbtSrOB5a30GddSB0xLOxqvaa8Hw==
if [[ ! -f output/font/ready ]]; then
  rm -rf output/font && mkdir -p output/font
  curl -fsSL -o output/font/inter.tgz "$url"
  actual=$("$python" -c 'import base64,hashlib,sys; print(base64.b64encode(hashlib.sha512(open(sys.argv[1],"rb").read()).digest()).decode())' output/font/inter.tgz)
  [[ "$actual" == "$integrity" ]] || { echo "coldtype-variable-word: font tarball hash mismatch" >&2; exit 1; }
  tar -xzf output/font/inter.tgz -C output/font package/LICENSE package/files/inter-latin-wght-normal.woff2
  touch output/font/ready
fi
export FIXTURE_FONT="$PWD/output/font/package/files/inter-latin-wght-normal.woff2"
export PYTHONDONTWRITEBYTECODE=1 # keeps scenes/ clean
mkdir -p output/home && export HOME="$PWD/output/home" # the CLI creates ~/.coldtype
output/venv/bin/python check.py
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "coldtype-variable-word: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "coldtype-variable-word: OK"
