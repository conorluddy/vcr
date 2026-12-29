#!/usr/bin/env bash
# Builds rawtoaces 2.3.0 into output/tool: source and spectral data by commit from GitHub, libraries from
# conda-forge (env.lock) unpacked in output/env. Nothing is installed on the system. Needs g++, cmake and ninja.
set -euo pipefail
cd "$(dirname "$0")"
NAME=rawtoaces-dng-ingest
[[ "$(uname -sm)" == "Linux x86_64" ]] || { echo "$NAME: env.lock is Linux x86_64 only" >&2; exit 1; }
for tool in g++ cmake ninja git; do command -v $tool >/dev/null || { echo "$NAME: $tool is required" >&2; exit 1; }; done
SRC=7bc9840a8d9ca50ff39aa5c91300346f7ac38c89   # tag v2.3.0
DATA=5cfa53707b053594b2d0d48e8019fb56e6582d6c  # rawtoaces-data v1.1.0, the commit that v2.3.0 pins
stamp="$SRC $DATA $(sha256sum < env.lock) $(sha256sum < build.sh)"
[[ -f output/tool/stamp && "$(cat output/tool/stamp)" == "$stamp" ]] && exit 0
rm -rf output/tool output/env output/build && mkdir -p output/tool output/build

commit() {  # repository commit destination
  git init -q "$3" && git -C "$3" fetch -q --depth 1 "https://github.com/AcademySoftwareFoundation/$1" "$2"
  git -C "$3" -c advice.detachedHead=false checkout -q FETCH_HEAD
  [[ "$(git -C "$3" rev-parse HEAD)" == "$2" ]]
}
commit rawtoaces $SRC output/build/src
commit rawtoaces-data $DATA output/build/data
cp -r output/build/data/data output/tool/data
cp output/build/data/LICENSE output/tool/data/LICENSE
cp output/build/src/LICENSE output/tool/LICENSE
cp output/build/src/tests/materials/{BatteryPark.NEF,blackmagic_cinema_camera_cinemadng.dng} output/tool/

curl -fsSL --retry 3 -o output/build/mm.tar.bz2 https://conda.anaconda.org/conda-forge/linux-64/micromamba-2.10.0-0.tar.bz2
echo "9a97976244929bbae28fb1fae504e74a3e7e6d1932870e3a03321f01b7fbd07b  output/build/mm.tar.bz2" | sha256sum -c --status
tar -xjf output/build/mm.tar.bz2 -C output/build bin/micromamba
MAMBA_ROOT_PREFIX="$PWD/output/build/mamba" output/build/bin/micromamba create -y -q --no-rc -p "$PWD/output/env" --file env.lock

# lensfun (lens correction), Python bindings and tests are left out.
cmake -S output/build/src -B output/build/cmake -G Ninja -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_PREFIX_PATH="$PWD/output/env" -DRTA_BUILD_PYTHON_BINDINGS=OFF -DRTA_BUILD_TESTS=OFF \
  -DRTA_ENABLE_LENSFUN=OFF -DRTA_INSTALL_DATABASE=OFF -DCMAKE_INSTALL_PREFIX="$PWD/output/tool" > output/build/cmake.log
cmake --build output/build/cmake -j 2 > output/build/ninja.log
cmake --install output/build/cmake > output/build/install.log
rm -rf output/build
output/tool/bin/rawtoaces --version
echo "$stamp" > output/tool/stamp
