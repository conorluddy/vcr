"""Judge OSMnx's output against own.py. OSMnx, NetworkX, Shapely and pyproj are never imported here."""

import json
import math
import sys
from pathlib import Path

from PIL import Image

import draw
from own import Town, haversine, line_length, utm

out = Path(sys.argv[1])
FIRST = out / "a"
START, END = 12, 82


def read(path):
    return json.loads(Path(path).read_text())


def close(a, b, limit):
    return len(a) == len(b) and all(abs(x - y) <= limit for x, y in zip(a, b))


def same_points(a, b, limit=1e-9):
    return len(a) == len(b) and all(close(p, q, limit) for p, q in zip(a, b))


def chains(town, main, keep):
    """Own simplified edges: walk from each kept node along two-point streets to the next kept node."""
    rows = []
    for start in keep:
        for edge in town.out[start]:
            walk = [edge]
            while walk[-1][1] not in keep:
                here = walk[-1]
                walk.append(next(e for e in town.out[here[1]] if e[1] != here[0]))
            rows.append((start, walk[-1][1], sorted({e[2] for e in walk}), sum(e[3] for e in walk),
                         sum(e[4] for e in walk), [town.at[start]] + [town.at[e[1]] for e in walk]))
    return sorted(rows, key=lambda r: (r[0], r[1], r[5]))


def match(mine, theirs):
    """How many edges differ in ends, points, metres or seconds."""
    theirs = sorted(theirs, key=lambda r: (r[0], r[1], r[5]))
    if len(mine) != len(theirs):
        return abs(len(mine) - len(theirs))
    return sum(
        not (m[:2] == (t[0], t[1]) and m[2] == sorted(t[2]) and abs(m[3] - t[3]) < 1e-6 and abs(m[4] - t[4]) < 1e-6 and same_points(m[5], t[5]))
        for m, t in zip(mine, theirs)
    )


def raw_match(town, theirs):
    mine = sorted(town.edges)
    theirs = sorted((u, v, ids[0], metres, seconds) for u, v, ids, metres, seconds, _ in theirs)
    streets = [e[:3] for e in mine] == [e[:3] for e in theirs]
    return streets, streets and max(abs(a[3] - b[3]) for a, b in zip(mine, theirs)), streets and max(abs(a[4] - b[4]) for a, b in zip(mine, theirs))


def route_costs(town, keep, rows):
    """The largest difference from the own Dijkstra over every pair, in metres and in seconds."""
    worst, count = {3: 0, 4: 0}, 0
    own = {(n, by): town.dijkstra(n, by)[0] for n in keep for by in (3, 4)}
    for u, v, weight, metres, seconds in rows:
        by, value = (3, metres) if weight == "length" else (4, seconds)
        worst[by] = max(worst[by], abs(value - own[u, by][v]))
        count += 1
    return count, worst


def route_line(town, path, by):
    feature = read(path)["features"][0]
    mine = town.route(START, END, by)
    points = [town.at[START]] + [town.at[e[1]] for e in mine]
    theirs = feature["geometry"]["coordinates"]
    return (same_points(points, theirs)
            and abs(line_length(theirs) - sum(e[3] for e in mine)) < 1e-6
            and abs(feature["properties"]["metres"] - sum(e[3] for e in mine)) < 1e-6
            and abs(feature["properties"]["seconds"] - sum(e[4] for e in mine)) < 1e-6)


def is_route(image, point):
    r, g, b = image.getpixel(tuple(round(v) for v in draw.pixel(point)))
    return r > 170 and g < 110 and b < 110


town = Town(out / "town.osm")
main = town.mainland()
keep = town.corners_and_ends(main)
facts = read(FIRST / "facts.json")
mine = chains(town, main, keep)
checks, seen = {}, {"version": facts["version"]}

streets, metres_off, seconds_off = raw_match(town, facts["raw"])
bridge = {a for a, b, way, *_ in town.edges if way == 1018}
checks["streets"] = streets and not any(1018 in r[2] and {r[0], r[1]} != {21, 43} for r in facts["simple"]) and bridge == {21, 251, 252, 43}
checks["lengths"] = streets and metres_off < 1e-6
checks["simplify"] = len(keep) == 22 and facts["nodes"] == sorted(keep) and match(mine, facts["simple"]) == 0
count, worst = route_costs(town, keep, facts["routes"])
checks["routes"] = count == 2 * 22 * 21 and worst[3] < 1e-6 and worst[4] < 1e-6
by_metres, by_seconds = town.route(START, END, 3), town.route(START, END, 4)
checks["routeLine"] = (route_line(town, FIRST / "shortest.geojson", 3) and route_line(town, FIRST / "quickest.geojson", 4)
                       and {e[2] for e in by_metres} != {e[2] for e in by_seconds})
checks["times"] = streets and seconds_off < 1e-6
# Tagged speeds by type, averaged over directed segments; only residential streets lack one here.
tagged = [float(town.ways[e[2]][1]["maxspeed"]) for e in town.edges if town.ways[e[2]][1]["highway"] == "residential" and "maxspeed" in town.ways[e[2]][1]]
by_type = dict(facts["imputed"])
everything = {}
for *_, way, _, _ in town.edges:
    tags = town.ways[way][1]
    if "maxspeed" in tags:
        speed = tags["maxspeed"]
        everything.setdefault(tags["highway"], []).append(float(speed.removesuffix(" mph")) * (1.60934 if "mph" in speed else 1))
