# splat-transform conversion with bounds predicted in the PLY frame

Status: pass, 2026-12-30: every predeclared check holds and three invocations reproduce `expected/summary.json`. This is the second splat-transform fixture. The first, [`splat-transform-convert`](../splat-transform-convert/README.md), failed as predeclared on 2026-11-24 because its predicted bounds assumed `-t` acts in the PLY file's own axes. It is kept as a recorded failure.

## Intent and scope

- Tool ID and version/build: `splat-transform` 3.12.0 (`@playcanvas/splat-transform`, exact pin in `package.json`, already installed in the pnpm workspace). Node v22.19.0.
- VCR job and exact claim being tested: a 3DGS PLY can be translated, uniformly scaled and filtered by opacity from the command line, written as PLY, compressed PLY and SOG, and each output read back with the predicted splat count and the predicted bounds, when the translation is stated in the tool's frame and the prediction in the file's.
- The frame rule, and where it comes from: `node_modules/@playcanvas/splat-transform/dist/cli.mjs` defines `static PLY = Transform.freeze(new Transform().fromEulers(0, 0, 180))`, and the readers label PLY data with it. PLY space is therefore the tool's frame turned 180° about Z, so `-t x,y,z` moves a PLY by (−x, −y, +z) in file coordinates; a uniform scale is unaffected. The package README does not state this; the rule is read from the shipped source, checked 2026-12-30.
- What is new against the first fixture: the predicted bounds (now in the file frame), three single-axis translations that test the rule by itself, and a predeclared read-back of compressed PLY and SOG, which the first run never reached. The input, the transform arguments, the tolerances and the readers are unchanged.
- What is not new, stated plainly: the first fixture's README records unplanned diagnostics made after its failure, and those already observed the numbers predicted here (single-axis shifts of −1, −1 and +1; combined bounds (−20, 4, 1) to (−16, 12, 7)). This plan does not discover them. It derives them from the source rule and runs them as declared checks in a fixture that can be re-run.
- Explicit exclusions: rotations (`-r`); non-uniform scale; spherical harmonics beyond what the generated input carries; real captures; SOG rerun byte identity as a gate (recorded only, as before, because the writer has unseeded random sites); rendering; any other reader or viewer; other versions and platforms.
- Licence: MIT (`package.json`); no model or asset terms, the input is generated.
- Environment: macOS arm64 (Darwin 25.6.0), Apple M3 MacBook Pro; SOG written with `--gpu cpu`.
- Input: `make-input.ts` (copied unchanged) writes `output/input.ply`, 100 splats on a 5×5×4 grid with bounds (0,0,0) to (4,4,3); 60 have linear opacity 0.9 and x in [0, 2], 40 have lower opacity.
- Dependencies, installation plan, permissions, network and expected side effects: nothing new is installed; the example joins the pnpm workspace with the same pin as the first (one importer entry in `pnpm-lock.yaml`). No network. Writes stay in ignored `output/`.

## Plan, before running

- Commands: `./run.sh --record`, then `./run.sh`. `convert.ts` runs, in order:
  1. Input read-back: count 100, bounds (0,0,0) to (4,4,3), tolerance 1e-4.
  2. Single axis, each to PLY and read back with the fixture's own parser, count 100, tolerance 1e-4:
     - `-t 1,0,0` → bounds (−1,0,0) to (3,4,3)
     - `-t 0,1,0` → bounds (0,−1,0) to (4,3,3)
     - `-t 0,0,1` → bounds (0,0,1) to (4,4,4)
  3. Combined, twice each: `-t 10,-2,0.5 -s 2 -V opacity,gt,0.5` to `out.ply`, `out.compressed.ply` and `out.sog`. Predicted for all three: count 60, bounds (−20, 4, 1) to (−16, 12, 7). Tolerance 1e-4 for PLY (own parser), 0.01 for compressed PLY and SOG (read with the CLI's `--stats json`).
  4. PLY only: every kept splat has linear opacity 0.9 within 1e-4.
  5. PLY and compressed PLY: run 1 and run 2 byte-identical (gating). SOG: rerun identity recorded in `output/rerun.json`, not gating.
- Any failed check throws and `run.sh` exits non-zero; nothing is recorded as passing. A failure would be reported as fail or partial with the check named. Predictions and tolerances are not changed after a run.
- Expected artifacts: `output/summary.json` (diffed against `expected/summary.json`), `output/rerun.json`.
- Intended consumer: a splat renderer such as `spark-splats`; not exercised here.
- Reproduction: as above. There are no frames to inspect; the evidence is the read-back numbers.

## Observation, after running

- 2026-12-30, `MAC-218F58.station` (Apple M3 MacBook Pro, macOS arm64, Darwin 25.6.0; the machine earlier entries call `Conors-MacBook-Pro-2.local`). splat-transform 3.12.0 (CLI banner `v3.12.0 (5d5be2b)`), Node v22.19.0, tsx 4.23.15. The plan above was committed (`00351995`) before the fixture was run.
- Commands: `./run.sh --record`, then `./run.sh` twice. All exited 0; the plain runs printed `splat-transform-frame-convert: OK (splat-transform 3.12.0, node v22.19.0, sog rerun byte-identical: true, not gated)`.
- Checks:
  1. Input: 100 splats, bounds (0,0,0) to (4,4,3): pass.
  2. Single axis, all count 100, all within 1e-4: `-t 1,0,0` gave x in [−1, 3]; `-t 0,1,0` gave y in [−1, 3]; `-t 0,0,1` gave z in [1, 4]: **pass**. The untouched x or y minimum reads ±1.2e-16 where the input had 0, which is sin 180° in double precision and agrees with a 180° turn about Z.
  3. Combined, PLY, compressed PLY and SOG: count 60 and bounds (−20, 4, 1) to (−16, 12, 7) in every run, maximum error 0 in all three formats: **pass**.
  4. PLY kept opacity 0.9: pass.
  5. PLY and compressed PLY reruns byte-identical: pass. SOG reruns were byte-identical too in all three invocations (recorded, not gating).
- Inspection: no frames, so no contact sheet. The evidence is the read-back numbers in `expected/summary.json`.
- Deviations: none.
- What this establishes: splat-transform 3.12.0 on this machine translates, scales and opacity-filters this generated PLY and writes PLY, compressed PLY and SOG that read back with the predicted count and bounds, when the prediction uses the tool's PLY frame rule: `-t x,y,z` moves the file by (−x, −y, +z).
- What it does not establish: rotation; anything about a real capture; visual correctness in a renderer; SOG determinism at larger sizes (60 splats may never reach the random k-means path); the compressed and SOG bounds as seen by a reader other than the tool's own `--stats`; other versions or platforms. The rule is read from shipped source, not from documentation, so a release could change it without notice.
- Reviewer, follow-up and revisit triggers: load an output in `spark-splats` to check the frame by eye; re-run on any splat-transform upgrade.
