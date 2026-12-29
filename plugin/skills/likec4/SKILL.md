---
name: likec4
description: Derive matching architecture diagrams (overview and close-ups) from one text model with the LikeC4 CLI, as PNG stills or laid-out JSON. Load once LikeC4 has been chosen for an explainer whose views must share names and colours.
---

# LikeC4

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- One model, several views. In three views every element and link matched a hand-written list, with one title and fill each.
- For a single diagram use `d2` or `graphviz`; for placement you control, `reladraw`.
- Evidence: 1.62.0, Linux x86_64, partial. macOS is untested.

**These go wrong without failing:**
- **`export` and `gen` exit 0 on a broken model** and leave parts out. Run `validate` first (exit 1). It passes an empty or misspelled folder, so check the files exist.
- **Merged links lose their labels.** Two links between the same shown boxes read `[...]`. Name them (see Recipe).
- **A link on a container vanishes** in views where a child links to the same element; collapsed, it hides the child's label. Link leaves only.
- **`include *` in a scoped view skips links between two outside elements.** Add `include mail -> viewer`.
- **Adding one element moved all 7 boxes in its view**, up to 1110 units on a 1893-wide canvas. Don't cut between such states.
- **Titles stop at three lines**; a long word is cut with no ellipsis.

## Capability map
| Area | Reference | VCR |
| --- | --- | --- |
| Element views, styles, `extends` | [DSL docs](https://likec4.dev/dsl/views/) | tested |
| `validate`, `export png`, `export json` | `likec4 <command> --help` | tested |
| `gen dot`, `gen d2` | same | tested |
| Dynamic, deployment, sequence views; icons; `build`; React; draw.io, Mermaid, PlantUML | same | untested |

## Install and doctor
```sh
pnpm add -D likec4@1.62.0   # Node 22.24.0 or later
pnpm exec likec4 --version  # 1.62.0
```
`vcr doctor` does not probe it. PNG export looks for its own Playwright's browser build. To reuse an installed one, link it under that name as the example's `link-browser.mjs` does, and set `PLAYWRIGHT_BROWSERS_PATH` to that folder.

## Smoke test
```sh
cd examples/likec4-matching-views && pnpm install && ./run.sh
# expect: likec4-matching-views: OK
```
Two `KNOWN FAIL` lines are expected: merged labels and D2 colours.

## Recipe
```
views {
  view inside of studio { include *, mail -> viewer }
  view named extends inside {
    include studio.worker -> studio.files with { title 'writes and reads' }
  }
  view highlight extends inside {
    style * { color muted }
    style studio.api { color red }
  }
}
```
```sh
export CI=1
likec4 validate model && likec4 export png --flat -o out model
likec4 export json -o out/model.json model
```
- For states, restyle with `extends`: no box moved.
- PNGs are transparent, at 2 pixels per unit, with no scale option. `--dark` changes containers, arrows and labels, not box fills. An unrequested `index.png` appears; select with `-f`.
- To animate, take each box's `x`, `y`, `width`, `height` and each link's `points` from the JSON (reading positions is tested, animating is not).
- Vector: `gen dot` through Graphviz keeps words, links and box colours, but queue and person become plain boxes and containers turn dark blue. `gen d2` keeps shapes but no colours, and D2 lays it out afresh.
- Only IBM Plex Sans is embedded; other scripts use the machine's fonts.
- **Never run `publish`**: it uploads the model to LikeC4 Cloud. `validate`, `export` and `gen` stayed on the machine. `start` and `build` check npm for updates unless `CI=1`.
- Avoid the bundled AWS, Azure, Google Cloud and brand icons until their terms are checked.

## Troubleshooting
- Browser not found: see Install; don't download one.
- `Could not resolve reference`: a misspelled name; `export` would have dropped it.

## Official docs
- [Documentation](https://likec4.dev), [repository](https://github.com/likec4/likec4)
