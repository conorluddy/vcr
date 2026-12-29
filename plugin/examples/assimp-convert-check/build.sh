#!/usr/bin/env bash
# Builds the assimp CLI from the v6.0.6 source archive into output/. Cached: does nothing once the binary exists.
set -euo pipefail
cd "$(dirname "$0")"
URL="https://github.com/assimp/assimp/archive/refs/tags/v6.0.6.tar.gz"
SHA256="5f7ed412b76575621df0525a762b31da5874afff352b3a890c6308db4ac7204c"
ARCHIVE="output/src/assimp-6.0.6.tar.gz"
if [[ -x output/build/bin/assimp && "$(cat output/build/source.sha256 2>/dev/null)" == "$SHA256" ]]; then exit 0; fi
mkdir -p output/src output/build
if [[ ! -f "$ARCHIVE" ]]; then
  curl -fsSL -o "$ARCHIVE.partial" "$URL"
  mv "$ARCHIVE.partial" "$ARCHIVE"
fi
sha256() { if command -v sha256sum >/dev/null; then sha256sum "$1"; else shasum -a 256 "$1"; fi | cut -d' ' -f1; }
if [[ "$(sha256 "$ARCHIVE")" != "$SHA256" ]]; then
  echo "assimp-convert-check: sha256 mismatch for $ARCHIVE; delete it to download again" >&2
  exit 1
fi
tar xzf "$ARCHIVE" -C output/src --exclude='*/test/models*'
# The CLI does not link without the ASSBIN and ASSXML exporters: its dump verb calls them.
options=()
for format in OBJ FBX COLLADA 3DS PLY; do options+=("-DASSIMP_BUILD_${format}_IMPORTER=ON"); done
for format in GLTF ASSBIN ASSXML; do options+=("-DASSIMP_BUILD_${format}_EXPORTER=ON"); done
cmake -S output/src/assimp-6.0.6 -B output/build -G "Unix Makefiles" -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF \
  -DASSIMP_BUILD_ALL_IMPORTERS_BY_DEFAULT=OFF -DASSIMP_BUILD_ALL_EXPORTERS_BY_DEFAULT=OFF "${options[@]}" \
  -DASSIMP_BUILD_ASSIMP_TOOLS=ON -DASSIMP_BUILD_TESTS=OFF -DASSIMP_BUILD_ZLIB=ON -DASSIMP_BUILD_DRACO=OFF \
  -DASSIMP_BUILD_USE_CCACHE=OFF -DASSIMP_INSTALL=OFF -DASSIMP_IGNORE_GIT_HASH=ON > output/build.log
cmake --build output/build --target assimp_cmd -j 2 >> output/build.log
echo "$SHA256" > output/build/source.sha256
