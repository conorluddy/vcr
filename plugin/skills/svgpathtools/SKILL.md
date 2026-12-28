---
name: svgpathtools
description: Get length, point and tangent at a distance along an SVG path in Python with svgpathtools, for constant-speed motion or crossings. Load once svgpathtools has been chosen; reversed tangents, arcs in groups and some file elements go wrong without an error.
---

# svgpathtools

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Path maths for Python scenes: length, a place at a distance, crossings, crops. It draws nothing; pair it with `drawsvg`.
- In Node or the browser, use `svg-path-commander` or `getPointAtLength`.
- VCR evidence is **partial**: 1.8.0 on Linux x86_64. Nothing was run on macOS, and no movie was made.

## Capability map
| Area | Official reference | VCR |
| --- | --- | --- |
| `parse_path`, `length`, `ilength`, `point`, `unit_tangent` | [path.py](https://github.com/mathandy/svgpathtools/blob/master/svgpathtools/path.py) | tested |
| `Document(file).paths()` | [document.py](https://github.com/mathandy/svgpathtools/blob/master/svgpathtools/document.py) | tested, several gaps |
| `intersect`, `cropped` | path.py | simple cases tested |
| Smoothing, area, curvature, `wsvg`, `SaxDocument` | [README](https://github.com/mathandy/svgpathtools#readme) | untested |

## Install and doctor
```sh
python3.12 -m venv .venv && .venv/bin/pip install svgpathtools==1.8.0
.venv/bin/python -c "from importlib.metadata import version; import svgpathtools; print(version('svgpathtools'))"
```

## Smoke test
```sh
cd examples/path-constant-speed && ./run.sh
# expect: path-constant-speed: OK
```
It prints 18 `KNOWN FAIL` lines first. It needs Playwright's Chromium.

## Recipe
```python
from svgpathtools import parse_path

path = parse_path("M60 220 C60 180 70 60 420 60")
length = path.length()

def marker(progress):  # 0..1, already eased
    s = min(length, length * progress)      # rounding past the end raises
    z = path.point(path.ilength(s))         # x = z.real, y = z.imag
    a = path.point(path.ilength(max(0, s - 0.01)))
    b = path.point(path.ilength(min(length, s + 0.01)))
    return z, (b - a) / abs(b - a)          # direction from nearby points
```
- **`path.point(0.5)` is not halfway.** With even T the longest step on this cubic was 8.34 times the shortest; with `ilength` it was 1.0002.
- **Don't trust `unit_tangent` at a zero-length handle** (`C` whose first control is the start point): it pointed backwards in 4 of 8 directions. Points 0.01 units apart, as above, gave the right direction.
- Moves between subpaths add no length, so the marker jumps. Animate `path.continuous_subpaths()` separately (untested).
- `ilength` took up to about 3 ms on Béziers and 29 ms on an ellipse arc. Work out all frames once, before drawing.

## Reading a file
Use `Document`; `svg2paths` ignores transforms. Find paths by `path.element.get("id")`, not position.

| In the file | Result, no error | Do instead (untested) |
| --- | --- | --- |
| `<a>`, nested `<svg>` | missing | move the path into a `<g>` |
| `style` transform, `transform-origin` | ignored | `transform` attribute |
| Tilted arc in a stretched group; arc under an x-y swap | wrong shape | convert arcs to cubics first |
| Circle, ellipse | starts left, anticlockwise (browser: right, clockwise) | write a `<path>` |
| `rx` over half the width | wrong shape | clamp it |
| `viewBox` | not applied | scale yourself |

## Troubleshooting
- `s is not in interval [0, curve.length()]`: clamp as in the recipe.
- `Maximum iterations reached`: very large coordinates. Pass `s_tol=1e-6`.
- Bare `AssertionError`: a zero-length segment, or an arc that ends where it starts. Remove it.
- Old length after an edit: replace the segment (`path[0] = ...`) instead of changing its `end`.
- Wrong crop: the path repeats a segment.

## Official docs
- [Repository and README](https://github.com/mathandy/svgpathtools)
- [1.8.0 on PyPI](https://pypi.org/project/svgpathtools/1.8.0/)
