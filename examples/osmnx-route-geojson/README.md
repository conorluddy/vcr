# OSMnx turns a local OSM extract into a street network and a route line

## Intent and scope

- Tool/version: OSMnx 2.2.0 (PyPI wheel, MIT, published 2026-11-18, repository gboeing/osmnx).
- Claim: from a local OpenStreetMap XML file, with no network, OSMnx gives a street network as GeoJSON and the shortest or quickest route as a line a scene can draw progressively, with the right streets, order, geometry, length and time.
- **The download route was not tested.** Overpass and Nominatim are refused on this network, so `graph_from_place`, `graph_from_point`, `features_from_place` and the rest never met a real server. Only their failure with no server, and their cache with a stand-in on localhost, were looked at.
- Exclusions: real cities, PBF files, `consolidate_intersections`, elevation, plotting, statistics, speed at scale, macOS and Windows.
- Input: `town.py` writes an invented town in open ocean (45 N, 20 W) into ignored `output/`. No OpenStreetMap data is used, so no ODbL terms apply here. **Real OSM data is ODbL**: a video made from it must credit "© OpenStreetMap contributors" and point to openstreetmap.org/copyright.
- The town has uneven blocks, a one-way street, another tagged `oneway=-1`, a roundabout, a two-point crescent beside a direct street, a bridge that crosses two streets without a junction, a curved ring road and lane, a bent dead end, a street with no `maxspeed`, a road whose limit changes between junctions, a corner that is not a junction, an island joined only by a ferry, a footpath, a private drive, a turn restriction, a river and two buildings (one with a courtyard).
- Independent side: `own.py`, standard library only, reads the XML itself, builds its own directed graph and has its own haversine, Dijkstra and transverse Mercator (Kruger series typed from the textbook). `judge.py` never imports OSMnx, NetworkX, Shapely or pyproj.
- Network: PyPI at install only.

## Plan, before running

`./run.sh --record`, then `./run.sh`. Every check is gating; one that fails stays as KNOWN FAIL.

1. `streets`: the directed street segments equal the own graph's, one-way directions and roundabout included; nothing joins at the bridge.
2. `lengths`: each segment's `length` equals the own haversine within 1 micrometre.
3. `simplify`: 22 nodes remain on the mainland (counted by hand: 19 grid crossings, 4 on the roundabout, 1 dead end, less 2 plain corners); every simplified edge runs through every original point in order, and its length is the sum.
4. `routes`: for every pair of the 22 nodes, by distance and by time, OSMnx's cost equals the own Dijkstra's on the unsimplified graph.
5. `routeLine`: the two demonstration routes (12 to 82, by distance and by time) have different streets; each GeoJSON line is the own route's points in order, longitude first, and its haversine length equals the route's.
6. `times`: `travel_time` uses the tagged speed (mph converted) and the given fallback where there is none.
7. `imputed`: without a fallback, a missing speed becomes the mean of that highway type, as documented.
8. `projected`: `project_graph` picks UTM 27N and places every point within 1 mm of the own projection; projecting back returns the degrees within 1e-9.
9. `nearest`: 200 seeded points get the brute-force nearest node, in degrees and in metres.
10. `graphml`: a graph saved and loaded has the same nodes, edges, geometry, lengths, times, flags and routes.
11. `networkFile`: the network GeoJSON has one feature per simplified edge, each with the right points.
12. `features`: `features_from_xml` returns two buildings, with the courtyard as a hole, and areas as drawn.
13. `offline`: the whole recipe writes the same files with networking cut off and proxies on a dead port, and leaves nothing in the working directory.
14. `repeat`: three processes with different `PYTHONHASHSEED` give byte-identical route files and the same network points, lengths and times. (Reading the source showed that attribute lists are built from a set, so the order inside such lists is looked at as a trap, not here.)
15. `frames`: in stills drawn from the route file by `draw.py`, the route colour lies on the own route at every 5 m up to the drawn distance, and on none of it beyond.

Traps (recorded as observed, not pass or fail): non-street ways taken as streets; islands dropped; nearest node far away, across water, with swapped or projected coordinates; no path; points removed by simplification; speeds added after simplification; the edge chosen between parallel streets; turn restrictions; motorways without `oneway`; speeds in knots; clipped extracts; isolated rings; a length measured in degrees; GeoPackage direction and types; own attributes in GraphML; optional packages missing; default folders; what an online call does with no network; a stale cache.

