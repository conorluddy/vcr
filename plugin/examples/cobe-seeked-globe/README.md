# cobe globe driven by the requested time

## Intent and scope

- **Claim:** a cobe globe can be drawn for a requested time (view angle, arc progress, globe-to-map flatten) inside a scene captured with `@vcr/capture`: frames are the same in any order, and markers and arc ends land where their latitude and longitude belong.
- **Not covered:** hardware GPUs, other browsers, macOS, frame rate, cartographic accuracy of the land beyond the named points, partly flattened positions (seen, not measured), interaction, dark lit styles in detail, long productions.
- **Sources and licences:** [cobe](https://github.com/shuding/cobe) 2.2.1, MIT (`LICENSE` in the package; no runtime dependencies). Its README credits the embedded map image to Wikimedia Commons `World_map_blank_without_borders.svg`. d3-geo 3.1.2 (ISC) is only the reference. Inter from `@fontsource/inter` 6.0.0, OFL-1.1. Checked 2026-12-28.
- **Environment:** Linux x86_64 cloud VM, software WebGL.
- **Input:** city coordinates typed into the fixture. No media.
- **Side effects:** writes only `node_modules/` and the ignored `output/` here.

## Plan, before running

960x540. Expected positions come from d3-geo, not from cobe: `geoOrthographic` for the globe, `geoEquirectangular` for the flat map. The globe's radius and the map's width are measured from pixels first. The only number taken from cobe's source is the base radius 0.8, needed to turn `markerElevation` into a ratio. Positions are read from browser screenshots, by marker colour.

1. **Any order.** 30 frames of `scene.html` (turning, arc drawing on, flattening) are byte-identical in shuffled and sequential order, and all 30 differ from each other.
   Control: the same scene stepping `phi += 0.01` per call, as the README does, must fail.
2. **Marker positions.** Eight cities in six views: every city on the near side has its centroid within 1 px of d3-geo's position.
   Control: `[longitude, latitude]` given to cobe in the wrong order must fail.
3. **Hidden markers.** Every city on the far side, and not raised past the edge by its elevation, shows 0 pixels. Cities in the band where elevation lets them peek over the edge are counted but not judged.
4. **Flat map.** At `flatten: 1` all eight cities are within 1.5 px of the equirectangular position.
5. **Arcs.** At progress 1 both ends are within 3 px of their cities' positions, for three city pairs. At 0 nothing is drawn. At 0.5 a symmetrical arc stops within 2 px of the middle; `[0.25, 0.75]` touches neither end.
6. **Land.** `createGlobe` returns before land is drawn (0 land pixels); after the wait there is land, and frame 0 of the capture has it. Eight inland points have land under them and six mid-ocean points have none, each viewed head-on.
7. **What drives it.** `onRender` from the README: is it called? Does cobe ask for animation frames? Is `update()` drawn before it returns? Does the picture stay still by itself?
8. **Readback.** Canvas pixels read in the same task as `update()`, and after two animation frames, with and without `context: { preserveDrawingBuffer: true }`.
9. **DOM labels.** A label anchored to a marker sits at d3-geo's position, is in the screenshot and not in the canvas, and is hidden with its marker.
10. **Pixel ratio.** `devicePixelRatio: 2` doubles the canvas and leaves positions unchanged; what `update({ devicePixelRatio })` does.
11. **Accepted but wrong** (recorded, whichever way it goes): progress over 1; `arcHeight` changed by `update()`; arcs over 108 degrees, which by the source's curve should dip under the surface; exactly opposite ends with an `id`; `offset` units.

Stop if WebGL is unavailable.

Run `./run.sh --record`, inspect `output/sheet.png`, then `./run.sh`, which must print `cobe-seeked-globe: OK`.

## Observation, after running

Pass, 2026-12-28, on `vm`: cobe 2.2.1, Playwright 1.64.1 driving Chromium 159.0.8154.112 (the container's build, not the pinned one), software WebGL. Exact measurements are in the ignored `output/measured.json`.

1. **Order.** 30 frames, 30 different, shuffled equal to sequential. The `phi += 0.01` control did not match. Plain `vcr capture --verify` also passes on this scene.
2. **Markers.** 25 of 25 near-side positions within 1 px of d3-geo; the largest error was 0.27 px. With swapped coordinates, cobe raised no error and 0 of 25 were right, so the check can fail.
3. **Hidden.** 17 of 17 far-side cities showed no pixels. Of 6 cities in the edge band, 4 still showed whole or in part, past the horizon, because elevation lifts them over the edge.
4. **Flat map.** 8 of 8 within 1.5 px, largest error 0.68 px. The map filled 768 of 960 px across. A `size: 0.1` marker is 26 px wide on the globe and 14 px on the map.
5. **Arcs.** All 6 ends within 3 px (largest gap 0.9 px). Nothing at 0, the middle at 0.5, and the `[0.25, 0.75]` segment is clear of both ends.
6. **Land.** No land when `createGlobe` returns; land after the wait and in frame 0. 8 of 8 inland points, 0 of 6 ocean points. Small places were looked at but not judged: Hawaii, Iceland, England, Japan, New Zealand, Singapore and Sri Lanka have dots. The Caspian Sea and Lake Superior also have dots, so inland water is missing.
7. **Clock.** `onRender` was called 0 times in 500 ms and cobe asked for 0 animation frames. The README quick start, whose motion is all in `onRender`, therefore shows a still globe in this version. The type definitions do not list `onRender`. `update()` draws before it returns.
8. **Readback.** The picture is there in the same task as `update()`. Two animation frames later it is gone, unless `preserveDrawingBuffer: true` is passed in `context`.
9. **Labels.** The anchored label was within 2 px, in the screenshot, absent from the canvas pixels, and hidden with its marker. The visibility variable holds the letter `N`, not the README's 1; `opacity: var(...)` still works, because an invalid opacity falls back to fully opaque. A label with the README's CSS transition was still fading after the seek had settled.
10. **Pixel ratio.** At 2 the 960x540 canvas became 1920x1080 and the marker moved by less than 1 px. `width` and `height` are multiplied by the ratio, so the README's `width: 1000` with ratio 2 makes a 2000 px canvas. `update({ devicePixelRatio })` is ignored.
11. **Accepted but wrong.** All silent except the last:
    - `progress: 1.2` runs past the destination.
    - `update({ arcHeight })` changes nothing until `arcs` is sent again, and `update({ arcs, arcHeight })` draws with the previous height: one update late, so the picture depends on frame order.
    - An arc of 144 degrees has its middle at 0.87 of the globe's radius, so it cuts through the globe; one of 80 degrees reaches 1.10.
    - `offset: [100, 0]` moves the globe 50 px.
    - An arc between exactly opposite points throws a `TypeError` if it has an `id`, and does not if it has none.

`output/sheet.png` was opened: six views with every ringed marker inside its ring, the unrolling globe, an arc at 0, 0.5 and 1, a dark lit globe, and six scene frames. On the flat map the land dots get fainter toward the left and right edges.

**Checks changed after the first run:**

- The globe's radius was first measured at half alpha, giving 215 px, and 8 of 25 markers missed by up to 1.27 px. cobe fades its unlit edge inwards over the outermost pixel, so the radius is now taken to the last pixel with any alpha: 216 px. The 1 px tolerance did not change.
- "Land after the wait" first read an already cleared canvas (finding 8) and saw nothing. It now asks for a preserved buffer.
- The inland threshold was 15% land pixels, a guess; solid land measured 13 to 17%, since most of the area is gap between dots. It is now 8%, about half. Ocean must still be exactly 0.
- The first-frame threshold went from 5000 to 1000 land pixels; the frame has about 5800, and none without land.
