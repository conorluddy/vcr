"""Cut the source geography into zoom 5-7 vector tiles. Usage: build_tiles.py LAND.json OUT.pmtiles BUFFER_UNITS"""
import sys

import mapbox_vector_tile
from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import Writer
from shapely import make_valid
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

from geo import DATA_BOX, RADIUS, ROUTE, TOWNS, land_rings, mercator

EXTENT, MIN_ZOOM, MAX_ZOOM = 4096, 5, 7
land_path, out_path, buffer_units = sys.argv[1], sys.argv[2], int(sys.argv[3])
west, south, east, north = DATA_BOX
area = box(*mercator(west, south), *mercator(east, north))
land = unary_union([
    make_valid(Polygon([mercator(*p) for p in outer], [[mercator(*p) for p in h] for h in holes])).intersection(area)
    for outer, *holes in land_rings(land_path)
    if max(p[1] for p in outer) > south and min(p[1] for p in outer) > -80 and max(p[0] for p in outer) > west and min(p[0] for p in outer) < east
])
layers = {
    "earth": [(land, {"kind": "earth"})],
    "water": [(area.difference(land), {"kind": "ocean"})],
    "roads": [(LineString([mercator(*p) for p in ROUTE]), {"kind": "route"})],
    "places": [(Point(mercator(*p)), {"name": name}) for name, p in TOWNS.items()],
}
import gzip
half = 3.141592653589793 * RADIUS
with open(out_path, "wb") as f:
    writer = Writer(f)
    tiles = {}
    for z in range(MIN_ZOOM, MAX_ZOOM + 1):
        size = 2 * half / 2**z
        margin = size * buffer_units / EXTENT
        ax, ay, bx, by = area.bounds
        for x in range(int((ax + half) // size), int((bx + half) // size) + 1):
            for y in range(int((half - by) // size), int((half - ay) // size) + 1):
                bounds = (x * size - half, half - (y + 1) * size, (x + 1) * size - half, half - y * size)
                cut = box(bounds[0] - margin, bounds[1] - margin, bounds[2] + margin, bounds[3] + margin)
                encoded = []
                for name, features in layers.items():
                    parts = [(geom.intersection(cut), props) for geom, props in features if geom.intersects(cut)]
                    parts = [{"geometry": g, "properties": p} for g, p in parts if not g.is_empty]
                    if parts:
                        encoded.append({"name": name, "features": parts})
                if encoded:
                    raw = mapbox_vector_tile.encode(encoded, default_options={"quantize_bounds": bounds, "extents": EXTENT})
                    tiles[zxy_to_tileid(z, x, y)] = gzip.compress(raw, mtime=0)
    for tile_id in sorted(tiles):
        writer.write_tile(tile_id, tiles[tile_id])
    writer.finalize({
        "tile_type": TileType.MVT, "tile_compression": Compression.GZIP, "min_zoom": MIN_ZOOM, "max_zoom": MAX_ZOOM,
        "min_lon_e7": int(west * 1e7), "min_lat_e7": int(south * 1e7), "max_lon_e7": int(east * 1e7), "max_lat_e7": int(north * 1e7),
        "center_zoom": 7, "center_lon_e7": -76000000, "center_lat_e7": 534000000,
    }, {"attribution": "Made with Natural Earth", "vector_layers": [{"id": n, "fields": {}} for n in layers]})
print(len(tiles), "tiles")
