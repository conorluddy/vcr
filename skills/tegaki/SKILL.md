---
name: tegaki
description: Write a title or signature on stroke by stroke from a font with Tegaki, in a seeked browser scene. Load when text should look handwritten as it appears; use rough-js or p5-brush for sketched shapes, opentype-js for plain glyph outlines.
---

# Tegaki

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Draws text to a canvas along pen strokes, at any time you ask for.
- Works only with fonts that have a Tegaki bundle: 13 ship with it; others are made in its web studio (untested).
- VCR evidence is partial: one line in Caveat, 1.1.0, Chromium 159, Linux x86_64. The dot of "i" is written before its stem.

## Capability map
| Area | Official reference | VCR |
| --- | --- | --- |
| `TegakiEngine`, controlled time, `clipText` | [API](https://tegaki.ink/api/renderer/) | tested |
| HarfBuzz shaper (`tegaki/shaper-harfbuzz`) | [source](https://github.com/gkurt/tegaki/tree/main/packages/renderer/src/shaper-harfbuzz) | tested, Latin |
| CLI, `once` and `loop` SVG | [README](https://github.com/gkurt/tegaki#command-line) | tested inline |
| Plugins (glow, taper, boil, variation) | API page | seed of `variation` only |
| React, Vue, Svelte, Solid, Astro | [Frameworks](https://tegaki.ink/frameworks/react/) | untested |

## Install and doctor
```sh
pnpm add tegaki@1.1.0 harfbuzzjs@1.6.4
```
Project-local, so `vcr doctor` does not probe it. Code is MIT. Fonts are OFL-1.1 except Hershey Script, which has its own terms; keep `FONTS-LICENSE.md` with the project (`TYPO-FONT-SHIP`).

## Smoke test
```sh
cd examples/tegaki-write-on && ./run.sh
# expect: KNOWN FAIL: Caveat writes the dot of i before its stem, not after the word
# expect: tegaki-write-on: OK
```

## Scene contract
Expose `window.__scene = { duration, seek(t) }` after `preload` resolves (`TYPO-FONT-READY`). `update()` draws before it returns.

```js
// <div class="box"><div id="title"></div></div>; .box sets position, width, font-size, line-height, color
TegakiEngine.registerShaper(harfbuzzShaper); // default export of tegaki/shaper-harfbuzz
await TegakiEngine.preload(caveat);          // default export of tegaki/fonts/caveat
const at = (p) => ({ mode: "controlled", unit: "progress", value: Math.min(1, Math.max(0, p)) });
const engine = new TegakiEngine(title, { text, font: caveat, time: at(0), quality: { clipText: 2 } });
window.__scene = { duration: 4, seek: (t) => engine.update({ time: at((t - 0.2) / 3.2) }) };
```
- Without a bundler, map `tegaki/*` and `harfbuzzjs` in an import map; see the example's `scene.html`.
- Always pass `time`. The default plays on the page clock.
- Always register the shaper for Caveat. Without it the finished title did not match the font.
- Keep `seed` a number; `"random"` picks a new one per engine (from its source; not run).
- Hold the finished title (`TYPO-HOLD`).

## Recipe: dots after the word
Only strokes tagged with a negative `r` wait for the end of the word, and Caveat has none. Tag them in a copy:
```js
const font = structuredClone(caveat);
for (const e of engine.timeline.entries) if (e.char === "i") font.glyphDataById[e.glyphId].s[0].r = -1;
engine.update({ font });
```
EMS Allure, Italianno and Tillana already write the stem first.

## Recipe: seek a CLI SVG
Place the file inline, then for `once` (SMIL) call `svg.pauseAnimations(); svg.setCurrentTime(t)`. For `loop` (CSS) pause each of `svg.getAnimations({ subtree: true })` and set `currentTime = t * 1000`.

## Troubleshooting
- Blank frame: the engine sets `position: relative; width: auto` on its container. Put it inside your own positioned box.
- `no bundle registered for "Inter"`: a font name alone is not enough.
- A character pops in whole: the bundle has no strokes for it.

## Official docs
- [tegaki.ink](https://tegaki.ink), [repository](https://github.com/gkurt/tegaki)
