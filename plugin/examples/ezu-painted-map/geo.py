"""Source geography shared by the tile writer and the judge: Natural Earth land, typed towns, one route."""
import json, math

RADIUS = 6378137.0
TOWNS = {
    "Dublin": (-6.2603, 53.3498), "Cork": (-8.4756, 51.8985), "Galway": (-9.0568, 53.2707),
    "Belfast": (-5.9301, 54.5973), "Limerick": (-8.6267, 52.6638), "Sligo": (-8.4761, 54.2766),
}
ROUTE = [(-6.2603, 53.3498), (-7.9407, 53.4239), (-9.0568, 53.2707), (-8.6267, 52.6638), (-8.4756, 51.8985)]
DATA_BOX = (-20.0, 47.0, 5.0, 60.0)


def mercator(lon, lat):
    """Spherical Web Mercator metres, from the textbook formula."""
    return RADIUS * math.radians(lon), RADIUS * math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


def land_rings(path):
    """Every polygon of the TopoJSON land object as [outer, hole, ...] lists of lon/lat."""
    topo = json.load(open(path))
    (sx, sy), (tx, ty) = topo["transform"]["scale"], topo["transform"]["translate"]
    arcs = []
    for arc in topo["arcs"]:
        x = y = 0
        line = []
        for dx, dy in arc:
            x, y = x + dx, y + dy
            line.append((x * sx + tx, y * sy + ty))
        arcs.append(line)

    def ring(ids):
        out = []
        for i in ids:
            part = arcs[i] if i >= 0 else arcs[~i][::-1]
            out += part[1 if out else 0:]
        return out

    return [[ring(r) for r in polygon] for g in topo["objects"]["land"]["geometries"] for polygon in g["arcs"]]
