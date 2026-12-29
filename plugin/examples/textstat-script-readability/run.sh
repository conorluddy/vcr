#!/usr/bin/env bash
# Compare textstat's counts and scores with hand counts and published formulas, offline.
set -euo pipefail
cd "$(dirname "$0")"
PYTHON="${PYTHON:-python3}"
export PYTHONDONTWRITEBYTECODE=1
mkdir -p output expected
if ! cmp -s requirements.txt output/venv/requirements.txt; then
  rm -rf output/venv
  "$PYTHON" -m venv output/venv
  output/venv/bin/pip --disable-pip-version-check install -q -r requirements.txt
  cp requirements.txt output/venv/requirements.txt
fi
# textstat would fetch this unpinned at run time; take one fixed copy instead.
DICT=output/nltk_data/corpora/cmudict.zip
DICT_SHA=d07cca47fd72ad32ea9d8ad1219f85301eeaf4568f8b6b73747506a71fb5afd6
if [[ ! -f $DICT ]]; then
  mkdir -p "$(dirname "$DICT")"
  curl -sSfL -o "$DICT.part" https://raw.githubusercontent.com/nltk/nltk_data/550b6625bcef1f2abff2ff770a5a0d272c9c6b2a/packages/corpora/cmudict.zip
  mv "$DICT.part" "$DICT"
fi
"$PYTHON" -I -c 'import hashlib,sys; got=hashlib.sha256(open(sys.argv[1],"rb").read()).hexdigest(); sys.exit(0 if got==sys.argv[2] else "cmudict.zip checksum differs: "+got)' "$DICT" "$DICT_SHA"
# With only the zip present textstat still tries to download, so unpack it.
rm -rf output/nltk_data/corpora/cmudict
"$PYTHON" -I -m zipfile -e "$DICT" output/nltk_data/corpora
rm -rf output/home output/*.json
mkdir -p output/home
export HOME="$PWD/output/home"
for name in http_proxy https_proxy HTTP_PROXY HTTPS_PROXY; do export "$name=http://127.0.0.1:9"; done
unset NLTK_ALLOW_PROXIED_URLOPEN NLTK_DATA || true
output/venv/bin/python -B no_dictionary.py > output/no-dictionary.json 2> output/no-dictionary.log
export NLTK_DATA="$PWD/output/nltk_data"
PYTHONHASHSEED=1 output/venv/bin/python -B measure.py > output/measured.json
PYTHONHASHSEED=2 output/venv/bin/python -B measure.py > output/measured-again.json
cmp output/measured.json output/measured-again.json
output/venv/bin/python -B check.py
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; fi
diff -u expected/result.json output/result.json
echo "OK: textstat-script-readability (reproduces expected/result.json, known failures included)"
