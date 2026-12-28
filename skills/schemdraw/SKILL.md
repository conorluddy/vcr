---
name: schemdraw
description: Draw electrical circuit schematics as SVG from Python with Schemdraw, and reveal them element by element without the drawing jumping. Load when a scene needs real component symbols; use d2, graphviz or pikchr for boxes and arrows.
---

# Schemdraw

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Static SVG schematics, plus a build-up when a scene shows and hides parts of the finished file. Schemdraw has no timeline.
- It draws; it does not simulate or check a circuit. A wire that misses by less than the stroke width looks joined.
- VCR evidence covers one RC and op-amp circuit with 0.23 on Linux x86_64, viewed in Chromium. macOS is untested.

## Capability map
| Area | Official reference | VCR |
| --- | --- | --- |
| Placement: `at`, `to`, `tox`, `toy`, `anchor` | [Placement](https://github.com/cdelker/schemdraw/blob/0.23/docs/usage/placement.rst) | tested |
| Electrical elements | [Elements](https://github.com/cdelker/schemdraw/blob/0.23/docs/elements/electrical.rst) | source, resistor, capacitor, op-amp, ground, dot, line tested |
| Labels with sub- and superscripts | [Labels](https://github.com/cdelker/schemdraw/blob/0.23/docs/usage/labels.rst) | subscripts tested |
| Backends: `svg`, `matplotlib` | [Backends](https://github.com/cdelker/schemdraw/blob/0.23/docs/usage/backends.rst) | `svg` tested |
| Timing diagrams, logic, flowcharts, state machines | [Element pages](https://github.com/cdelker/schemdraw/tree/0.23/docs/elements) | untested |

## Install and doctor
```sh
python3 -m venv .venv && .venv/bin/pip install schemdraw==0.23
.venv/bin/python -c "import schemdraw; print(schemdraw.__version__)"
```

## Smoke test
```sh
cd examples/schemdraw-circuit-build && ./run.sh
# expect: schemdraw-circuit-build: OK
```
Needs the workspace's Node packages and Chromium. The first run builds its venv in `output/venv`.

## Recipe: a circuit
```python
import schemdraw, schemdraw.elements as elm
schemdraw.use("svg")                      # else Matplotlib draws when it is importable
dwg = schemdraw.Drawing(show=False)       # else the desktop viewer opens
dwg.config(font="My Font")
dwg.add_svgdef("<style>@font-face{...}</style>")   # base64 font, so the file stands alone
dwg.add(elm.SourceSin().up().label("$V_{in}$"))
r1 = dwg.add(elm.Resistor().right().label("R1\n1.6 kΩ"))
dwg.add(elm.Capacitor().down().label("C1", loc="bottom"))
dwg.add(elm.Line().to((0, 0)))            # close the loop on a coordinate or anchor
amp = dwg.add(elm.Opamp(leads=True).right().at(r1.end).anchor("in2"))
svg = dwg.get_imagedata("svg").decode()
```
- Join parts by anchor (`r1.end`, `amp.out`, `tox`, `toy`), not by typed lengths.
- An element without a direction keeps the previous one, so say `.right()` after a wire that ran left.
- Ship the font with the file (`TYPO-FONT-SHIP`).

## Recipe: reveal it step by step
- Each drawing's viewBox fits its own contents, so fitting every step to the frame makes the circuit jump and shrink. This breaks `MOTION-CHOR-005`.
- Either copy `viewBox`, `width` and `height` from the finished SVG onto each partial one, or inline the finished SVG and toggle node visibility from `t`. The fixture's frames were identical both ways.
- Nodes carry no ids, and labels and dots come after the lines. `tag_steps` in `examples/schemdraw-circuit-build/check.py` finds each node's step by comparing partial drawings.
- Wait for the embedded font before exposing `window.__scene` (`TYPO-FONT-READY`).

## Troubleshooting
- **Label cut off at the edge:** widths are estimated per character. Runs of `w`, `@` or `W` overflowed; ordinary words did not. Raise `dwg.config(margin=...)` (outside the fixture, 1 instead of 0.1 grew the canvas).
- **Labels in a serif or another font:** the default is written as `font-family="sans"`, which is not a CSS generic. Set `font` yourself.
- **Op-amp feedback wire vanishes:** without `leads=True` it runs along the triangle's edge.
- **`resvg_py` says "SVG has an invalid size":** sizes are in `pt`; pass `dpi=96` (seen outside the fixture).

## Official docs
- [Documentation site](https://schemdraw.readthedocs.io/en/stable/) (not reachable from the test machine; the links above are its source at tag 0.23)
- [Repository](https://github.com/cdelker/schemdraw)
