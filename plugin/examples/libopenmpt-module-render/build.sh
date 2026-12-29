#!/usr/bin/env bash
# Builds openmpt123 with WAV output into output/, from pinned sources, at most two jobs. Cached by a stamp.
set -euo pipefail
cd "$(dirname "$0")"

TAG=libopenmpt-0.8.10
COMMIT=dc4ddcf682763d55c33dcf6c874a3153dea7b304
SNDFILE_VERSION=1.2.2
SNDFILE_SHA256=3799ca9924d3125038880367bf1468e53a1b7e3686a934f098b7e1d286cdb80e
STAMP="output/build-$TAG-sndfile-$SNDFILE_VERSION.stamp"

if [[ -f "$STAMP" && -x output/openmpt/bin/openmpt123 && -x output/openmpt-nosndfile/openmpt123 ]]; then exit 0; fi
for tool in git curl cmake make g++ pkg-config sha256sum; do
  command -v "$tool" >/dev/null || { echo "blocked: $tool is not on PATH" >&2; exit 2; }
done
mkdir -p output
STARTED=$SECONDS

# libsndfile: openmpt123 has no WAV writer of its own on Linux. Static, no external codecs.
if [[ ! -f output/sndfile/lib/libsndfile.a ]]; then
  ARCHIVE=output/libsndfile.tar.xz
  curl -sSfL -o "$ARCHIVE" "https://github.com/libsndfile/libsndfile/releases/download/$SNDFILE_VERSION/libsndfile-$SNDFILE_VERSION.tar.xz"
  echo "$SNDFILE_SHA256  $ARCHIVE" | sha256sum -c --quiet
  rm -rf output/sndfile-src && mkdir -p output/sndfile-src
  tar -xJf "$ARCHIVE" -C output/sndfile-src --strip-components=1
  cmake -S output/sndfile-src -B output/sndfile-build -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX="$PWD/output/sndfile" \
    -DCMAKE_INSTALL_LIBDIR=lib -DBUILD_SHARED_LIBS=OFF -DENABLE_EXTERNAL_LIBS=OFF -DENABLE_MPEG=OFF \
    -DBUILD_PROGRAMS=OFF -DBUILD_EXAMPLES=OFF -DBUILD_TESTING=OFF > output/sndfile-build.log 2>&1
  cmake --build output/sndfile-build --target install -j 2 >> output/sndfile-build.log 2>&1
fi

if [[ ! -d output/openmpt/.git ]]; then
  git -c advice.detachedHead=false clone -q --depth 1 --branch "$TAG" https://github.com/OpenMPT/openmpt output/openmpt
fi
[[ "$(git -C output/openmpt rev-parse HEAD)" == "$COMMIT" ]] || { echo "blocked: $TAG is not commit $COMMIT" >&2; exit 2; }

compile() { # $1 = extra make flags
  # shellcheck disable=SC2086
  PKG_CONFIG_PATH="$PWD/output/sndfile/lib/pkgconfig" make -C output/openmpt -j 2 bin/openmpt123 \
    DYNLINK=0 SHARED_LIB=0 STATIC_LIB=1 EXAMPLES=0 TEST=0 \
    NO_ZLIB=1 NO_MPG123=1 NO_OGG=1 NO_VORBIS=1 NO_VORBISFILE=1 \
    NO_PORTAUDIO=1 NO_PORTAUDIOCPP=1 NO_PULSEAUDIO=1 NO_SDL2=1 NO_FLAC=1 $1 >> output/openmpt-build.log 2>&1
}
# First without libsndfile (what a bare build gives), then with it. The library objects are shared.
compile NO_SNDFILE=1
mkdir -p output/openmpt-nosndfile && cp output/openmpt/bin/openmpt123 output/openmpt-nosndfile/openmpt123
rm -f output/openmpt/bin/openmpt123 output/openmpt/openmpt123/openmpt123.*.o
compile ""

touch "$STAMP"
echo "built $TAG and libsndfile $SNDFILE_VERSION in $((SECONDS - STARTED)) s (g++ $(g++ -dumpfullversion))"
