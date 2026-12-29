---
name: hdrify
description: Read and write EXR, Radiance HDR, gain-map JPEG (Ultra HDR) and JPEG XL in plain JavaScript and tone-map them to SDR previews. Load once hdrify is chosen; 2.2.0 has silent faults with dark .hdr output, cropped EXR and ACEScg.
---

# hdrify

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
For getting a plain RGB(A) scanline EXR or `.hdr` into Node, and SDR previews out. Evidence is **partial**: 2.2.0, Linux x86_64, one synthetic scene. Wrong with no error:
- **`.hdr` output bands shadows.** Below 0.5, values fall on 1/255 steps: dark ground kept 6 colours, a correct writer 5555. A row starting near 0.0098 grey can make the file unreadable. Write EXR.
- **EXR data window with a y offset**: the picture shifts down, black rows above. Refuse unless `metadata.dataWindow` starts at 0, 0.
- **ACEScg is labelled `linear-rec709`.** Check `metadata.chromaticities`. The CLI refuses PNG but writes the JPEG.
- **Values over the half range** (100000) become infinity in every compressed EXR, then read as 0. `compression: "none"` is the only float32 output.
- **Reads and writes zero negatives, infinity and NaN**, writes in your own array. Pass `sanitize: false` to `readExr` and `writeExr`; `writeHdr` has no such option.
- Extra channels (`depth.Z`) are dropped; luminance/chroma EXR turns grey.

Use `openimageio-oiiotool` or `openexr` for those files, `libultrahdr` for reference gain maps.

## Capability map
| Area | VCR |
| --- | --- |
| [`readExr`, `writeExr`](https://hdrify.ben3d.ca/docs/api/core/), ten compressions | tested; tiled, multipart, layer-only refused |
| `readHdr`, `writeHdr` | read 0.39 % bright; write fails when dark |
| `encodeGainMap`, `writeJpegGainMap`, `readJpegGainMap` | tested; libultrahdr reads the result |
| `readJxl`, `writeJxl` | tested both ways against libjxl; animation untested |
| `applyToneMapping`: reinhard, aces, neutral, agx | match published curves within one 8-bit code |
| `resizeImage`, `flipImage`, browser, [React](https://www.npmjs.com/package/hdrify-react) | untested |

## Install and doctor
```sh
pnpm add hdrify@2.2.0 hdrify-cli@2.2.0
pnpm exec hdrify --help
```
`vcr doctor` does not probe it. The CLI adds sharp, whose libvips is LGPL.

## Smoke test
```sh
cd examples/hdrify-exr-hdr-roundtrip && ./run.sh
# expect: hdrify-exr-hdr-roundtrip: OK (64 of 78 checks pass)
```
It also prints 14 `KNOWN FAIL` lines.

## Recipes
```sh
pnpm exec hdrify convert in.exr preview.png --tonemapping aces   # RGB, alpha dropped
pnpm exec hdrify convert in.exr out.jpg --quality 95             # gain map
```
```ts
const image = readExr(bytes, { sanitize: false });
const gain = encodeGainMap(image, { toneMapping: "reinhard" });
writeFileSync("out.jpg", writeJpegGainMap(gain, { quality: 95 }));
writeFileSync("out.exr", writeExr(image, { compression: "none", sanitize: false }));
writeFileSync("out.jxl", writeJxl(image, { bitDepth: "float32" })); // default is half
```
- Name the curve: the CLI and `applyToneMapping` default to reinhard, `encodeGainMap` to aces.
- `exposure` on a gain-map JPEG scales the HDR too, not just the preview.
- `encodeGainMap` zeroes negatives in `image` too (read in its source, not run): save the EXR first if they matter.

## Troubleshooting
- `missing gain map metadata`: the file has only ISO 21496-1 metadata, as libultrahdr 2.0.2 writes; hdrify needs XMP.
- `Invalid typed array length`: the EXR data window starts at a negative row or column.
- `expected #?RADIANCE, got #?RGBE`: `readHdr(bytes, { headerStrict: false })`, untested.
- `EXPOSURE` in a `.hdr` is ignored unless you pass `output: "physicalRadiance"`.

## Official docs
- [Documentation](https://hdrify.ben3d.ca/docs/), [repository](https://github.com/bhouston/hdrify)
