#!/usr/bin/env bash
# Build grav1synth 0.2.0 from its crates.io archive into output/build, without installing anything.
# FFmpeg headers come from Ubuntu's 6.1.1 -dev packages, unpacked only; the program links the FFmpeg libraries already on the machine.
set -euo pipefail
cd "$(dirname "$0")"
B="$PWD/output/build"
BIN="$B/grav1synth"
[[ -x "$BIN" ]] && exit 0
[[ "$(uname -sm)" == "Linux x86_64" ]] || { echo "build.sh covers Linux x86_64 only"; exit 1; }
LIBCLANG_PATH="${LIBCLANG_PATH:-$(dirname "$(ls /usr/lib/llvm-*/lib/libclang.so.1 | tail -1)")}"
SYS=/usr/lib/x86_64-linux-gnu
[[ -e $SYS/libavcodec.so.60 ]] || { echo "needs the FFmpeg 6.1 runtime libraries (libavcodec.so.60)"; exit 1; }
mkdir -p "$B/debs" "$B/ff/lib"
fetch() { # url sha256 file
  [[ -f "$3" ]] || curl -sSfL --retry 3 -o "$3" "$1"
  echo "$2  $3" | sha256sum -c --quiet
}
fetch https://static.crates.io/crates/grav1synth/grav1synth-0.2.0.crate \
  7c07b6caec7072a6143c687f065e0eed06c2ea7723be48031daa870d3f835ffe "$B/grav1synth-0.2.0.crate"
POOL=https://archive.ubuntu.com/ubuntu/pool/universe/f/ffmpeg
while read -r name sha so; do
  fetch "$POOL/${name}-dev_6.1.1-3ubuntu5_amd64.deb" "$sha" "$B/debs/${name}-dev.deb"
  dpkg-deb -x "$B/debs/${name}-dev.deb" "$B/sysroot"
  ln -sfn "$SYS/$so" "$B/ff/lib/${so%.so.*}.so"
done <<'LIST'
libavcodec 4b54c484f58793f7b223763f764a01d558a3707d16ac6dd804c754f430eff369 libavcodec.so.60
libavdevice 5551b3bd3a516db837d3e663d80eb725ce5de25aec652638fe4c11365e64ae9b libavdevice.so.60
libavfilter 903faecfb1ba2bfa3717fa0c71b046691d11db9b6f8646dd1c6953d007e51540 libavfilter.so.9
libavformat 073317ed5657bb937a55bbdba6a6e651448396b985efa97382d1363294a57777 libavformat.so.60
libavutil 3f43e8fd0353fda23ab1051ad2c99e137025f6b4bed9a4c0226139d5b6a871c8 libavutil.so.58
libswresample 2b18caaed190199fd336aa2eacd01c73a5ba28b2e8839f4731c6c2920fe11a0e libswresample.so.4
libswscale 34397042ccaf8ffcfd5ae09b66671dc74582d955b162783de5466a9deefc683b libswscale.so.7
LIST
ln -sfn "$B/sysroot/usr/include/x86_64-linux-gnu" "$B/ff/include"
tar xzf "$B/grav1synth-0.2.0.crate" -C "$B"
echo "building grav1synth 0.2.0 (about 4 minutes on two jobs)"
(cd "$B/grav1synth-0.2.0" && CARGO_HOME="$B/cargo" CARGO_TARGET_DIR="$B/target" FFMPEG_DIR="$B/ff" \
  LIBCLANG_PATH="$LIBCLANG_PATH" cargo build --release --locked -j 2 --quiet)
cp "$B/target/release/grav1synth" "$BIN"
cp "$B/grav1synth-0.2.0/LICENSE" "$B/LICENSE.grav1synth"
rm -rf "$B/target" "$B/debs" "$B/sysroot/usr/lib" "$B/sysroot/usr/share"
