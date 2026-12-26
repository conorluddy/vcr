---
name: griffo
description: Split a title into letters for animation without losing its kerning, using Griffo in a browser scene. Load for letter-by-letter reveals of large type; use pretext for wrapped canvas text and opentype-js for glyph outlines.
---

# Griffo

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Returns ordinary elements. Move them with inline styles, `web-animations-api` or `anime-js`.
- It matters most at title size: at 170 px a plain split moved one letter by 68 px, and Griffo by 0.02 px.
- Ligatures are turned off in split text. Avoid it for script or ligature-dependent lettering.
- VCR evidence covers character splitting of one Latin title, 1.1.1, in Chromium 159 on Linux x86_64.

## Capability map
| Area | Official reference | VCR |
| --- | --- | --- |
| `splitText(element, { type: 'chars' })` | [Core docs](https://griffo.dev/api/core) | tested |
| Words, lines, masks | same page | untested |
| React, Motion and Morph entry points | [griffo.dev](https://griffo.dev/) | untested |
| `autoSplit`, `revertOnComplete` | [Core docs](https://griffo.dev/api/core) | untested; leave off for capture |

## Install and doctor
```sh
pnpm add griffo@1.1.1
```
React and Motion are optional peers; the core needs neither. Project-local, so `vcr doctor` does not probe it.

## Smoke test
```sh
cd examples/griffo-kerned-split && ./run.sh
# expect: griffo-kerned-split: OK
```

## Scene contract
Expose `window.__scene = { duration, seek(t) }`, draw inside `requestAnimationFrame`, and make every position a function of `t` alone. Load the font before exposing the scene (`TYPO-FONT-READY`).

## Recipe: seeked letter reveal
```js
import { splitText } from './node_modules/griffo/dist/index.js';
await document.fonts.load('700 170px "Fixture Inter"', text);
const { chars } = splitText(title, { type: 'chars' }); // once, after the font
// inside seek(t):
chars.forEach((char, i) => {
  const local = Math.min(1, Math.max(0, (t - i * 0.08) / 0.6));
  const eased = 1 - (1 - local) ** 3;
  char.style.opacity = eased;
  char.style.transform = `translateY(${(1 - eased) * 90}px)`;
});
```
- Split once, before the scene is exposed. Splitting inside `seek` would rebuild the letters on every frame.
- Set `font-variant-ligatures: none` on the title from the start, so nothing changes at the split.
- Keep delays on whole frames (`TYPO-STAGGER-QUANT`) and hold the finished title long enough to read (`TYPO-HOLD`).

## Troubleshooting
- No failures were seen in the fixture.
- Letters shift after the split: the font loaded late. Wait for that exact weight and size first.

## Official docs
- [griffo.dev](https://griffo.dev/)
- [Repository](https://github.com/dimicx/griffo)
