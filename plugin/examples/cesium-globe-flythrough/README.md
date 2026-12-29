# Clock-driven globe fly-through with CesiumJS

## Intent and scope

- **Claim:** a CesiumJS fly-through (camera, aircraft, growing route, labels) can be drawn offline for a requested time: no ion token, no remote imagery or terrain, the same picture for a time in any order, and places, route, land and camera where WGS84 geodesy puts them.
- **Not covered:** terrain, 3D Tiles, glTF models, CZML, lighting by the clock, 2D and Columbus views, web Mercator imagery, hardware GPUs, other browsers, macOS, delivery at 24 fps or more, an encoded movie, Cesium ion itself.
- **Input:** Natural Earth 1:50m land from the npm package `world-atlas` 2.0.2, drawn into tiles in the page. City coordinates are typed in. Nothing is downloaded and no media is committed.
- **Environment:** Linux x86_64 cloud VM, software WebGL.
- **Side effects:** writes only `node_modules/` and the ignored `output/` here.

## Plan, before running

960x540, London to Tokyo, 36 frames at 12 fps. The library source was read before this plan, so some traps were expected; nothing had been run.

The judge (`geodesy.ts`) never calls Cesium. It has its own geodetic to earth-centred conversion, heading/pitch/roll camera, perspective division, horizon test, Vincenty direct and inverse, rhumb line, and point-in-polygon test. It is given the same plan numbers as the scene (degrees, metres, field of view) and is compared with colours in browser screenshots. The Vincenty code is first held to the published Flinders Peak to Buninyong line (54972.271 m).

1. **Any order.** 36 frames byte-identical in order, shuffled, and in a second browser; all 36 differ. Control: plain `seek` without waiting for tiles must fail.
2. **Places.** In every frame, and in six more views (tilted, rolled, near, far) of 12 places, each visible marker's centroid is within 1 px of the judge. Control: latitude and longitude swapped must fail.
3. **Aircraft.** Its centroid is within 1 px of the judge's Vincenty position for that time in every frame.
4. **Occlusion.** A place beyond the horizon shows no pixels. Places within 1.5 degrees of the horizon are counted, not judged.
5. **Route.** Drawn pixels are within 1.5 px of the geodesic and the geodesic within 1.5 px of drawn pixels. Controls: `ArcType.RHUMB` and `ArcType.NONE` must fail.
6. **Land.** Pixels on a grid, cast onto the ellipsoid by the judge and more than 3 px from a coast, have the colour the polygon test gives. Control: tile rows counted from the south must fail.
7. **Offline.** Chromium's own network log and Playwright's request events name only the loopback host. Control: a default `CesiumWidget` must show requests for other hosts. Name resolution is blocked for everything but loopback, so nothing leaves even then.
8. **What a scene serves.** Files and bytes requested by the scene.

Recorded whichever way they go: first frame before settling; `tilesLoaded` straight after a camera move; static route entities; `requestRenderMode`; `flyTo` with the clock stopped; a sampled position with two samples; clamping to ground; places below the surface; field of view axis; degrees given as radians; missing input checks in the minified build; the default token; credits.

Stop if WebGL is unavailable. Run `./run.sh --record`, open `output/sheet.png`, then `./run.sh`, which must print `cesium-globe-flythrough: OK`.

## Changes after the first run

- **`setView` failed check 2**, so the scene no longer uses it alone (finding 1). Checks 2 to 6 now use the corrected camera; plain `setView` stays as the `KNOWN FAIL`. No tolerance changed.
- 36 frames at 12 fps became 16 at 8 fps, the second browser checks 4 of them, and the swapped control uses one view, to shorten the run. Four of the six views moved further out, so more places are in sight.
- "Hidden" is judged once the whole 12 px dot lies on the globe's disc, not 1.5 degrees past the horizon: dots face the camera, so one just past the horizon still sticks out.
- Dots within 16 px of another dot are not judged, nor route points under a dot.
- A mismatched land pixel is checked again for a coast within 3 px on a 0.25 px grid. The first search missed small islands and gave 14 false alarms.
- The first land tiles were wrong in the far north, seen by eye before `check.ts` existed: `world-atlas` rings run across the 180th meridian uncut. `globe.js` now unwraps them.
- Offline is judged from Chromium's network log alone; Playwright's events were dropped. The first control run showed that Chromium uses proxy variables even with `--no-proxy-server`: one request for `api.cesium.com` went to this machine's proxy, which refused it. `run.sh` now points those variables at a dead port.

## Observation, after running

