---
name: libheif
description: Turn supplied HEIC photos into PNG or JPEG with heif-dec, upright and with their colour profile. Load before converting phone photos, because it exits 0 on failed writes, missing tiles, lost colour tags and drawn-in checkerboards.
---

# libheif

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
Partial evidence: 13 of 20 checks, 1.23.7 on Linux x86_64, generated files only. **No real phone photo was tested.** For AVIF use libavif.

Silent failures, all seen with exit 0:
- **Exit 0 proves nothing.** A failed write only prints "could not write image". Open every output and treat any stderr text as a failure.
- **Half a file gives a picture.** Missing grid tiles become flat green. `-s` (accepted but not in the help) makes that exit 1. Damaged bytes inside a tile give a smeared tile and no message, even with `-s`: look at the picture.
- **Colour stated by numbers (`nclx`) is dropped.** Display P3 and PQ files come out untagged. An embedded ICC profile is kept byte for byte.
- **Transparent HEIC to JPEG draws a checkerboard.** Use PNG, or `--transparency-composition-mode white`.
- **Several pictures** become `out-1.png`, `out-2.png`; `out.png` is never written.
- **Depth** is skipped without a word unless you pass `--with-aux`.
- JPEG output is 8-bit, also from 10-bit and PQ files.

## Capability map
- `heif-dec`: tested to PNG and JPEG, `-s`, `--with-aux`, `--with-exif`. Untested: TIFF, WebP, Y4M, `--tiles`, `--sequence`.
- `heif-info`: tested for rotation, depth, primary picture and `nclx`.
- `heif-enc`: tested once, `-L --cut-tiles 64 -t 64`, lossless with alpha and profile. Lossy, AVIF and sequences untested.
- [C API](https://github.com/strukturag/libheif/tree/v1.23.7/libheif/api/libheif): untested.

## Install and doctor
`brew install libheif` is unverified. The fixture's `build.sh` builds pinned sources without installing. `vcr doctor` probes `heif-info`.

Licences: library LGPL-3.0, tools MIT, libde265 LGPL-3.0. x265 is GPL-2.0 or later and only needed for encoding. HEVC may also need patent licences; ask before shipping HEIC.

## Smoke test
```sh
vcr example create libheif-heic-intake
cd examples/libheif-heic-intake && ./run.sh   # first run builds, up to 20 minutes
# expect: 13 of 20 checks pass
# expect: libheif-heic-intake: OK
```

## Recipe
```sh
heif-info photo.heic                 # primary, rotation, depth, profile
heif-dec -s photo.heic photo.png     # then open it and check stderr
```
- **Orientation**: `irot` and `imir` are applied and Exif orientation is reset to 1. Do not rotate again. The `--with-exif` side file still holds the old value.
- If a file has Exif orientation but no `irot`, the picture is not turned and the hint is lost. Read it from the HEIC first.
- **Display P3**: a scene that ignores the profile showed colours up to 91 levels off. Convert first; tested with Pillow:
```python
ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(im.info["icc_profile"])), ImageCms.createProfile("sRGB"))
```
- If `heif-info` shows `nclx` primaries 12, the pixels are P3 with no label: assign a P3 profile yourself (untested).
- 10-bit PNG keeps 1024 levels, but white is 65472 of 65535.
- Delivery: `DELIVERY-STILL-SRGB`, `DELIVERY-STILL-FORMAT`.

## Troubleshooting
- 0-byte PNG, "PCS illuminant is not D50": libpng 1.6.43 refused the ICC profile. 1.6.59 accepted it; JPEG worked with both.
- Unknown option: prints the help, exits 0, writes nothing.

## Official docs
[README](https://github.com/strukturag/libheif/blob/v1.23.7/README.md), [releases](https://github.com/strukturag/libheif/releases)
