---
name: cesiumjs
description: Render a geodesically correct 3D globe fly-through (camera, routes, places, moving aircraft) offline from seek time with CesiumJS. Load when a scene flies over the earth or needs WGS84 positions.
---

# CesiumJS

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Fly-throughs on a true WGS84 globe, with your own surface.
- Partial evidence: 1.148.1, Chromium 159, software WebGL, Linux x86_64, 960x540. macOS and GPUs untested.
- Stylised globes: `cobe` or `three-globe`. Flat maps: `maplibre-native`.
- Rules: `DATA-MAP-CAMERA`, `DATA-DIRECT-LABEL`, `DATA-SOURCE-LINE`.

## Capability map
- **Tested**: `CesiumWidget`, clock, camera, points, labels, polylines, `SampledPositionProperty`, custom imagery, credits.
- **Documented, untested**: terrain, 3D Tiles, glTF, CZML, sun lighting, 2D views, ion.

## Install and doctor
```text
pnpm add cesium@1.148.1
node -e "console.log(require('cesium/package.json').version)"
```
`vcr doctor` reports capture readiness.

## Smoke test
```text
examples/cesium-globe-flythrough/run.sh
# expect: KNOWN FAIL: places_with_plain_setView_within_1px
# expect: cesium-globe-flythrough: OK
```
Takes about 70 s.

## Silent failures
- **Default imagery is Cesium ion**: remote, on a bundled token marked "Delete on February 1, 2027". Pass `baseLayer: false`.
- **One render is not a frame**: land and static lines were missing. `globe.tilesLoaded` stays `true` after a camera move until you render.
- **High cameras tilt**: `setView` with heading, pitch and roll was 0.06 degrees off at 6,000 km, up to 1.57 px. Use `placeCamera` from the example.
- **`flyTo` runs on the wall clock.** Compute the camera from `t`.
- **Samples are joined by straight lines**: two samples put an aircraft 1,724 km underground. The example uses 257.
- Longitude comes first; latitude 139 is accepted. Orientation is in radians.
- `Build/Cesium` drops argument checks: a missing latitude gives NaN. Develop with `Build/CesiumUnminified`.

## Scene contract
Copy `globe.js` from the example.
```js
const widget = createOfflineWidget("globe"); // no ion, sky or render loop
let pending = Promise.resolve();
window.__scene = {
  duration: 2,
  seek(t) {
    widget.clock.currentTime = timeAt(t);
    placeCamera(widget, cameraAt(t)); // degrees and metres
    pending = settle(widget);         // renders until tiles and entities are ready
  },
  settled: () => pending,
};
```
Plain `vcr capture` does not wait for `settled()`, and its frames were wrong. Await it after each seek, as `check.ts` does.

## Surface, lines and heights
- `landImagery` draws tiles from `world-atlas`. Tile rows count from the north. Its rings cross the 180th meridian uncut; unwrap them or the far north inverts.
- `ArcType.GEODESIC` is the great-circle route, `RHUMB` constant bearing. `NONE` cuts through the earth but still shows.
- Underground places show unless `globe.depthTestAgainstTerrain = true`. `CLAMP_TO_GROUND` ignores height.
- `frustum.fov` spans the longer side.
- `requestRenderMode` misses style changes; leave it off.

## Files and credits
- Serve `node_modules/cesium/Build/Cesium`, load `Cesium.js`, set `CESIUM_BASE_URL`. A scene fetched 6.5 MB. Workers start from `blob:` URLs.
- The ion logo shows even without ion. Logo and data credits are page markup: in screenshots, not in canvas pixels. Check terms before removing them.

## Troubleshooting
- Blank globe, `tilesLoaded` never true: default imagery offline.
- Label in the wrong font: load the font first (untested).

## Official docs
https://cesium.com/learn/cesiumjs/ref-doc/ · https://github.com/CesiumGS/cesium
