"""Union, inset, outset, difference and point-along-a-line with Shapely, checked against analytic values and written as SVG."""
import json
import math
from pathlib import Path

import shapely
from shapely.geometry import LineString, Point, box

SEGMENTS = 32  # per quarter circle; part of the result, so it is fixed

def path(polygon):
    rings = [polygon.exterior, *polygon.interiors]
    return " ".join("M" + " L".join(f"{x:.3f},{y:.3f}" for x, y in ring.coords[:-1]) + " Z" for ring in rings)

def draw():
    square = box(100, 100, 300, 300)
    disc = Point(300, 200).buffer(80, quad_segs=SEGMENTS)
    shapes = {
        "union": square.union(disc),
        "difference": square.difference(disc),
        "outset": square.buffer(20, quad_segs=SEGMENTS),
        "inset": square.buffer(-20, join_style="mitre"),
        "ring": disc.difference(Point(300, 200).buffer(40, quad_segs=SEGMENTS)),
    }
    colours = ["#6bc7f3", "#f3a86b", "#c7f36b", "#e86bf3", "#f36b6b"]
    body = "".join(f'<path transform="translate({(i % 3) * 420} {(i // 3) * 400})" fill="{colours[i]}" fill-rule="evenodd" d="{path(s)}"/>' for i, s in enumerate(shapes.values()))
    return shapes, f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1300 800"><rect width="1300" height="800" fill="#16181d"/>{body}</svg>'

shapes, svg = draw()
Path("output/shapes.svg").write_text(svg)
# Regular polygon with 4*SEGMENTS sides inscribed in a circle of radius r.
def disc_area(r):
    n = 4 * SEGMENTS
    return n / 2 * r * r * math.sin(2 * math.pi / n)

near = lambda a, b: abs(a - b) < 1e-6 * max(1, abs(b))
route = LineString([(0, 0), (300, 0), (300, 100)])
middle = route.interpolate(0.5, normalized=True)
result = {
    "version": shapely.__version__,
    "union_is_square_plus_half_disc": near(shapes["union"].area, 200 * 200 + disc_area(80) / 2),
    "difference_is_square_minus_half_disc": near(shapes["difference"].area, 200 * 200 - disc_area(80) / 2),
    "outset_matches_formula": near(shapes["outset"].area, 200 * 200 + 4 * 200 * 20 + disc_area(20)),
    "inset_area": round(shapes["inset"].area, 6),
    "ring_has_one_hole": len(shapes["ring"].interiors) == 1 and near(shapes["ring"].area, disc_area(80) - disc_area(40)),
    "all_valid": all(shape.is_valid for shape in shapes.values()),
    "midpoint_of_400_px_route": [middle.x, middle.y],
    "repeat_svg_identical": draw()[1] == svg,
}
print("GEOS", shapely.geos_version_string)
assert result["inset_area"] == 160 * 160 and False not in result.values(), result
Path("output/result.json").write_text(json.dumps(result, indent=2) + "\n")
