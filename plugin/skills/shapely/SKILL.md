---
name: shapely
description: Compute polygon unions, differences, insets, outsets and points along a line in Python with Shapely, then write them as SVG. Load for geometry inside a Python scene; use clipper2 in Node and paper-js to keep Bezier curves.
---

# Shapely

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Geometry only: Shapely draws nothing. Write its coordinates to SVG, or pass them to `drawsvg`, `vsketch` or `cartopy`.
- Curves become line segments. The segment count is part of the result, so fix it.
- Coordinates are plain numbers: pixels here, or map units in a projection you choose.
- VCR evidence covers 2.2.0 with GEOS 3.14.1 on Linux x86_64 with small shapes.

## Capability map
| Area | Official reference | VCR |
| --- | --- | --- |
| Union, difference, intersection | [Set operations](https://shapely.readthedocs.io/en/stable/set_operations.html) | `union`, `difference` tested |
| `buffer` for inset and outset | [Constructive operations](https://shapely.readthedocs.io/en/stable/constructive.html) | round outset, mitred inset tested |
| `interpolate`, distance along a line | [Linestring operations](https://shapely.readthedocs.io/en/stable/linear.html) | `interpolate` tested |
| Simplify, hulls, predicates, spatial index | [Manual](https://shapely.readthedocs.io/en/stable/manual.html) | untested |
| Array functions for many shapes | [User guide](https://shapely.readthedocs.io/en/stable/) | untested |

## Install and doctor
```sh
python3.12 -m venv .venv && .venv/bin/pip install shapely==2.2.0
.venv/bin/python -c "import shapely; print(shapely.__version__, shapely.geos_version_string)"
```

## Smoke test
```sh
cd examples/shapely-polygon-ops && ./run.sh
# expect: shapely-polygon-ops: OK
```
The first run builds its own venv in `output/venv`.

## Recipe: combine, offset, write
```python
from shapely.geometry import Point, box
disc = Point(300, 200).buffer(80, quad_segs=32)
shape = box(100, 100, 300, 300).union(disc)
outset = shape.buffer(20, quad_segs=32)
inset = shape.buffer(-20, join_style="mitre")

def path(polygon):
    rings = [polygon.exterior, *polygon.interiors]
    return " ".join("M" + " L".join(f"{x:.3f},{y:.3f}" for x, y in ring.coords[:-1]) + " Z" for ring in rings)
```
- Draw with `fill-rule="evenodd"` so holes stay open.
- A Boolean can return a `MultiPolygon`, and a deep inset can return an empty shape. Handle both before calling `path`.
- For a marker moving along a route, use `line.interpolate(progress, normalized=True)`, with `progress` a pure function of the frame.

## Troubleshooting
- No failures were seen in the fixture.
- Coordinates differ between machines: compare `shapely.geos_version_string`, and pin the wheel (documented risk, not reproduced here).

## Official docs
- [Shapely documentation](https://shapely.readthedocs.io/en/stable/)
- [Repository](https://github.com/shapely/shapely)
