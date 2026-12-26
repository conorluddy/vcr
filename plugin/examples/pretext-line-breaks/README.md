# Paragraph that reflows on canvas while its box narrows

## Intent and scope

- **Claim:** Pretext gives a canvas scene the same line breaks the browser would paint, at any width, so text can reflow on each seek.
- **Not covered:** right-to-left and mixed-direction text, CJK, rich inline text, system fonts, Safari and Firefox, and use in Node.
- **Sources and licences:** [Pretext](https://github.com/chenglou/pretext), MIT; Inter from `@fontsource/inter`, OFL-1.1. Checked 2026-12-26.
- **Environment:** Linux x86_64 cloud VM (Ubuntu 24.04, kernel 6.18), Node 22.24.0.
- **Side effects:** writes only `node_modules/` and the ignored `output/` in this directory.

## Plan, before running

- One English paragraph in 28 px Inter. The reference is the DOM: each word's position is read back from a real element at the same width.
- Checks: same breaks as the DOM at 240, 320, 480, 640 and 900 px; no line wider than its limit; text around a block keeps every word and each line fits its own width; 30 frames, shuffled order equals sequential, frames change.

Run `./run.sh --record` once, inspect the output, then `./run.sh`, which must print `pretext-line-breaks: OK`.

## Observation, after running

Pass, 2026-12-26, on `vm`. Pretext 1.0.0; Playwright 1.64.1 driving Chromium 159.0.8154.112 (the container build 1243, not the pinned 1248). Breaks matched the DOM at all five widths (13 lines at 240 px). Inspected frames 0, 15 and 29: the box narrows, the paragraph goes from four to nine lines, and nothing is clipped or doubled.
