# Layout faults found at chosen times in a seeked scene

## Intent and scope

- **Claim:** renderlint can check a page that a script has seeked, and names the element that is clipped or too faint at that time.
- **Not covered:** the CLI, CSS and Web Animations (it jumps them to their end), canvas and WebGL text, SVG text, overlaps, gradients, and its false-alarm rate on real scenes.
- **Sources and licences:** [renderlint](https://github.com/ngocanhnckh/renderlint), MIT; Inter from `@fontsource/inter`, OFL-1.1. Checked 2026-12-26.
- **Environment:** Linux x86_64 cloud VM (Ubuntu 24.04, kernel 6.18), Node 22.24.0.
- **Side effects:** writes only `node_modules/` and the ignored `output/` in this directory.

## Plan, before running

- One 1280x720 page whose state comes from `t` through inline styles: clean at 0 s, card too narrow for its title at 1 s, note faded into the background at 2 s.
- One viewport, one colour scheme; stress, sweep and menu passes off. A separate `role` for each time.
- Checks: no findings at 0 s; `text-clipped` at 1 s; `contrast` at 2 s; the same three seeks under one role return nothing after the first.

Run `./run.sh --record` once, inspect the output, then `./run.sh`, which must print `renderlint-seeked-scene: OK`.

## Observation, after running

Pass, 2026-12-26, on `vm`. renderlint 0.2.0; Playwright 1.64.1 driving Chromium 159.0.8154.112 (the container build 1243, not the pinned 1248). At 1 s it named `#title`, cut off 269 px past the right edge; at 2 s `#note`, 1.24:1 against a needed 3:1. Under one shared role the second and third seeks returned nothing, although both have faults.

Deviation: the first run also reported `missing-viewport-meta` at every time. That rule is about phones and does not apply to a fixed frame, so it is switched off in the options. Inspected all three screenshots: they show the faults it named.
