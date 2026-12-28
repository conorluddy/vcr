# satellite.js: ground tracks from stored element sets

## Intent and scope

- Tool/version: `satellite.js` 7.2.0, the JavaScript propagator (`twoline2satrec`, `json2satrec`, `sgp4`, `propagate`, `gstime`, `eciToGeodetic`, `eciToEcf`, `ecfToLookAngles`), in Node and in a browser scene.
- Claim: from stored element-set text and a time, a scene gets a satellite's position and ground track as a pure function of time. Any seek order gives the same numbers and pixels, and the numbers agree with other implementations.
- Independent references, from `reference.py`: the Python `sgp4` package 2.27 (wrapping Vallado's C++), the published verification output shipped with it (`tcppver.out`), the fixture's own sidereal-time, WGS84 and look-angle formulae, and Skyfield 1.55, which has its own Earth-rotation model. The two SGP4 codes implement the same published algorithm, so agreement shows a correct port, not a correct forecast.
- Exclusions: the WASM bulk propagator, `dopplerFactor`, `sunPos`, shadow, ECF velocity, polar motion and UT1, live downloads, `three-globe`, precise positions, any platform but the one named below.
- Docs: the shipped README, type definitions and https://shashwatak.github.io/satellite-js/, checked 2026-12-28.
- Environment: Linux x86_64, Node 22, Chromium through `@vcr/capture`. `run.sh` builds `output/venv` from `requirements.txt`; everything generated stays in ignored `output/`.
- Input: `elements.json` holds four element sets: the ISS from the `sgp4` package's documentation, and a GPS satellite, a Molniya and a geostationary Intelsat from its verification file `SGP4-VER.TLE` (MIT package; the elements are published US government data). The full verification file is read from the installed package. Coastlines are Natural Earth 1:110m (public domain) from `world-atlas` 2.0.2 (ISC).

## Plan, before running

Checks (`check.ts`), with what would fail each:

1. `vectors`: every row of the published output, near-earth and deep-space, within 1e-6 km. Fails on a wrong constant or a bad deep-space branch.
2. `python-inertial`: all verification satellites, 3 days either side of epoch, positions within 1e-6 km and velocities within 1e-9 km/s of Python, with the same error code at every time.
3. `python-by-date`: the four scene satellites by `Date` within 1 m of Python (a double-precision Julian date resolves about 40 microseconds).
4. `geodetic`: latitude and longitude from a `Date` within 1e-5 degrees, height within 1 m, of the fixture's own formulae. Fails on a sidereal-time, units or ellipsoid error.
5. `skyfield`: the same within 0.01 degrees and 0.1 km of Skyfield, which also models UT1.
6. `look-angles`: azimuth and elevation from London within 0.001 degrees and range within 1 m of the fixture's formulae, and within 0.1 degrees and 1 km of Skyfield.
7. `omm`: element sets exported as OMM by Python, with numbers and with strings, within 1 m of the TLE route.
8. `any-order`: one shared record asked for times in shuffled order gives bit-identical results to a fresh record for each time. 7.2.0 keeps deep-space integrator state on the record, so this can fail.
9. `antimeridian`: the drawn track breaks exactly as often as Python's longitudes cross 180 degrees, and no drawn segment spans more than 180 degrees.
10. `scene-order`: 24 captured frames, shuffled order identical to sequential.
11. `scene-dots`: each satellite's dot in the PNG is within 1 px of where Python puts it.
12. `guard`: the fixture's loader accepts the four good sets and rejects every malformed input below.

Wrong inputs that must be caught: one changed mean-motion digit (2); sidereal time left out (4); observer in degrees (6); corrupted integrator state (8); an unsplit track (9).

Traps recorded as facts, not pass or fail: what the package returns for a bad checksum, indented lines, swapped or empty lines, an invalid `Date` and a number in place of a `Date`; month numbering; `Date` strings without a zone; a decayed satellite and elements many years old; how far one real ISS element set drifts from another 23 days later; whether the package bundles for a browser.

Stop if the package cannot run in Node. A failed check stays as `KNOWN FAIL`.

## Changes after the first run

- **`vectors`, how one row is read.** The first run failed on one published row, for the test set 33334. The C++ program failed there at once with error 3 and printed its previous line again, so the row holds another satellite's numbers (Python's own test treats it the same way). The check now recognises a row identical to the one before it and requires the package to return `null` with Python's error code. The tolerance did not change.
- **Added wrong input:** an OMM epoch cut to whole seconds, because `omm` came out as exactly 0 and needed proof that it can fail.
- **Added trap:** a second decayed satellite, 29141, because 28872 never triggered the package's optional decay check.
- **Scene fix:** some coastline arcs cross 180 degrees too and drew lines across the map; the pen now lifts there.

