#!/usr/bin/env bash
# Build four iccDEV command-line tools from the pinned commit, then check embedding, validation and extraction.
# Usage: ./run.sh [--record]
set -euo pipefail
cd "$(dirname "$0")"
readonly COMMIT="4b50619e822c2dc63a73c354ad407e66e10f3c83" # tag v2.4.2.6
readonly SHA256="9374173f13b63de7efb35f03d3ca4bf89c177097e54a5449fd5ccd42026ab8f5"
readonly TARGETS=(iccDumpProfile iccPngDump iccJpegDump iccApplyToLink)
export PYTHONDONTWRITEBYTECODE=1
mkdir -p output expected

if [[ "$(cat output/build/.built 2>/dev/null || true)" != "$COMMIT" ]]; then
  rm -rf output/src output/build
  mkdir -p output/src
  if ! echo "$SHA256  output/iccdev.tar.gz" | sha256sum -c --quiet 2>/dev/null; then
    curl -fsSL --retry 2 -o output/iccdev.tar.gz \
      "https://codeload.github.com/InternationalColorConsortium/iccDEV/tar.gz/$COMMIT"
    echo "$SHA256  output/iccdev.tar.gz" | sha256sum -c --quiet
  fi
  # Testing/ is 127 MB of sample profiles that this fixture does not use.
  tar -xzf output/iccdev.tar.gz -C output/src --strip-components=1 --exclude='*/Testing/*'
  # The TIFF paths are empty placeholders: cmake asks for libtiff, but none of the four targets links it.
  mkdir -p output/no-tiff/include
  : > output/no-tiff/libtiff.a
  # ENABLE_INSTALL_RIM must stay ON: configuring with it OFF fails in this version. Nothing is installed.
  # Without the ceiling, upstream's cmake stamps the enclosing repository's commit into the version string.
  GIT_CEILING_DIRECTORIES="$PWD/output" cmake -S output/src/Build/Cmake -B output/build -DCMAKE_BUILD_TYPE=Release \
    -DENABLE_TESTS=OFF -DENABLE_WXWIDGETS=OFF -DENABLE_ICCXML=OFF -DENABLE_ICCJSON=OFF \
    -DENABLE_SHARED_LIBS=OFF -DENABLE_LTO=OFF -DENABLE_CPACK_PACKAGING=OFF \
    -DTIFF_LIBRARY="$PWD/output/no-tiff/libtiff.a" -DTIFF_INCLUDE_DIR="$PWD/output/no-tiff/include" > output/configure.log 2>&1 \
    || { tail -20 output/configure.log >&2; exit 1; }
  cmake --build output/build -j 2 --target "${TARGETS[@]}" > output/build.log 2>&1 \
    || { tail -20 output/build.log >&2; exit 1; }
  echo "$COMMIT" > output/build/.built
fi

if ! cmp -s requirements.txt output/venv/.requirements; then
  rm -rf output/venv
  python3 -m venv output/venv
  output/venv/bin/pip install --quiet --disable-pip-version-check -r requirements.txt
  cp requirements.txt output/venv/.requirements
fi

rm -rf output/work
mkdir -p output/work
output/venv/bin/python fixture.py output/build/Tools output/work output/facts.json

if [[ "${1:-}" == "--record" ]]; then
  cp output/facts.json expected/facts.json
  echo "iccdev-embed-validate: recorded expectations"
  exit 0
fi
diff -u expected/facts.json output/facts.json
echo "iccdev-embed-validate: OK"
