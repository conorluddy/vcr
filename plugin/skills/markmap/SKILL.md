---
name: markmap
description: Turn a Markdown outline into a mind map still (PNG or SVG) with the markmap command, offline and without a browser. Load for topic overviews or an outline that grows over several states; use mermaid-cli or d2 for flowcharts and graphs.
---

# markmap

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- One still per outline. Headings and list items become labels, nothing else does.
- Successive states are not ready-made frames: size and positions change (see Clock rules).
- For hand-placed layouts use `svg`.
- VCR evidence is partial: 1.2.1, Linux x86_64. macOS is untested.

## Capability map
| Area | Reference | VCR |
| --- | --- | --- |
| `--png`, `--svg`, stdin and stdout | [README](https://github.com/markmap/markmap#from-the-command-line) | tested |
| Offline HTML page | same | labels and requests only |
| `wrapWidth`, `foldLevel`, `<!-- markmap: fold -->` | [README](https://github.com/markmap/markmap#features) | tested |
| `two-sided` layout | same | labels only |
| `org-chart`, themes, dark mode, `--opml` | same | untested |
| Libraries (`@markmap/render`, `@markmap/view`) | [packages](https://github.com/markmap/markmap#packages) | untested |

## Install and doctor
```sh
pnpm add -D @markmap/cli@1.2.1
```
`markmap-cli` is the deprecated predecessor. Project-local, so `vcr doctor` does not probe it.

## Smoke test
```sh
cd examples/markmap-outline-states && ./run.sh
# expect: KNOWN FAIL: resvg and sharp draw the exported SVG as a black rectangle
# expect: markmap-outline-states: OK
```

## Recipe: a still
```sh
pnpm exec markmap --png outline.md -o map.png
```
- Prefer PNG: the engine that measured the text also draws it. It is twice the SVG size.
- Start with one `#` heading. Without it, or with two, the root is an empty label.
- Set `wrapWidth` in front matter for long labels; they never wrap by default:
```markdown
---
markmap:
  wrapWidth: 200
---
```
- Without `--png` or `--svg` it writes HTML and opens it; add `--no-open`.

## Recipe: SVG outside a browser
Colours are CSS variables and fonts are only named. Replace both before `resvg` or `sharp`:
```js
const vars = new Map([...svg.matchAll(/(--[\w-]+):([^;}]+)/g)].map(([, k, v]) => [k, v]));
svg = svg.replace(/var\((--[\w-]+)\)/g, (all, k) => vars.get(k) ?? all)
  .replaceAll(/font-family:-apple-system.*?;font-size/g, 'font-family:Helvetica, Arial, sans-serif;font-size');
```
The family must be the one markmap measured, which depends on the machine. This one held on Linux with Liberation Sans. Ship that font with the project (`TYPO-FONT-SHIP`).

## Clock rules
- There is no time input. Export one file per state; bytes repeat across processes.
- The picture is cropped to its content. Give all states one viewBox, the union of theirs, and resize the background `rect` to match; size and root then hold still.
- Even then labels jump vertically when an item is added: only 6 of 55 stayed. Cut between states, or tween yourself, matching `data-node-id`, which stayed the same for all 55 (tweening untested).

## Troubleshooting
All of these exit 0:
- Black frame from `resvg` or `sharp`: CSS variables, as above.
- Labels run into the fold circles in a browser: another font was drawn, as above.
- `costs $5 and $6` becomes a formula: write `\$`.
- Text missing: paragraphs, code blocks and tables become a grey dot, and folded children are left out.
- Empty picture: the file has no heading or list item.
- Alt text instead of a picture: remote images are never loaded. A missing file is reported by `--svg` but not by `--png`.
- Options ignored: broken front matter is not reported; a misspelt option is, on stderr.

## Official docs
- [README and source](https://github.com/markmap/markmap)
- [Documentation](https://markmap.js.org/docs)
