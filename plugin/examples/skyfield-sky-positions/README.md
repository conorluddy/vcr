# Sky positions with Skyfield

Skyfield turns a time and a place into where the Sun, Moon and planets stand. This fixture asks whether those numbers are right enough to draw a sky scene frame by frame, offline, with the same result every time.

## Plan (written before the first run)

**Claim.** With Skyfield 1.55 and one stored ephemeris file, the apparent altitude and azimuth of the Sun, Moon and planets match separate astronomy code to a quarter of a pixel in a 1920x1080 view 40 degrees wide (19.6 arcseconds at the centre), and a sequence drawn from them repeats byte for byte with no network access.

**References.** Neither uses Skyfield nor its ephemeris file: PyEphem 4.2.1 (the C library from XEphem) and Astronomy Engine 2.1.19 (shortened VSOP87 and its own Moon model). PyEphem has the same author as Skyfield but different code and data. `reference.py` never imports Skyfield. UT1 minus UTC is read from the IERS file `finals2000A.all`, and leap seconds are typed in, so Skyfield's bundled time table is on trial too.

| Check | Pass when |
| --- | --- |
| `data` | `de421.bsp` has the pinned size and SHA-256 and covers 1899-07-29 to 2053-10-09 |
| `positions` | Sun, Moon, Mercury to Neptune, airless, 3 sites, 80 times from 1973 to 2026: within 0.25 px of both references |
| `published` | Meeus examples: Venus 1992-12-20 and Moon 1992-04-12 within 0.25 px; Moon lit 0.68 with bright limb at 285.0 degrees, to the printed digits |
| `events` | 2024 equinoxes and solstices (USNO, to the minute), June solstice 1962 and new Moon February 1977 (Meeus), within 30 s; Venus rise, transit and set at Boston 1988-03-20 (Meeus) within 60 s |
| `eclipse` | 2024-04-08, greatest eclipse 18:18:29 TD at 25 17 22 N, 104 08 21.5 W, gamma 0.3431: within 10 s, 0.05 degrees (a quarter of a pixel on a 1920-pixel world map) and 0.001; the four contacts at Dallas within 15 s of Astronomy Engine |
| `rise-set` | Sunrise, sunset, moonrise and moonset at three sites on 24 days of 2024 within 30 s of both references (half of a minute-rounded label) |
| `phase` | Lit fraction within 0.00125 (half a pixel on a 400-pixel disc), and quarter phases of 2024 within 60 s |
| `refraction` | Standard refraction within 0.25 px of both references above 5 degrees and within 1 px down to the horizon |
| `drawn` | 50 frames of the Moon, Venus and Jupiter setting over Athens, 2023-02-22: each centre measured from the PNG within 1 px of PyEphem, crescent tilt within 1 degree, and hidden once below the horizon |
| `drawn-phase` | 28 Moon discs: lit area and tilt measured from the PNG against PyEphem, within 0.005 and 1 degree |
| `repeat` | the same frames, byte for byte, from a second process in reverse order; one time at a time equals an array of times |
| `offline` | no socket call or name lookup during any of it |

**Wrong inputs that must be rejected** by the `positions` comparison: UTC numbers read as TT, west longitude given as east, local clock time read as UTC, astrometric in place of apparent, geocentric in place of the observer's place.

**Traps to record**: naive datetimes, `radec()` epoch, refraction default, a missing or damaged file, dates outside the file, barycentres, builtin against downloaded time tables, a day with no sunrise, out-of-range coordinates, degrees against hours.

**Not covered**: stars, satellites, comets, other ephemerides, planet moons, lunar libration, macOS, a finished movie.

**Stop**: if the ephemeris in the wheel is not the file it says it is, stop.

Run `./run.sh`; look at `output/contact.png`.

## Observation (2026-12-28)

Result: **partial**. Two of the planned checks fail as written. Both failures are against Astronomy Engine only; PyEphem agrees with Skyfield in both. Python 3.13.18, Linux x86_64, no browser.

| Check | Observed |
| --- | --- |
| `data` | 16,788,480 bytes, 15 segments, checksum as pinned |
| `positions` | **KNOWN FAIL**: PyEphem within 0.041 px everywhere; Astronomy Engine up to 0.262 px for Neptune and 0.256 px for Saturn |
| `positions-ephem` | added after the first run: PyEphem alone, 0.041 px |
| `published` | Venus 0.008 px, Moon 0.026 px; lit 0.6785, limb 285.04 degrees |
| `events` | seasons within 25.8 s of USNO's whole minutes; 1962 solstice 2.8 s; 1977 new Moon 2.1 s; Venus at Boston within 1 s |
| `eclipse` | 0.4 s, 0.008 degrees, gamma 0.34314; Dallas contacts within 1.9 s |
| `rise-set` | **KNOWN FAIL**: PyEphem within 2.3 s; Astronomy Engine within 3.8 s near sea level but 40.1 s at Quito, 2850 m |
| `rise-set-low` | added after the first run: every site except Quito at its real height, 3.8 s |
| `phase` | lit fraction within 0.0001; 50 quarters in the same order, within 44.2 s |
| `refraction` | within 0.09 px above 5 degrees, 0.21 px below |
| `drawn` | centres within 0.20 px, tilt within 0.91 degrees; 36 Moon, 30 Venus and 35 Jupiter frames measured; nothing drawn after setting |
| `drawn-phase` | lit area within 0.0004, tilt within 0.02 degrees |
| `repeat` | 78 of 78 images identical; an array of times equals single times |
| `offline` | no socket call or name lookup |

