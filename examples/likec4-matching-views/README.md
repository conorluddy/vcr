# LikeC4: matching architecture views from one text model

## Intent and scope

- Tool: `likec4` 1.62.0 from npm (publisher `davydkov`, 2026-12-16, MIT).
- Claim: from one text model, LikeC4 derives several matching architecture views, offline and repeatably, that a production can use as stills or states. Each view holds exactly the elements and links the model says, names and colours match between views, and nothing overlaps or is cut off.
- Exclusions: macOS, dynamic, deployment and sequence views, saved manual layouts, icons, `build`, React and web component output, LeanIX. `publish` (LikeC4 Cloud) is never run.
- Sources, checked 2026-12-28: `--help`, the DSL reference shipped in the package, the [repository](https://github.com/likec4/likec4).
- Input: authored here (`model/*.c4`). Output: ignored `output/`.

## Plan, before the first run

LikeC4's bundled Playwright wants a browser build of its own. `run.sh` links that build name, in ignored `output/browsers`, to the Chromium that VCR's Playwright already has. Nothing is downloaded.

`expected-views.ts` is written by hand from the model text, never from LikeC4's output: a link between two leaves appears between the nearest shown ancestors, unless one contains the other.

1. **Contents.** Each view's titles, containers and arrows (from, to, label) equal the hand-written list, in the exported JSON and separately in the page the PNG is taken from. There arrow ends are found by geometry: which box the drawn path starts and stops at.
2. **Matching.** An element has one title and one fill colour in every view, in the page and in the PNG's pixels.
3. **Layout.** No two boxes overlap except a container and its contents, no link label covers a box or another label, and no text is wider or taller than its box or outside the canvas.
4. **PNG against the page.** The PNG has ink inside every box and along every arrow, and no ink that a box, arrow or label does not explain.
5. **Repeat.** Two exports give the same JSON and the same PNG pixels, and so does a third with no network interface but loopback.
6. **Network.** `validate`, `export` and `gen` open no connection to another machine (`strace` where present).
7. **Vector.** `gen dot` drawn to SVG by Graphviz, and the `gen d2` source, keep every title, link and fill colour.

The judge must reject wrong input: a model with one link removed, one renamed element, and one recoloured element.

Recorded, not predicted: `include *` without the extra rule, merged links, how far boxes move when one element is added, themes and sizes, long and non-Latin titles, exit codes on broken models.

Stop if the picture disagrees with a passing check. A failed check stays as KNOWN FAIL.

## Observation, 2026-12-28

Partial. Linux x86_64, likec4 1.62.0, Chromium 159.0.8154.112, Graphviz 16.1.0 (the WebAssembly build LikeC4 ships). A run took 56 seconds on a busy four-core machine.

- **Contents: pass** for elements and links, in the JSON and on the page: 3 boxes and 3 arrows, 7 and 7, 6 and 5. **Labels: KNOWN FAIL.** Two links that merge into one lose both labels: `writes frames` and `reads frames` become `[...]`.
- **Matching: pass.** 11 elements, one title and one fill each. The teal boxes are exactly the model's `#0f766e` in the PNG.
- **Layout: pass. PNG against page: pass**, with no unexplained pixel. **Repeat: pass**, also in a namespace with loopback only and with one capture at a time in place of four.
- **Network: pass.** `validate`, `export json` and `gen` contact nothing; `export png` contacts 127.0.0.1 only.
- **DOT to SVG: pass** for titles, links, labels and leaf fills. Shapes and containers do not survive: queue and person become plain boxes, and the container is a solid dark blue slab from the dark theme.
- **D2: words and links pass, colours KNOWN FAIL.** The source has none. D2 0.7.1, built outside the example, compiled all three files, keeping person and queue shapes in a layout of its own.
- **The judge can fail.** The removed link, renamed element, recoloured element, a box moved over another, an arrow missing from the PNG and an arrow missing from the list were each reported.

Recorded (`expected/result.json`):

- `include *` in a scoped view leaves out a link between two outside elements it shows (`Mail Relay > Viewer`). The views file asks for it by name.
- A link written on a container (`studio -> mail`) disappears without a message from every view where a child has a link to the same element. Where both collapse into one arrow, only the container's label shows.
- `export` and `gen` print an error for a broken model and exit 0 with elements or links missing. `validate` exits 1, but passes an empty or misspelled folder.
- One added element moved all 7 boxes of its view, the furthest by 1110 units on a canvas 1893 wide, which grew to 2370. The other two views did not move. A view that only restyles another (`extends`) moved nothing.
- Titles stop after three lines with an ellipsis; one long word is cut without one. Box size does not grow.
- An `index` view nobody wrote is exported too.

Seen on the contact sheet: clean, evenly set diagrams with arrows meeting their boxes. Labels are small beside the boxes and see-through, so the line shows behind `sends shots`, whose arrow leaves its container and returns. In the DOT drawing, arrow labels sit at the left of patches wider than the text.

Changed after the first run:

- Container titles were reported as cut off because their line box is 19 units tall in a shorter element. Nothing is cut in the picture, so a fault now needs 10 units of vertical overflow. Truncated titles are still reported.
- 2,308 faint shadow pixels were unexplained in one view. They were rounding at the container's low opacity (38 of 255), so pixels are now compared with alpha multiplied in.
- Added: arrows must not cross a third box.

The hand-written lists were typed after a first look at the pictures, from the model text and the rule above.

Outside the fixture, one `likec4 start` without `CI=1` recorded a check for a newer version in `~/.config/likec4-nodejs`. The source makes that check from `start` and `build` only.

Licences: MIT, and the 78 packages installed with it are permissive except `lightningcss` (MPL-2.0, build only). The IBM Plex Sans font is embedded without a licence file of its own. `@likec4/icons` holds AWS, Azure, Google Cloud and other brand icons; none is used here.