**Partial**, 2026-12-28, on `vm`: cesium 1.148.1, Playwright 1.64.1 driving Chromium 159.0.8154.112 (the container's build, not the pinned one), software WebGL, Linux x86_64. Measurements are in `output/measured.json`.

| Check | Observed |
| --- | --- |
| Judge | published line 54972.271 m, as published |
| Any order | 16 different frames; shuffled and second browser identical. Plain capture, which does not wait, is wrong |
| Places | 19 of 19 within 1 px, worst 0.15; in the scene 9 of 9, worst 0.83. Swapped: 0 right |
| Places with plain `setView` | **KNOWN FAIL**: up to 1.57 px off |
| Aircraft | 13 of 13 within 1 px, worst 0.64; 3 frames not judged |
| Occlusion | no hidden place shows, 0 of 41 and 0 of 14 |
| Route | geodesic within 1.25 px, rhumb line within 1.25 px of its own formula; in the scene 0.69 px. `RHUMB` is 251 px and `NONE` 90 px from the geodesic |
| Land | 0 wrong of 10,234 pixels in the scene and 7,041 over Europe; 4,108 wrong with rows from the south |
| Offline | only 127.0.0.1; the default widget asks for `api.cesium.com` |

Findings:

1. **High cameras are tilted.** `setView` with heading, pitch and roll takes "up" at the camera from `geodeticSurfaceNormal`, a formula exact only on the ellipsoid. At 6,000 km over 20 N the view was 0.06 degrees off, though `camera.pitch` still reports the value asked for. By the formula, the error grows with height and is largest near 45 degrees of latitude. Setting the orientation at height 0 and then raising `camera.position` fixes it.
2. **One render is not a frame.** After one, no land and no static route are drawn. `globe.tilesLoaded` is still `true` after the camera moves, until a render has run. The scene took 3 to about 25 renders a frame.
3. **Defaults.** The widget's default base layer is Cesium ion imagery. The token in the package says `1.148 Release - Delete on February 1, 2027`; the source says it is for evaluation only. Offline, the globe stays blank and `tilesLoaded` stays `false`.
4. **Clocks.** `flyTo` moves with the wall clock while the scene clock stands still.
5. **Positions between samples** are straight lines: with one sample at each end, the aircraft is 1,724 km underground half way.
6. **`requestRenderMode`** draws when the clock moves, but not after a colour change, and with `maximumRenderTimeChange: Infinity` not for the clock either.
7. **Accepted without complaint:** latitude 139; a pitch of -45 where radians are expected. With latitude missing, the unminified build throws and the minified one gives NaN.
8. **Heights.** A place 100 km underground shows unless `globe.depthTestAgainstTerrain` is on. `CLAMP_TO_GROUND` ignores height. An `ArcType.NONE` line runs through the earth and is still drawn on its face.
9. **Field of view** spans the longer side of the frame.
10. **Credits.** The Cesium ion logo shows even when ion is not used. It is page markup over the canvas, as is a layer's own credit. `CreditDisplay.cesiumCredit = undefined` removes the logo. Whether a production may do that was not established.

**What a scene serves:** five files of the package, 6.5 MB of about 80: `Cesium.js` (6.1 MB), `CesiumWidget.css`, the ion logo, `approximateTerrainHeights.json` and one `IAU2006_XYS` file. `Build/Cesium/Cesium.js` carries its workers inside and starts them from `blob:` URLs, so the `Workers` folder was never requested.

Contact sheet (`output/sheet.png`), opened: the globe turns from Europe over the Arctic coast to Japan, coasts intact in the far north, with the white route ending in the red aircraft inside its ring; it sinks behind the horizon, and "London" is cut there. Six plain globes have every ringed dot centred, and slivers of dots past the edge. Three lines: an arc to the north, one sagging to the south, and a straight one.

Timing: about 0.75 to 0.85 s a frame at 960x540; the whole fixture takes about 70 s, over the one minute aimed for, almost all of it software rendering.

Licences, read from the installed packages: cesium and its `@cesium/*` parts, `lerc`, `@spz-loader/core` and Draco Apache-2.0; `dompurify` MPL-2.0 or Apache-2.0; `protobufjs` and `@zip.js/zip.js` BSD-3-Clause; the rest MIT, ISC or Zlib. No GPL or LGPL. `lerc`, `bitmap-sdf`, `mersenne-twister`, `draco3d` and `@cesium/wasm-splats` ship no licence file and only name one in `package.json`. `world-atlas` is ISC and describes its data as Natural Earth. Cesium ion's terms could not be read: this machine may not reach cesium.com.
