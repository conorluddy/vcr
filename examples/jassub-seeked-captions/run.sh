#!/usr/bin/env bash
# ASS captions drawn by JASSUB at the seeked time, checked against the script's own arithmetic and native libass.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf output && mkdir -p output/fonts expected
node build.mjs
cp node_modules/@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff2 output/fonts/
# Reference: FFmpeg's ass filter (native libass) draws frames 0-74, 200 and 201 of the same script.
ffmpeg -nostdin -hide_banner -loglevel verbose -y -f lavfi -i "color=black:s=640x360:r=25:d=9,format=rgba" \
  -vf "ass=captions.ass:fontsdir=output/fonts,select='lt(n,75)+eq(n,200)+eq(n,201)'" \
  -fps_mode passthrough -f rawvideo -pix_fmt rgba output/native.rgba > output/native.log 2>&1 || { cat output/native.log >&2; exit 1; }
node_modules/.bin/tsx capture.ts > output/capture.log 2>&1 || { cat output/capture.log >&2; exit 1; }
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "jassub-seeked-captions: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "jassub-seeked-captions: OK"
