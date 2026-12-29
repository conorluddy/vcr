"""Positions and events from PyEphem and Astronomy Engine. This file must never import Skyfield."""
import bisect
import math
from datetime import datetime, timedelta, timezone

import astronomy as ae
import ephem

UTC = timezone.utc
AE = {"mercury": ae.Body.Mercury, "venus": ae.Body.Venus, "mars": ae.Body.Mars, "sun": ae.Body.Sun, "moon": ae.Body.Moon,
      "jupiter barycenter": ae.Body.Jupiter, "saturn barycenter": ae.Body.Saturn,
      "uranus barycenter": ae.Body.Uranus, "neptune barycenter": ae.Body.Neptune}
LEAPS = [(1972, 1), (1972, 7), *((y, 1) for y in range(1973, 1981)), (1981, 7), (1982, 7), (1983, 7), (1985, 7), (1988, 1),
         (1990, 1), (1991, 1), (1992, 7), (1993, 7), (1994, 7), (1996, 1), (1997, 7), (1999, 1), (2006, 1), (2009, 1),
         (2012, 7), (2015, 7), (2017, 1)]
LEAP_DATES = [datetime(y, m, 1, tzinfo=UTC) for y, m in LEAPS]


def tt_minus_utc(when):
    return 9 + bisect.bisect_right(LEAP_DATES, when) + 32.184


def load_dut1(path):
    """UT1 minus UTC by modified Julian date, from the fixed columns of the IERS file."""
    table = {}
    for line in open(path):
        if line[58:68].strip():
            table[int(float(line[7:15]))] = float(line[58:68])
    return table


class Reference:
    def __init__(self, finals):
        self.table = load_dut1(finals)

    def dut1(self, when):
        return self.table[(when - datetime(1858, 11, 17, tzinfo=UTC)).days]

    def ae_time(self, when):
        days = (when - datetime(2000, 1, 1, 12, tzinfo=UTC)) / timedelta(days=1)
        return ae.Time(days + self.dut1(when) / 86400, days + tt_minus_utc(when) / 86400)

    def ephem_date(self, when):
        return ephem.Date((when + timedelta(seconds=self.dut1(when))).replace(tzinfo=None))

    def altaz(self, body, when, site, refraction=False):
        """{library: (altitude, azimuth)} in degrees."""
        lat, lon, metres = site
        where = ae.Observer(lat, lon, metres)
        t = self.ae_time(when)
        eq = ae.Equator(AE[body], t, where, True, True)
        hor = ae.Horizon(t, where, eq.ra, eq.dec, ae.Refraction.Normal if refraction else ae.Refraction.Airless)
        o = self.observer(site, refraction)
        o.date = self.ephem_date(when)
        b = self.ephem_body(body)
        b.compute(o)
        return {"astronomy-engine": (hor.altitude, hor.azimuth), "ephem": (math.degrees(b.alt), math.degrees(b.az))}

    @staticmethod
    def ephem_body(body):
        return getattr(ephem, body.split()[0].capitalize())()

    @staticmethod
    def observer(site, refraction=False):
        o = ephem.Observer()
        o.lat, o.lon, o.elevation = str(site[0]), str(site[1]), site[2]  # strings are degrees, numbers are radians
        o.temp = 10
        o.pressure = 1010 * math.exp(-site[2] / 9100) if refraction else 0
        return o

    def rise_set(self, body, day, site):
        """First rise and first set after 0h UTC: {library: (rise, set)}."""
        t = self.ae_time(day)
        where = ae.Observer(*site)
        found = [ae.SearchRiseSet(AE[body], where, d, t, 2) for d in (ae.Direction.Rise, ae.Direction.Set)]
        o = self.observer(site)
        o.horizon = "-0:34"
        o.date = self.ephem_date(day)
        b = self.ephem_body(body)
        times = [o.next_rising(b).datetime(), o.next_setting(b).datetime()]
        fix = timedelta(seconds=self.dut1(day))
        return {"astronomy-engine": [f.Utc().replace(tzinfo=UTC) - fix for f in found],
                "ephem": [x.replace(tzinfo=UTC) - fix for x in times]}

    def phase(self, when):
        """{library: lit fraction}, and the bright limb's position angle from PyEphem's places."""
        d = self.ephem_date(when)
        moon, sun = ephem.Moon(), ephem.Sun()
        moon.compute(d)
        sun.compute(d)
        # Spherical triangle with the pole, by bearings between two points.
        a, dec, a0, dec0 = float(moon.g_ra), float(moon.g_dec), float(sun.g_ra), float(sun.g_dec)
        x = math.cos(dec) * math.sin(dec0) - math.sin(dec) * math.cos(dec0) * math.cos(a0 - a)
        limb = math.degrees(math.atan2(math.sin(a0 - a) * math.cos(dec0), x)) % 360
        lit = {"astronomy-engine": ae.Illumination(ae.Body.Moon, self.ae_time(when)).phase_fraction, "ephem": moon.phase / 100}
        return lit, limb


def quarters(start, end):
    q = ae.SearchMoonQuarter(ae.Time.Make(start.year, start.month, start.day, 0, 0, 0))
    out = []
    while q.time.Utc().replace(tzinfo=UTC) < end:
        out.append((q.quarter, q.time.Utc().replace(tzinfo=UTC)))
        q = ae.NextMoonQuarter(q)
    return out


def local_eclipse(day, site):
    e = ae.SearchLocalSolarEclipse(ae.Time.Make(day.year, day.month, day.day, 0, 0, 0), ae.Observer(*site))
    return [x.time.Utc().replace(tzinfo=UTC) for x in (e.partial_begin, e.total_begin, e.total_end, e.partial_end)]


def separation(a, b):
    """Angle in degrees between two (altitude, azimuth) pairs."""
    (h1, z1), (h2, z2) = ([math.radians(v) for v in p] for p in (a, b))
    s = math.sin((h2 - h1) / 2) ** 2 + math.cos(h1) * math.cos(h2) * math.sin((z2 - z1) / 2) ** 2
    return math.degrees(2 * math.asin(math.sqrt(s)))


def pixel_of(alt, az, view, focal, size):
    """Where a direction lands in a flat camera, from bearings and angles, not vectors."""
    h, z, h0, z0 = (math.radians(v) for v in (alt, az, view[1], view[0]))
    c = math.sin(h0) * math.sin(h) + math.cos(h0) * math.cos(h) * math.cos(z - z0)
    return (size[0] / 2 + focal * math.cos(h) * math.sin(z - z0) / c,
            size[1] / 2 - focal * (math.cos(h0) * math.sin(h) - math.sin(h0) * math.cos(h) * math.cos(z - z0)) / c)
