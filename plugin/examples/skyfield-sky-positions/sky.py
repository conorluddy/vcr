"""The scene: positions from Skyfield, drawn as a pure function of time. Copy `open_ephemeris` and `Sky`."""
import hashlib
import importlib.util
import math
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
from PIL import Image
from skyfield.api import load, load_file, wgs84

SIZE = 16_788_480
SHA256 = "a20a7139da04cbc462454634918e9a9ca69127044e2cc9d4f9c16e238d2deedc"
W, H, FOV = 1920, 1080, 40.0
FOCAL = W / 2 / math.tan(math.radians(FOV / 2))  # pixels per radian at the centre
ATHENS = (37.97, 23.72, 100.0)  # degrees north, degrees east, metres
START, STEP, FRAMES = datetime(2023, 2, 22, 17, 0, tzinfo=timezone.utc), timedelta(minutes=3), 50
CAMERA = (257.0, 10.0)  # azimuth, altitude
DOTS = {"venus": ((255, 236, 170), 4.0), "jupiter barycenter": ((255, 190, 140), 3.0)}


def data_folder():
    # Found without importing skyfield_data, which warns about an unrelated expired file.
    return Path(importlib.util.find_spec("skyfield_data").origin).parent / "data"


def open_ephemeris(path):
    raw = Path(path).read_bytes()
    if len(raw) != SIZE or hashlib.sha256(raw).hexdigest() != SHA256:
        raise ValueError(f"{path} is not the pinned de421.bsp")
    return load_file(str(path))  # unlike load(), never downloads


class Sky:
    def __init__(self, path=None):
        self.eph = open_ephemeris(path or data_folder() / "de421.bsp")
        self.ts = load.timescale()  # builtin tables, no download

    def altaz(self, body, when, site, refraction=True):
        """Apparent altitude and azimuth in degrees. `when` is an aware datetime or a Skyfield Time."""
        t = self.ts.from_datetime(when) if isinstance(when, datetime) else when
        lat, lon, metres = site
        place = self.eph["earth"] + wgs84.latlon(lat, lon, elevation_m=metres)
        seen = place.at(t).observe(self.eph[body]).apparent()
        alt, az, distance = seen.altaz(temperature_C="standard") if refraction else seen.altaz()
        return alt.degrees, az.degrees, distance.km

    def phase(self, when):
        """Geocentric lit fraction, and the bright limb's angle from north through east, in degrees."""
        t = self.ts.from_datetime(when) if isinstance(when, datetime) else when
        earth = self.eph["earth"].at(t)
        moon, sun = (earth.observe(self.eph[b]).apparent() for b in ("moon", "sun"))
        (a, d, _), (a0, d0, _) = moon.radec("date"), sun.radec("date")
        da, d, d0 = a0.radians - a.radians, d.radians, d0.radians
        limb = np.arctan2(np.cos(d0) * np.sin(da), np.sin(d0) * np.cos(d) - np.cos(d0) * np.sin(d) * np.cos(da))
        return moon.fraction_illuminated(self.eph["sun"]), np.degrees(limb) % 360


def unit(alt, az):
    a, z = np.radians(alt), np.radians(az)
    return np.array([np.cos(a) * np.sin(z), np.cos(a) * np.cos(z), np.sin(a)])  # east, north, up


def camera(az, alt):
    forward = unit(alt, az)
    right = np.array([math.cos(math.radians(az)), -math.sin(math.radians(az)), 0.0])
    return right, np.cross(right, forward), forward


def project(vector, axes):
    r, u, f = (axis @ vector for axis in axes)
    return np.array([W / 2 + FOCAL * r / f, H / 2 - FOCAL * u / f]) if f > 0 else None


