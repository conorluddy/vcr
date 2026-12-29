"""Inputs OSMnx takes and answers without an error, or fails on. Recorded, not judged."""

import json
import subprocess
import sys
import tempfile
import warnings
from pathlib import Path

import geopandas as gpd
import networkx as nx
import osmnx as ox
from pyproj import Geod
from shapely import LineString, Point

import subject
import town
from own import line_length

warnings.simplefilter("always")
source, out = Path(sys.argv[1]), Path(sys.argv[2])
raw = subject.load(source)
graph = subject.simplified(raw)
found = {}


def attempt(call):
    with warnings.catch_warnings(record=True) as seen:
        try:
            result = call()
        except Exception as error:  # noqa: BLE001 the kind of error is the finding
            return f"{type(error).__name__}: {str(error)[:110]}"
    return f"{result}" + (f" (warned: {str(seen[0].message)[:80]})" if seen else "")


def small(ways, nodes=None):
    """A tiny XML file with only these ways."""
    path = out / "small.osm"
    town.write(path, nodes or {1: (0, 0), 2: (300, 0), 3: (300, 200), 4: (0, 200), 5: (600, 0)}, ways)
    return path


def metres(g, path, weight="length"):
    return round(float(ox.routing.route_to_gdf(g, path, weight=weight)["length"].sum()))


# The one-line way in, with no choice of streets.
naive = ox.graph_from_xml(source)
kinds = [d for *_, d in naive.edges(data=True) if "highway" not in d]
found["default load: edges that are not streets"] = len(kinds)
found["default load: 33 to 24, metres (streets only)"] = f"{metres(naive, ox.shortest_path(naive, 33, 24))} ({metres(graph, ox.shortest_path(graph, 33, 24))})"
found["default load: route to the island goes by ferry"] = ox.shortest_path(naive, 25, 93) is not None
found["default load: river kept"] = any(n in naive for n in (331, 333))
found["default load: footpath and private drive kept"] = [any(d.get("highway") == h for *_, d in naive.edges(data=True)) for h in ("footway", "service")]

# Islands and far points.
lon, lat = raw.nodes[93]["x"], raw.nodes[93]["y"]
node, far = ox.nearest_nodes(graph, lon, lat, return_dist=True)
found["island point on the mainland graph"] = f"node {node}, {round(far)} m away"
whole = ox.simplify_graph(raw)
found["island kept: nearest node and route"] = f"node {ox.nearest_nodes(whole, lon, lat)}, {ox.shortest_path(whole, 12, 93)}"
found["island kept: route_to_gdf of no route"] = attempt(lambda: ox.routing.route_to_gdf(whole, ox.shortest_path(whole, 12, 93)))
node, far = ox.nearest_nodes(graph, 2.35, 48.86, return_dist=True)
found["point in Paris"] = f"node {node}, {round(far / 1000)} km away"
node, far = ox.nearest_nodes(graph, 45.003, -19.995, return_dist=True)
found["latitude first"] = f"node {node}, {round(far / 1000)} km away"
utm = ox.project_graph(graph)
node, far = ox.nearest_nodes(utm, -19.995, 45.003, return_dist=True)
found["degrees on a projected graph"] = f"node {node}, {round(far / 1000)} km away"
found["route from a node to itself"] = attempt(lambda: ox.shortest_path(graph, 12, 12))

# Simplification.
found["start at a plain corner (node 11)"] = attempt(lambda: ox.shortest_path(graph, 11, 82))
x, y = raw.nodes[209]["x"], raw.nodes[209]["y"]
node, far = ox.nearest_nodes(graph, x, y, return_dist=True)
found["half way along Ring Road"] = f"node {node}, {round(far)} m away; nearest_edges {tuple(map(int, ox.nearest_edges(graph, x, y)))}"
kept = ox.simplify_graph(ox.truncate.largest_component(raw), edge_attrs_differ=["maxspeed"])
found["edge_attrs_differ=['maxspeed'] keeps node 61"] = 61 in kept
found["straight edges without a geometry attribute"] = sum("geometry" not in d for *_, d in graph.edges(data=True))
late = ox.graph_from_xml(source, simplify=False, retain_all=True)
late.remove_edges_from([(u, v, k) for u, v, k, d in late.edges(keys=True, data=True) if d.get("highway") not in subject.CARS or d.get("access") == "private"])
late = ox.simplify_graph(ox.truncate.largest_component(late))
ox.add_edge_travel_times(ox.add_edge_speeds(late, fallback=40))
found["13 to 14, seconds: speeds before, after simplifying"] = [round(g[13][14][0]["travel_time"], 1) for g in (graph, late)]

# Which of two streets is drawn.
path = ox.shortest_path(graph, 22, 23, weight="travel_time")
found["quickest 22 to 23, metres: weight given, weight left out"] = [metres(graph, path, "travel_time"), metres(graph, path)]
path = ox.shortest_path(graph, 22, 14, weight="travel_time")
found["quickest 22 to 14 makes the forbidden right turn"] = path[:3] == [22, 23, 13]

# Tags.
road = {"highway": "residential", "maxspeed": "50"}
found["motorway without oneway: directed edges"] = len(ox.graph_from_xml(small({9: ([1, 2], {"highway": "motorway"})})).edges)
speeds = {}
for text in ("50", "30 mph", "10 knots", "DE:urban", "walk", "none", "50;30", "50|30"):
    g = ox.graph_from_xml(small({9: ([1, 2], {"highway": "residential", "maxspeed": text})}))
    speeds[text] = round(ox.add_edge_speeds(g, fallback=99)[1][2][0]["speed_kph"], 1)
