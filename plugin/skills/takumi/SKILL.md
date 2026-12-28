---
name: takumi
description: Render React elements or HTML with CSS to PNG in Node without a browser using Takumi. Load for text-heavy grid cards, Arabic or mixed-direction text, or single frames of a CSS animation by time; use playwright when the page needs scripts or full CSS.
---

# Takumi

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Stills, and one frame of a CSS `@keyframes` animation at a time, straight to PNG. `satori` gives SVG and needs `resvg`.
- No page scripts, `perspective` or `rotateY`: use `playwright`. For print PDF use `plutobook`.
- VCR evidence is partial: 2.24.2 against Chromium 159, Latin and Arabic, Linux x86_64. macOS is untested.

## Capability map
| Area | Reference | VCR |
| --- | --- | --- |
| `render` from React or HTML, PNG | [docs](https://takumi.kane.tw/docs/) | tested |
| `timeMs` single frames | [animation](https://takumi.kane.tw/docs/animation) | tested |
| `renderAnimation`, lossless WebP | same page | partial: frame times differ |
| APNG, GIF, JPEG, `renderSvg` | [formats](https://takumi.kane.tw/docs/formats) | untested |
| `measure` | [measure](https://takumi.kane.tw/docs/reference/measure) | untested |
| CJK, emoji, images, WebAssembly | [docs](https://takumi.kane.tw/docs/) | untested |

## Install and doctor
```sh
pnpm add takumi-js@2.24.2
```
Project-local, so `vcr doctor` does not probe it.

## Smoke test
```sh
cd examples/takumi-card-frames && ./run.sh
# expect: KNOWN FAIL: 20 of 30 renderAnimation pages equal the frame rendered alone at its exact time
# expect: takumi-card-frames: OK
```

## Recipe: a card
```js
const png = await render(element, { // React element or HTML string
  width: 1280, height: 720, css: [css], emoji: false,
  fonts: [{ name: 'Fixture Inter', weight: 400, style: 'normal', data: readFileSync(woff2Path) }],
});
```
- Import `render` from `takumi-js`. Supply every font and weight you name (`TYPO-FONT-SHIP`). System fonts are never used.
- Set `box-sizing` yourself. The default is `border-box`, not the browser's `content-box`.
- Style a wrapper element. `body` rules do not match an HTML fragment, and nothing warns.
- Pass `emoji: false` to stay offline; by default missing emoji are fetched as Twemoji images (from the source, untested).
- Treat any `console.warn` starting `takumi:` as a failed render. It names unsupported CSS, missing families and undrawn characters.

## Clock rules
```js
const png = await render(element, { width, height, css: [css], fonts, emoji: false, timeMs: Math.floor(i * 1000 / fps) });
```
- Each frame depends on its time alone: shuffled order and a second process gave the same bytes.
- `timeMs` is rounded to a whole millisecond, and `renderAnimation` truncates. Use `Math.floor` as above when stills must match the animated file. At 15 fps, 20 of 30 frames matched without it and 30 with it.
- For video, render PNG frames and encode them with `ffmpeg` (untested here).

## Troubleshooting
- Text looks like another font: the family was not supplied, so built-in Geist was drawn. Line breaks can still match, so read the warning.
- `No font draws "…"`: add a font covering that script, and list it after the Latin one in `font-family`.
- A box is smaller than in the browser: `box-sizing`, as above.
- `::first-line` or `::first-letter` has no effect, and nothing warns: put the letter or line in its own `span` (untested).

## Official docs
- [Documentation](https://takumi.kane.tw/docs/)
- [Satori comparison](https://takumi.kane.tw/docs/migration/satori)
- [Source](https://github.com/kane50613/takumi)
