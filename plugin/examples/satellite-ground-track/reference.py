"""Reference values that never touch satellite.js: Python sgp4, its published output, own formulae, Skyfield."""
import json
import math
from datetime import datetime, timedelta, timezone
from importlib.metadata import version
from pathlib import Path

import sgp4
from sgp4 import exporter
from sgp4.api import Satrec
from skyfield.api import EarthSatellite, load, wgs84

SHARED = Path(sgp4.__file__).parent
ELEMENTS = json.loads(Path("elements.json").read_text())
LONDON = {"lat": 51.5, "lon": -0.12, "height": 0.05}
DAY_MS = 86_400_000


def verification_sets():
    lines = [l.rstrip("\n") for l in open(SHARED / "SGP4-VER.TLE") if l[:2] in ("1 ", "2 ")]
    return [(a[:69], b[:69]) for a, b in zip(lines[::2], lines[1::2])]


def published_blocks():
    """tcppver.out: a 'number xx' header per element set, then rows of minutes, position, velocity."""
    blocks = []
    for line in open(SHARED / "tcppver.out"):
        fields = line.split()
        if fields[1:] == ["xx"]:
            blocks.append({"satnum": fields[0], "rows": []})
        elif fields:
            blocks[-1]["rows"].append([float(x) for x in fields[:7]])
    return blocks


def sidereal(jd, fr):
    """Greenwich mean sidereal time, 1982 model, in the degrees form."""
    d = (jd - 2451545.0) + fr
    c = d / 36525
    return math.radians((280.46061837 + 360.98564736629 * d + 0.000387933 * c * c - c**3 / 38710000) % 360)


def earth_fixed(r, theta):
    c, s = math.cos(theta), math.sin(theta)
    return (c * r[0] + s * r[1], c * r[1] - s * r[0], r[2])


A, F = 6378.137, 1 / 298.257223563
E2 = F * (2 - F)


def geodetic(p):
    """Latitude by bisection on the ellipsoid normal: a different method from the package's fixed-point loop."""
    rho = math.hypot(p[0], p[1])
    lo, hi = -math.pi / 2, math.pi / 2
    for _ in range(80):
        lat = (lo + hi) / 2
        n = A / math.sqrt(1 - E2 * math.sin(lat) ** 2)
        # Signed offset, along the meridian, of the point from the normal at this latitude.
        if (p[2] + E2 * n * math.sin(lat)) * math.cos(lat) - rho * math.sin(lat) > 0:
            lo = lat
        else:
            hi = lat
    n = A / math.sqrt(1 - E2 * math.sin(lat) ** 2)
    height = (rho - n * math.cos(lat)) * math.cos(lat) + (p[2] - n * (1 - E2) * math.sin(lat)) * math.sin(lat)
    return {"lat": math.degrees(lat), "lon": math.degrees(math.atan2(p[1], p[0])), "height": height}


def look(p, site):
    lat, lon, h = math.radians(site["lat"]), math.radians(site["lon"]), site["height"]
    n = A / math.sqrt(1 - E2 * math.sin(lat) ** 2)
    o = ((n + h) * math.cos(lat) * math.cos(lon), (n + h) * math.cos(lat) * math.sin(lon), (n * (1 - E2) + h) * math.sin(lat))
    d = [a - b for a, b in zip(p, o)]
    east = (-math.sin(lon), math.cos(lon), 0)
    north = (-math.sin(lat) * math.cos(lon), -math.sin(lat) * math.sin(lon), math.cos(lat))
    up = (math.cos(lat) * math.cos(lon), math.cos(lat) * math.sin(lon), math.sin(lat))
    e, n_, u = (sum(a * b for a, b in zip(d, v)) for v in (east, north, up))
    return {"azimuth": math.degrees(math.atan2(e, n_)) % 360, "elevation": math.degrees(math.atan2(u, math.hypot(e, n_))), "range": math.hypot(e, n_, u)}


def julian(ms):
    days, rest = divmod(ms, DAY_MS)
    return 2440587.5 + days, rest / DAY_MS


verification = []
for a, b in verification_sets():
    sat = Satrec.twoline2rv(a, b)
    grid = []
    for minutes in [k * 37.5 for k in range(-116, 117)]:
        e, r, v = sat.sgp4_tsince(minutes)
        ok = e == 0 and all(map(math.isfinite, r))
        grid.append({"t": minutes, "error": e, "r": r if ok else None, "v": v if ok else None})
    verification.append({"line1": a, "line2": b, "deep": sat.method == "d", "grid": grid})

ts = load.timescale(builtin=True)
site = wgs84.latlon(LONDON["lat"], LONDON["lon"], elevation_m=LONDON["height"] * 1000)
scene = {}
for item in ELEMENTS:
    sat = Satrec.twoline2rv(item["line1"], item["line2"])
    epoch = round(((sat.jdsatepoch - 2440587.5) + sat.jdsatepochF) * DAY_MS)
    sky = EarthSatellite(item["line1"], item["line2"], item["name"], ts)
    rows = []
    for k in range(0, 24 * 60 + 1, 5):
        ms = epoch + k * 60_000
        jd, fr = julian(ms)
        e, r, v = sat.sgp4(jd, fr)
        assert e == 0
        fixed = earth_fixed(r, sidereal(jd, fr))
        row = {"ms": ms, "r": r, "v": v, "geo": geodetic(fixed), "look": look(fixed, LONDON)}
        t = ts.from_datetime(datetime(1970, 1, 1, tzinfo=timezone.utc) + timedelta(milliseconds=ms))
        place = wgs84.geographic_position_of(sky.at(t))
        alt, az, dist = (sky - site).at(t).altaz()
        row["skyfield"] = {"lat": place.latitude.degrees, "lon": place.longitude.degrees, "height": place.elevation.km,
                           "azimuth": az.degrees, "elevation": alt.degrees, "range": dist.km}
        rows.append(row)
    # Crossings of 180 degrees over the day, counted from a one-minute series.
    lons = []
    for k in range(24 * 60 + 1):
        jd, fr = julian(epoch + k * 60_000)
        lons.append(geodetic(earth_fixed(sat.sgp4(jd, fr)[1], sidereal(jd, fr)))["lon"])
    crossings = sum((a > 90 and b < -90) or (a < -90 and b > 90) for a, b in zip(lons, lons[1:]))
    omm = exporter.export_omm(sat, item["name"])
    scene[item["id"]] = {"epochMs": epoch, "rows": rows, "crossings": crossings, "omm": omm}

# Two real ISS element sets, 23 days apart: the older one from the package's docs, the newer from its tests.
later = Satrec.twoline2rv("1 25544U 98067A   19366.82137887  .00016717  00000-0  10270-3 0  9129",
                          "2 25544  51.6392  96.6358 0005156  88.7140 271.4601 15.49497216  6061")
_, r_later, v_later = later.sgp4(later.jdsatepoch, later.jdsatepochF)

Path("output/reference.json").write_text(json.dumps({
    "versions": {"sgp4": version("sgp4"), "skyfield": version("skyfield")},
    "published": published_blocks(), "verification": verification, "scene": scene, "london": LONDON,
    "laterIss": {"jd": later.jdsatepoch + later.jdsatepochF, "r": r_later, "v": v_later},
}))
