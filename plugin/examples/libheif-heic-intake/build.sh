#!/usr/bin/env bash
# Build heif-dec, heif-enc and heif-info from pinned source tarballs into output/build. Each part is cached there.
# Codecs: libde265 (HEVC decoder) and x265 (HEVC encoder, GPL-2.0-or-later, 8 and 10 bit). Nothing is installed.
set -euo pipefail
cd "$(dirname "$0")"
JOBS=2
PINS="
https://github.com/strukturag/libheif/releases/download/v1.23.7/libheif-1.23.7.tar.gz f7483e818503ea6224c8863e4a56ac02c7089021a98472c811c12aa19faf2475
https://github.com/strukturag/libde265/releases/download/v1.1.3/libde265-1.1.3.tar.gz 554228bd17788c99a7e63b37ab5634722190e6e2bf60c1dcb01cef328e133905
https://bitbucket.org/multicoreware/x265_git/downloads/x265_4.1.tar.gz a31699c6a89806b74b0151e5e6a7df65de4b49050482fe5ebf8a4379d7af8f29
https://github.com/libjpeg-turbo/libjpeg-turbo/releases/download/3.2.2/libjpeg-turbo-3.2.2.tar.gz 6d47c2b56790451c118a7a5d6a905c7a0f0ca51ba7adeaf5321f576d95ed385a
https://github.com/pnggroup/libpng/archive/refs/tags/v1.6.59.tar.gz 2540302a1844ad2b2b501977abecfa850f265f97b78f065a712ab4074a89f5b5
"
B="$PWD/output/build"; P="$B/prefix"; STAMP="$B/stamp"
start=$SECONDS
mkdir -p "$B/src" "$B/obj" "$B/dl"
KEY=$(sha256sum build.sh | cut -d' ' -f1)
[[ -f "$STAMP" && "$(cat "$STAMP")" == "$KEY" ]] && exit 0
rm -rf "$B/src"; mkdir -p "$B/src"

while read -r url sha; do
  [[ -n "$url" ]] || continue
  f="$B/dl/${url##*/}"
  [[ -f "$f" ]] && echo "$sha  $f" | sha256sum -c --quiet 2>/dev/null || curl -fsSL -o "$f" "$url"
  echo "$sha  $f" | sha256sum -c --quiet || { echo "checksum mismatch: $f" >&2; exit 1; }
  tar xzf "$f" -C "$B/src"
done <<< "$PINS"

build() { # name source cmake-args...
  local name="$1" src="$2" key; shift 2
  key="$src $*"
  [[ -f "$B/obj/$name.done" && "$(cat "$B/obj/$name.done")" == "$key" ]] && return
  rm -rf "$B/obj/$name"
  cmake -S "$src" -B "$B/obj/$name" -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX="$P" \
    -DCMAKE_PREFIX_PATH="$P" -DCMAKE_INSTALL_LIBDIR=lib -DCMAKE_INSTALL_RPATH="$P/lib" "$@" > "$B/obj/$name.log" 2>&1 \
    && cmake --build "$B/obj/$name" -j "$JOBS" >> "$B/obj/$name.log" 2>&1 \
    || { tail -40 "$B/obj/$name.log" >&2; exit 1; }
  echo "$key" > "$B/obj/$name.done"
}
install_() { cmake --install "$B/obj/$1" >> "$B/obj/$1.log" 2>&1; }

build jpeg "$B/src/libjpeg-turbo-3.2.2" -DWITH_SIMD=OFF -DENABLE_STATIC=OFF; install_ jpeg
# libpng is pinned: its version decides whether a cICP tag is possible (1.6.45 or later) and which ICC profiles it refuses.
build png "$B/src/libpng-1.6.59" -DPNG_STATIC=OFF -DPNG_TESTS=OFF -DPNG_TOOLS=OFF; install_ png
build de265 "$B/src/libde265-1.1.3" -DENABLE_SDL=OFF -DENABLE_ENCODER=OFF; install_ de265
build x265-10 "$B/src/x265_4.1/source" -DENABLE_ASSEMBLY=OFF -DHIGH_BIT_DEPTH=ON -DEXPORT_C_API=OFF -DENABLE_SHARED=OFF -DENABLE_CLI=OFF
build x265 "$B/src/x265_4.1/source" -DENABLE_ASSEMBLY=OFF -DENABLE_CLI=OFF -DEXTRA_LIB="$B/obj/x265-10/libx265.a" -DLINKED_10BIT=ON; install_ x265
export PKG_CONFIG_PATH="$P/lib/pkgconfig"
build heif "$B/src/libheif-1.23.7" -DWITH_LIBDE265=ON -DWITH_X265=ON -DWITH_AOM_DECODER=OFF -DWITH_AOM_ENCODER=OFF \
  -DWITH_DAV1D=OFF -DWITH_SvtEnc=OFF -DWITH_RAV1E=OFF -DWITH_X264=OFF -DWITH_OpenH264_DECODER=OFF \
  -DWITH_OpenJPEG_ENCODER=OFF -DWITH_OpenJPEG_DECODER=OFF -DWITH_OPENJPH_ENCODER=OFF -DWITH_LIBSHARPYUV=OFF \
  -DENABLE_PLUGIN_LOADING=OFF -DWITH_GDK_PIXBUF=OFF -DWITH_EXAMPLE_HEIF_VIEW=OFF -DBUILD_TESTING=OFF -DBUILD_DOCUMENTATION=OFF
install_ heif
echo "$KEY" > "$STAMP"
echo "built in $((SECONDS - start)) s" | tee "$B/build-time.txt"
