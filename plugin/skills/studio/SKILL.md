---
name: studio
description: Run a design studio session with the person: render rounds of static graphic variants (posters, cards, title stills) into studio/<session>/, read their judgments, and iterate. Use when someone wants a studio session, a contact sheet of design directions for a brief, or to reopen or continue a previous studio exploration.
---

# Run a design session

`vcr` means `node <plugin-root>/cli/vcr.mjs`, two directories above this SKILL.md, or `pnpm vcr` in the harness checkout. Run it for the person. You render variants; the studio app shows them and records judgments (PRD-0002, ADR-0016). Everything lives in `studio/<session>/` in the workspace; the person never edits files, you never edit `judgments.json`.

Not for video or motion (use `start`). Needs stills only: if the brief wants animation, say so and stop.

## The loop

1. **Open.** Pick a slug. Write `brief.json`: `title`, `direction`, `required_copy` (array, rendered exactly, in order), `canvas` (`width_px`, `height_px`), optional `max_variants` (default 12). Whenever the brief names a platform, set `safe_zone` to its preset (`tiktok`, `reels`, `shorts`, `ebu-16x9`, …; `vcr rules info TYPO-SAFE`), or `none`: the app overlays it and `round ready` checks variant text against it. Run `vcr studio --session <slug> --input brief.json`. Reopen with `vcr studio --session <slug>` (no `--input`). Add `--print-url` if you drive the browser yourself.
2. **Read context.** The brief, then `references/references.json` and the files it lists: `fixed` appears unaltered in every variant, `guide` steers the look only. The `note` on a reference is the person's own words; quote, do not rewrite it, and keep your observations separate (ADR-0012). On a reopened session, read the latest round's `round.json`, variants and `judgments.json` first.
3. **Choose toolkits, one tier at a time.** Look at `catalog/TECHNIQUES.md` when the look is open (`vcr techniques info <id>`), then `catalog/INDEX.md` (static vector: `svg`, `satori`, `typst`; raster: `resvg`, `sharp`). **When the brief targets a video, build every variant in the eventual scene's medium**: an HTML scene with `seek(t)`, captured at `seek(0)` (`vcr preview --at 0`), with a `<id>.html` sidecar. The chosen variant then is the scene's first frame, not a sketch to redraw; a separate SVG or generator drifts from the scene. Pick two or three that contrast, then `vcr tools info <id>`, then `--full` only for the ones you will use. Check each tool's status in `info` and `vcr doctor`: use what is installed, say when a candidate is untested. Settle type with `vcr rules info <ID>` / `vcr refs section typography <§>` and composition and colour with the `typography` and `art-direction` skills; do not load whole pillars.
4. **Open a round.** `vcr studio round new --session <slug> --json` returns `path` and `variants_path`. Refused until the last round is judged.
5. **Render.** For each variant write `<variants_path>/<id>.png` at exactly the brief canvas size, then `<id>.json` beside it: `schema_version` "1.0.0", `id` (matches the file stem), `number` (1-based, unique, contiguous), `image` (`variants/<id>.png`), `tool` (catalogue id), `settings` (whatever remakes it: fonts, palette, layout parameters), `seed` (or null), `responds_to` (judgment ids this variant acts on; `[]` for a fresh direction), `created_at`, and with a `safe_zone`, `text_boxes` (`text`, `x_px`, `y_px`, `width_px`, `height_px` in canvas pixels) or a `<id>.svg`/`<id>.html` sidecar so its text can be checked; `round ready` lists crossings and any variant it could not check. Required copy verbatim in every variant. The person sees each land as you write it.
6. **Check, then ready.** Look at every variant at full size, not a contact sheet: thumbnails hide overlapping labels, clipped text and type colliding with shapes. Check each line of required copy is present and legible, nothing overlaps unintentionally, and nothing is clipped at the edges. Re-render what fails. Then run `vcr studio round ready --session <slug> --summary "<what changed since last round, why, and why this many variants>"`. It validates the round; fix what it reports and rerun.
7. **Hand over.** Tell the person the studio URL (`vcr studio --session <slug> --print-url`) and to judge, then press **Send to agent**. Do not guess at their taste while waiting.
8. **Wait.** `vcr studio feedback --session <slug> --wait --timeout 900 --json`. On the timeout (exit code 3, retryable error; 1 is a real failure), tell the person you are still waiting and run it again. It returns the round summary, `person_note`, regions (rects in image pixels, `element_label`) and judgments (`rating` 0-5, `note`, `category` name and guidance).
9. **Next round.** Back to step 4. Stop when the person says they are done; then name the variant they chose, with its round and id, and leave the folder as it is.
10. **Hand off to the video.** When the session serves a video, record the person's choice (never your own): `vcr studio pick --session <slug> --round <n> --variant <id> --video <project>/<video>`. It writes `look:` into that video's `brief.md` front matter (variant path, image, tool, round, judgment ids; the variant record at `path` holds its settings), is idempotent, and picking again replaces it; `vcr validate` checks the path still resolves. Build the scene from the picked variant's HTML.

## Turning judgments into a round

- **Rated 4-5:** keep that choice (layout, type, palette) and vary one thing around it. Cite its judgment id in `responds_to`.
- **Rated 1-2:** change what the note or category names; do not carry that trait forward. Cite the id.
- **Rated 3, 0 or unjudged:** neutral. Spend the round's exploratory variants here: new directions, `responds_to: []`.
- **Regions:** a note on a region is about that part only. Change that region (headline, logo, background) and leave the rest. A `category` carries its `guidance`; follow it.
- **`person_note`:** applies to the whole round and outranks your reading of the ratings.
- Conflicting judgments (same trait liked in one place, disliked in another): resolve by region, and say so in the summary.
- Never invent a judgment id; use only ids in `judgments.json`.
- Never invent figures on a variant. Use the person's data and list each in the variant's `claims` (`{figure, source}`), or mark the copy as placeholder.

## Round size

You choose the count, up to the brief's `max_variants`. Round 1: wide, near the limit, with genuinely different directions (different toolkit, layout, type). As judgments converge: narrower, 3-6 variants refining the favourites plus one or two explorations. State the number and why in the summary.

## Minimal example

```sh
vcr studio --session launch-poster --input brief.json
vcr studio round new --session launch-poster --json   # path: studio/launch-poster/rounds/01/variants
# render v01..v08 + v01.json..v08.json
vcr studio round ready --session launch-poster --summary "First round, 8 variants across 3 toolkits: no judgments yet, so wide."
vcr studio feedback --session launch-poster --wait --json
# v03 rated 5 (j-03), v05 headline region rated 1 (j-07): round 2 keeps v03's grid, changes the headline setting
```

A variant record: `{"schema_version":"1.0.0","id":"v01","number":1,"image":"variants/v01.png","tool":"svg","settings":{"layout":"split"},"seed":201,"responds_to":["j-03"],"created_at":"2026-12-01T10:20:00.000Z"}`.

## References

Whatever the person has added is in `references/references.json`; read it and the files before choosing a look. Add more with `vcr studio reference add --session <s> (--file <image> | --inspiration <item-id>) [--role fixed|guide] [--note "<their words>"]` (at creation: `vcr studio --session <s> --input brief.json --reference <image> --inspiration <item-id> --role fixed`; repeats are no-ops). If the person describes a reference afterwards, store their words verbatim with `vcr studio reference annotate --session <s> <reference-id> --note "<their words>"`. Ask the person for a missing one rather than inventing a source.