found["maxspeed text to km/h, fallback 99"] = speeds
found["no maxspeed anywhere"] = attempt(lambda: ox.add_edge_speeds(ox.graph_from_xml(small({9: ([1, 2], {"highway": "residential"})}))))

# Damaged or unusual extracts.
clipped = small({9: ([1, 2, 777], road)})
found["way with a missing node"] = attempt(lambda: len(ox.graph_from_xml(clipped)))
ring = small({8: ([1, 2, 5], road), 9: ([3, 4, 6, 3], road)}, {1: (0, 0), 2: (300, 0), 5: (600, 0), 3: (0, 200), 4: (90, 200), 6: (50, 300)})
found["separate ring, retain_all: nodes before, after simplifying"] = [len(ox.graph_from_xml(ring, retain_all=True, simplify=s)) for s in (False, True)]

# Degrees are not metres.
line = json.loads((out / "a/shortest.geojson").read_text())["features"][0]["geometry"]["coordinates"]
flat = LineString(line)
half = flat.interpolate(0.5, normalized=True)
so_far = [p for p in line if flat.project(Point(p)) < flat.length / 2] + [(half.x, half.y)]
found["halfway in degrees is this share of the metres"] = round(line_length(so_far) / line_length(line), 3)
drawn = ox.routing.route_to_gdf(utm, ox.shortest_path(utm, 12, 82))
found["projected 12 to 82, metres: length attribute, drawn line"] = [round(float(v), 1) for v in (drawn["length"].sum(), drawn.length.sum())]

geodesic = Geod(ellps="WGS84").line_length(*zip(*line))
found["12 to 82 on the ellipsoid, metres"] = round(geodesic, 1)

# Files.
rows = {(f["properties"]["u"], f["properties"]["v"]): f["properties"] for f in json.loads((out / "a/network.geojson").read_text())["features"]}
found["network.geojson speed_kph, 12 to 13 and 21 to 12"] = [repr(rows[k]["speed_kph"]) for k in ((12, 13), (21, 12))]
found["network.geojson length is a number"] = isinstance(rows[12, 13]["length"], float)
ox.save_graph_geopackage(graph, out / "town.gpkg")
ox.save_graph_geopackage(graph, out / "directed.gpkg", directed=True)
one, both = (gpd.read_file(out / f"{n}.gpkg", layer="edges") for n in ("town", "directed"))
found["GeoPackage edges: graph, default, directed"] = [len(graph.edges), len(one), len(both)]
found["GeoPackage oneway comes back as"] = sorted({repr(v) for v in one["oneway"]})
found["GeoPackage merged osmid comes back as"] = repr(next(v for v in both["osmid"] if "[" in str(v)))
ours = graph.copy()
nx.set_edge_attributes(ours, {(12, 13, 0): {"drawn": False, "rank": 3, "highway_no": "007"}})
ox.save_graphml(ours, out / "ours.graphml")
again = ox.load_graphml(out / "ours.graphml")[12][13][0]
found["GraphML own attributes come back as"] = [repr(again[k]) for k in ("drawn", "rank", "highway_no")]
found["GraphML bool('False')"] = bool(again["drawn"])

# A set of strings has no fixed order between Python processes, and the first highway type sets a guessed speed.
blend = small({8: ([1, 2], {"highway": "primary", "name": "x"}), 9: ([2, 5], {"highway": "service", "name": "x"}),
               10: ([1, 4], {"highway": "service", "maxspeed": "10"}), 11: ([1, 3], {"highway": "primary", "maxspeed": "90"})})
probe = "import sys,osmnx as ox; g=ox.graph_from_xml(sys.argv[1]); ox.add_edge_speeds(g); d=g[5][1][0]; print(d['highway'], round(d['speed_kph']))"
answers = {
    subprocess.run([sys.executable, "-c", probe, str(blend)], env={"PYTHONHASHSEED": str(s)}, capture_output=True, text=True, check=True).stdout.strip()
    for s in range(4)
}
found["primary (90) and service (10) merged, 4 hash seeds: guessed km/h"] = sorted(answers)

# Optional packages and default folders.
bare = "import sys\nsys.modules['sklearn']=sys.modules['scipy']=None\nimport osmnx as ox\ng=ox.graph_from_xml(sys.argv[1])\nfor h in (g, ox.project_graph(g)):\n try: ox.nearest_nodes(h,0,0)\n except ImportError as e: print(e)"
found["nearest_nodes with plain `pip install osmnx`"] = subprocess.run([sys.executable, "-c", bare, str(source)], capture_output=True, text=True, check=True).stdout.splitlines()
with tempfile.TemporaryDirectory(dir=out) as cwd:
    subprocess.run([sys.executable, "-c", "import sys, osmnx as ox; ox.save_graphml(ox.graph_from_xml(sys.argv[1]))", str(source.resolve())], cwd=cwd, check=True)
    found["save_graphml without a path writes"] = sorted(str(p.relative_to(cwd)) for p in Path(cwd).rglob("*") if p.is_file())
(out / "traps.json").write_text(json.dumps(found, indent=2, ensure_ascii=False))
print(json.dumps(found, indent=2, ensure_ascii=False))
