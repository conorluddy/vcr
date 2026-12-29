---
name: osmnx
description: Turn a local OpenStreetMap XML extract into street GeoJSON and a shortest or quickest route line with OSMnx in Python. Load before building a route animation, because it takes buildings and ferries as streets, snaps far points and swaps parallel streets without an error.
---

# OSMnx

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Streets and a route from an `.osm` file. Converting other geodata: `gdal`, `mapshaper`.
- Evidence: 2.2.0, Linux x86_64, one invented town, against an own graph and Dijkstra. **Downloads (`graph_from_place` etc.) are untested.**
- Real OSM data is ODbL: credit "© OpenStreetMap contributors" in the video (`DATA-SOURCE-LINE`).

## Silent failures
- **`graph_from_xml` takes every way as a street**: walls, ferries, paths. Filter as in the recipe.
- **Islands vanish** by default. With `retain_all=True`, no route is `None`.
- **`nearest_nodes` always answers**, 1742 km away or with swapped coordinates. Use `return_dist=True` and set a limit.
- **`route_to_gdf` needs the same `weight`**, or it draws the shorter of two parallel streets.
- **Add speeds before simplifying.** After it, limits are averaged regardless of length, and guesses for merged road types change with `PYTHONHASHSEED`.
- Turn restrictions are ignored; a motorway without `oneway` runs both ways; knots are read as km/h.
- Simplifying removes plain corners and mid-street points: a route starts at a junction or dead end.
- Grow the line by metres: halfway in degrees was 43.9 % of the metres.
- GeoPackage drops directions unless `directed=True`. Your own GraphML attributes return as text. `speed_kph` in GeoJSON is text or a list.

## Capability map
| Area | VCR |
| --- | --- |
| `graph_from_xml`, `features_from_xml`, `simplify_graph`, speeds, `shortest_path`, `route_to_gdf`, `nearest_nodes`, `project_graph`, GraphML | tested |
| Place, point, address and bbox queries, geocoding, PBF, `consolidate_intersections`, elevation, plots, `stats` | untested |

## Install and doctor
```sh
uv pip install "osmnx[neighbors]==2.2.0"
python -c "import osmnx; print(osmnx.__version__)"
# expect: 2.2.0
```
Without `neighbors`, `nearest_nodes` raises. `vcr doctor` does not probe Python packages.

## Smoke test
```sh
cd examples/osmnx-route-geojson && ./run.sh
# expect: osmnx-route-geojson: OK
```

## Recipe
```python
import networkx as nx, osmnx as ox

CARS = {"primary", "secondary", "tertiary", "residential", "trunk"}
G = ox.graph_from_xml("town.osm", simplify=False, retain_all=True)
G.remove_edges_from([(u, v, k) for u, v, k, d in G.edges(keys=True, data=True)
    if d.get("highway") not in CARS or d.get("access") == "private"])
G.remove_nodes_from(list(nx.isolates(G)))
ox.add_edge_speeds(G, hwy_speeds=dict.fromkeys(CARS, 40), fallback=40)
ox.add_edge_travel_times(G)
G = ox.simplify_graph(ox.truncate.largest_component(G))
ox.graph_to_gdfs(G, nodes=False).reset_index().to_file("network.geojson")

ends = []
for lon, lat in [(-19.9968, 45.0001), (-19.9894, 45.0067)]:
    node, metres = ox.nearest_nodes(G, lon, lat, return_dist=True)
    assert metres < 50
    ends.append(node)
path = ox.shortest_path(G, *ends, weight="travel_time")
assert path, "no route"
edges = ox.routing.route_to_gdf(G, path, weight="travel_time")
line = []
for part in edges.geometry:
    line += [p for p in part.coords if not line or p != line[-1]]
```
`line` is lon, lat from start to end; `edges["length"].sum()` its metres. `draw.py` in the example grows it.

## Troubleshooting
- An online call with no network pauses 60 s, then raises `ProxyError`.
- Answers are cached in `./cache` and reused after the map changes; set `ox.settings.cache_folder`, or `use_cache = False`.
- `Some edges missing nodes`: the extract cuts ways at its border.

## Official docs
- [Documentation](https://osmnx.readthedocs.io/)
- [Repository](https://github.com/gboeing/osmnx)