**Why the two fail.** Astronomy Engine and PyEphem differ from each other by up to 0.256 px on the same grid, and Skyfield sits with PyEphem, so the outer-planet miss looks like the shorter series in Astronomy Engine rather than Skyfield. For rise and set, Astronomy Engine thins the air with height. With Quito's height set to 0 it agrees within 1.3 s. Skyfield and PyEphem as used here keep the same 34 arcminutes at any height, and none of the three adds the lower horizon seen from a hill.

**Changes after the first run.** `positions-ephem` and `rise-set-low` were added to locate the failures; the planned checks stay. `drawn` first failed on crescent tilt (2.7 degrees, limit 1). The drawing's inputs agreed with PyEphem within 0.002 degrees, so the fault was in this fixture: the 24-pixel Moon is now averaged from 8x8 samples, and the tilt is measured with the unlit disc's own brightness removed and from PyEphem's centre. The limit did not change. The result is 0.91 degrees, about 0.16 px on a 10-pixel arm, so it is close to what this method can measure. Two planned trap probes were dropped: `ra.degrees` returns correct degrees, and "earth barycenter" lies on the line to the Moon so gives the same direction.

**Wrong inputs**, smallest distance per body from either reference, worst body: UTC read as TT 13.2 px; one hour of clock error 692 px; longitude sign flipped 7251 px; geocentric 46 px for the Moon but under 0.4 px for anything else; astrometric 0.27 px, only just caught. Editing `sky.py` by hand to read UTC as TT made `run.sh` exit 1, with drawn centres 13.2 to 13.9 px off.

Traps:

- `load('de421.bsp')` in a folder without the file tries `https://ssd.jpl.nasa.gov/ftp/eph/planets/bsp/de421.bsp`. `load_file(path)` never downloads and raises `FileNotFoundError`.
- Nothing checks the file. Half a file opens, then raises `ValueError` on use. Two zeroed bytes gave no error and put the Moon 9.4 degrees off. Check the hash.
- `altaz()` ignores refraction unless asked: the Moon at 3.5 degrees was 9.8 px too low.
- With refraction on, a setting Sun jumps 32 px in one 20-second step, from -0.34 to -1.05 degrees, because the correction stops at -1. A flat horizon hides it; a view with a lower horizon would not.
- `radec()` is in J2000. Against `radec('date')` the Sun in 2026 is 17 px away.
- `find_risings` returned five sunrises for five days of polar night at Tromso, each with `False` in the second array.
- February 31 becomes March 3, and latitude 95 is accepted.
- The bundled Earth-rotation table ends on 2027-01-23. From 1973 to 2026 it is within 0.015 s of the IERS file. Past the end it is a forecast: for 2050 Skyfield assumes delta T of 71.4 s and Astronomy Engine 93.0 s.
- These raise errors: naive datetimes, `altaz()` before `apparent()` or without a place, `eph['jupiter']` (use `'jupiter barycenter'`), and years 1899-01 and 2054. `eph['mars']` works.

**Ephemeris.** `de421.bsp` comes inside the PyPI wheel `skyfield-data` 7.0.0 (17,000,415 bytes, SHA-256 `4279f999f7f8c5ef5d8bf1b714f301a0844ae5df3a3f0d23610b20d8789073f5`). The file's own log says it was made on 2008-02-12. NASA's hosts are blocked here, so it was **not** compared with NASA's copy; the checks above are the evidence that its contents are right. The wheel's MIT licence is its packager's. A web search quoted NAIF's rules page as allowing anyone to use its kernels and to redistribute them unmodified; that page could not be opened, and no licence for DE421 itself was found. Check before shipping the file. Importing `skyfield_data` warns that `finals2000A.all` has expired, which does not affect the ephemeris.

**Published values.** Meeus's examples and the 1962 and 1977 events were read from PyMeeus 0.5.12, whose documentation reruns them; its Moon example prints 134.688469 and 13.768367, one unit in the last place from the values used here. USNO and eclipse figures came from web search extracts, because those sites are blocked.

**Licences**, from the installed wheels: Skyfield, sgp4, jplephem, PyEphem and Astronomy Engine MIT; certifi MPL-2.0; Pillow MIT-CMU; NumPy BSD-3-Clause, bundling the GCC runtime (GPL-3.0 with the runtime exception). Skyfield's wheel has no licence file; its metadata says MIT. NumPy is pinned at 2.5.5 because 2.6.0 was published on the day of the run.

Contact sheet (`output/contact.png`), opened: Venus, a thin crescent Moon lit at lower right and Jupiter slide down to the right and vanish one by one behind a flat horizon, leaving an empty sky at 19:24 UTC. The Moon row waxes from a hairline on January 11 to full on January 25 and wanes to February 7.

The run takes about 40 s. Not established: anything under "Not covered", real local horizons, and other systems.
