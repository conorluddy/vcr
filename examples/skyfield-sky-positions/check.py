"""Compare Skyfield with the references, measure the drawn frames, and record what bad input returns."""
import hashlib
import json
import math
import random
import socket
import sys
import tempfile
from datetime import date, datetime, timedelta, timezone
from importlib.metadata import version
from pathlib import Path

calls = []
sys.addaudithook(lambda event, args: calls.append(event) if event.startswith("socket.") and event != "socket.__new__" else None)

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402
from skyfield import almanac  # noqa: E402
from skyfield.api import Loader, load_file, wgs84  # noqa: E402
from skyfield.framelib import ecliptic_frame, itrs  # noqa: E402
from skyfield.searchlib import find_minima  # noqa: E402

import reference as ref  # noqa: E402
import sky as scene  # noqa: E402

UTC = timezone.utc
OUT = Path("output")
SITES = {"London": (51.5, -0.12, 50.0), "Quito": (-0.18, -78.47, 2850.0), "Sydney": (-33.87, 151.21, 30.0)}
PX = scene.FOCAL * math.pi / 180  # pixels per degree at the centre of the view
DAY = timedelta(days=1)
data = scene.data_folder()
sky = scene.Sky()
eph, ts = sky.eph, sky.ts
earth, sun, moon = eph["earth"], eph["sun"], eph["moon"]
R = ref.Reference(data / "finals2000A.all")
checks, m, facts = {}, {}, {}


def place(site):
    return earth + wgs84.latlon(site[0], site[1], elevation_m=site[2])


def seconds(a, b):
    return abs((a - b).total_seconds())


