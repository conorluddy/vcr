---
name: imagemagick
description: Generate, convert, inspect, compare and montage images from the CLI with ImageMagick 7 (`magick`). Load for test frames, contact sheets, pixel probes, alpha checks and image-sequence fixes in VCR; use FFmpeg for video, libvips for fast bulk resizing and OpenImageIO for EXR or colour-managed work.
---

# ImageMagick 7


`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this SKILL.md; inside the VCR repository it is `pnpm vcr`. Run it from the workspace (the directory holding `vcr.json`).
## Use cases and limits
- Synthetic frames for fixtures, contact sheets for review, pixel and alpha inspection, format conversion, perceptual diffs.
- Not for video: hand sequences to FFmpeg. Text rendering needs an explicit `-font` on macOS (no default font is configured).

## Capability map
ImageMagick 7's CLI surface is grouped around `magick` (read, transform, compose, draw and write images), `identify` (image properties), `compare` (image differences), `montage` (contact sheets), and `mogrify` (in-place batch transforms). The broad `magick` command covers format conversion, resize/crop, colour, layers, masks, drawing, annotations and metadata; consult the [command-line tools guide](https://imagemagick.org/script/command-line-tools.php/) and [command-line options](https://imagemagick.org/script/command-line-options.php/) for exact syntax and delegates.

Existing VCR evidence directly exercises synthetic drawing via `magick` in `examples/ffmpeg-assembly` (macOS arm64, 7.1.2-15; Linux x86_64, 6.9.12-98 through a shim). `examples/imagemagick-known-answers` (macOS arm64, 7.1.2-36) checks `identify`, alpha statistics, covered area, `-trim` bounds, pixel probes, `compare`, resize, append and montage against exact answers for hard-edged input: all exact except two `compare` readings, below. `mogrify`, broad transforms, delegates, fonts and colour-managed workflows remain untested by VCR evidence. Discovery of a CLI command does not imply VCR support.

## Install and doctor
```text
brew install imagemagick
magick --version | head -1   # expect: Version: ImageMagick 7.x
```
Run `pnpm vcr doctor`; this guide never means the tool is installed. Evidence covers ImageMagick 7.1.2-15 on macOS arm64 and, separately, ImageMagick 6.9.12-98 on Linux x86_64 reached through a `magick` to `convert` shim (v6 syntax is not otherwise tested).

## Smoke test
```text
examples/ffmpeg-assembly/run.sh   # expect: ffmpeg-assembly: OK
```
`magick` draws 48 numbered 320x180 frames, FFmpeg muxes them, and ffprobe must count 48 h264 frames (see `examples/ffmpeg-assembly`). The frames are not kept, so the check is indirect; only the drawing recipe below is shown by this fixture.

## Recipes
Only the first recipe is shown by the fixture; the others are from the official docs and untested in VCR.

Synthetic frame (tested) with a per-frame marker (no fonts needed):
```text
magick -size 320x180 "xc:hsl(120,60%,30%)" -fill white -draw "rectangle 0,0 60,20" frame-0010.png
```
Dimensions and channels:
```text
magick identify -format "%w %h %[channels]\n" in.png
```
Alpha statistics (0 = fully transparent, 1 = opaque):
```text
magick in.png -alpha extract -format "min=%[fx:minima] max=%[fx:maxima] mean=%[fx:mean]\n" info:
```
Contact sheet from a sequence:
```text
magick montage frames/frame-00*.png -tile 6x -geometry 320x180+4+4 -background '#111410' sheet.png
```
Difference between two renders. **`AE` is not a pixel count** on 7.1.2-36: it averages differing samples over the channels, so 100 pixels changed in one of three channels print `33.3333`. Zero still means identical. An older build on this machine did print the pixel count (a fixture recorded 15365 on 2026-11-16 that reads 4756.18 today), so never store an `AE` value as a count.
```text
magick compare -metric AE a.png b.png null:                      # 0 only when identical; otherwise a channel-averaged count
magick a.png b.png -compose difference -composite -alpha off -threshold 0 -format '%[fx:mean*w*h]' info:   # differing pixels
magick compare -metric AE \( a.png -alpha extract \) \( b.png -alpha extract \) null:   # differing pixels in alpha only
```
`compare` exits 1 when images differ; add `|| true` under `set -e`. `PSNR` of identical images prints `120`, not `inf`.

Measurements that were exact in the fixture:
```text
magick identify -format '%w %h' f.png                                     # size
magick f.png -alpha extract -format '%[fx:minima] %[fx:maxima]' info:     # alpha range
magick f.png -alpha extract -format '%[fx:mean*w*h]' info:                # covered area in pixels
magick f.png -alpha extract -trim -format '%X %Y %w %h' info:             # bounds of the non-transparent part
```
Write PNGs with `-define png:exclude-chunks=date,time` when their bytes will be hashed: ImageMagick otherwise stamps the creation time into each file.

## Techniques (untested)
Technique records that list ImageMagick: `duotone`, `film-grain`, `halftone-screen`, `device-framing` (`pnpm vcr techniques info <id>`). Their own limits say the evidence draws solid frames and does not cover colour mapping, grain or compositing. A starting point for duotone, documentation-only (grey, then a two-colour ramp, [`+level-colors`](https://imagemagick.org/script/command-line-options.php#level-colors)):
```text
magick in.png -colorspace Gray +level-colors "#101820","#f2d16b" out.png
```
Declare a seed for any grain or noise so a re-render matches (`FX-SEED-DECLARED`), and inspect alpha edges after any resample (`FX-PREMULT-EDGES`); `vcr rules info <ID>` owns both rules' thresholds.

## Troubleshooting
- An `AE` "pixel difference" is a fraction or smaller than expected: it is channel-averaged, see Recipes.
- Two exports of the same image hash differently: PNG date chunks, see Recipes.
- `unable to read font`: pass `-font /System/Library/Fonts/Supplemental/Arial.ttf` or avoid text.
- `convert` is deprecated in v7; always call `magick`. On a host with ImageMagick 6 only, the fixture ran through a `magick` to `convert` shim; syntax beyond the fixture is untested there.

## Official docs
https://imagemagick.org/script/command-line-tools.php
