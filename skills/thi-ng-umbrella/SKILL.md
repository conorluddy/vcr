---
name: thi-ng-umbrella
description: Write SVG frames in Node as a pure function of time with @thi.ng/geom, hiccup-svg and color - shapes, even dots, convex clips, OKLCH colours. Load once thi.ng has been chosen; not for polygon offsets or booleans.
---

# thi.ng geom, hiccup-svg, color

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
Frames as SVG text, no DOM. Evidence is partial, on Linux x86_64. These go wrong without an error:
- **`offset(polygon, d)` overwrites its input** and gives the wrong size (13027.6 for 14400). Use `clipper2`. Circle and rect offsets are exact; a circle loses its attributes, so add `.withAttribs()`.
- **`resample(shape, { num: n })` returned one extra point for 97 of 198 counts**, first at 10. On closed shapes use `.points.slice(0, n)`.
- **`clipConvex` needs a convex clip.** An L-shaped one gave 2500 for 3900. A subject cut in two stays one ring with a joining edge.
- **Hue is in turns, angles in radians.** `oklch(0.7, 0.15, 250)` is pink; write `250 / 360`. A group's `rotate: 90` writes 5156.620 degrees.
- **`mix` on OKLCH takes the long way**: 350 to 20 degrees passes 185. Interpolate the hue yourself.
- **Text is not escaped.** Put `__escape: true` on `svgDoc`.

## Capability map
[Package list](https://github.com/thi-ng/umbrella)

| Area | VCR |
| --- | --- |
| geom: area, length, resample, clip, transforms, arc | tested |
| geom: tessellate, simplify, smooth, 3D | untested |
| hiccup-svg: shapes, groups, text | tested; gradients, images untested |
| color: `oklch`, `srgb`, `css`, CSS parsing | tested; themes, ranges untested |

## Install and doctor
```sh
pnpm add @thi.ng/geom@8.3.41 @thi.ng/hiccup-svg@5.6.26 @thi.ng/color@5.8.36
```
Installs 45 packages, Apache-2.0. Caret ranges float, so commit the lockfile. `vcr doctor` does not probe it.

## Smoke test
```sh
cd examples/thing-geom-svg-frames && ./run.sh
# expect: thing-geom-svg-frames: OK
```
It also prints three `KNOWN FAIL` lines.

## Recipe
```js
import { css, oklch } from "@thi.ng/color";
import { asSvg, circle, resample, rotate, starWithCentroid, svgDoc } from "@thi.ng/geom";

export const frame = (t) => {
  const star = rotate(starWithCentroid([0, 0], 90, 5, [1, 0.47]), t);
  const dots = resample(star, { num: 48 }).points.slice(0, 48).map((p, i) =>
    circle([...p], 4.5, { fill: css(oklch(0.75, 0.1, i / 48)), stroke: "none" }));
  return asSvg(svgDoc({ width: 640, height: 360, viewBox: "-320 -180 640 360", __escape: true }, ...dots));
};
```
- Build every shape inside `frame`. Shapes keep the arrays you pass, and `null` as output in a colour conversion overwrites the source.
- `rotate()` turns about the origin: build there, then move with a group's `translate`.
- `rgb` is linear light; use `srgb` for CSS numbers.
- Keep tokens in gamut first (`ART-COL-01`): `css()` clips each channel, which shifts lightness and hue.

## Troubleshooting
- `NaN` in `points`: written as is; check your numbers.
- A full-circle `arc` starts and ends on one point; use `circle`.
- Jitter under a `transform` matrix: three decimals cost 0.469 px at 1920x1080; `__prec: 6` on the group cut it to 0.001.
- Clipped circles look faceted: set `__samples: 180`.
- A rounded rect loses its corners when rotated; rotate a group.
- Type errors under `exactOptionalPropertyTypes`: re-type as in the example's `geom.ts`.

## Official docs
- [umbrella](https://github.com/thi-ng/umbrella), a read-only mirror; now at [Codeberg](https://codeberg.org/thi.ng/umbrella)
- [API docs](https://docs.thi.ng/)
