---
name: pngquant
description: Lossy PNG palette quantisation with alpha via the pngquant CLI. Load when a flat-colour overlay PNG (sticker, icon, lower third, sprite) must get much smaller and controlled colour loss is acceptable; use oxipng for lossless recompression and libwebp for photographs.
---

# pngquant

`vcr` below means `node <plugin-root>/cli/vcr.mjs`; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits

- Shrinks a flat-colour RGBA graphic to an indexed PNG (at most 256 colours) and keeps its alpha. Choosing PNG for a still is a delivery decision (`DELIVERY-STILL-FORMAT`); banding and dithering risk are covered by `DELIVERY-BANDING` and `DELIVERY-DITHER`.
- Lossy. Never run it on masters or fixture inputs; quantise a copy and keep the original (`DELIVERY-CHECKSUM` for the delivered file).
- Evidence covers pngquant 3.0.3 on macOS arm64, one generated 512x512 card with antialiased shapes and a soft shadow, 256 colours, `--quality 70-95 --speed 1`: `examples/pngquant-flat-graphic-quantise`.
- **Smooth gradients are the wrong input.** An earlier fixture (`examples/pngquant-palette-quantise`, recorded fail) pushed a two-axis gradient into 64 colours: the quality floor was missed (exit 99), and without the floor the file grew from 1,754 B to 14,817 B and lost its fully transparent and fully opaque pixels.
- Not for pixel-identical recompression (`oxipng`), photographs where size matters (`libwebp`) or animation (`gifsicle`). Untested: photographs, noise, other colour counts and quality ranges.

## Capability map

From the [README](https://github.com/kornelski/pngquant/blob/main/README.md) and `pngquant --help`.

| Area | Flags | In the fixture |
| --- | --- | --- |
| Colour count | positional `[ncolors]`, 2 to 256 | 256 (and 64 in the failed run) |
| Quality gate | `--quality min-max`; exit 99 below `min` | 70-95 |
| Speed | `--speed 1..11` | 1 |
| Output | `--output`, `--force`, `--ext` | `--output`, `--force` |
| Dithering | `--nofs` | default only |
| Size guard, metadata | `--skip-if-larger`, `--strip` | untested |
| Library | libimagequant | untested |

## Install and doctor

```sh
brew install pngquant
vcr doctor            # reports pngquant as found or missing; it does not read the version
pngquant --version    # 3.0.3 is the version that ran
```

## Smoke test

```sh
vcr example create pngquant-flat-graphic-quantise
cd examples/pngquant-flat-graphic-quantise && ./run.sh
# expect: pngquant-flat-graphic-quantise: OK
```

Recorded on 2026-12-30: exit 0 (pngquant reports Q=97), 34 palette entries with tRNS, alpha range 0 to 1, the `#ff5e3a` probe exact, 3,964 B against a 53,144 B source, PSNR 51.416 dB, repeat byte-identical.

## Recipe

```sh
pngquant --quality 70-95 --speed 1 --force --output out/card.png 256 -- in/card.png
status=$?   # 0 written; 99 quality floor missed, nothing written
```

- The colour count is positional. `--ncolors 256` is rejected.
- `--quality` is a gate and a target: below `min` pngquant exits 99 and writes nothing; once `max` is reached it stops adding colours (34 of 256 here).
- Check the result, do not assume it: alpha minimum and maximum, a brand-colour pixel, and file size against the source (`magick identify`, `magick compare -metric PSNR`, or `dssim`).

## Reproducible bytes

pngquant with the same input bytes and options gave the same output bytes. It also copies the source's text metadata. ImageMagick writes `date:create` and `date:modify` into every PNG, so two exports seconds apart quantise to different hashes. Write the source with:

```sh
magick ... -define png:exclude-chunks=date,time source.png
```

`pngquant --strip` is documented for the same purpose and untested here. `--help` on 3.0.3 calls it the default on a Mac, yet the fixture's output still carried the source's date chunks.

## Troubleshooting

- Exit 99: the `--quality` minimum was not reachable. Raise the colour count or lower `min`; if the source is a gradient or a photograph, use another tool.
- Output larger than the source: seen on the gradient. Keep the original; `--skip-if-larger` is documented, untested.
- Hashes differ between runs of the same pipeline: source metadata, see above.

## Official docs

- [pngquant.org](https://pngquant.org/) and the [README](https://github.com/kornelski/pngquant/blob/main/README.md)
- Licence: GPL-3.0-or-later with an additional legacy copyright notice; a commercial licence is offered (per the README; the full text was not read). Check before bundling it in a distributed product.
