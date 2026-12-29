"""Write an invented town, 60 N 20 W in open ocean, as OSM XML."""

import math
import random
import sys
from pathlib import Path
from xml.sax.saxutils import quoteattr

from own import degrees

TURN = math.radians(12)
random.seed(7)
nodes, ways, relations = [], [], []


def turn(u, v):
    return u * math.cos(TURN) - v * math.sin(TURN), u * math.sin(TURN) + v * math.cos(TURN)


def way(points, tags=None, closed=False):
    first = len(nodes) + 1
    nodes.extend(points)
    refs = list(range(first, len(nodes) + 1)) + ([first] if closed else [])
    ways.append((refs, tags or {}))
    return len(ways)


def blob(u, v, a, b, wobble=0.0, count=48):
    ring = []
    for i in range(count):
        t = 2 * math.pi * i / count
        r = 1 + wobble * math.sin(3 * t + 1)
        ring.append(turn(u + a * r * math.cos(t), v + b * r * math.sin(t)))
    return ring


def near(u, v, cu, cv, a, b):
    return ((u - cu) / a) ** 2 + ((v - cv) / b) ** 2 < 1


def lake(u, v, grow=0):
    return near(u, v, -200, 160, 165 + grow, 105 + grow)


def forest(u, v, grow=0):
    return near(u, v, 400, 270, 185 + grow, 135 + grow)


def park(u, v):
    return 100 < u < 300 and -160 < v < 0


def motorway(u):
    return -300 - u * 0.25


def railway(u):
    return -370 - u * 0.25


# Streets on a turned grid of 100 by 80 m, wider than the map so that the edge cuts them.
def street(points, highway, bridge=False):
    run = []
    for u, v in [*points, (None, None)]:
        gone = u is None or v < motorway(u) + 25 or (not bridge and (lake(u, v, 12) or forest(u, v, 8))) or park(u, v)
        if not gone:
            run.append((u, v))
            continue
        if len(run) > 1:
            way([turn(*p) for p in run], {"highway": highway, **({"bridge": "yes"} if bridge else {})})
        run = []


for i in range(-7, 8):
    kind = {0: "primary", -3: "tertiary", 3: "tertiary"}.get(i, "residential")
    street([(i * 100, v * 10) for v in range(-64, 65)], kind)
for j in range(-8, 9):
    kind = {0: "secondary", 2: "secondary", -2: "service"}.get(j, "residential")
    street([(u * 10, j * 80) for u in range(-70, 71)], kind, bridge=j == 2)
way([turn(u, motorway(u)) for u in range(-700, 701, 100)], {"highway": "motorway"})
way([turn(u, railway(u)) for u in range(-700, 701, 100)], {"railway": "rail"})
way([turn(100 + 10 * i, -80 + 45 * math.sin(i / 20 * 2 * math.pi)) for i in range(21)], {"highway": "footway"})

# Lake: two shore ways and an island, joined by a relation.
shore = blob(-200, 160, 160, 100, 0.06)
a = way(shore[:25])
b = way([shore[24], *shore[25:], shore[0]])
ways[b - 1][0][0], ways[b - 1][0][-1] = ways[a - 1][0][-1], ways[a - 1][0][0]
island = way(blob(-225, 110, 42, 26, count=24), closed=True)
relations.append(([(a, "outer"), (b, "outer"), (island, "inner")], {"natural": "water"}))
way(blob(400, 270, 180, 130, 0.05), {"landuse": "forest"}, closed=True)
way([turn(*p) for p in [(106, -154), (294, -154), (294, -6), (106, -6)]], {"leisure": "park"}, closed=True)
way([turn(*p) for p in [(12, 92), (88, 92), (88, 148), (12, 148)]], {"amenity": "parking"}, closed=True)


def house(u0, v0, u1, v1, tags=None):
    return way([turn(*p) for p in [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]], tags, closed=True)


house(-238, 102, -216, 120, {"building": "yes"})  # on the island
house(-118, -100, -82, -84, {"building": "yes"})  # over a street, as an arcade
outer, inner = house(16, 176, 84, 224), house(36, 190, 64, 210)
relations.append(([(outer, "outer"), (inner, "inner")], {"building": "yes"}))
for i in range(-6, 6):
    for j in range(-7, 7):
        u0, v0 = i * 100, j * 80
        if (i, j) in {(0, 1), (0, 2)}:
            continue
        for row in (v0 + 9, v0 + 45):
            u = u0 + 9.0
            while u < u0 + 80:
                wide = min(random.uniform(14, 32), u0 + 91 - u)
                deep = random.uniform(18, 26)
                box = [(u, row), (u + wide, row), (u + wide, row + deep), (u, row + deep)]
                clash = any(lake(*p, 16) or forest(*p, 12) or park(*p) or p[1] < motorway(p[0]) + 22 or math.hypot(*p) > 640 or (-122 < p[0] < -78 and -104 < p[1] < -60) for p in box)
                if not clash and wide > 10 and random.random() < 0.88:
                    house(*box[0], *box[2], {"building": "yes"})
                u += wide + random.choice([0.0, 7.0, 7.0])


def tag(tags):
    return "".join(f"<tag k={quoteattr(k)} v={quoteattr(v)}/>" for k, v in tags.items())


if __name__ == "__main__":
    lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<osm version="0.6" generator="vcr invented town">']
    lines += [f'<node id="{i}" lat="{lat:.9f}" lon="{lon:.9f}"/>' for i, (lon, lat) in enumerate(degrees(nodes), 1)]
    lines += [f'<way id="{i}">' + "".join(f'<nd ref="{r}"/>' for r in refs) + tag(tags) + "</way>" for i, (refs, tags) in enumerate(ways, 1)]
    for i, (members, tags) in enumerate(relations, 1):
        refs = "".join(f'<member type="way" ref="{r}" role="{role}"/>' for r, role in members)
        lines.append(f'<relation id="{i}">{refs}<tag k="type" v="multipolygon"/>{tag(tags)}</relation>')
    Path(sys.argv[1]).write_text("\n".join([*lines, "</osm>"]))
