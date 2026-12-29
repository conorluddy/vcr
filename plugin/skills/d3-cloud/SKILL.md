---
name: d3-cloud
description: Compute word-cloud positions with d3-cloud 2.x, seeded and without overlaps, for a scene to draw as SVG or canvas. Load once it is chosen for a word cloud that forms, grows or re-sorts.
---

# d3-cloud

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Returns `text, size, x, y, rotate`; your scene draws. For a static chart from a spec use `vl-convert`.
- Tested: 2.0.1, 65 words, Inter Bold, in Chromium and Node 22 on Linux x86_64. macOS is untested.
- 1.x code (`cloud().start()`, `timeInterval`) does not work in 2.x.

## Capability map
| Area ([README](https://github.com/jasondavies/d3-cloud#api-reference)) | VCR |
| --- | --- |
| `getSprite`, `place`, `erase`, `random`, `overflow`, padding, rotation | tested |
| `archimedean`, `rectangular` strategies | tested |
| Image sprites, custom strategies, `bounds`, Web Workers | untested |

## Install and doctor
```sh
pnpm add d3-cloud@2.0.1
pnpm add skia-canvas@4.0.1   # only to lay out in Node
```
Project-local; `vcr doctor` does not probe it. ESM only. `@napi-rs/canvas` 1.2.1 also works. `canvas` is untested: pnpm skips its build script, so it does not load.

## Smoke test
```sh
cd examples/word-cloud-layout && ./run.sh
# expect: OK: word-cloud-layout
```

## Silent failures
- **Font.** Load it before `getSprite()` (TYPO-FONT-READY). A late or misspelt font is measured in a fallback: 35 pairs of words overlapped. Characters the font lacks also fall back.
- **Dropped words.** `getSprite()` and `place()` return `null`. Stop on it, or shrink all sizes and lay out again.
- **Order.** 2.x does not sort. Smallest first dropped the two biggest words.
- **Overflow** is on by default, so words leave the box. Set `overflow(false)`.
- **Sizes** are cut to whole pixels; draw `word.size`, not your own. A missing size becomes 1.
- **Padding 0** lets faint edges touch. 1 or more kept words apart.

## Recipe
```js
import CloudLayout from 'd3-cloud';
const layout = new CloudLayout().size([1280, 720]).overflow(false)
  .random(seeded(1));               // a new seeded function per layout
// in Node, also: .canvas(() => new Canvas(1, 1))
const placed = [...words].sort((a, b) => b.size - a.size).map((w) => {
  const sprite = layout.getSprite(w.text, { font: '"My Font"', weight: 700, size: w.size, padding: 2, rotate: 0 });
  const word = sprite && layout.place(sprite);
  if (!word) throw new Error(`no room for ${w.text}`);
  return word;
});
```
Draw with `text-anchor="middle"`, the alphabetic baseline and `translate(x,y) rotate(deg)`; 0, 0 is the middle of the box. The example's `layout.js` has `seeded` (GEN-SEEDED-PRNG) and a shrinking loop, `fitCloud`.

## Scene contract
- Lay out before exposing `window.__scene = { duration, seek }`; `seek(t)` only interpolates (GEN-PURE-TIME). The example's `scene.html` does this.
- Growing: `place()` a new word, or `erase()` and `place()` a bigger one, on the same layout; no other word moved. Laying out again with one more small word moved 34 of 65.
- Moving between two clouds: words cross and overlap on the way. Both ends are clean.
- Keep each word's size while it moves. Animating text size made some frames depend on capture order. Verify at the delivery frame rate.
- Use one backend per project: the same seed can give a different cloud in another, though each held in the browser.

## Troubleshooting
- `document is not defined` in Node: pass `.canvas()`.
- `ERR_PACKAGE_PATH_NOT_EXPORTED`: `require` or a CommonJS file; use `import`.
- Room left but words dropped: try `.strategy('rectangular')`; it dropped 1 where the default dropped 6.
- A second run differs: make a new layout and a new random function.

## Official docs
- [README](https://github.com/jasondavies/d3-cloud) and [migration guide](https://github.com/jasondavies/d3-cloud/blob/main/MIGRATING.md)