## Observation, after running

Run 2026-12-28 on `vm`, Linux x86_64 (Intel Xeon 2.60 GHz), Node 22.24.0, Chromium 159.0.8154.112, `satellite.js` 7.2.0, Python `sgp4` 2.27, Skyfield 1.55. Result: **pass**, all twelve checks. A clean run, venv included, takes about 22 s.

| Check | Observed |
| --- | --- |
| `vectors` | 667 rows: 158 near-earth, worst 7e-9 km; 509 deep-space, worst 1.2e-7 km (the file prints 8 decimals) |
| `python-inertial` | 33 sets (24 deep-space) at 233 times: worst 7.5e-9 km and 6.1e-13 km/s; error codes 0, 1, 3, 4 and 6 all matched |
| `python-by-date` | worst 0.36 m over 1156 samples |
| `geodetic` | worst 0.0000055 degrees, height 0.14 m |
| `skyfield` | worst 0.0011 degrees, height 0.14 m |
| `look-angles` | own formulae: 0.000018 degrees, 0.25 m. Skyfield: 0.0056 degrees, 67 m |
| `omm` | exactly equal, numbers and strings |
| `any-order` | 6798 shuffled calls, 0 different; 12 of the sets use the resonance integrator |
| `antimeridian` | breaks in a day: ISS 14, GPS 1, Molniya 1, Intelsat 0; all equal to Python's count |
| `scene-order` | 24 distinct frames, shuffled equals sequential |
| `scene-dots` | worst 0.16 px over 12 dots |
| `guard` | 9 of 9 malformed inputs rejected, 4 of 4 good sets accepted |

Wrong inputs, all caught: one mean-motion digit changed, 187 km within 3 days; sidereal time left out, up to 180 degrees of longitude; observer in degrees, elevation up to 59 degrees off; integrator state changed by 0.01, different answer; OMM epoch cut to seconds, 2.8 km; unsplit track, segments up to 359 degrees wide.

Traps, none of which throws or sets an error unless stated:
- `twoline2satrec` checks nothing. A bad checksum is accepted. One extra space before line 2 gives a position 7.4 km wrong; 15.6 typed for 15.5 revolutions a day, 721 km after four hours; line 2 of another satellite, a plausible position 29,209 km away. Both lines indented, swapped, empty, or a name line in place of line 1 give `NaN` with error 0. Only a line cut short gave `null` (error 2).
- An invalid `Date`, milliseconds instead of a `Date`, and an OMM epoch ending `+00:00` also give `NaN` with error 0.
- The number form takes months 1 to 12. `Date.UTC`'s 11 for December means November here: 1317 km off.
- `new Date('2019-12-09T12:00:00')` has no zone, so it means 8 hours later in Los Angeles than in UTC.
- Age is not reported. The ISS set still gives a position at 1, 10 and 20 years (197 km up at 20) and `null` with error 6 at 40. Measured against a real ISS set from 23.1 days later, the older one is 1822 km off, about 238 s of flight.
- An error is not final. Satellite 28872 returns `null` (error 6) at 60 minutes, then a position 80 km up at 600 minutes, and `communityDecayCheckEnabled` does not catch it. It does catch 29141 at 2000 minutes, where the plain call returns a position 49,038 km up.
- A plain esbuild browser bundle fails: the WASM loaders import `node:module` and `node:worker_threads`, even if only `propagate` is used. Marking `node:*` external with ESM output builds and runs in Chromium; IIFE output fails on top-level await.

Contact sheet (`output/contact.png`), opened: recognisable coastlines with four dots and trails. The ISS wave shifts west on each pass and stays between about 52 degrees north and south; GPS repeats two wide loops; the Molniya has its two narrow loops over northern Canada and Siberia; the Intelsat stays on the equator over the Indian Ocean. Tracks leave one edge and re-enter at the other at the same height. In the last panel, the wrong input, straight lines run across the whole map.

Licences: `satellite.js` ships an MIT file and has no dependencies. Its README credits Vallado's C++ code, which the WASM files compile; no separate notice for that code ships. `world-atlas` is ISC. Used only to check: `sgp4`, `skyfield` and `jplephem` MIT, `numpy` BSD-3-Clause with others, `certifi` MPL-2.0.

Not established: how close these positions are to the real satellites (only the one ISS comparison above), other platforms and bundlers, and everything under Exclusions. Revisit on a package upgrade; the integrator state kept on the record is new in 7.2.0.
