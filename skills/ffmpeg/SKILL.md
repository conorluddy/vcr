---
name: ffmpeg
description: Encode, mux, filter, probe and assemble media with FFmpeg and ffprobe, including image sequences to video and alpha-preserving ProRes 4444. Use for any encode, mux, probe or filtergraph task; it is the delivery path for every renderer in VCR. Not for high-quality GIF (use gifski), still-image drawing or compositing (use imagemagick) or shot detection (use pyscenedetect).
---

# FFmpeg and ffprobe

Delivery path for every renderer in VCR. Native output (Blender, browser capture, ImageMagick sequences) always becomes video here.


`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this SKILL.md; inside the VCR repository it is `pnpm vcr`. Run it from the workspace (the directory holding `vcr.json`).
## Use cases and limits
- Image sequence to MP4/MOV/WebM/GIF; audio mux; trim and concatenate; overlay and crossfade via filtergraphs; probe any media.
- Not a timeline: composition decisions live in VCR's resolver (Layer 2). FFmpeg receives resolved frame intervals.
- Output bytes differ across FFmpeg builds; verify with ffprobe metadata and frame hashes, not container hashes.
- Licence LGPL-2.1, or GPL when built with GPL components; Homebrew's build is GPL.

## Capability map
- Command groups: `ffmpeg` handles input/output options, codecs (`libavcodec`), containers and streams (`libavformat`), filters (`libavfilter`), devices (`libavdevice`), scaling/resampling, and protocols; `ffprobe` inspects streams, packets, frames, and containers ([FFmpeg documentation](https://ffmpeg.org/documentation.html), [filters](https://ffmpeg.org/ffmpeg-filters.html)).
- VCR evidence covers numbered PNG sequence input, H.264/yuv420p encoding, AAC audio mux with `-shortest`, and ffprobe metadata. Alpha codecs, GIF palettes, overlays/crossfades, trims/concat, frame/packet inspection, device IO, and other codec/filter families are not exercised by the fixture.

## Install and doctor
```text
brew install ffmpeg
ffmpeg -version | head -1    # e.g. 8.x from Homebrew, 6.1 on Ubuntu 24.04; any recent release works
vcr doctor                   # records it in ~/.vcr/environment/<hostname>.json
```
Validated 8.0.1 on macOS arm64 and 6.1.1 on Linux x86_64 (2026-11-04), see `examples/ffmpeg-assembly`.

## Smoke test
```text
examples/ffmpeg-assembly/run.sh
# expect: ffmpeg-assembly: OK
```
Outside the VCR repository, `vcr example create ffmpeg-assembly` copies the example into the workspace first. It builds 48 frames at 24 fps with a 2 s 440 Hz tone, muxes them with `-shortest`, and diffs the streams and format of `ffprobe` against `expected/` (2.000000 s, AAC 48 kHz). Evidence: 8.0.1 on macOS arm64 and 6.1.1 on Linux x86_64.

## Encode
Documentation-only in VCR: the fixture encodes H.264 `yuv420p` and nothing else here (see the capability map). Delivery rules for these flags: `DELIVERY-CHROMA-SUBSAMPLING`, `DELIVERY-EVEN-DIMENSIONS`, `DELIVERY-FASTSTART`, `DELIVERY-COLOR-TAGS`, `DELIVERY-MASTER-ALPHA` (read with `vcr rules info <ID>`; the thresholds live there).
```text
ffmpeg -y -i in.mov -c:v libx264 -crf 18 -preset slow -pix_fmt yuv420p -movflags +faststart out.mp4   # web delivery
ffmpeg -y -i in.mov -c:v libvpx-vp9 -b:v 0 -crf 30 -pix_fmt yuva420p out.webm                        # web with alpha
ffmpeg -y -i in.mov -c:v prores_ks -profile:v 4444 -pix_fmt yuva444p10le out.mov                      # intermediate with alpha
```
`yuv420p` needs even dimensions: `-vf "scale=trunc(iw/2)*2:trunc(ih/2)*2"` when in doubt.

## GIF
Untested in VCR (documentation only).
```text
ffmpeg -y -framerate 24 -i frames/frame-%04d.png -vf "split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3" -loop 0 out.gif
```
Build the palette from the frames themselves; without it colours band badly. GIF has 1-bit alpha only, so soft edges need a matte colour. For higher quality, use gifski on the same frames.

## Mux
The `-shortest` mux of PNG frames and a tone is shown by the fixture; the `-c:v copy` and `concat` lines are untested. Duration check: `DELIVERY-DURATION-MATCH`.
```text
ffmpeg -y -i video.mp4 -i voice.wav -c:v copy -c:a aac -b:a 192k -shortest out.mp4
ffmpeg -y -i a.mp4 -i b.mp4 -filter_complex "[0:v][1:v]concat=n=2:v=1:a=0[v]" -map "[v]" out.mp4
```
`-shortest` ends at the shorter stream; declare which stream is authoritative in the render manifest.

## Filtergraph
Untested in VCR (documentation only).
```text
ffmpeg -y -i bg.mp4 -i fg.mov -filter_complex "[0:v][1:v]overlay=x=100:y=50:format=auto[v]" -map "[v]" out.mp4
ffmpeg -y -i a.mp4 -i b.mp4 -filter_complex "[0:v][1:v]xfade=transition=fade:duration=1:offset=4[v]" -map "[v]" out.mp4
```
`format=auto` on overlay keeps the foreground's alpha. Filters run in the input's colour range; PNGs are full range, so set `-color_range pc` awareness deliberately.

## Probe
The first command is the fixture's pattern (stream and format JSON); the per-frame command is untested. Constant frame rate check: `DELIVERY-FPS-CONSTANT`.
```text
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,nb_frames,pix_fmt -show_entries format=duration -of json in.mp4
ffprobe -v error -select_streams v:0 -show_frames -show_entries frame=pts_time -of csv=p=0 in.mp4 | head
```
The JSON form is what the examples diff against.

## Image sequences
The first command matches the fixture; the still hold and the back-to-frames lines are untested.
```text
ffmpeg -y -framerate 30 -i frames/frame-%04d.png -c:v libx264 -pix_fmt yuv420p -movflags +faststart out.mp4
ffmpeg -y -loop 1 -framerate 30 -i card.png -t 3 -c:v libx264 -pix_fmt yuv420p out.mp4     # hold a still
ffmpeg -y -i in.mp4 -vf fps=30 frames/frame-%04d.png                                      # back to frames
```
- `-framerate` on the input sets the sequence clock; `-r` on the output resamples. Use only `-framerate` for sequences.
- Gaps break `%04d`; use `-pattern_type glob -i 'frames/*.png'` only when gaps are intended.
- Durations round to the container timebase. Record the ffprobe duration; do not assume frames / fps.

## Techniques
Documentation-only: the fixture covers none of these. Each is a route in `catalog/techniques/` that ends in an FFmpeg step; the technique record owns the look and its craft rules (`vcr techniques info <id> --full`), this guide only the command.
```text
# duotone: grey, then map black and white to two colours (curves points are 0..1 per channel)
ffmpeg -y -i in.mp4 -vf "format=gray,format=rgb24,curves=r='0/0.07 1/0.95':g='0/0.08 1/0.78':b='0/0.16 1/0.30'" -c:v libx264 -pix_fmt yuv420p out.mp4
# film-grain: seeded noise as the last pass, so every render of the same input matches
ffmpeg -y -i in.mp4 -vf "noise=alls=12:allf=t:all_seed=7" -c:v libx264 -pix_fmt yuv420p out.mp4
```
- `device-framing`: the frames-cli step hands over a recording; encode it with the Encode lines above.
- `noise` flags per the filter docs: `t` varies the noise per frame, `u` makes it uniform rather than gaussian; with the seed set, repeat renders of the same input should match (untested here, check by hashing decoded frames, not the container).

## Troubleshooting
- `height not divisible by 2`: see Encode.
- Washed-out colour from PNGs: range or colour-space mismatch; the compositor spike will fix the convention, until then test with `-vf scale=in_range=pc:out_range=tv`.
- Alpha lost: the codec or pixel format has no alpha; use prores_ks 4444, vp9 yuva420p, or PNG/qtrle.

## Official docs
https://ffmpeg.org/documentation.html · https://ffmpeg.org/ffmpeg-filters.html (evidence ran 8.0.1 and 6.1.1; pick the manual for your build)
