---
name: satellite-js
description: Turn stored satellite element sets (TLE or OMM) and a time into positions, ground tracks and look angles with satellite.js, for seekable map and globe scenes. Load once it is chosen for satellite motion.
---

# satellite.js

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Position, ground track and look angles as a pure function of time (GEN-PURE-TIME). Any seek order gave identical results.
- Evidence: 7.2.0, Node 22 and Chromium, Linux x86_64. macOS is untested.
- It matches SGP4, not reality: one ISS set was 1822 km off a newer set after 23.1 days. Use a set dated near the scene, store its text, and never claim precision.
- Sun, Moon, planets: `skyfield`. Drawing the globe: `three-globe`, `d3`.

## Capability map
| Area ([docs](https://shashwatak.github.io/satellite-js/)) | VCR |
| --- | --- |
| `twoline2satrec`, `json2satrec`, `propagate`, `sgp4`, `gstime` | tested |
| `eciToGeodetic`, `eciToEcf`, `ecfToLookAngles` | tested |
| WASM bulk propagator, `dopplerFactor`, `sunPos`, shadow, ECF velocity | untested |

## Install and doctor
```sh
pnpm add satellite.js@7.2.0
```
Project-local, ESM only; `vcr doctor` does not probe it.

## Smoke test
```sh
cd examples/satellite-ground-track && ./run.sh
# expect: pass vectors
# expect: pass any-order
# expect: OK: satellite-ground-track
```
Needs Python 3 and network for the reference packages.

## Recipe: a point on the ground
Copy `track.ts` from the example: `loadTle` checks the text, `groundTrack` samples, `splitAtAntimeridian` breaks the line.
```js
import { propagate, gstime, eciToGeodetic } from 'satellite.js';
const satrec = loadTle(line1, line2);      // once, outside seek
function at(ms) {                          // UTC milliseconds
  const date = new Date(ms);
  const state = propagate(satrec, date);   // null on error
  if (!state || !Number.isFinite(state.position.x)) throw new Error(`error ${satrec.error}`);
  const g = eciToGeodetic(state.position, gstime(date)); // radians, km
  return { lon: g.longitude * 180 / Math.PI, lat: g.latitude * 180 / Math.PI, height: g.height };
}
```
- Map scene time to `startMs + t * speed`; never read the clock.
- Look angles take the observer in radians, height in km. Degrees are accepted and wrong.

## Browser bundle
```sh
esbuild scene.ts --bundle --format=esm '--external:node:*' --outfile=scene.js
```
Without `--external` it fails on `node:module`, even if only `propagate` is used. IIFE output fails on top-level await.

## Silent failures
None of these throws, and `satrec.error` stays 0:
- **Malformed TLE.** Checksums are ignored. One space before line 2 moved the ISS 7.4 km; indented, swapped or empty lines give `NaN`. Beware indented template literals.
- **Bad time.** An invalid `Date`, a number of milliseconds, or an OMM epoch ending `+00:00` gives `NaN`.
- **Zone and month.** Write `Z` on date strings. The number form takes months 1 to 12, unlike `Date.UTC`.
- **Old elements.** The ISS set still gave a position at 20 years.
- **Decay.** One satellite returned `null` (error 6) at 60 minutes and a position again at 600. `communityDecayCheckEnabled` missed it. Check every frame of the clip, starting from the epoch.

## Troubleshooting
- Lines straight across the map: the track crosses 180 degrees and was not split. The ISS does it 14 times a day.
- Longitude wrong, latitude fine: `gstime(date)` is missing or from another time.

## Official docs
- [Documentation](https://shashwatak.github.io/satellite-js/), [README](https://github.com/shashwatak/satellite-js), [npm](https://www.npmjs.com/package/satellite.js)