Wrong-input controls, which must be caught: one node moved by 10 m; a one-way street reversed; a route file with latitude first.

Stop conditions: a control is not caught, or the own graph does not have the hand-counted 22 nodes.

## Observation

Executed 2026-12-29 on `vm`, Linux x86_64, Python 3.13.18; GEOS 3.14.1, GDAL 3.12.4 and PROJ 9.8.1 from the wheels. **Pass: all 15 checks, on the first full run.** No check or tolerance changed. About 40 seconds once the venv exists; 90 with three of four cores kept busy, with the same facts.

- 146 directed street segments, 64 edges between 22 nodes after simplifying, no point lost. Costs of 924 routes (462 pairs, by distance and by time) agree within 1e-6 m and s. Projection within 0.0001 mm.
- 12 to 82: shortest 1,279.2 m in 152.8 s through the roundabout; quickest 1,551.1 m in 133.3 s over the Skyway.
- Controls: with a node moved by 10 m the lengths no longer agree; with a one-way street reversed the streets and some route costs no longer agree; a route with latitude first is refused. After the first run the moved-node control was rewritten, because it had compared the own graph with itself; it now judges OSMnx's lengths. The ellipsoid length and the GeoJSON types were added to the traps.
- The sheet shows a tilted grid of grey streets with a small diamond roundabout, a crescent, a bowed lane, a ring road to the east and a bent dead end to the north. The red line grows along South Road, anticlockwise round the roundabout and into the dead end on the left; round the plain corner and over the bridge, without turning where it crosses North Street, on the right. Both end at the same place.

Answers that are wrong for a scene, without an error (`traps` in `expected/summary.json`):

- `graph_from_xml` takes **every way in the file** as a street. The ordinary call routed 333 m along the wall of a building where the streets need 448, and reached the island by ferry. Its default also drops all but the largest connected part. `subject.py` chooses streets first.
- `route_to_gdf` picks between parallel streets by length unless given the weight: the quickest route's 309 m crescent came back as the 262 m direct street.
- Speeds added after simplifying average the limits without regard to length: 19.9 s where 24.0 is right. Where road types were merged, the guessed speed was 90 or 10 km/h depending on `PYTHONHASHSEED`.
- `nearest_nodes` always answers: a point in Paris got a node 1,742 km away, an island point one 713 m away across the water, and degrees on a projected graph one too. A point half way along the ring road got a node 345 m away on another street.
- The turn restriction is ignored. A motorway without `oneway` runs both ways. `10 knots` is read as 10 km/h; `50;30` as no speed.
- Half way along the line measured in degrees is 43.9 % of the metres, so a route grown that way changes pace.
- Lengths are on a sphere: 1,279.2 m against 1,280.4 on the ellipsoid.
- GeoPackage stores one edge per street (37 of 64) unless `directed=True`, with `oneway` as text. In GraphML, attributes of your own return as text, so `"False"` is true. In the network GeoJSON, `speed_kph` is text or a list.

Loud failures: a way with a missing node, a graph with no speeds, a node removed by simplification, no path followed by `route_to_gdf`, `nearest_nodes` without scikit-learn or SciPy.

Network: `graph_from_xml` and `features_from_xml` asked for nothing. With DNS failing (simulated) and proxies dead, `graph_from_bbox` tried Google's DNS service at 8.8.8.8, then the Overpass status page, paused 60 seconds (recorded, not waited for), then raised `ProxyError`. With a stand-in server on localhost, the answer was saved to `./cache/` and a second call returned the old map without asking.

Licences, from the installed files: OSMnx, geopandas (BSD-3-Clause), networkx, numpy, pandas, SciPy and scikit-learn (BSD), pyproj, pyogrio, urllib3 (MIT), requests and tzdata (Apache-2.0), Pillow (MIT-CMU), certifi (MPL-2.0). Shapely bundles GEOS (LGPL-2.1) with its licence; pyogrio's GDAL also contains GEOS and carries no licence text for it. SciPy and scikit-learn bundle GCC runtime libraries. This matters if the venv is redistributed, not for rendered frames. numpy is pinned at 2.5.5 because 2.6.0 was one day old.

This does not show that OSMnx's downloads work, or how it copes with a real city's tagging.
