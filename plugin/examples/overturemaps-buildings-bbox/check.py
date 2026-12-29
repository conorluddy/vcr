"""Download one tiny box of Overture buildings and write release-independent facts to output/checks.json."""
import json
import os
import shutil
import subprocess
import sys
from fractions import Fraction
from importlib.metadata import version
from pathlib import Path

import pyarrow.parquet as pq

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "output"
RUN = OUT / "run"
CLI = str(OUT / "venv/bin/overturemaps")
RELEASE = sys.argv[1]
BOX = (-71.064, 42.354, -71.060, 42.357)
MARGIN = 0.002
TOLERANCE = 1e-6
DEAD = "http://127.0.0.1:9"
DEAD_PROXIES = {"HTTPS_PROXY": DEAD, "HTTP_PROXY": DEAD, "ALL_PROXY": DEAD, "NO_PROXY": ""}
LOG = []

shutil.rmtree(RUN, ignore_errors=True)
RUN.mkdir(parents=True)
ENV = {"PATH": os.environ["PATH"], "HOME": str(OUT / "home"), "XDG_CACHE_HOME": str(OUT / "cache")}


# --- geometry, in exact arithmetic, independent of GEOS and shapely ---

def polygons(geometry):
    """Polygons of a (Multi)Polygon as lists of rings of exact points, repeated points dropped."""
    parts = {"Polygon": [geometry["coordinates"]], "MultiPolygon": geometry["coordinates"]}[geometry["type"]]
    return [[[(Fraction(str(x)), Fraction(str(y))) for x, y in ring] for ring in part] for part in parts]


def cross(o, a, b):
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])


def on_segment(p, a, b):
    return cross(a, b, p) == 0 and all(min(a[i], b[i]) <= p[i] <= max(a[i], b[i]) for i in (0, 1))


def segments_meet(a, b, c, d):
    if cross(a, b, c) * cross(a, b, d) < 0 and cross(c, d, a) * cross(c, d, b) < 0:
        return True
    return on_segment(c, a, b) or on_segment(d, a, b) or on_segment(a, c, d) or on_segment(b, c, d)


def ring_is_valid(ring):
    if len(ring) < 4 or ring[0] != ring[-1]:
        return False
    points = [p for i, p in enumerate(ring) if i == 0 or p != ring[i - 1]]
    edges = list(zip(points, points[1:]))
    if sum(a[0] * b[1] - b[0] * a[1] for a, b in edges) == 0:
        return False
    return not any(
        segments_meet(*edges[i], *edges[j])
        for i in range(len(edges))
        for j in range(i + 2, len(edges))
        if not (i == 0 and j == len(edges) - 1)
    )


def is_valid(geometry):
    return all(ring_is_valid(ring) for part in polygons(geometry) for ring in part)


def contains(part, p):
    """Even-odd rule over every ring of one polygon, so holes count as outside."""
    inside = False
    for ring in part:
        for a, b in zip(ring, ring[1:]):
            if on_segment(p, a, b):
                return True
            if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < a[0] + (p[1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1]):
                inside = not inside
    return inside


def intersects(geometry, box):
    x0, y0, x1, y1 = (Fraction(str(v)) for v in box)
    corners = [(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0)]
    for part in polygons(geometry):
        if any(x0 <= x <= x1 and y0 <= y <= y1 for ring in part for x, y in ring):
            return True
        if any(segments_meet(a, b, c, d) for ring in part for a, b in zip(ring, ring[1:])
               for c, d in zip(corners, corners[1:])):
            return True
        if contains(part, (x0, y0)):
            return True
    return False


def positions(geometry):
    return [point for part in polygons(geometry) for ring in part for point in ring]


def envelope(geometry):
    xs, ys = zip(*positions(geometry))
    return min(xs), min(ys), max(xs), max(ys)


def envelope_overlaps(geometry, box):
    x0, y0, x1, y1 = envelope(geometry)
    return (x0 <= box[2] + TOLERANCE and x1 >= box[0] - TOLERANCE
            and y0 <= box[3] + TOLERANCE and y1 >= box[1] - TOLERANCE)


# --- the tool ---

def bbox_arg(box):
    return "--bbox=" + ",".join(f"{v:.7f}" for v in box)


def cli(*args, env=None, command=None):
    done = subprocess.run([*(command or [CLI]), *args], cwd=RUN, env={**ENV, **(env or {})},
                          capture_output=True, text=True, timeout=300)
    LOG.append(f"$ overturemaps {' '.join(args)}\n[exit {done.returncode}]\n{done.stdout[-600:]}{done.stderr[-900:]}")
    return done


