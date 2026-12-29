#!/usr/bin/env bash
# First run needs the network (PyPI and github.com, about 65 MB); later runs use output/. Linux x86_64 only.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
[[ "$(uname -sm)" == "Linux x86_64" ]] || { echo "This fixture pins Linux x86_64 binaries" >&2; exit 1; }
mkdir -p output/ffmpeg expected
fetch() { # url sha256 file
  echo "$2  $3" | sha256sum -c --status 2>/dev/null || curl -sSfL -o "$3" "$1"
  echo "$2  $3" | sha256sum -c --status || { echo "checksum mismatch: $3" >&2; exit 1; }
}
build=ffmpeg-n8.1.3-1018-g945159fc5b-linux64-gpl-8.1
fetch "https://github.com/BtbN/FFmpeg-Builds/releases/download/autobuild-2026-11-30-12-45/$build.tar.xz" \
  3bd3f0fbc19de29dc1ab395ca8539cd4f202d6a95be6a7ff7a8e2ddb966f92da output/ffmpeg.tar.xz
[[ -x output/ffmpeg/bin/ffmpeg ]] || tar xf output/ffmpeg.tar.xz -C output/ffmpeg --strip-components=1
fetch https://github.com/Netflix/vmaf/releases/download/v3.0.0/vmaf \
  cf36d5c2abf61d3492aaff585a2af74c9782dd06b6e791b4b979ebf1bd39e329 output/vmaf
chmod +x output/vmaf
if ! cmp -s requirements.txt output/venv/requirements.txt; then
  python=""
  for name in python3.13 python3.12 python3; do
    if command -v "$name" >/dev/null && "$name" -c 'import sys; sys.exit(sys.version_info < (3, 12))'; then python="$name"; break; fi
  done
  [[ -n "$python" ]] || { echo "Python 3.12 or later is needed" >&2; exit 1; }
  rm -rf output/venv
  "$python" -m venv output/venv
  output/venv/bin/pip install -q --disable-pip-version-check -r requirements.txt
  cp requirements.txt output/venv/requirements.txt
fi
rm -rf output/{data,runs,tmp,no-vmaf} output/*.json output/*.yuv output/*.png output/*.txt
mkdir -p output/{data,runs,tmp,no-vmaf}
output/venv/bin/python clips.py output/data output/ffmpeg/bin/ffmpeg

ffmpeg=output/ffmpeg/bin/ffmpeg
score() { # name distorted reference [options]
  local name=$1 distorted=$2 reference=$3 code=0
  shift 3
  output/venv/bin/ffmpeg-quality-metrics "output/data/$distorted" "output/data/$reference" -m psnr ssim vmaf \
    --ffmpeg-path "$ffmpeg" --tmp-dir output/tmp -o "output/runs/$name.json" "$@" 2> "output/runs/$name.log" || code=$?
  echo "$code" > "output/runs/$name.exit"
}
score damaged damaged.mp4 master.mp4
score repeat damaged.mp4 master.mp4
score encode encode.mp4 master.mp4
score same master.mp4 master.mkv
score late late.mp4 master.mp4
score late-delay-one-frame late.mp4 master.mp4 --dist-delay 0.0417
score late-delay-under-half-a-frame late.mp4 master.mp4 --dist-delay 0.02
score end-missing-mp4 short.mp4 master.mp4
score end-missing-mkv short.mkv master.mkv
score start-missing-mkv late-short.mkv master.mkv
score half-rate half-rate.mp4 master.mp4
score half-rate-forced-24 half-rate.mp4 master.mp4 -r 24
score tagged-25 tagged-25.mp4 master.mp4
score tagged-25-forced-24 tagged-25.mp4 master.mp4 -r 24
score half-size small.mp4 master.mp4
score full-range full-range.mp4 master.mp4
score full-range-mistagged full-range-mistagged.mp4 master.mp4
score ten-bit ten-bit.mkv master.mp4
score swapped master.mp4 damaged.mp4
score name-with-12-fps damaged.mp4 "master 12 fps.mp4"
score vmaf-every-third damaged.mp4 master.mp4 --vmaf-subsample 3
score cut-file cut.mkv master.mkv
# The same build with libvmaf taken off its filter list stands in for a build without it.
printf '#!/usr/bin/env bash\n"%s" "$@" | grep -v libvmaf\n' "$PWD/$ffmpeg" > output/no-vmaf/ffmpeg
chmod +x output/no-vmaf/ffmpeg
ln -s "$PWD/output/ffmpeg/bin/ffprobe" output/no-vmaf/ffprobe
ffmpeg=output/no-vmaf/ffmpeg score no-libvmaf damaged.mp4 master.mp4
# Depends on the machine, so it is written down but not compared.
if command -v ffmpeg >/dev/null; then
  { ffmpeg -version | head -1
    output/venv/bin/ffmpeg-quality-metrics output/data/damaged.mp4 output/data/master.mp4 --tmp-dir output/tmp 2>&1 >/dev/null | tail -4
    echo "exit ${PIPESTATUS[0]}"; } > output/system-ffmpeg.txt || true
fi
output/venv/bin/python judge.py output
if [[ "${1:-}" == "--record" ]]; then
  cp output/summary.json expected/summary.json
  echo "recorded expected/summary.json"
  exit 0
fi
diff expected/summary.json output/summary.json
output/venv/bin/python -c '
import json
for name in json.load(open("output/summary.json"))["failed"]: print("KNOWN FAIL:", name)'
echo "ffmpeg-quality-metrics-worst-frames: OK"