means = [sum(v) / len(v) for v in everything.values()]
checks["imputed"] = (abs(by_type["residential"] - sum(tagged) / len(tagged)) < 1e-9
                     and abs(by_type["service"] - sum(means) / len(means)) < 1e-9 and set(by_type) == {"residential", "service"})
flat = facts["utm"]
shift = max(math.dist(utm(*p, 27), q) for a, b in zip(facts["simple"], flat["edges"]) for p, q in zip(a[5], b[5]))
back = max(max(abs(p[0] - q[0]), abs(p[1] - q[1])) for a, b in zip(facts["simple"], flat["back"]) for p, q in zip(a[5], b[5]))
checks["projected"] = flat["crs"].upper() == "EPSG:32627" and shift < 1e-3 and back < 1e-9
near = [min(keep, key=lambda n: haversine(town.at[n], p)) for p in facts["nearest"]["spots"]]
checks["nearest"] = len(near) == 200 and near == facts["nearest"]["degrees"] == facts["nearest"]["metres"]
checks["graphml"] = facts["graphml"] == {"same": True, "routes": True}
network = read(FIRST / "network.geojson")["features"]
checks["networkFile"] = sorted(f["geometry"]["type"] for f in network) == ["LineString"] * len(mine) and all(
    same_points(m[5], p, 1e-7) for m, p in zip(sorted(mine, key=lambda r: r[5]), sorted(f["geometry"]["coordinates"] for f in network))
)


def area(ids):
    p = [utm(*town.at[i], 27) for i in ids]
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:]))) / 2


want = [["Courtyard House", area(town.ways[1204][0]) - area(town.ways[1205][0]), 1], ["Market Hall", area(town.ways[1201][0]), 0]]
got = [[n, a, h] for n, kind, a, h in facts["buildings"] if kind == "Polygon"]
checks["features"] = len(got) == 2 and all(w[0] == g[0] and w[2] == g[2] and abs(w[1] - g[1]) < 0.01 for w, g in zip(want, got))
names = ["shortest.geojson", "quickest.geojson", "network.geojson"]
offline = out / "offline"
checks["offline"] = all((FIRST / n).read_bytes() == (offline / n).read_bytes() for n in names[:2]) and (out / "left-behind.txt").read_text().split() == []


def network_of(folder):
    rows = [(f["geometry"]["coordinates"], f["properties"]["u"], f["properties"]["v"], f["properties"]["length"], f["properties"]["travel_time"])
            for f in read(folder / "network.geojson")["features"]]
    return sorted(rows)


runs = [FIRST, out / "b", offline]
checks["repeat"] = all(network_of(r) == network_of(FIRST) and all((r / n).read_bytes() == (FIRST / n).read_bytes() for n in names[:2]) for r in runs)
wrong = total = 0
for name, by in (("shortest", 3), ("quickest", 4)):
    path = town.route(START, END, by)
    points = [town.at[START]] + [town.at[e[1]] for e in path]
    length = line_length(points)
    for t in (33, 66, 100):
        image = Image.open(out / f"stills/{name}-{t}.png")
        for metre in range(0, int(length), 5):
            reach = length * t / 100
            if abs(metre - reach) < 12:  # the round end of the stroke
                continue
            total += 1
            wrong += is_route(image, draw.upto(points, metre)[-1]) != (metre < reach)
checks["frames"] = total > 1000 and wrong == 0

# Wrong inputs. Each must be caught.
moved = raw_match(Town(out / "wrong/moved.osm"), facts["raw"])[1]
flipped = Town(out / "wrong/turned.osm")
reversed_rows = raw_match(flipped, facts["raw"])[0]
swapped = read(FIRST / "shortest.geojson")
swapped["features"][0]["geometry"]["coordinates"] = [p[::-1] for p in swapped["features"][0]["geometry"]["coordinates"]]
(out / "wrong/swapped.geojson").write_text(json.dumps(swapped))
controls = {
    "node moved by 10 m: lengths agree": moved < 1e-6,
    "one-way street reversed: streets agree": reversed_rows,
    "one-way street reversed: pairs with another route cost": sum(
        abs(v - flipped.dijkstra(n, 3)[0].get(m, math.inf)) > 1e-6 for n in keep for m, v in town.dijkstra(n, 3)[0].items() if m in keep
    ) > 0,
    "latitude first: route line accepted": route_line(town, out / "wrong/swapped.geojson", 3),
}
online = read(out / "online.json")
summary = {
    **seen,
    "checks": checks,
    "failed": [k for k, v in checks.items() if not v],
    "counts": {"directed segments": len(town.edges), "nodes kept": len(keep), "edges kept": len(mine), "route pairs compared": count,
               "still samples": total, "still samples wrong": wrong},
    "routes 12 to 82": {n: [round(sum(e[3] for e in p), 1), round(sum(e[4] for e in p), 1), list(dict.fromkeys(town.ways[e[2]][1]["name"] for e in p))]
                        for n, p in (("shortest: m, s, streets", by_metres), ("quickest: m, s, streets", by_seconds))},
    "controls": controls,
    "traps": read(out / "traps.json"),
    "online": online,
}
(out / "summary.json").write_text(json.dumps(summary, indent=2, ensure_ascii=False) + "\n")
(out / "measured.json").write_text(json.dumps({"metres off": metres_off, "seconds off": seconds_off, "routes off": worst, "UTM off, m": shift, "round trip off, degrees": back}, indent=2))
if controls["one-way street reversed: streets agree"] or controls["latitude first: route line accepted"] or controls["node moved by 10 m: lengths agree"] or len(keep) != 22:
    sys.exit("a wrong input was not caught")
