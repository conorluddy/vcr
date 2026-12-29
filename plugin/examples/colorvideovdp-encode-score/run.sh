#!/usr/bin/env bash
# Makes graded damage, scores it with cvvdp and checks the order. Linux x86_64 only.
# PyTorch comes from conda-forge (CPU build, env.lock); PyPI's Linux x86_64 wheel requires the CUDA libraries.
set -euo pipefail
cd "$(dirname "$0")"
NAME=colorvideovdp-encode-score
[[ "$(uname -sm)" == "Linux x86_64" ]] || { echo "$NAME: env.lock is Linux x86_64 only" >&2; exit 1; }
command -v ffmpeg >/dev/null && command -v ffprobe >/dev/null || { echo "$NAME: ffmpeg and ffprobe are required" >&2; exit 1; }
mkdir -p output/authors expected
export PYTHONDONTWRITEBYTECODE=1 PYTHONNOUSERSITE=1

fetch() {  # url sha256 destination
  [[ -f "$3" ]] && echo "$2  $3" | sha256sum -c --status && return
  curl -fsSL --retry 3 -o "$3.part" "$1"
  echo "$2  $3.part" | sha256sum -c --status || { rm -f "$3.part"; echo "$NAME: checksum mismatch: $1" >&2; exit 1; }
  mv "$3.part" "$3"
}
if ! cat env.lock requirements.txt | cmp -s - output/env/installed.txt; then
  fetch https://conda.anaconda.org/conda-forge/linux-64/micromamba-2.10.0-0.tar.bz2 9a97976244929bbae28fb1fae504e74a3e7e6d1932870e3a03321f01b7fbd07b output/micromamba.tar.bz2
  tar -xjf output/micromamba.tar.bz2 -C output bin/micromamba
  rm -rf output/env
  MAMBA_ROOT_PREFIX="$PWD/output/mamba" output/bin/micromamba create -y -q --no-rc -p "$PWD/output/env" --file env.lock
  output/env/bin/python -m pip --disable-pip-version-check -q install --no-cache-dir --root-user-action ignore --no-deps -r requirements.txt
  rm -rf output/mamba output/bin output/micromamba.tar.bz2
  cat env.lock requirements.txt > output/env/installed.txt
fi
AUTHORS=https://raw.githubusercontent.com/gfxdisp/ColorVideoVDP/9d3ca772aa2ebbd74a38bf31a726f0bce97ae692/example_media/structure
while read -r sum file; do fetch "$AUTHORS/$file" "$sum" "output/authors/$file"; done <<'FILES'
8ee6ca9ee17a2125255eeae8dbf165d6aa066d3dc0345260846991691e079870 ferris-ref.mp4
4a5717da8b417c15c00b597169934677cbc41a6340d32c45137364c80ea7e401 ferris-test-noise.mp4
452baab7ba391342ce9c2e1aaf6273c20e9d7cf503849374b3f9ac79a601a18e ferris-test-sat.mp4
c55bfd920b96de69c1dc2ad98422afbdea38a6c7c03e6aadd4ccbb1f47961f95 ferris-test-wb.mp4
FILES

# From here on nothing may use the network or the home folder. One thread per process: more were slower on a busy machine.
export HTTPS_PROXY=http://127.0.0.1:9 HTTP_PROXY=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9 http_proxy=http://127.0.0.1:9 OMP_NUM_THREADS=1
export HF_HUB_OFFLINE=1 HF_HOME="$PWD/output/home" MPLCONFIGDIR="$PWD/output/home" IMAGEIO_USERDIR="$PWD/output/home/imageio"
rm -rf output/{clips,scores,home} output/{result,measured}.json output/contact.png
# The authors' 1280x720 clips take minutes on a CPU, so their scores are kept until the environment changes.
if ! cmp -s output/env/installed.txt output/published.stamp; then
  echo "$NAME: scoring the authors' three clips, several minutes, once"
  a=output/authors/ferris
  output/env/bin/cvvdp --test $a-test-noise.mp4 $a-test-sat.mp4 $a-test-wb.mp4 --ref $a-ref.mp4 --display standard_fhd --device cpu --quiet --result output/published.csv
  cp output/env/installed.txt output/published.stamp
fi
output/env/bin/python make.py output/clips
output/env/bin/python check.py
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "$NAME: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
sed -nE 's/^ +"(.*)": false,?$/KNOWN FAIL: \1/p' output/result.json
echo "$NAME: OK"
