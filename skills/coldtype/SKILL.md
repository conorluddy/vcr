---
name: coldtype
description: Animate a word's variable-font weight and tracking per frame from Python with Coldtype, exported as SVG frames without a display. Load when a kinetic type title is authored in Python; use fonttools for font files and drawsvg for general vector scenes.
---

# Coldtype

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- One function of the frame number returns a word as outlines; export SVG, then rasterise with `resvg`.
- Evidence is partial: 0.13.11, one font, SVG only, Linux x86_64. Outlines, kerning and tracking matched fontTools; one hairline frame missed a pixel check, and missed it without Coldtype too.
- Coldtype's own PNG and PDF output is untested: skia-python did not import (`libEGL.so.1` missing).
- Licence: installing it brings `potracer` (GPLv2+), `easing-functions` (GPL 3.0, loaded by `import coldtype`) and `exrex` (AGPLv3+). Review before redistributing.

## Capability map
| Area | Reference | VCR |
| --- | --- | --- |
| Text, axes, tracking | [Repository](https://github.com/coldtype/coldtype) | tested |
| `@animation`, CLI, SVG | same | tested |
| Skia raster, effects, viewer, video export | same | untested |

## Install and doctor
```sh
python3 -m venv .venv && .venv/bin/pip install coldtype==0.13.11
.venv/bin/coldtype --version   # 0.13.11
```

## Smoke test
```sh
cd examples/coldtype-variable-word && ./run.sh
# expect: coldtype-variable-word: OK
```
It also prints one `KNOWN FAIL` line, for frame 0 of the pixel check.

## Recipe: plain Python (preferred)
```python
from pathlib import Path
from coldtype import *
from coldtype.pens.svgpen import SVGPen

RECT, N = Rect(960, 240), 25
FONT = Font("Inter.woff2")  # raises if missing

def frame(i):
    t = i / (N - 1)
    return StSt("Waveform", FONT, 160, wght=t, tu=120 * (1 - t)).translate(24, 66).f(hsl(0.6, 0.8, 0.4))

Path("frames").mkdir(exist_ok=True)
for i in range(N):
    Path(f"frames/{i:04d}.svg").write_text(SVGPen.Composite(frame(i), RECT))
```
An error stops the script with exit 1. Shuffled order and a second process gave the same bytes.

## Recipe: the CLI
Wrap `frame` in `@animation(RECT, timeline=Timeline(N, fps=25), fmt="svg")`, taking `f` and using `f.i`, then:
```sh
timeout 60 coldtype word.py -nv 1 -a -of frames </dev/null
```
- `-nv` needs the `1`. Without `-a` it writes one frame and never exits.
- **Exit 0 proves nothing.** A script that raised on one frame exited 0 with 24 of 25 files. Count the files.
- Set `fmt="svg"` in the script. `-r svg` alone writes SVG text into `.png` files.
- Without Skia, PNG output silently becomes SVG. `-s 2` does nothing to SVG.

## Silent failures
- **Axes run 0 to 1.** `wght=700` gives 900 with no warning. For real units add `scaleVariations=False`.
- A misspelt or absent axis is ignored: `wgth=0.9` stayed at 400.
- A missing font given as a string becomes the bundled Recursive. Always use `Font(path)`. See `TYPO-FONT-SHIP`.
- A character the font lacks becomes `.notdef`; check `[g.name for g in StyledString(text, style).glyphs]`.
- `tu` counts font units, not thousandths of the size as its docstring says: `tu=100` was 48.8 thousandths in a 2048-unit font.
- Gradient ids are random, so SVG bytes change on each export.
- SVG points are rounded to 0.1 px.

## Troubleshooting
- `RENDERER> SVG (skia-python not installed)`: it may be installed and failing; run `python -c "import skia"` for the reason.
- The command hangs: `-a` is missing.

## Official docs
- [Repository and README](https://github.com/coldtype/coldtype)
- [PyPI](https://pypi.org/project/coldtype/)