def download(box, name, fmt="geojson", type_="building", release=RELEASE, env=None, command=None):
    done = cli("download", bbox_arg(box), "-t", type_, "-f", fmt, "-r", release, "-o", name, env=env, command=command)
    return done, RUN / name


def features(path):
    collection = json.loads(path.read_text())
    assert collection["type"] == "FeatureCollection"
    return collection["features"]


def outcome(done, path):
    """Exit code, and what was left behind: feature count, or why there is none."""
    if not path.exists():
        return {"exit": done.returncode, "file": "none"}
    try:
        return {"exit": done.returncode, "features": len(features(path))}
    except (ValueError, KeyError):
        return {"exit": done.returncode, "file": "not a FeatureCollection"}


# --- planned checks ---

done, main_path = download(BOX, "buildings.geojson")
assert done.returncode == 0, done.stderr
assert main_path.stat().st_size < 5_000_000, "download over 5 MB"
found = features(main_path)
ids = {f["id"] for f in found}
geometries = [f["geometry"] for f in found]

_, wider_path = download((BOX[0] - MARGIN, BOX[1] - MARGIN, BOX[2] + MARGIN, BOX[3] + MARGIN), "wider.geojson")
wider = features(wider_path)
expected_ids = {f["id"] for f in wider if intersects(f["geometry"], BOX)}

cli("download", bbox_arg(BOX), "-t", "building", "-f", "geojsonseq", "-r", RELEASE, "-o", "buildings.geojsonseq")
sequence_ids = {json.loads(line)["id"] for line in (RUN / "buildings.geojsonseq").read_text().splitlines()}
download(BOX, "buildings.parquet", "geoparquet")
parquet_ids = set(pq.read_table(RUN / "buildings.parquet", columns=["id"])["id"].to_pylist())

shifted = (BOX[0] + 0.02, BOX[1], BOX[2] + 0.02, BOX[3])
BOWTIE = {"type": "Polygon", "coordinates": [[[0, 0], [2, 2], [2, 0], [0, 1], [0, 0]]]}
misses = [f["id"] for f in found if not intersects(f["geometry"], BOX)]
print(f"observed: release {RELEASE}, {len(found)} features, {main_path.stat().st_size} bytes, "
      f"{len(misses)} not intersecting, larger box {len(wider)} of which {len(expected_ids)} intersect, "
      f"datasets {sorted({s['dataset'] for f in found for s in f['properties']['sources']})}, "
      f"licences {sorted({str(s.get('license')) for f in found for s in f['properties']['sources']})}")

checks = {
    "version_2_2_0": version("overturemaps") == "2.2.0",
    "count_between_10_and_2000": 10 <= len(found) <= 2000,
    "all_polygonal": all(g["type"] in ("Polygon", "MultiPolygon") for g in geometries),
    "all_valid": all(map(is_valid, geometries)),
    "all_envelopes_overlap_box": all(envelope_overlaps(g, BOX) for g in geometries),
    "all_polygons_intersect_box": not misses,
    "id_sources_dataset_licence": all(
        f.get("id") and f["properties"].get("sources")
        and all(s.get("dataset") and s.get("license") for s in f["properties"]["sources"]) for f in found),
    "complete_against_larger_box": bool(expected_ids) and expected_ids <= ids,
    "three_formats_same_ids": ids == sequence_ids == parquet_ids,
    "edge_features_not_clipped": any(
        not (BOX[0] <= x <= BOX[2] and BOX[1] <= y <= BOX[3]) for g in geometries for x, y in positions(g)),
    "control_shifted_box_fails_envelope": not all(envelope_overlaps(g, shifted) for g in geometries),
    "control_shifted_box_fails_intersection": not all(intersects(g, shifted) for g in geometries),
    "control_bowtie_is_invalid": not is_valid(BOWTIE),
}


# --- behaviours recorded as observed ---

def envelope_only_box():
    """A small box inside some building's envelope that its polygon does not reach."""
    for f in found:
        x0, y0, x1, y1 = (float(v) for v in envelope(f["geometry"]))
        w, h = (x1 - x0) * 0.04, (y1 - y0) * 0.04
        for x in (x0, x1 - w):
            for y in (y0, y1 - h):
                box = tuple(round(v, 7) for v in (x, y, x + w, y + h))
                if w > 1e-6 and h > 1e-6 and not intersects(f["geometry"], box):
                    return f["id"], box
    return None, None


probes = {}
target, corner = envelope_only_box()
if target:
    _, path = download(corner, "corner.geojson")
    probes["box_in_envelope_outside_polygon_still_returns_feature"] = any(f["id"] == target for f in features(path))

