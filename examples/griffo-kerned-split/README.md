# Title split into letters without losing its kerning

## Intent and scope

- **Claim:** Griffo splits a title into letters that stay where the unsplit title put them, and those letters can be animated from time alone.
- **Not covered:** ligatures, right-to-left and script fonts, words, lines and masks, the React, Motion and Morph entry points, and automatic re-splitting.
- **Sources and licences:** [Griffo](https://github.com/dimicx/griffo), MIT; Inter from `@fontsource/inter`, OFL-1.1. Checked 2026-12-26.
- **Environment:** Linux x86_64 cloud VM (Ubuntu 24.04, kernel 6.18), Node 22.24.0.
- **Side effects:** writes only `node_modules/` and the ignored `output/` in this directory.

## Plan, before running

- "AVATAR Type" in 700 weight Inter at 170 px, chosen for its tight pairs.
- The reference is each letter's position in unsplit text. A plain split into inline-block spans shows what is normally lost.
- Checks: Griffo keeps every letter within 1 px; the plain split moves one by more than 5 px; 30 frames, shuffled order equals sequential, frames change.

Run `./run.sh --record` once, inspect the output, then `./run.sh`, which must print `griffo-kerned-split: OK`.

## Observation, after running

Pass, 2026-12-26, on `vm`. Griffo 1.1.1; Playwright 1.64.1 driving Chromium 159.0.8154.112 (the container build 1243, not the pinned 1248). Worst shift 0.016 px with Griffo and 67.8 px with the plain split. Inspected frames 5, 12 and 29: letters rise and fade in from left to right and land in a normally kerned title.
