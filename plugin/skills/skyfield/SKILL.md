---
name: skyfield
description: Compute where the Sun, Moon and planets stand for a time and place with Skyfield (Python), offline, for sky, eclipse, Moon-phase and sun-path frames. Load once Skyfield is chosen; bad files, times and epochs fail silently.
---

# Skyfield

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Altitude, azimuth, phase, rise, set and eclipse geometry as a function of time (GEN-PURE-TIME). It returns numbers; draw them, or bake JSON.
- Evidence is **partial**: 1.55 with `de421.bsp`, Linux x86_64. It matched PyEphem within 0.041 px in a 1920 px, 40-degree view. A second library missed the 0.25 px limit slightly on Saturn and Neptune.
- Satellites in JavaScript: `satellite-js`. Night side on a map: `cartopy` (this pairing is untested).

## Capability map
| Area ([API](https://rhodesmill.org/skyfield/api.html)) | VCR |
| --- | --- |
| Positions, `altaz`, `radec`, phase | tested |
| `almanac`: seasons, phases, rise, set, transit | tested |
| Stars, satellites, comets, lunar eclipses, other ephemerides | untested |

## Install and doctor
```sh
python3 -m venv .venv && .venv/bin/pip install skyfield==1.55 skyfield-data==7.0.0
.venv/bin/python -c "import skyfield; print(skyfield.__version__)"
```
The second package carries `de421.bsp` (1899-07-29 to 2053-10-09). Copy it into the project and record its source (DATA-PROVENANCE). Its redistribution terms were not confirmed at NASA.

## Smoke test
```sh
cd examples/skyfield-sky-positions && ./run.sh
# expect: OK: skyfield-sky-positions
```
It prints two `KNOWN FAIL` lines first.

## Recipe
```python
from skyfield.api import load, load_file, wgs84
# first check SHA-256: a20a7139da04cbc462454634918e9a9ca69127044e2cc9d4f9c16e238d2deedc
eph = load_file("data/de421.bsp")   # never downloads; load() does
ts = load.timescale()               # bundled tables
place = eph["earth"] + wgs84.latlon(37.97, 23.72, elevation_m=100)  # east positive
t = ts.from_datetime(start_utc + i * step)                          # aware datetime
seen = place.at(t).observe(eph["moon"]).apparent()
alt, az, distance = seen.altaz(temperature_C="standard")            # with refraction
```
- Never call `ts.now()` in a frame (GEN-NO-WALLCLOCK).
- Use `'jupiter barycenter'` and so on for the outer planets.
- Copy `project` and `lit_disc` from the example's `sky.py` for a flat camera and a crescent.

## Silent mistakes
| Input | Result |
| --- | --- |
| Damaged file | two bad bytes moved the Moon 9.4 degrees |
| `ts.tt(...)` given UTC | 13 px off |
| West longitude without a minus, or local time as UTC | hundreds of px or more |
| `altaz()` with no temperature | Moon at 3.5 degrees 9.8 px too low |
| `eph["earth"]` with no place | Moon up to 46 px off |
| `radec()` | J2000, 17 px off in 2026; use `radec("date")` |
| `find_risings` in polar night | returns times; keep those whose second array is `True` |
| February 31, latitude 95 | accepted |

- Refraction stops at -1 degree, so a setting body jumps 32 px just below the horizon. Hide it there.
- Rise and set assume sea-level refraction: at 2850 m another library differed by 40 s.
- The bundled Earth-rotation table ends 2027-01-23; later is a forecast.

## Troubleshooting
- Network error from `load(...)`: the file is missing. Use `load_file`.
- `EphemerisRangeError`: the date is outside the file.
- `ValueError` on a datetime: add `tzinfo`.
- `RuntimeWarning` about `finals2000A.all`: from importing `skyfield_data`; the ephemeris is unaffected.

## Official docs
- [Documentation](https://rhodesmill.org/skyfield/)
- [1.55 on PyPI](https://pypi.org/project/skyfield/1.55/)