def lit_disc(shape, centre, radius, towards, phase_angle, samples=8):
    """Coverage of a disc and of its sunlit part, averaged over samples x samples points in each pixel."""
    rows, columns = shape[:2]
    y = ((np.arange(rows * samples) + 0.5) / samples - centre[1])[:, None] / radius
    x = ((np.arange(columns * samples) + 0.5) / samples - centre[0])[None, :] / radius
    u, v = x * math.cos(towards) + y * math.sin(towards), y * math.cos(towards) - x * math.sin(towards)
    disc = x * x + y * y <= 1
    lit = disc & (u > -math.cos(phase_angle) * np.sqrt(np.clip(1 - v * v, 0, None)))
    return tuple(a.reshape(rows, samples, columns, samples).mean(axis=(1, 3)) for a in (disc, lit))


def background():
    y, x = np.mgrid[:H, :W].astype(float)
    right, up, forward = camera(*CAMERA)
    rays = (x[..., None] + 0.5 - W / 2) * right + (H / 2 - y[..., None] - 0.5) * up + FOCAL * forward
    alt = np.degrees(np.arcsin(rays[..., 2] / np.linalg.norm(rays, axis=-1)))
    glow = np.clip(1 - alt / 24, 0, 1)[..., None] ** 2
    sky = np.array([8, 12, 34]) * (1 - glow) + np.array([40, 34, 60]) * glow
    pixel = math.degrees(1 / FOCAL)
    return sky, np.clip(0.5 - alt / pixel, 0, 1)[..., None]


def frame(sky, index, base):
    """One 1920x1080 frame. Depends on nothing but the index."""
    when = START + index * STEP
    image, ground = base[0].copy(), base[1]
    axes = camera(*CAMERA)
    for body, (colour, sigma) in DOTS.items():
        alt, az, _ = sky.altaz(body, when, ATHENS)
        paint(image, project(unit(alt, az), axes), colour, sigma)
    alt, az, km = sky.altaz("moon", when, ATHENS)
    moon = unit(alt, az)
    centre = project(moon, axes)
    alt, az, _ = sky.altaz("sun", when, ATHENS, refraction=False)  # only gives the crescent its direction
    sun = unit(alt, az)
    nudge = project(moon + 1e-4 * (sun - (sun @ moon) * moon), axes) - centre
    elongation = math.acos(sun @ moon)
    box = np.floor(centre).astype(int) - 40
    y0, x0 = max(box[1], 0), max(box[0], 0)
    part = image[y0 : max(box[1] + 80, 0), x0 : max(box[0] + 80, 0)]
    disc, lit = lit_disc(part.shape, centre - [x0, y0], FOCAL * 1737.4 / km, math.atan2(nudge[1], nudge[0]), math.pi - elongation)
    part += disc[..., None] * (np.array([60, 64, 84]) - part)
    part += lit[..., None] * (np.array([250, 250, 244]) - part)
    image += ground * (np.array([6, 7, 10]) - image)
    return Image.fromarray(np.rint(image).astype(np.uint8))


def paint(image, centre, colour, sigma):
    x0, y0 = (np.floor(centre) - 24).astype(int)
    ys, xs = slice(max(y0, 0), max(y0 + 48, 0)), slice(max(x0, 0), max(x0 + 48, 0))
    part = image[ys, xs]
    y, x = np.mgrid[: part.shape[0], : part.shape[1]].astype(float)
    r2 = (x + xs.start + 0.5 - centre[0]) ** 2 + (y + ys.start + 0.5 - centre[1]) ** 2
    part += np.exp(-r2 / (2 * sigma**2))[..., None] * (np.array(colour) - part)


def phase_disc(sky, when, size=440, radius=200):
    fraction, limb = sky.phase(when)
    # North up, east left: position angle runs anticlockwise from the top.
    towards = math.radians(-90 - limb)
    disc, lit = lit_disc((size, size), (size / 2, size / 2), radius, towards, math.acos(2 * fraction - 1), samples=4)
    return Image.fromarray(np.rint(24 * disc + 226 * lit).astype(np.uint8))