SMALL = {
    "lat_lon_order": (42.354, -71.064, 42.357, -71.060),
    "open_ocean": (-40.002, 30.0, -40.0, 30.002),
    "zero_area": (-71.062, 42.3555, -71.062, 42.3555),
    "east_less_than_west": (-71.060, 42.354, -71.064, 42.357),
    "across_antimeridian": (179.999, -16.8, -179.999, -16.799),
}
for name, box in SMALL.items():
    probes[name] = outcome(*download(box, f"{name}.geojson"))
if "features" in probes["zero_area"]:
    probes["zero_area"]["features"] = "some" if probes["zero_area"]["features"] else 0

probes["misspelt_type"] = outcome(*download(BOX, "type.geojson", type_="buildings"))
probes["unlisted_release"] = outcome(*download(BOX, "release.geojson", release="2025-01-22.0"))
probes["state_file_beside_output"] = (RUN / "buildings.geojson.state").is_file()
probes["dead_proxies"] = outcome(*download(BOX, "proxy.geojson", env=DEAD_PROXIES))
done, path = download(BOX, "proxy-s3.geojson", env={**DEAD_PROXIES, "NO_PROXY": "stac.overturemaps.org"})
probes["dead_proxy_for_s3_only"] = {"exit": done.returncode, "all_features": path.exists() and len(features(path)) == len(found)}
done, path = download(BOX, "endpoint.geojson", env={"AWS_ENDPOINT_URL": DEAD, "AWS_ENDPOINT_URL_S3": DEAD})
probes["aws_endpoint_url_ignored"] = outcome(done, path) == {"exit": 0, "features": len(found)}

# Injected fault: the same CLI with its S3 client pointed at a closed port.
UNREACHABLE_S3 = """
from pyarrow import fs
from overturemaps import cli, core
core._s3_filesystem = lambda *a: fs.S3FileSystem(anonymous=True, endpoint_override="127.0.0.1:9", scheme="http",
    retry_strategy=fs.AwsStandardS3RetryStrategy(max_attempts=1))
cli.cli()
"""
probes["injected_unreachable_s3"] = outcome(*download(
    BOX, "s3.geojson", command=[sys.executable, "-I", "-c", UNREACHABLE_S3]))

# Injected fault: the tool's own writer gets one batch, then the reader raises.
from overturemaps.writers import copy, get_writer


class FailingReader:
    def __init__(self):
        self.batches = [pq.read_table(RUN / "buildings.parquet").slice(0, 5).to_batches()[0]]

    def read_next_batch(self):
        if self.batches:
            return self.batches.pop()
        raise OSError("injected: connection lost")


try:
    with get_writer("geojson", str(RUN / "partial.geojson"), schema=None) as writer:
        copy(FailingReader(), writer)
except OSError:
    probes["injected_failure_mid_write"] = {"raised": True, "parses_with_features": len(features(RUN / "partial.geojson"))}


# --- picture of the result: features red where they cross the box edge ---

def svg():
    width, height = 900, 900
    lat_scale = 0.739  # cos(42.36 degrees)
    x0, y0, x1, y1 = BOX[0] - 0.001, BOX[1] - 0.001, BOX[2] + 0.001, BOX[3] + 0.001
    k = min(width / ((x1 - x0) * lat_scale), height / (y1 - y0))

    def at(x, y):
        return f"{(float(x) - x0) * lat_scale * k:.1f},{(y1 - float(y)) * k:.1f}"

    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}"><rect width="100%" height="100%" fill="#fff"/>']
    for g in geometries:
        for part in polygons(g):
            d = "".join("M" + "L".join(at(*p) for p in ring) + "Z" for ring in part)
            clear = all(BOX[0] <= x <= BOX[2] and BOX[1] <= y <= BOX[3] for ring in part for x, y in ring)
            out.append(f'<path d="{d}" fill-rule="evenodd" fill="{"#9ab" if clear else "#e98"}" stroke="#234"/>')
    out.append(f'<path d="M{at(BOX[0], BOX[1])}L{at(BOX[2], BOX[1])}L{at(BOX[2], BOX[3])}L{at(BOX[0], BOX[3])}Z" fill="none" stroke="#000" stroke-width="3" stroke-dasharray="9 6"/>')
    out.append('<text x="10" y="890" font-family="Helvetica" font-size="18">(c) OpenStreetMap contributors, Overture Maps Foundation</text></svg>')
    return "".join(out)


(OUT / "footprints.svg").write_text(svg())
(OUT / "log.txt").write_text("\n".join(LOG))
(OUT / "checks.json").write_text(json.dumps({"checks": checks, "probes": probes}, indent=2) + "\n")
for name, passed in checks.items():
    print(("PASS " if passed else "KNOWN FAIL ") + name)
print(json.dumps(probes))