# --- data ---
raw = (data / "de421.bsp").read_bytes()
m["ephemeris"] = {"bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()}
spans = {(s.start_jd, s.end_jd) for s in eph.spk.segments}
facts["ephemeris"] = {**m["ephemeris"], "segments": len(eph.spk.segments), "julian_days": sorted(spans)}
checks["data"] = len(raw) == scene.SIZE and m["ephemeris"]["sha256"] == scene.SHA256 and spans == {(2414864.5, 2471184.5)}

# --- positions ---
rng = random.Random(7)
first = datetime(1973, 1, 3, tzinfo=UTC)
span = (datetime(2026, 12, 20, tzinfo=UTC) - first).total_seconds()
times = [first + timedelta(seconds=(i + rng.random()) * span / 80) for i in range(80)]


def worst(get, every=1):
    """Largest distance in pixels from each reference; `get` returns altitude and azimuth."""
    out = {}
    for site in SITES.values():
        for when in times[::every]:
            for body in ref.AE:
                mine = get(body, when, site)
                for lib, theirs in cached(body, when, site).items():
                    px = ref.separation(mine, theirs) * PX
                    key = (lib, body)
                    out[key] = max(out.get(key, 0), px)
    return out


cache = {}


def cached(body, when, site):
    key = (body, when, site)
    if key not in cache:
        cache[key] = R.altaz(body, when, site)
    return cache[key]


def right(body, when, site):
    return sky.altaz(body, when, site, refraction=False)[:2]


w = worst(right)
m["positions_px"] = {f"{lib} {b}": round(v, 4) for (lib, b), v in w.items()}
checks["positions"] = max(w.values()) <= 0.25
checks["positions-ephem"] = max(v for (lib, _), v in w.items() if lib == "ephem") <= 0.25  # added after the first run
m["references_apart_px"] = max(ref.separation(*v.values()) * PX for v in cache.values())


def as_tt(body, when, site):
    return right(body, ts.tt(when.year, when.month, when.day, when.hour, when.minute, when.second + when.microsecond / 1e6), site)


def astrometric(body, when, site):
    p = place(site).at(ts.from_datetime(when))
    v = p.observe(eph[body]).xyz.au
    f = wgs84.latlon(*site[:2], elevation_m=site[2]).rotation_at(ts.from_datetime(when)) @ (v / np.linalg.norm(v))
    return math.degrees(math.asin(f[2])), math.degrees(math.atan2(f[1], f[0])) % 360


def geocentric(body, when, site):
    t = ts.from_datetime(when)
    v = earth.at(t).observe(eph[body]).apparent().xyz.au
    f = wgs84.latlon(*site[:2]).rotation_at(t) @ (v / np.linalg.norm(v))
    return math.degrees(math.asin(f[2])), math.degrees(math.atan2(f[1], f[0])) % 360


wrong = {
    "UTC numbers read as TT": as_tt,
    "longitude sign flipped": lambda b, t, s: right(b, t, (s[0], -s[1], s[2])),
    "local clock read as UTC": lambda b, t, s: right(b, t + timedelta(hours=1), s),
    "astrometric for apparent": astrometric,
    "geocentric for observer": geocentric,
}
m["wrong_px"] = {}
for name, get in wrong.items():
    found = worst(get, every=5)
    m["wrong_px"][name] = {b: round(min(found[(lib, b)] for lib in ("ephem", "astronomy-engine")), 2) for b in ref.AE}
rejected = {name: max(v.values()) > 0.25 for name, v in m["wrong_px"].items()}

# --- published worked examples ---
venus = earth.at(ts.tt(1992, 12, 20)).observe(eph["venus"]).apparent().radec("date")
moon_ = earth.at(ts.tt(1992, 4, 12)).observe(moon).apparent().radec("date")
book = {"venus": ((21 + 4 / 60 + 41.5 / 3600) * 15, -(18 + 53 / 60 + 16.8 / 3600)), "moon": (134.688470, 13.768368)}
got = {"venus": (venus[0].hours * 15, venus[1].degrees), "moon": (moon_[0].hours * 15, moon_[1].degrees)}
m["published_px"] = {k: ref.separation((got[k][1], got[k][0]), (book[k][1], book[k][0])) * PX for k in book}
lit, limb = sky.phase(ts.tt(1992, 4, 12))
m["meeus_moon"] = {"lit": float(lit), "limb": float(limb)}
checks["published"] = max(m["published_px"].values()) <= 0.25 and round(lit, 2) == 0.68 and round(limb, 1) == 285.0

# --- events ---
ev = {}
t, y = almanac.find_discrete(ts.utc(2024), ts.utc(2025), almanac.seasons(eph))
usno = [datetime(2024, *x, tzinfo=UTC) for x in ((3, 20, 3, 6), (6, 20, 20, 51), (9, 22, 12, 44), (12, 21, 9, 21))]
# USNO prints whole minutes, so up to 30 s is rounding.
ev["seasons 2024"] = max(seconds(a, b) for a, b in zip(t.utc_datetime(), usno, strict=True))
t, y = almanac.find_discrete(ts.tt(1962, 6, 1), ts.tt(1962, 7, 1), almanac.seasons(eph))
ev["solstice 1962"] = abs(t[0].tt - ts.tt(1962, 6, 21, 21, 24, 42).tt) * 86400
t, y = almanac.find_discrete(ts.tt(1977, 2, 10), ts.tt(1977, 2, 24), almanac.moon_phases(eph))
ev["new moon 1977"] = abs(t[list(y).index(0)].tt - ts.tt(1977, 2, 18, 3, 37, 42).tt) * 86400
boston = place((42 + 1 / 3, -(71 + 5 / 60), 0))
day = (ts.utc(1988, 3, 20), ts.utc(1988, 3, 21))
rise, _ = almanac.find_risings(boston, eph["venus"], *day, horizon_degrees=-0.5667)
sets, _ = almanac.find_settings(boston, eph["venus"], *day, horizon_degrees=-0.5667)
noon = almanac.find_transits(boston, eph["venus"], *day)
for name, found, hours in (("rise", rise, 12.4238), ("transit", noon, 19.675), ("set", sets, 2.911)):
    ev[f"venus {name} 1988"] = abs((found[0].tt - day[0].tt) * 24 - hours) * 3600
m["events_seconds"] = ev
checks["events"] = all(v <= (60 if k.startswith("venus") else 30.5) for k, v in ev.items())

# --- eclipse ---
def shadow(t):
    """Closest approach of the Moon's shadow axis to the Earth's centre, in km, and a point and direction on it."""
    e = earth.at(t)
    s, l = (e.observe(b).apparent().frame_xyz(itrs).km for b in (sun, moon))
    d = (l - s) / np.linalg.norm(l - s, axis=0)
    return np.linalg.norm(l - d * (l * d).sum(axis=0), axis=0), l, d


miss = lambda t: shadow(t)[0]
miss.step_days = 0.02
t, km = find_minima(ts.utc(2024, 4, 8, 16), ts.utc(2024, 4, 8, 20), miss)
_, p, d = shadow(t[0])
k = np.array([1, 1, 298.257223563 / 297.257223563]) / 6378.137  # squash the ellipsoid to a unit sphere
a, b, c = (d * k) @ (d * k), (p * k) @ (d * k), (p * k) @ (p * k) - 1
hit = p + d * (-b - math.sqrt(b * b - a * c)) / a
lat = math.degrees(math.atan(hit[2] / math.hypot(hit[0], hit[1]) / (1 - 1 / 298.257223563) ** 2))
lon = math.degrees(math.atan2(hit[1], hit[0]))
m["eclipse"] = {"seconds": abs(t[0].tt - ts.tt(2024, 4, 8, 18, 18, 29).tt) * 86400, "lat": lat, "lon": lon, "gamma": km[0] / 6378.137,
                "utc": t[0].utc_iso(places=1)}
off = ref.separation((lat, lon), (25 + 17 / 60 + 22 / 3600, -(104 + 8 / 60 + 21.5 / 3600)))
m["eclipse"]["degrees_off"] = off
DALLAS = (32.78, -96.80, 130.0)


def gap(t, inner):
    o = place(DALLAS).at(t)
    s, l = (o.observe(b).apparent() for b in (sun, moon))
    rs, rl = np.arcsin(695700 / s.distance().km), np.arcsin(1737.4 / l.distance().km)
    return s.separation_from(l).radians - (rl - rs if inner else rl + rs)


def contacts(inner):
    f = lambda t: gap(t, inner) < 0
    f.step_days = 0.001
    return list(almanac.find_discrete(ts.utc(2024, 4, 8, 16), ts.utc(2024, 4, 8, 21), f)[0].utc_datetime())


c1, c4 = contacts(False)
c2, c3 = contacts(True)
theirs = ref.local_eclipse(datetime(2024, 4, 8, tzinfo=UTC), DALLAS)
m["eclipse"]["dallas"] = [x.isoformat(timespec="seconds") for x in (c1, c2, c3, c4)]
m["eclipse"]["dallas_seconds_off"] = [seconds(a, b) for a, b in zip((c1, c2, c3, c4), theirs)]
checks["eclipse"] = (m["eclipse"]["seconds"] <= 10 and off <= 0.05 and abs(m["eclipse"]["gamma"] - 0.3431) <= 0.001
                     and max(m["eclipse"]["dallas_seconds_off"]) <= 15)

# --- rise and set ---
rs = {}
for name, site in [*SITES.items(), ("Quito at sea level", (*SITES["Quito"][:2], 0.0))]:
    for i in range(24):
        day = datetime(2024, 1, 5, tzinfo=UTC) + i * 15 * DAY
        a, b = ts.from_datetime(day), ts.from_datetime(day + 2 * DAY)
        for body in ("sun", "moon"):
            mine = [f(place(site), eph[body], a, b)[0][0].utc_datetime() for f in (almanac.find_risings, almanac.find_settings)]
            for lib, pair in R.rise_set(body, day, site).items():
                key = f"{lib} {body} {name}"
                rs[key] = max(rs.get(key, 0), *(seconds(x, yy) for x, yy in zip(mine, pair)))
m["rise_set_seconds"] = rs
checks["rise-set"] = max(rs.values()) <= 30
checks["rise-set-low"] = max(v for k, v in rs.items() if not k.endswith("Quito")) <= 30  # added after the first run

# --- phase ---
lit_off = {}
for when in times:
    mine = sky.phase(when)[0]
    for lib, v in R.phase(when)[0].items():
        lit_off[lib] = max(lit_off.get(lib, 0), abs(mine - v))
t, y = almanac.find_discrete(ts.utc(2024), ts.utc(2025), almanac.moon_phases(eph))
theirs = ref.quarters(datetime(2024, 1, 1, tzinfo=UTC), datetime(2025, 1, 1, tzinfo=UTC))
same = [int(v) for v in y] == [q for q, _ in theirs]
m["phase"] = {"lit_off": lit_off, "quarters": len(y), "same_order": same,
              "quarter_seconds": max(seconds(a, b) for a, (_, b) in zip(t.utc_datetime(), theirs))}
checks["phase"] = max(lit_off.values()) <= 0.00125 and same and m["phase"]["quarter_seconds"] <= 60

# --- refraction: the Sun setting at London, every minute ---
high, low = {}, {}
for i in range(120):
    when = datetime(2024, 3, 20, 16, 15, tzinfo=UTC) + i * timedelta(minutes=1)
    alt = sky.altaz("sun", when, SITES["London"])[0]
    for lib, (theirs_alt, _) in R.altaz("sun", when, SITES["London"], refraction=True).items():
        px = abs(alt - theirs_alt) * PX
        if alt >= 5:
            high[lib] = max(high.get(lib, 0), px)
        elif alt >= 0:
            low[lib] = max(low.get(lib, 0), px)
m["refraction_px"] = {"above 5 degrees": high, "0 to 5 degrees": low}
checks["refraction"] = max(high.values()) <= 0.25 and max(low.values()) <= 1

# --- drawn frames ---
base = scene.background()
empty = np.asarray(Image.fromarray(np.rint(base[0] + base[1] * (np.array([6, 7, 10]) - base[0])).astype(np.uint8))).astype(float)
drawn, shown = {}, {}
tilts = []
for i in range(scene.FRAMES):
    image = np.asarray(Image.open(OUT / f"frames/sky-{i:03d}.png")).astype(float)
    change = np.abs(image - empty).sum(axis=2)
    when = scene.START + i * scene.STEP
    for body in ("moon", *scene.DOTS):
        alt, az = R.altaz(body, when, scene.ATHENS, refraction=True)["ephem"]
        x, yy = ref.pixel_of(alt, az, scene.CAMERA, scene.FOCAL, (scene.W, scene.H))
        x0, y0 = max(int(x) - 24, 0), max(int(yy) - 24, 0)
        part = change[y0 : y0 + 48, x0 : x0 + 48]
        if alt < -0.4:
            shown.setdefault(body, []).append(part.size and part.max() > 0)
        if alt < 0.6 or not part.size or yy < 24:
            continue
        gy, gx = np.mgrid[: part.shape[0], : part.shape[1]]
        weight = (part > 25).astype(float) if body == "moon" else part
        if weight.sum() == 0:
            drawn[body] = math.inf
            continue
        cx, cy = (weight * gx).sum() / weight.sum() + x0 + 0.5, (weight * gy).sum() / weight.sum() + y0 + 0.5
        drawn[body] = max(drawn.get(body, 0), math.hypot(cx - x, cy - yy))
        shown.setdefault(body + " frames measured", []).append(1)
        if body == "moon":
            # The unlit disc adds up to 208 and the sky to less, so what is left is the sunlit part.
            bright = np.clip(image[y0 : y0 + 48, x0 : x0 + 48].sum(axis=2) - 208, 0, None)
            bx, by = (bright * gx).sum() / bright.sum() + x0 + 0.5, (bright * gy).sum() / bright.sum() + y0 + 0.5
            sa, sz = R.altaz("sun", when, scene.ATHENS)["ephem"]
            # Bearing of the Sun from the Moon, then two nearby points on that bearing.
            h, h2, dz = math.radians(alt), math.radians(sa), math.radians(sz - az)
            bearing = math.atan2(math.sin(dz) * math.cos(h2), math.cos(h) * math.sin(h2) - math.sin(h) * math.cos(h2) * math.cos(dz))
            e = 0.01
            near = ref.pixel_of(alt + e * math.cos(bearing), az + e * math.sin(bearing) / math.cos(h), scene.CAMERA, scene.FOCAL, (scene.W, scene.H))
            want = math.degrees(math.atan2(near[1] - yy, near[0] - x))
            have = math.degrees(math.atan2(by - yy, bx - x))
            tilts.append(abs((have - want + 180) % 360 - 180))
measured = {k.split(" ")[0]: len(v) for k, v in shown.items() if k.endswith("measured")}
leaks = sum(sum(map(bool, v)) for k, v in shown.items() if not k.endswith("measured"))
m["drawn"] = {"worst_px": drawn, "worst_tilt": max(tilts), "mean_tilt": sum(tilts) / len(tilts)}
facts["drawn"] = {"frames_measured": measured, "frames_after_setting": {k: len(v) for k, v in shown.items() if not k.endswith("measured")}, "drawn_after_setting": leaks}
checks["drawn"] = max(drawn.values()) <= 1 and max(tilts) <= 1 and leaks == 0 and min(measured.values()) > 10

discs = {"lit": 0, "tilt": 0}
for i in range(28):
    image = np.asarray(Image.open(OUT / f"frames/moon-{i:03d}.png")).astype(float)
    when = datetime(2024, 1, 11, 18, tzinfo=UTC) + i * DAY
    lit, limb = R.phase(when)
    area = (np.clip(image - 24, 0, None) / 226).sum() / (math.pi * 200**2)
    discs["lit"] = max(discs["lit"], abs(area - lit["ephem"]))
    if 0.02 < lit["ephem"] < 0.98:
        gy, gx = np.mgrid[:440, :440]
        weight = np.clip(image - 24, 0, None)
        cx, cy = (weight * gx).sum() / weight.sum() - 219.5, (weight * gy).sum() / weight.sum() - 219.5
        angle = math.degrees(math.atan2(-cx, -cy)) % 360  # from north through east, east on the left
        discs["tilt"] = max(discs["tilt"], abs((angle - limb + 180) % 360 - 180))
m["drawn_phase"] = discs
checks["drawn-phase"] = discs["lit"] <= 0.005 and discs["tilt"] <= 1

# --- repeat ---
names = sorted(p.name for p in (OUT / "frames").glob("*.png"))
same = [(OUT / "frames" / n).read_bytes() == (OUT / "again" / n).read_bytes() for n in names]
many = place(scene.ATHENS).at(ts.from_datetimes(times)).observe(moon).apparent().altaz()[0].degrees
m["array_against_single_px"] = max(abs(a - right("moon", w, scene.ATHENS)[0]) for a, w in zip(many, times)) * PX
facts["frames"] = {"count": len(names), "identical": sum(same)}
checks["repeat"] = len(names) == 78 and all(same) and m["array_against_single_px"] < 0.001

# --- offline ---
network = calls + [c for d in ("frames", "again") for c in json.loads((OUT / d / "network.json").read_text())]
checks["offline"] = network == []

# --- traps ---
def outcome(f):
    try:
        return f()
    except Exception as e:
        return type(e).__name__


t = ts.utc(2026, 6, 1, 20)
facts["raises"] = {
    "naive datetime": outcome(lambda: ts.from_datetime(datetime(2026, 1, 1))),
    "altaz without apparent": outcome(lambda: place(SITES["London"]).at(t).observe(moon).altaz()),
    "altaz without a place": outcome(lambda: earth.at(t).observe(moon).apparent().altaz()),
    "eph['jupiter']": outcome(lambda: eph["jupiter"]),
    "year 2054": outcome(lambda: earth.at(ts.utc(2054)).observe(moon)),
    "year 1899": outcome(lambda: earth.at(ts.utc(1899)).observe(moon)),
    "a place on 'earth barycenter'": outcome(lambda: eph["earth barycenter"] + wgs84.latlon(51.5, -0.12)),
}
facts["accepts"] = {
    "February 31": outcome(lambda: ts.utc(2026, 2, 31).utc_iso()),
    "a bare date": outcome(lambda: ts.utc(date(2026, 1, 1)).utc_iso()),
    "latitude 95": isinstance(outcome(lambda: place((95, 0, 0)).at(t).observe(moon).apparent().altaz()[0].degrees), float),
    "eph['mars']": outcome(lambda: eph["mars"].target),
}


here = place(SITES["London"]).at(t)
j2000, of_date = (here.observe(sun).apparent().radec(e) for e in (None, "date"))
m["trap_px"] = {
    "radec() in J2000 instead of of-date, 2026": ref.separation((j2000[1].degrees, j2000[0]._degrees), (of_date[1].degrees, of_date[0]._degrees)) * PX,
}
when = datetime(2023, 2, 22, 18, 30, tzinfo=UTC)
bare, bent = (sky.altaz("moon", when, scene.ATHENS, refraction=r)[0] for r in (False, True))
m["trap_px"][f"no refraction, Moon at {bent:.1f} degrees"] = (bent - bare) * PX
alts = [(sky.altaz("sun", datetime(2024, 3, 20, 18, 0, tzinfo=UTC) + i * timedelta(seconds=20), SITES["London"])[0]) for i in range(90)]
steps = np.diff(alts)
i = int(np.argmax(np.abs(steps)))
m["refraction_jump"] = {"usual_step_px": float(np.median(np.abs(steps)) * PX), "largest_step_px": float(abs(steps[i]) * PX), "from": alts[i], "to": alts[i + 1]}
facts["refraction_jumps_below_horizon"] = bool(m["refraction_jump"]["largest_step_px"] > 5 * m["refraction_jump"]["usual_step_px"])

# A place with no sunrise
tromso = place((69.65, 18.96, 0))
t, real = almanac.find_risings(tromso, sun, ts.utc(2024, 12, 10), ts.utc(2024, 12, 15))
facts["polar_night"] = {"times_returned": len(t), "real": int(sum(real))}

# Time tables: builtin against the file in skyfield-data
newer = Loader(str(data)).timescale(builtin=False)
m["builtin_table"] = {
    "worst_ut1_seconds_1973_2026": max(abs(ts.from_datetime(w).dut1 - R.dut1(w)) for w in times),
    "against_file_2026-12-20": abs(ts.utc(2026, 12, 20).dut1 - newer.utc(2026, 12, 20).dut1),
    "delta_t_2050": float(ts.utc(2050).delta_t),
    "astronomy_engine_delta_t_2050": (lambda x: (x.tt - x.ut) * 86400)(ref.ae.Time.Make(2050, 1, 1, 0, 0, 0)),
    "table_ends": ts.tt_jd(ts.delta_t_table[0][-1]).utc_iso(),
}

# Missing and damaged files. The missing file is asked for with name lookups refused, so nothing leaves the machine.
def refuse(*_a, **_k):
    raise OSError("network refused by this check")


real_lookup, socket.getaddrinfo = socket.getaddrinfo, refuse
with tempfile.TemporaryDirectory(dir=OUT) as folder:
    empty_loader = Loader(folder)
    # The proxy setting is removed so that the attempt is at the real host.
    import urllib.request
    urllib.request.install_opener(urllib.request.build_opener(urllib.request.ProxyHandler({})))
    result = outcome(lambda: empty_loader("de421.bsp"))
    facts["missing_file"] = {"load": result, "wanted": empty_loader.events[-1].strip(), "load_file": outcome(lambda: load_file(folder + "/de421.bsp"))}
    half = Path(folder) / "half.bsp"
    half.write_bytes(raw[: len(raw) // 2])
    cut = outcome(lambda: load_file(str(half)))
    facts["half_a_file"] = {"load_file": cut if isinstance(cut, str) else "opens", "pinned": outcome(lambda: scene.open_ephemeris(half))}
    if not isinstance(cut, str):
        facts["half_a_file"]["moon"] = str(outcome(lambda: type(cut["earth"].at(t).observe(cut["moon"])).__name__))
        cut.close()
    # Wipe one coefficient record of the Moon.
    seg = next(s for s in eph.spk.segments if s.target == 301)
    _init, length, size_, _n = eph.spk.daf.read_array(seg.end_i - 3, seg.end_i)
    # Records are 8-byte numbers; the first two of each are its middle and radius.
    rec = int((ts.utc(2026, 6, 1).tdb - 2451545.0) * 86400 - _init) // int(length)
    at = (seg.start_i - 1 + rec * int(size_) + 2) * 8
    bad = bytearray(raw)
    bad[at + 6 : at + 8] = b"\x00\x00"
    hurt = Path(folder) / "hurt.bsp"
    hurt.write_bytes(bad)
    broken = load_file(str(hurt))
    tt = ts.utc(2026, 6, 1)
    v = broken["earth"].at(tt).observe(broken["moon"])
    m["damaged_file_moon_degrees_off"] = float(v.separation_from(earth.at(tt).observe(moon)).degrees)
    facts["two_bytes_damaged"] = {"load_file": "opens", "moon_moves_over_1_degree": bool(m["damaged_file_moon_degrees_off"] > 1), "pinned": outcome(lambda: scene.open_ephemeris(hurt))}
    broken.close()
socket.getaddrinfo = real_lookup

# --- report ---
result = {"checks": {k: bool(v) for k, v in checks.items()}, "wrong_inputs_rejected": rejected, "facts": facts}
(OUT / "result.json").write_text(json.dumps(result, indent=2) + "\n")
m["versions"] = {p: version(p) for p in ("skyfield", "skyfield-data", "numpy", "jplephem", "sgp4", "ephem", "astronomy-engine")}
(OUT / "measurements.json").write_text(json.dumps(m, indent=2, default=float) + "\n")

# --- contact sheet ---
font = ImageFont.load_default(20)
sheet = Image.new("RGB", (1640, 1240), (24, 24, 28))
pen = ImageDraw.Draw(sheet)
for n, i in enumerate((0, 10, 20, 30, 38, 48)):
    x, yy = 10 + (n % 3) * 545, 40 + (n // 3) * 345
    sheet.paste(Image.open(OUT / f"frames/sky-{i:03d}.png").resize((535, 301), Image.LANCZOS), (x, yy))
    pen.text((x, yy - 26), f"{scene.START + i * scene.STEP:%Y-%m-%d %H:%M} UTC, Athens", font=font, fill="white")
sheet.paste(Image.open(OUT / "frames/sky-010.png").crop((760, 300, 1160, 640)), (10, 730))
pen.text((10, 1075), "frame 10, full size", font=font, fill="white")
for i in range(28):
    x, yy = 430 + (i % 10) * 119, 730 + (i // 10) * 150
    sheet.paste(Image.open(OUT / f"frames/moon-{i:03d}.png").resize((112, 112), Image.LANCZOS), (x, yy))
    pen.text((x + 6, yy + 114), f"{datetime(2024, 1, 11) + i * DAY:%b %d}", font=font, fill="white")
sheet.save(OUT / "contact.png")

KNOWN = {"positions", "rise-set"}  # both explained in README.md; any other failure also breaks the diff in run.sh
for name, ok in checks.items():
    print(f"{'pass' if ok else 'KNOWN FAIL' if name in KNOWN else 'FAIL'} {name}")
for name, ok in rejected.items():
    print(f"{'rejected' if ok else 'NOT REJECTED'}: {name}")
