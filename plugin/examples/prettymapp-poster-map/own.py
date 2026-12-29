"""The independent side: standard library and numpy only. Reads the XML, sorts it into layers, projects it."""

import math
from xml.etree import ElementTree

import numpy as np

LON, LAT = -20.0, 60.0  # the middle of the map
A, E2 = 6378137.0, 0.00669437999014  # WGS84


def ecef(lon, lat):
    lon, lat = np.radians(lon), np.radians(lat)
    n = A / np.sqrt(1 - E2 * np.sin(lat) ** 2)
    return np.array([n * np.cos(lat) * np.cos(lon), n * np.cos(lat) * np.sin(lon), n * (1 - E2) * np.sin(lat)])


def metres(points):
    """Longitude, latitude to metres east and north on the plane touching the ellipsoid at the map's middle."""
    points = np.asarray(points, float)
    x, y, z = ecef(points[:, 0], points[:, 1]) - ecef(LON, LAT)[:, None]
    o, a = math.radians(LON), math.radians(LAT)
    east = -math.sin(o) * x + math.cos(o) * y
    north = -math.sin(a) * math.cos(o) * x - math.sin(a) * math.sin(o) * y + math.cos(a) * z
    return np.stack([east, north], 1)


def degrees(points):
    """The inverse, by iteration; used to write the invented town."""
    points = np.asarray(points, float)
    guess = np.tile([LON, LAT], (len(points), 1))
    for _ in range(6):
        guess = guess + (points - metres(guess)) / [111320 * math.cos(math.radians(LAT)), 111412]
    return guess


def layer(tags):
    """Own table, typed from the tags this town uses."""
    if "building" in tags:
        return "urban"
    if tags.get("natural") == "water":
        return "water"
    if tags.get("landuse") == "forest":
        return "woodland"
    if tags.get("leisure") == "park":
        return "grassland"
    if tags.get("amenity") == "parking":
        return "other"
    return "streets"


# Points of width, from prettymapp's settings; a railway has none and gets 1.
WIDTH = {"motorway": 4, "primary": 3.5, "secondary": 3, "tertiary": 2.5, "residential": 2, "service": 1.5, "footway": 0.7, None: 1}


def corners(line):
    """Drop points that lie within 1 mm of the straight line between their neighbours."""
    kept = [0]
    for i in range(1, len(line) - 1):
        if distance(np.array([line[kept[-1]], line[i + 1]]), line[i:i + 1])[0] > 1e-3:
            kept.append(i)
    return line[[*kept, len(line) - 1]]


class Town:
    def __init__(self, path):
        root = ElementTree.parse(path).getroot()
        ids = [n.get("id") for n in root.iter("node")]
        at = dict(zip(ids, metres([(float(n.get("lon")), float(n.get("lat"))) for n in root.iter("node")])))
        ways, used = {}, set()
        self.areas, self.streets = [], []  # (layer, [rings]), (highway, points)
        for way in root.iter("way"):
            ways[way.get("id")] = [n.get("ref") for n in way.iter("nd")], {t.get("k"): t.get("v") for t in way.iter("tag")}
        for relation in root.iter("relation"):
            tags = {t.get("k"): t.get("v") for t in relation.iter("tag")}
            left = [ways[m.get("ref")][0] for m in relation.iter("member")]
            used |= {m.get("ref") for m in relation.iter("member")}
            rings = []
            while left:  # join open ways end to end
                ring = left.pop(0)
                while ring[0] != ring[-1]:
                    other = next(w for w in left if ring[-1] in (w[0], w[-1]))
                    left.remove(other)
                    ring = ring + (other if other[0] == ring[-1] else other[::-1])[1:]
                rings.append(np.array([at[i] for i in ring]))
            self.areas.append((layer(tags), rings))
        for key, (refs, tags) in ways.items():
            if key in used or not tags:
                continue
            points = np.array([at[i] for i in refs])
            if layer(tags) == "streets":
                self.streets.append((tags.get("highway"), corners(points)))
            else:
                self.areas.append((layer(tags), [points]))


def inside(rings, points):
    """Even-odd, so a ring inside a ring is a hole."""
    x, y = points[:, 0], points[:, 1]
    hit = np.zeros(len(points), bool)
    for ring in rings:
        for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
            crosses = (y1 > y) != (y2 > y)
            hit ^= crosses & (x < (x2 - x1) * (y - y1) / ((y2 - y1) or 1) + x1)
    return hit


def distance(line, points):
    best = np.full(len(points), np.inf)
    for a, b in zip(line, line[1:]):
        d = b - a
        t = np.clip(((points - a) @ d) / max(d @ d, 1e-12), 0, 1)
        best = np.minimum(best, np.hypot(*(points - a - t[:, None] * d).T))
    return best


def centroid(ring):
    p, q = ring[:-1], ring[1:]
    cross = p[:, 0] * q[:, 1] - q[:, 0] * p[:, 1]
    return ((p + q) * cross[:, None]).sum(0) / (3 * cross.sum())
