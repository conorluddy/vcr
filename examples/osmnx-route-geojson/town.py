"""Write the invented town as OSM XML. Metres on paper become degrees at 45 N, 20 W, in open ocean."""

import math
import sys
from pathlib import Path
from xml.sax.saxutils import quoteattr

DEGREE = math.pi * 6371009 / 180
LAT, LON = 45.0, -20.0


def grid(row, col):
    # Uneven on purpose, so that no two routes are equally long.
    x = 250 * (col - 1) + (row * 37 + col * 53) % 41 - 20
    y = 200 * (row - 1) + (row * 61 + col * 29) % 31 - 15
    return x, y


def curve(a, b, bulge, count):
    """Points between a and b on a sine bulge to the right of the direction of travel."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    size = math.hypot(dx, dy)
    for i in range(1, count + 1):
        t = i / (count + 1)
        off = bulge * math.sin(math.pi * t)
        yield a[0] + dx * t + dy / size * off, a[1] + dy * t - dx / size * off


def town():
    nodes = {10 * r + c: grid(r, c) for r in range(1, 5) for c in range(1, 6)}
    cx, cy = nodes.pop(34)
    nodes |= {71: (cx, cy - 22), 72: (cx + 22, cy), 73: (cx, cy + 22), 74: (cx - 22, cy)}
    x, y = nodes[13]
    x2, y2 = nodes[14]
    nodes[61] = (x + (x2 - x) * 0.24, y + (y2 - y) * 0.24)
    nodes |= {81: (nodes[44][0] + 15, 690), 82: (nodes[44][0] + 90, 740), 83: (nodes[43][0] + 5, 680)}
    nodes |= {91: (1560, 210), 92: (1600, 330), 93: (1700, 380)}
    nodes |= {i: p for i, p in enumerate(curve(nodes[15], nodes[45], 330, 17), 201)}  # Ring Road
    nodes |= {i: p for i, p in enumerate(curve(nodes[25], nodes[35], -45, 7), 231)}  # Bow Lane
    nodes |= {i: p for i, p in enumerate(curve(nodes[22], nodes[23], 75, 9), 241)}  # Crescent
    nodes |= {i: p for i, p in enumerate(curve(nodes[21], nodes[43], -20, 2), 251)}  # Skyway
    nodes |= {301: (560, 225), 311: (90, 60), 312: (150, 60), 313: (150, 120), 314: (90, 120)}
    nodes |= {321: (110, 80), 322: (130, 80), 323: (130, 100), 324: (110, 100)}
    nodes |= {331: (-150, 820), 332: (400, 780), 333: (1200, 860)}

    def way(name, highway, ids, **tags):
        return ids, {"highway": highway, "name": name, **tags}

    ways = {
        1001: way("South Road", "primary", [11, 12, 13, 61], maxspeed="50"),
        1002: way("South Road", "primary", [61, 14, 15], maxspeed="30"),
        1003: way("Mill Street", "residential", [21, 22, 23, 24, 25], maxspeed="30"),
        1004: way("North Street", "residential", [31, 32, 33, 74]),
        1005: way("North Street", "residential", [72, 35]),
        1006: way("High Terrace", "tertiary", [41, 42, 43, 44, 45], maxspeed="30 mph"),
        1007: way("First Avenue", "residential", [11, 21, 31, 41], maxspeed="30"),
        1008: way("Second Avenue", "residential", [12, 22, 32, 42], maxspeed="30", oneway="yes"),
        # Listed northwards, travelled southwards.
        1009: way("Third Avenue", "residential", [13, 23, 33, 43], maxspeed="30", oneway="-1"),
        1010: way("Fourth Avenue", "residential", [14, 24, 71], maxspeed="30"),
        1011: way("Fourth Avenue", "residential", [73, 44], maxspeed="30"),
        1012: way("North Circus", "residential", [71, 72, 73, 74, 71], maxspeed="20", junction="roundabout"),
        1013: way("Fifth Avenue", "residential", [15, 25], maxspeed="30"),
        1014: way("Bow Lane", "residential", [25, *range(231, 238), 35], maxspeed="20"),
        1015: way("Fifth Avenue", "residential", [35, 45], maxspeed="30"),
        1016: way("Ring Road", "trunk", [15, *range(201, 218), 45], maxspeed="90"),
        1017: way("The Crescent", "secondary", [22, *range(241, 250), 23], maxspeed="80"),
        1018: way("Skyway", "secondary", [21, 251, 252, 43], maxspeed="60", bridge="yes", layer="1"),
        1019: way("Cooper's Close", "residential", [44, 81, 82], maxspeed="20"),
        1020: way("Isle Row", "residential", [91, 92, 93], maxspeed="30"),
        # Not for this scene's cars.
        1101: way("Park Path", "footway", [11, 22]),
        1102: way("Depot Drive", "service", [43, 83], access="private"),
        # Not streets at all.
        1201: ([33, 24, 301, 33], {"building": "yes", "name": "Market Hall"}),
        1202: ([25, 91], {"route": "ferry", "name": "Isle Ferry"}),
        1203: ([331, 332, 333], {"waterway": "river", "name": "Long Water"}),
        1204: ([311, 312, 313, 314, 311], {}),
        1205: ([321, 322, 323, 324, 321], {}),
    }
    relations = {
        5001: ([("way", 1204, "outer"), ("way", 1205, "inner")],
               {"type": "multipolygon", "building": "yes", "name": "Courtyard House"}),
        # The quickest way from 22 to 14 makes this turn. OSMnx is not expected to obey it.
        5002: ([("way", 1017, "from"), ("node", 23, "via"), ("way", 1009, "to")],
               {"type": "restriction", "restriction": "no_right_turn"}),
    }
    return nodes, ways, relations


def write(path, nodes, ways, relations=()):
    def tags(values):
        return "".join(f"<tag k={quoteattr(k)} v={quoteattr(v)}/>" for k, v in values.items())

    lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<osm version="0.6" generator="vcr town.py">']
    for i, (x, y) in nodes.items():
        lat = LAT + y / DEGREE
        lon = LON + x / DEGREE / math.cos(math.radians(LAT))
        lines.append(f'<node id="{i}" lat="{lat:.7f}" lon="{lon:.7f}" version="1"/>')
    for i, (refs, values) in ways.items():
        body = "".join(f'<nd ref="{n}"/>' for n in refs)
        lines.append(f'<way id="{i}" version="1">{body}{tags(values)}</way>')
    for i, (members, values) in dict(relations).items():
        body = "".join(f'<member type="{t}" ref="{r}" role="{role}"/>' for t, r, role in members)
        lines.append(f'<relation id="{i}" version="1">{body}{tags(values)}</relation>')
    path.write_text("\n".join([*lines, "</osm>", ""]))


if __name__ == "__main__":
    out = Path(sys.argv[1])
    (out / "wrong").mkdir(parents=True, exist_ok=True)
    nodes, ways, relations = town()
    write(out / "town.osm", nodes, ways, relations)
    # Wrong on purpose, for the judge's controls: a node moved by 10 m, a one-way street turned round.
    x, y = nodes[13]
    write(out / "wrong/moved.osm", nodes | {13: (x, y + 10)}, ways, relations)
    refs, tags = ways[1008]
    write(out / "wrong/turned.osm", nodes, ways | {1008: (refs[::-1], tags)}, relations)
