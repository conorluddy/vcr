#!/usr/bin/env bash
# Builds only the voxconvert command line tool from the pinned release commit into ignored output/tool (two jobs). Nothing is installed.
# The official .deb of this release needs glibc 2.43 (Ubuntu 26.04); on such a machine, unpack it there instead.
set -euo pipefail
cd "$(dirname "$0")"
tag="v0.7.1"
commit="fe66ad811c678caa7d53addefa35d454d0c141ed"
mkdir -p output
exec 9> output/build.lock
flock 9
[[ -x output/tool/build/voxconvert/vengi-voxconvert ]] && exit 0
rm -rf output/tool && mkdir -p output/tool
git -c advice.detachedHead=false clone -q --depth 1 --branch "$tag" https://github.com/vengi-voxel/vengi output/tool/src
[[ "$(git -C output/tool/src rev-parse HEAD)" == "$commit" ]] || { echo "vengi $tag is not commit $commit" >&2; exit 1; }
cmake -S output/tool/src -B output/tool/build -G Ninja -DCMAKE_BUILD_TYPE=Release \
  -DUNITTESTS=OFF -DVISUALTESTS=OFF -DUSE_BENCHMARKS=OFF -DVOXEDIT=OFF -DTHUMBNAILER=OFF -DPALCONVERT=OFF \
  -DUSE_CCACHE=OFF -DUSE_LINK_TIME_OPTIMIZATION=OFF -DUSE_LIBS_FORCE_LOCAL=ON \
  -DSDL_UNIX_CONSOLE_BUILD=ON -DSDL_X11=OFF -DSDL_WAYLAND=OFF > output/tool/configure.log 2>&1 || { tail -40 output/tool/configure.log >&2; exit 1; }
cmake --build output/tool/build --target voxconvert -j 2 > output/tool/build.log 2>&1 || { tail -40 output/tool/build.log >&2; exit 1; }
