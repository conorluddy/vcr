---
name: picosvg
description: Flatten SVG strokes, dashes, clip paths, transforms and use into absolute filled paths with picosvg, before path maths, a morph or a plot. Load once picosvg has been chosen; masks, filters, markers and stylesheets are often dropped without an error.
---

# picosvg

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- SVG in, SVG out: only gradients, opacity groups and filled `<path>` elements remain.
- It does not make paths compatible for a morph. Two icons came out with different path and command counts; normalise with `svg-path-commander` or resample with `morphicons` (that step is untested).
- For a smaller file use `svgo`. For filters and masks, rasterise with `resvg`.
- VCR evidence is **partial**: 0.23.0 on Linux x86_64. Nothing was run on macOS.

## Capability map
| Area | Official reference | VCR |
| --- | --- | --- |
| `picosvg` CLI | [README](https://github.com/googlefonts/picosvg#readme) | `--output_file` tested; `--clip_to_viewbox`, `--allow_text`, `--drop_unsupported` untested |
| `SVG.fromstring(...).topicosvg()` | [svg.py](https://github.com/googlefonts/picosvg/blob/main/src/picosvg/svg.py) | tested, with `ndigits` 3 and 6 |
| Path reuse (`svg_reuse`) | [source](https://github.com/googlefonts/picosvg/tree/main/src/picosvg) | untested |

## Install and doctor
```sh
python3.12 -m venv .venv && .venv/bin/pip install picosvg==0.23.0 skia-pathops==0.9.2
.venv/bin/python -c "from importlib.metadata import version; import picosvg.svg; print(version('picosvg'))"
```
`picosvg --help` exits 1 even when it works.

## Smoke test
```sh
cd examples/picosvg-flatten-strokes && ./run.sh
# expect: picosvg-flatten-strokes: OK
```
It prints 13 `KNOWN FAIL` lines first. The first run builds its own venv.

## Recipe
```python
from picosvg.svg import SVG

class FineSVG(SVG):
    tolerance = 0.005  # user units; the default is 0.1% of the shorter viewBox side

svg = FineSVG.fromstring(source)
svg.topicosvg(inplace=True)  # inplace: a copy would fall back to plain SVG
flat = svg.tostring()
```
- **Write artwork in about 1000 units.** Curve accuracy depends on the size of the coordinates, before transforms, so a `scale()` wrapper does not help. An icon in 1000 units matched; in 24 units its edges moved; in 1 unit the ring was lumpy. More decimals did not fix it.
- **Small round caps and dots** need the finer tolerance. By default a 12-unit dot in a 640x480 file had area 132 instead of 125.1.
- Commands can be `A C L M Q Z`: untouched circles keep arcs and strokes become `Q`.

## What changes the picture
| Source | Result | Do instead |
| --- | --- | --- |
| Mask, filter or stylesheet inside `<defs>` | dropped, no error | search the source for them first |
| Marker, blend mode, pattern, `vector-effect`, `paint-order`, `objectBoundingBox` clip | dropped or wrong, no error | same |
| Opacity on one shape with fill and stroke | darker band where they overlap | put the opacity on a `<g>` around it (matched) |
| Bounding-box gradient on a stroke | stretched | use `userSpaceOnUse` |

Always draw source and result with `resvg` and look at the difference.

## Troubleshooting
- `Only use #fragment supported, reject`: `<use>` has plain `href`. Write `xlink:href`.
- `Unable to convert to picosvg: BadElement: /svg[0]/text[0]`: text, images, and masks, filters or styles outside `<defs>`. Outline text first.
- An element with an `id`, a fill and a stroke becomes two paths; the id is removed (seen in source, not checked).

## Official docs
- [Repository and README](https://github.com/googlefonts/picosvg)
- [0.23.0 on PyPI](https://pypi.org/project/picosvg/0.23.0/)
