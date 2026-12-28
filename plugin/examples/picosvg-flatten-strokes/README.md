# Stroked SVG artwork flattened to filled paths with picosvg

## Intent and scope

- **Claim:** picosvg turns artwork made of strokes (joins, caps, dashes), transforms, `<use>`, clip paths and basic shapes into a file of plain, absolute, filled paths that looks the same, ready for path maths.
- **Not covered:** a real morph between two outputs, text outlines, nested `<svg>`, large files, visual quality in other renderers, macOS.
- **Sources and licences** (read from the installed wheels, 2026-12-28): [picosvg](https://github.com/googlefonts/picosvg) 0.23.0, Apache-2.0; skia-pathops 0.9.2, BSD-3-Clause; absl-py 2.5.1, Apache-2.0; lxml 6.2.1, BSD-3-Clause. Checkers only: resvg_py 0.6.0 (MIT wrapper around resvg 0.51.0), fontTools, NumPy, Pillow.
- **Environment:** Linux x86_64 cloud VM, Python 3.12 venv in `output/venv`.
- **Input:** `artwork.svg`, the trap snippets and two icons, all written for this fixture. No external assets.
- **Side effects:** writes only the ignored `output/` in this directory.

## Plan, before running

A short probe of the CLI came before this plan, to learn which inputs raise errors. The tolerances were fixed before any raster or area was measured.

`picosvg artwork.svg --output_file=output/flat.svg`, then:

1. **Structure**, read with Python's own XML parser and a regular expression, not picosvg: only `svg`, `defs`, gradients, stops, `g` and `path`; no `stroke*`, `clip-path`, `transform`, `href`, `style`, mask or filter attribute; only absolute commands. The same function must report problems in the source.
2. **Looks the same:** source and result drawn by resvg at 2x. A pixel is an edge pixel if the source varies by more than 8 levels in its 3x3 neighbourhood. Off-edge pixels may differ by at most 2 levels of 255, edge pixels by at most 64 (a quarter of a pixel of coverage). Control: the same artwork with one 20-unit stroke drawn at 18 must fail.
3. **Areas** from fontTools' `AreaPen` within 0.5% of closed formulas: butt, square and round caps, mitre, bevel and round joins, ring, dashes, ring under a non-uniform scale, half disc from a clip. Control: a butt-capped line must fail the round-cap formula.
4. **Repeat** run gives the same bytes, and flattening the result again keeps the picture within tolerance 2.
5. **Traps**, each drawn before and after: even-odd fill, group opacity over overlapping children, and gradients on fills and strokes must stay within the tolerances of check 2; so must a shape with its own opacity, fill and stroke. Anything picosvg cannot carry (mask, filter, text, image, marker, blend mode, pattern, stylesheet, `vector-effect`, `paint-order`) must raise an error, not disappear.
6. **Rounding:** a 1-unit and a 24-unit version of one icon at 1000 px, at the CLI's three decimals and at six through the library. Six decimals must be within tolerance 2; three is recorded.
7. **Path strings:** two icons, each a list of `d` strings with their command types. No morph is claimed.

Run `./run.sh --record`, open `output/contact.png`, then `./run.sh`, which must print OK. Stop if the versions differ from `requirements.txt`.

## Observation, after running

**Partial**, 2026-12-28, on `vm`: picosvg 0.23.0 with skia-pathops 0.9.2, Python 3.12, Linux x86_64. Measurements are in `output/measured.json`.

What held:

- Structure: 22 drawing elements became 23 filled paths with no problems found; the same function lists 39 problems in the source. The commands are absolute `A C L M Q Z`: untouched circles keep their arcs and strokes become quadratics.
- Areas: straight caps, mitre, bevel, dashes exact; round line +0.003%, round corner +0.007%, half disc +0.03%, ring +0.33%. The butt line failed the round-cap formula, as it should.
- Repeat run identical; a second pass keeps the picture. Even-odd, group opacity and a gradient fill under a transform were pixel-identical.

What failed (`KNOWN FAIL`; the run exits 0 only while exactly these fail):

- **Artwork at the edge tolerance.** Off-edge pixels differ by 0, but edge pixels by up to 201 levels, with 0.04% of pixels past 64. The thinner-stroke control moved off-edge pixels by 213, so it is caught clearly.
- **Small artwork.** Decimals are not the cause: six decimals fail like three. The stroker's curve accuracy depends on the size of the numbers. A ring in a 24-unit icon becomes 8 quadratics per circle, which bulge by up to 0.31% between their ends (geometry, not measured here), about a pixel at 1000 px. In a 1-unit file it is visibly lumpy. The same icon in 1000 units passes.
- **Gradient on a stroke** in bounding-box units is stretched, since the outline has a larger box.
- **One shape with opacity, fill and stroke** becomes two translucent paths, so the inner half of the stroke darkens.
- **Nine unsupported features vanish without an error:** mask, filter and stylesheet inside `<defs>`, marker, blend mode, pattern, `vector-effect`, `paint-order`, and a clip in bounding-box units. Mask, filter and stylesheet raise an error only outside `<defs>`; text and images always did.

Changed after the first run, with reasons:

- `artwork.svg` first used plain `href` on one `<use>`. picosvg stopped with `Only use #fragment supported, reject`, so the artwork now uses `xlink:href` and plain `href` is a trap.
- The first small icons used a `scale()` wrapper, which hid the effect, because strokes are outlined before transforms. They now carry real coordinates, and the 1000-unit case was added.
- `vector-effect` is judged by whether picosvg's output depends on it, because resvg ignores it too.
- The same shape with its opacity moved to a `<g>` was added as the workaround for the darker band; it is pixel-identical.
- The round-dot check was added to explain the dotted arc: at the default tolerance (0.1% of the shorter viewBox side) a 12-unit dot has area 132 instead of 125.1; with tolerance 0.005 it is 125.1. The finer tolerance improves the artwork (edge maximum 173, 0.01% of pixels) but does not pass it.

Inspected `output/contact.png`: the two artworks look alike at normal size, except that the dots are slightly squared off. The difference panel shows thin outlines only. The trap rows show the darker stroke band, the stretched gradient, the lost arrowhead and the unblurred square.

This does not show that two outputs morph well: the two icons in `output/icon-paths.json` have different path and command counts and would need resampling. It says nothing about macOS.
