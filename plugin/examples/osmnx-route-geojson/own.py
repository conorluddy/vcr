"""The independent side: standard library only. Reads the XML, builds its own graph, measures and routes."""

import heapq
import math
from collections import defaultdict
from xml.etree import ElementTree

RADIUS = 6371009.0  # the mean radius OSMnx documents
CARS = {"primary", "secondary", "tertiary", "residential", "trunk", "service"}


def haversine(a, b):
    (lon1, lat1), (lon2, lat2) = [(math.radians(p[0]), math.radians(p[1])) for p in (a, b)]
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 2 * RADIUS * math.asin(math.sqrt(h))


def line_length(points):
    return sum(haversine(a, b) for a, b in zip(points, points[1:]))


class Town:
    def __init__(self, path):
        root = ElementTree.parse(path).getroot()
        self.at = {int(n.get("id")): (float(n.get("lon")), float(n.get("lat"))) for n in root.iter("node")}
        self.ways = {}
        for way in root.iter("way"):
            refs = [int(n.get("ref")) for n in way.iter("nd")]
            self.ways[int(way.get("id"))] = (refs, {t.get("k"): t.get("v") for t in way.iter("tag")})
        self.edges = []  # directed: from, to, way, metres, seconds
        for i, (refs, tags) in self.ways.items():
            if tags.get("highway") not in CARS or tags.get("access") == "private":
                continue
            speed = tags.get("maxspeed", "40")  # the fallback subject.py asks for
            kph = float(speed.removesuffix(" mph")) * (1.60934 if speed.endswith("mph") else 1)
            oneway = tags.get("oneway")
            hops = list(zip(refs, refs[1:]))
            back = [(b, a) for a, b in hops]
            if oneway == "-1":
                hops = back
            elif oneway != "yes" and tags.get("junction") != "roundabout":
                hops += back
            for a, b in hops:
                metres = haversine(self.at[a], self.at[b])
                self.edges.append((a, b, i, metres, metres / (kph / 3.6)))
        self.out = defaultdict(list)
        for edge in self.edges:
            self.out[edge[0]].append(edge)

    def mainland(self):
        near = defaultdict(set)
        for a, b, *_ in self.edges:
            near[a].add(b)
            near[b].add(a)
        left, best = set(near), set()
        while left:
            stack, seen = [min(left)], set()
            while stack:
                n = stack.pop()
                if n not in seen:
                    seen.add(n)
                    stack.extend(near[n])
            left -= seen
            best = max(best, seen, key=len)
        return best

    def corners_and_ends(self, among):
        """Nodes that must survive: any node a traveller could not simply pass through."""
        keep = set()
        for n in among:
            into = {a for a, b, *_ in self.edges if b == n}
            out = {b for a, b, *_ in self.edges if a == n}
            through = into | out
            two_way = into == out and len(out) == 2
            one_way = len(into) == len(out) == 1 and len(through) == 2
            if not (two_way or one_way):
                keep.add(n)
        return keep

    def dijkstra(self, start, by):
        """Cost to every node, and the edge each was reached by. `by` is 3 for metres, 4 for seconds."""
        cost, came, heap, done = {start: 0.0}, {}, [(0.0, start)], set()
        while heap:
            c, n = heapq.heappop(heap)
            if n in done:
                continue
            done.add(n)
            for edge in self.out[n]:
                new = c + edge[by]
                if new < cost.get(edge[1], math.inf):
                    cost[edge[1]], came[edge[1]] = new, edge
                    heapq.heappush(heap, (new, edge[1]))
        return cost, came

    def route(self, start, end, by):
        _, came = self.dijkstra(start, by)
        path = []
        while end != start:
            path.append(came[end])
            end = came[end][0]
        return path[::-1]


def utm(lon, lat, zone):
    """Transverse Mercator on WGS84 by Kruger's series to n^4, typed from the textbook formulas."""
    a, f = 6378137.0, 1 / 298.257223563
    n = f / (2 - f)
    scale = 0.9996 * a / (1 + n) * (1 + n**2 / 4 + n**4 / 64)
    alpha = [n / 2 - 2 * n**2 / 3 + 5 * n**3 / 16 + 41 * n**4 / 180,
             13 * n**2 / 48 - 3 * n**3 / 5 + 557 * n**4 / 1440,
             61 * n**3 / 240 - 103 * n**4 / 140, 49561 * n**4 / 161280]
    e = 2 * math.sqrt(n) / (1 + n)
    s, d = math.sin(math.radians(lat)), math.radians(lon - (6 * zone - 183))
    t = math.sinh(math.atanh(s) - e * math.atanh(e * s))
    xi, eta = math.atan2(t, math.cos(d)), math.atanh(math.sin(d) / math.hypot(1, t))
    y = xi + sum(k * math.sin(2 * j * xi) * math.cosh(2 * j * eta) for j, k in enumerate(alpha, 1))
    x = eta + sum(k * math.cos(2 * j * xi) * math.sinh(2 * j * eta) for j, k in enumerate(alpha, 1))
    return 500000 + scale * x, scale * y
