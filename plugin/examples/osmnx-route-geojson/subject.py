"""Everything OSMnx is asked to do for the claim. No network: the only input is an OSM XML file."""

import json
import random
import sys
from itertools import pairwise
from pathlib import Path

import networkx as nx
import osmnx as ox
from pyproj import Transformer

CARS = {"primary", "secondary", "tertiary", "residential", "trunk", "service"}


def load(path):
    """graph_from_xml takes every way in the file as a street, so choose the streets before simplifying."""
    graph = ox.graph_from_xml(path, simplify=False, retain_all=True)
    unwanted = [
        (u, v, k) for u, v, k, d in graph.edges(keys=True, data=True)
        if d.get("highway") not in CARS or d.get("access") == "private"
    ]
    graph.remove_edges_from(unwanted)
    graph.remove_nodes_from(list(nx.isolates(graph)))
    # Speeds go on before simplifying, while each segment still has one limit.
    ox.add_edge_speeds(graph, hwy_speeds=dict.fromkeys(CARS, 40), fallback=40)
    return ox.add_edge_travel_times(graph)


def simplified(raw):
    return ox.simplify_graph(ox.truncate.largest_component(raw))


def route_file(graph, start, end, weight, path):
    nodes = ox.shortest_path(graph, start, end, weight=weight)
    # The weight again: without it the shorter of two parallel streets is drawn.
    edges = ox.routing.route_to_gdf(graph, nodes, weight=weight)
    points = []
    for line in edges.geometry:
        points += [p for p in line.coords if not points or p != points[-1]]
    feature = {
        "type": "Feature",
        "properties": {"metres": edges["length"].sum(), "seconds": edges["travel_time"].sum()},
        "geometry": {"type": "LineString", "coordinates": points},
    }
    path.write_text(json.dumps({"type": "FeatureCollection", "features": [feature]}))


def points_of(graph, u, v, data):
    if "geometry" in data:
        return list(data["geometry"].coords)
    return [(graph.nodes[n]["x"], graph.nodes[n]["y"]) for n in (u, v)]


def edge_rows(graph):
    return sorted(
        [u, v, d["osmid"] if isinstance(d["osmid"], list) else [d["osmid"]], d["length"], d["travel_time"],
         points_of(graph, u, v, d)]
        for u, v, d in graph.edges(data=True)
    )


def pair_costs(graph):
    return {
        weight: {u: dict(nx.single_source_dijkstra_path_length(graph, u, weight=weight)) for u in graph}
        for weight in ("length", "travel_time")
    }


def main(source, out):
    out.mkdir(parents=True, exist_ok=True)
    raw = load(source)
    graph = simplified(raw)
    ox.graph_to_gdfs(graph, nodes=False).reset_index().to_file(out / "network.geojson", driver="GeoJSON")
    route_file(graph, 12, 82, "length", out / "shortest.geojson")
    route_file(graph, 12, 82, "travel_time", out / "quickest.geojson")

    utm = ox.project_graph(graph)
    back = ox.project_graph(utm, to_latlong=True)
    rng = random.Random(7)
    spots = [(rng.uniform(-20.004, -19.982), rng.uniform(44.998, 45.008)) for _ in range(200)]
    metres = [Transformer.from_crs(4326, utm.graph["crs"], always_xy=True).transform(*p) for p in spots]
    ox.save_graphml(graph, out / "town.graphml")
    loaded = ox.load_graphml(out / "town.graphml")

    def content(g):
        plain = ("oneway", "reversed", "speed_kph", "highway", "name", "maxspeed")
        return (sorted(g.nodes(data=True), key=str), edge_rows(g),
                sorted(([u, v, k, {a: d.get(a) for a in plain}] for u, v, k, d in g.edges(keys=True, data=True)), key=str))

    no_speed = ox.graph_from_xml(source, simplify=False, retain_all=True)
    no_speed.remove_edges_from([(u, v, k) for u, v, k, d in no_speed.edges(keys=True, data=True) if d.get("highway") not in CARS])
    ox.add_edge_speeds(no_speed)
    homes = ox.features_from_xml(source, tags={"building": True})
    homes = homes.to_crs(utm.graph["crs"])
    pairs = pair_costs(graph)
    routes = []
    for weight in pairs:
        for u in graph:
            for v in set(graph) - {u}:
                nodes = ox.shortest_path(graph, u, v, weight=weight)
                used = [min(graph[a][b].values(), key=lambda d: d[weight]) for a, b in pairwise(nodes)]
                routes.append([u, v, weight, sum(d["length"] for d in used), sum(d["travel_time"] for d in used)])
    (out / "facts.json").write_text(json.dumps({
        "version": ox.__version__,
        "raw": edge_rows(raw),
        "simple": edge_rows(graph),
        "nodes": sorted(graph.nodes),
        "routes": routes,
        "utm": {"crs": str(utm.graph["crs"]), "edges": edge_rows(utm), "back": edge_rows(back)},
        "nearest": {
            "spots": spots,
            "degrees": ox.nearest_nodes(graph, *zip(*spots)).tolist(),
            "metres": ox.nearest_nodes(utm, *zip(*metres)).tolist(),
        },
        "graphml": {"same": content(graph) == content(loaded), "routes": pair_costs(loaded) == pairs},
        "imputed": sorted({(d["highway"], d["speed_kph"]) for *_, d in no_speed.edges(data=True) if "maxspeed" not in d}),
        "buildings": sorted([str(r["name"]), r.geometry.geom_type, r.geometry.area, len(r.geometry.interiors)] for _, r in homes.iterrows()),
    }))


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
