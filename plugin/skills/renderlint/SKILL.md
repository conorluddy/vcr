---
name: renderlint
description: Find clipped and low-contrast text in an HTML scene at chosen times with renderlint and Playwright. Load as a measured check before a reviewer looks at frames; use vcr lint for safe zones and odiff to compare with an approved frame.
---

# renderlint

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Reports the element, the rule and the measurement, so an agent can fix it without looking at a picture.
- Built for web apps. For a composition, fix one viewport and switch off the passes that test other widths.
- It reads the DOM. Text inside a canvas or WebGL is invisible to it.
- **It jumps CSS and Web Animations to their end before measuring.** Check scenes that set styles from `t`, not ones driven by paused animations.
- VCR evidence covers clipping and contrast on one DOM scene, 0.2.0, in Chromium 159 on Linux x86_64.

## Capability map
| Area | Official reference | VCR |
| --- | --- | --- |
| `renderlint(page, name, options)` | [Playwright docs](https://github.com/ngocanhnckh/renderlint/blob/main/docs/playwright.md) | tested |
| `text-clipped`, `contrast` | [Rules](https://github.com/ngocanhnckh/renderlint/blob/main/docs/rules.md) | tested on solid colours |
| `text-overlap` and other rules | same page | untested |
| CLI, JSON and HTML reports | [README](https://github.com/ngocanhnckh/renderlint#readme) | untested |
| `init` and agent hooks | [README](https://github.com/ngocanhnckh/renderlint#readme) | not used by VCR |

## Install and doctor
```sh
pnpm add @yitec/renderlint@0.2.0
```
It uses the Playwright already in the project. Project-local, so `vcr doctor` does not probe it.

## Smoke test
```sh
cd examples/renderlint-seeked-scene && ./run.sh
# expect: renderlint-seeked-scene: OK
```

## Scene contract
Any page with `window.__scene.seek(t)` works if its look comes from inline styles or attributes set in `seek`. Settle the frame after each seek, then check.

## Recipe: check the times that matter
```ts
import { renderlint } from '@yitec/renderlint/playwright';
const options = {
  viewports: ['1280x720'], colorSchemes: ['light'],
  stress: false, sweep: false, menus: false, screenshots: false,
  rules: { 'missing-viewport-meta': 'off' }, outputDir: 'output/renderlint',
};
for (const t of [0, 1, 2]) {
  await page.evaluate((time) => window.__scene.seek(time), t);
  await settleFrame(page); // from @vcr/capture, or wait two animation frames
  const issues = await renderlint(page, `t=${t}`, { ...options, role: `t${t}` });
}
```
- **Give every time its own `role`.** Pages with the same text and tags count as already checked, whatever their styles, and return an empty list. The fixture shows two faulty frames passing that way.
- Clear `outputDir` before each run, because the record of checked pages is kept there.
- Check holds and the end of each move. A title halfway through a reveal is meant to be clipped.
- Its contrast target is WCAG AA, the same source as `TYPO-CONTRAST`; use `vcr lint` for `TYPO-SAFE` and `TYPO-INSET`.

## Troubleshooting
- An empty list for a frame that is clearly wrong: a reused `role`, or a stale `outputDir`.
- TypeScript cannot find types for the package: 0.2.0 ships none. Mark the import with `// @ts-expect-error`.
- `missing-viewport-meta` on every frame: a phone rule. Switch it off, as above.

## Official docs
- [README](https://github.com/ngocanhnckh/renderlint#readme)
- [Playwright integration](https://github.com/ngocanhnckh/renderlint/blob/main/docs/playwright.md)
- [Configuration](https://github.com/ngocanhnckh/renderlint/blob/main/docs/configuration.md)
