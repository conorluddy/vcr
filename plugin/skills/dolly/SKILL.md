---
name: dolly
description: Film a UI screenshot or short recording on a virtual screen with Dolly's keyframed camera, headless from a stage.json, to PNG frames, MP4 or ProRes 4444 with alpha. Load once dolly has been chosen for a screen shot with a camera move.
---

# Dolly

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- One flat screen, one camera, one `stage.json`. For a device bezel use `frames-cli`; for other 3D objects `three-js` or `blender-background`.
- Evidence (partial): Dolly 0.3.1, Linux x86_64, software OpenGL, 640x360. macOS, GPUs, 4K and depth-of-field accuracy are untested.

## Silent failures first
- **Recording at another rate than the film:** a 24 fps clip in a 30 fps film showed 6 of 30 frames wrong. Convert it first (0 wrong after): `ffmpeg -i in.mp4 -vf "fps=30:round=up,tpad=stop_mode=clone:stop_duration=1" out.mp4`. `tpad` must cover the time the clip stays on screen.
- **Stills of a recording:** `--frame` can differ from the film with such a clip, or once the clip has ended (film 23, still 22). Judge from the film.
- **Look is on by default:** bloom, glass, grain and vignette moved patches by up to 14 of 255. For exact colours set each to 0, as `CLEAN` in the example's `scene.py` (then 0.36).
- **Colour input:** ICC profiles are ignored, so convert to sRGB. An untagged BT.709 recording was 23.1 off; tag it.
- **Accepted without a warning:** keys after the end, a 2 mm lens, `--transparent` with H.264 (no alpha), transparent screenshot pixels (drawn opaque).

## Capability map
| Area | Reference | VCR |
| --- | --- | --- |
| `render`: stills, `png-seq`, `h264`, `prores4444` | [README](https://github.com/0xBreadguy/dolly/blob/v0.3.1/README.md) | tested |
| `stage.json` | [schema](https://github.com/0xBreadguy/dolly/blob/v0.3.1/schemas/stage.v0.2.schema.json) | camera, cuts, look |
| `hevc10`, `--cache`, `capture`, sound, cues | README | untested |
| Studio, [recording](https://github.com/0xBreadguy/dolly/blob/v0.3.1/docs/recording.md), [MCP](https://github.com/0xBreadguy/dolly/blob/v0.3.1/docs/mcp.md) | docs | untested |

## Install and doctor
Unpack the 0.3.1 release archive (URL and checksum in the example's `run.sh`); it needs `ffmpeg`, `libEGL` and `libGLESv2`. `vcr doctor` does not claim it is installed.
```sh
dolly --version   # expect: dolly 0.3.1
```

## Smoke test
```sh
examples/dolly-screen-shot/run.sh
# expect: dolly-screen-shot: OK
```
It prints four `KNOWN FAIL` lines.

## Recipe
```sh
export LIBGL_ALWAYS_SOFTWARE=1 EGL_PLATFORM=surfaceless   # no GPU or display
dolly render shot --size 640x360 --codec png-seq --out shot/out/frames
dolly render shot --size 640x360 --out shot/out/film.mp4
```
- `--out` is relative to the current folder, not the project.
- Units are metres; the screen is centred on the origin and faces +z. Its shape comes from the first image; later ones must match.
- `easing` shapes the move **into** its key. Positive `roll_deg` turns the picture clockwise.
- `fov_deg` between keys blends focal length, not angle.
- Subpixel stripes show only below about 0.3 virtual pixels per output pixel: move close or lower `virtual_resolution`.
- Alpha: `"background_mode": "transparent"` plus `--transparent`, as `png-seq` or `prores4444`; it is straight.
- Repeat runs were pixel-identical, grain included.
- Check text with `TYPO-CONTRAST`, speed with `CAMERA-PAN-SPEED`, long moves with `A11Y-MOTION-FULLFRAME`.

## Troubleshooting
- `UnknownField`: a misspelt key; it is not named, so check against the schema.
- `PngReadHeaderFailed`: image missing or not a PNG.
- `libEGL.so.1: cannot open`: see `run.sh`.
- Errors exit 1 and write nothing.

## Official docs
- [README](https://github.com/0xBreadguy/dolly/blob/v0.3.1/README.md), [architecture](https://github.com/0xBreadguy/dolly/blob/v0.3.1/ARCHITECTURE.md)
