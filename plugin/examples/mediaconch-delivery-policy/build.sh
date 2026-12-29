#!/usr/bin/env bash
# Build the MediaConch CLI from pinned GitHub sources into output/build (static libraries, no install, two jobs).
set -euo pipefail
cd "$(dirname "$0")"
unset CDPATH
ROOT="$PWD/output/build"
PREFIX="$ROOT/prefix"
PIN="$(sha256sum < build.sh | cut -c1-64)"
if [[ -x "$ROOT/mediaconch" && "$(cat "$ROOT/stamp" 2>/dev/null)" == "$PIN" ]]; then exit 0; fi
for tool in git cmake g++ autoconf automake libtoolize pkg-config; do
  command -v "$tool" > /dev/null || { echo "Building MediaConch needs $tool." >&2; exit 1; }
done
rm -rf "$ROOT" && mkdir -p "$ROOT" "$PREFIX"
LOG="$ROOT/build.log"
trap 'echo "MediaConch build failed; the end of $LOG:" >&2; tail -30 "$LOG" >&2' ERR
STARTED=$SECONDS

fetch() { # fetch <directory> <owner/repo> <tag> <commit>
  git -c advice.detachedHead=false clone --quiet --depth 1 --branch "$3" "https://github.com/$2" "$ROOT/$1" >> "$LOG" 2>&1
  [[ "$(git -C "$ROOT/$1" rev-parse HEAD)" == "$4" ]] || { echo "$2 $3 is not commit $4" >&2; exit 1; }
}
fetch MediaConch MediaArea/MediaConch_SourceCode v25.04 3f0e065b079941dfb26a2796664a72df5165a97b
fetch MediaInfo  MediaArea/MediaInfoLib          v25.04 ad088fb8a3b1d3a0ec403a5c2afdc861b20353a3
fetch Zen        MediaArea/ZenLib                v0.4.41 894980d3ecbc843d6ac685493f8f2ed5c2b6864c
fetch xml2       GNOME/libxml2                   v2.14.6 d23960a130c5bb82779c9405fbbf85e65fb3c57c
fetch xslt       GNOME/libxslt                   v1.1.45 35323d6a15f6e63c9919ddbc0abe64c90a0dd88a
fetch jansson    akheron/jansson                 v2.15.1 dbb5fb3636e155fccfce4cd215de752779bd6971

export PKG_CONFIG_PATH="$PREFIX/lib/pkgconfig"
library() { # library <source directory> [cmake options]
  local source="$1"; shift
  local tree="$ROOT/tree-${source%%/*}"
  cmake -S "$ROOT/$source" -B "$tree" -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DCMAKE_INSTALL_LIBDIR=lib \
    -DCMAKE_INSTALL_PREFIX="$PREFIX" -DCMAKE_PREFIX_PATH="$PREFIX" "$@" >> "$LOG" 2>&1
  cmake --build "$tree" -j 2 >> "$LOG" 2>&1
  cmake --install "$tree" >> "$LOG" 2>&1
}
library xml2 -DLIBXML2_WITH_PYTHON=OFF -DLIBXML2_WITH_TESTS=OFF -DLIBXML2_WITH_PROGRAMS=OFF -DLIBXML2_WITH_ICONV=ON -DLIBXML2_WITH_LZMA=OFF -DLIBXML2_WITH_ZLIB=OFF
library xslt -DLIBXSLT_WITH_PYTHON=OFF -DLIBXSLT_WITH_TESTS=OFF -DLIBXSLT_WITH_PROGRAMS=OFF -DLIBXSLT_WITH_CRYPTO=OFF
library jansson -DJANSSON_BUILD_DOCS=OFF -DJANSSON_WITHOUT_TESTS=ON -DJANSSON_EXAMPLES=OFF
library Zen/Project/CMake
library MediaInfo/Project/CMake -DBUILD_ZENLIB=OFF -DBUILD_ZLIB=OFF -DCMAKE_DISABLE_FIND_PACKAGE_CURL=ON

cd "$ROOT/MediaConch/Project/GNU/CLI"
{
  sh ./autogen.sh
  # No daemon (libevent) and no report database (sqlite): the policy route needs neither.
  ./configure --enable-staticlibs --without-sqlite --without-libevent
  make -j 2
} >> "$LOG" 2>&1
cp mediaconch "$ROOT/mediaconch"
echo "$PIN" > "$ROOT/stamp"
echo "built MediaConch in $((SECONDS - STARTED)) s with $(g++ -dumpfullversion)" | tee -a "$LOG"
