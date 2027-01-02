# VCR

VCR is an agent-friendly studio for code-first motion graphics, images and video. It ships as a plugin for Claude Code and Codex. An agent can then pick the right native tool for a job, capture browser scenes frame by frame, plan a video before building it, and file review findings that only a person can close. It runs locally and has no editor: humans review renders, and agents do the building.

## What works today

| Area | What exists |
| --- | --- |
| **Tool catalogue** | 146 records (6 core, 88 catalogued, 52 candidates); 15 carry validation evidence from fixtures under `examples/`. Routed through `catalog/INDEX.md` and `vcr tools`; cross-catalogue progress and coverage are shown by `vcr tools status`. |
| **Creative pillars** | Knowledge bases and rule tables for typography, motion, pacing, story, sound, art, accessibility, delivery and more, under `references/`. Read with `vcr refs` and `vcr rules`, one section or rule at a time. |
| **Capture** | Deterministic browser frame capture (`vcr capture`, with `--verify` to recapture in shuffled order). `--video` records a render with a retained manifest. |
| **Briefs and plans** | A series brief (`brief.json`) and a video brief (`brief.md`), written with the `brief` skill. A beat sheet (`beats.json`) is checked before anything renders (`vcr plan check`) and gives scenes their markers (`vcr plan markers`). |
| **Inspiration library** | Reference material the person provides (saved images, clips, fonts, colour sets), taken in with `vcr inspiration add` and the `inspiration` skill. Each item keeps what the person said they like, what a tool measured and what an analyst agent observed in separate fields; files are copied to a git-ignored folder. Briefs cite items by id. |
| **Review contract** | Findings, render manifests and approvals per video. `vcr lint --video` files layout findings, and agents claim fixes. Only a person approves a render or closes a finding, at their own terminal. |
| **Plugin** | `plugin/` is a generated, committed bundle: a single-file CLI, the catalogue, 22 skills, the pillar references and a `typographer` reviewer agent. It works from any directory against a read-only harness. |

**Not built yet:** the review pages (plugin PRD P3 onward), Layer 1 (timeline resolver, compositor), and approvals on plans ([#173](https://github.com/conorluddy/vcr/issues/173)). See [`specifications/roadmap.md`](specifications/roadmap.md) for the order.

## Install as a plugin

Both hosts install straight from GitHub. The repository is private, so your git credentials need access to `conorluddy/vcr`.

```text
# Claude Code
claude plugin marketplace add conorluddy/vcr
claude plugin install vcr@vcr

# Codex
codex plugin marketplace add conorluddy/vcr
codex plugin add vcr@vcr
```

Then, in any project, ask the agent to set up VCR (the `init` skill, or `/vcr:init` in Claude Code). It writes `vcr.json`, records the machine's tools in `~/.vcr`, and offers to install the capture runtime (Playwright and about 150 MB of Chromium, shared across projects). It needs Node 22 or newer, and installs nothing else until you agree.

- **Update:** `claude plugin marketplace update vcr && claude plugin update vcr@vcr`, then restart Claude Code. On Codex: `codex plugin marketplace upgrade vcr && codex plugin add vcr@vcr`.
- **Remove:** `claude plugin uninstall vcr@vcr` or `codex plugin remove vcr@vcr`.
- **Local development:** pass this checkout's path instead of `conorluddy/vcr`. The plugin then runs from `plugin/`, so run `pnpm vcr plugin build` after changes.

### Codex: scope network access to VCR

Capture starts a loopback server and installs reach npm, so inside Codex's sandbox both need `sandbox_workspace_write.network_access = true`. **Don't set it in `~/.codex/config.toml`.** That would give every Codex session in every project network access from its commands, which makes it easier for an instruction hidden in a web page or file to send data out. Scope it instead:

- **A profile:** create `~/.codex/vcr.config.toml` with

  ```toml
  [sandbox_workspace_write]
  network_access = true
  # Optional: share one capture runtime across projects instead of <workspace>/.vcr
  # writable_roots = ["/Users/<you>/.vcr"]
  ```

  and run `codex -p vcr` for VCR work.
- **Per run:** `codex exec -c sandbox_workspace_write.network_access=true "…"`.

Without either, everything except capture and installs still works. Under the sandbox, VCR keeps machine files in `<workspace>/.vcr` and captures with `--single-process`, which gives byte-identical output. Download Chromium once outside the sandbox with `vcr setup capture --yes`.

## How a video gets made

A video lives at `projects/<project>/videos/<video>/` in the user's workspace, never in the plugin.

1. **Register it** with `vcr video init demo/teaser`.
2. **Hand over references, if there are any:** `vcr inspiration add <file|dir>` takes local files in; the `inspiration` skill asks what the person likes in each and records their words.
3. **Brief it:** the `brief` skill interviews for the series brief and the video brief. The person confirms the brief before anything is built.
4. **Plan it:** write `beats.json`, then run `vcr plan check --video demo/teaser` until there are no blockers or majors. `vcr plan markers` gives the scene its `window.__scene.markers`.
5. **Choose tools:** `vcr tools list`, then `vcr tools info <id>`, then `--full` for the guide, then `vcr tools examples <id>`. Read one tier at a time.

6. **Build and capture:** Inspect key frames with `vcr preview scene.html --width 1080 --height 1920 --fps 30 --at 2.4 --neighbors 1`, then run `vcr capture scene.html --width 1080 --height 1920 --fps 30 --video demo/teaser` to retain a render.
7. **Review:** `vcr lint scene.html --safe-zone tiktok --markers --video demo/teaser` files findings. Agents fix them and run `vcr findings address`. A person approves or requests changes with `vcr review approve demo/teaser`.

Capture and lint readiness errors report the serving root, failed resource URLs/statuses and page errors. A retained video capture refreshes its generated `review/REVIEW.md`; existing manual edits or drift are preserved with a warning.

For catalogue-wide progress, run `vcr tools status`. It shows documentation status, this machine's installation/readiness, validation evidence and adapter maturity; filter with `--tier`, `--validation`, `--documentation` or `--adapter`, or use `--json` for structured output. Tool records and environment records are the sources of truth; agents run this view when answering progress or coverage questions.

`vcr status --brief` shows what is waiting at any point. [`references/cli.md`](references/cli.md) is the full command reference, generated from the CLI. Every command also answers `--help`, and `--json` turns errors into `{ code, message, retryable }`.

## Developing the harness

You need Node 22 and pnpm. Run `pnpm install`, then:

```text
pnpm vcr status                    # roots: harness, workspace, machine; "dev" mode inside this repository
pnpm vcr tools list --tier core    # or any command: pnpm vcr <command> --help
pnpm vcr tools status              # catalogue-wide progress and coverage
pnpm doctor                        # probe local tools; writes ~/.vcr/environment/ and environment/<hostname>.json
pnpm vcr catalog build             # regenerate tools.json, INDEX.md, CANDIDATES.md, LEADS.md and generated tables
pnpm vcr plugin build              # regenerate plugin/ and references/cli.md; commit the result
pnpm validate && pnpm test && pnpm typecheck
```

- **Decisions and specs:** ADRs live in `specifications/decisions/` and feature PRDs in `specifications/prd/`, managed with `node scripts/whatwhy.mjs` (`status`, `new adr|prd`, `check`). A pull request names the PRD or ADR it implements, or says `no-spec: <reason>`. The process is in `AGENTS.md`.
- **Before a PR:** after changing the CLI, catalogue, skills or examples, run `pnpm vcr plugin build`. The pre-commit hook in `.githooks/` runs it as well. Always run `pnpm validate && pnpm test` before opening a PR.
- **Branches:** never push to `main`. Work on branches and merge through PRs.
- **Releasing:** hosts only pick up a change when the version changes. Bump `version` in `packages/cli/package.json` (it flows into both manifests), rebuild the plugin, and merge.
- **Roots** (plugin PRD §6.1, ADR 0003):
  - The harness is this repository or the installed plugin. It is read-only outside dev mode.
  - The workspace is the nearest ancestor holding `vcr.json`, or the one set by `--workspace` or `VCR_WORKSPACE`.
  - Machine state lives in `VCR_HOME` (default `~/.vcr`).
  - This repository has its own `vcr.json`, so here the harness and the workspace are the same directory, and maintainer commands are allowed.
- **Logging:** every command logs one JSON line to stderr. Exit codes are 0 for ok, 1 for failed and 2 for a usage error.
- **Committed media:**
  - Media is ignored by directory, not by extension.
  - Committed images stay under 200 KB, and audio or video under 1 MB.
  - Where a content hash in `expected/` is enough to verify a result, use it instead of a committed render.

## Repository map

- `catalog/`: tool records (`tools/`, `retired/`), the generated `tools.json`, `INDEX.md`, `CANDIDATES.md` and `LEADS.md`, the capability vocabulary, and every JSON Schema (`schemas/`: briefs, beat sheet, findings, manifests, approvals and more).
- `references/`: the creative pillars. Start at `INDEX.md`; each pillar has a README, a knowledge base and rules. `cli.md` is generated.
- `skills/`: toolkit guides (`web-animations-api`, `three-js`, …) and workflow skills (`start`, `init`, `brief`, `inspiration`, `ingest`, `evidence`, `guide`, `typography` and the other pillar workflows). `agents/`: reviewer, research and analyst agents.
- `packages/`:
  - `cli`: the `vcr` command;
  - `capture`: browser frame capture;
  - `lint`: scene layout checks;
  - `timeline`: time types.
- `examples/`: fixtures with `example.json`, `run.sh` and `expected/`, which back the validation evidence and are copied out by `vcr example create`.
- `plugin/`: the generated Claude Code and Codex plugin. Never edit it by hand.
- `projects/`: local productions, ignored except `templates/`. `environment/`: the maintainer's machine records. `prospects/`: the inbox for weekly tool discovery.
- `specifications/`: the [PRD](specifications/vcr-prd.md), the [plugin PRD](specifications/vcr-plugin-prd.md), the [roadmap](specifications/roadmap.md), the decision records and the spike reports.

The decisions behind it:

- ADR 0001: the composition engine is built in-house.
- ADR 0002: VCR is headless, with no editor. The design studio moved to its own repository (ADR 0018).
- ADR 0003: VCR ships as a plugin with three roots.
- ADR 0004: progressive disclosure and structured feedback for agents.
- ADR 0006: the creative pillars stay independent of tools.
- ADR 0011: inspiration is a workspace library, separate from assets.
- ADR 0012: what a person stated, a tool measured and a model judged are kept apart.
- ADR 0013: models are chosen per agent, in the workspace.

Working rules for agents are in [`AGENTS.md`](AGENTS.md).

<!-- vcr:catalog-toc:start -->
## Tool catalogue

Generated by `vcr catalog build` from `catalog/tools/`; do not edit between the markers. Agents route through [`catalog/INDEX.md`](catalog/INDEX.md); `vcr tools info <id>` prints any card.

391 records: 5 core, 124 catalogued and 262 candidates (not yet promoted for production work). Evidence: ✓ validated, ◐ partial. "Website" marks an entry with no source repository on record, such as a browser API or a hosted service.

| Tool | Category | Tier | Evidence | What it does | VCR entry | Original repo |
| --- | --- | --- | :---: | --- | --- | --- |
| Asciify Engine | Creative coding and 2D | candidate |  | ASCII, braille and dithered art from images, and animated glyph backgrounds | [asciify-engine](catalog/tools/asciify-engine.json) | [ayangabryl/asciify-engine](https://github.com/ayangabryl/asciify-engine) |
| Canvas 2D | Creative coding and 2D | catalogued | ✓ | Immediate-mode 2D raster drawing; redraw each frame as a pure function of t | [canvas-2d](catalog/tools/canvas-2d.json) | [Website](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API) |
| canvas-sketch | Creative coding and 2D | catalogued | ✓ | Browser sketch workbench with hot reload, fixed-size canvases and high-resolution PNG export | [canvas-sketch](catalog/tools/canvas-sketch.json) | [mattdesl/canvas-sketch](https://github.com/mattdesl/canvas-sketch) |
| CanvasKit / Skia | Creative coding and 2D | catalogued | ✓ | Skia in WASM: Node-runnable 2D canvas with shaping, SkSL shaders and PDF/SVG output | [canvaskit-skia](catalog/tools/canvaskit-skia.json) | [google/skia](https://github.com/google/skia) |
| Fabric.js | Creative coding and 2D | catalogued | ✓ | Canvas object model with selection, serialisation and SVG import/export | [fabric-js](catalog/tools/fabric-js.json) | [fabricjs/fabric.js](https://github.com/fabricjs/fabric.js) |
| generativepy | Creative coding and 2D | candidate | ✓ | Python framework for procedural 2D graphics, plots and frame-based animation | [generativepy](catalog/tools/generativepy.json) | [martinmcbride/generativepy](https://github.com/martinmcbride/generativepy) |
| Konva | Creative coding and 2D | catalogued | ✓ | Canvas 2D scene graph (stage, layers, groups, shapes) with events, tweens and export | [konva](catalog/tools/konva.json) | [konvajs/konva](https://github.com/konvajs/konva) |
| p5.brush | Creative coding and 2D | catalogued | ✓ | Natural-media brushes, wash fills, hatching and flow-field strokes for p5.js sketches | [p5-brush](catalog/tools/p5-brush.json) | [acamposuribe/p5.brush](https://github.com/acamposuribe/p5.brush) |
| p5.js | Creative coding and 2D | core | ✓ | Generative 2D and WebGL sketches written as a pure function of time and seed | [p5-js](catalog/tools/p5-js.json) | [processing/p5.js](https://github.com/processing/p5.js) |
| Paper.js | Creative coding and 2D | catalogued | ✓ | Vector scene graph with Bezier path geometry and boolean path operations | [paper-js](catalog/tools/paper-js.json) | [paperjs/paper.js](https://github.com/paperjs/paper.js) |
| Pixelbolt | Creative coding and 2D | candidate | ✓ | Zero-dependency Node CLI: JSON pixel-art recipes to sprite sheets, atlases, GIF and PNG sequences | [pixelbolt](catalog/tools/pixelbolt.json) | [skulitom/Pixelbolt](https://github.com/skulitom/Pixelbolt) |
| PixiJS | Creative coding and 2D | catalogued | ✓ | GPU-accelerated 2D renderer (WebGPU and WebGL) for sprites, text and filters | [pixijs](catalog/tools/pixijs.json) | [pixijs/pixijs](https://github.com/pixijs/pixijs) |
| ply2d | Creative coding and 2D | candidate | ◐ | Turns 3D models into rotatable stacked-slice pixel art | [ply2d](catalog/tools/ply2d.json) | [danielwh2/ply2d](https://github.com/danielwh2/ply2d) |
| Pts | Creative coding and 2D | catalogued | ✓ | TypeScript creative-coding library centred on points, geometry and vector math | [pts](catalog/tools/pts.json) | [williamngan/pts](https://github.com/williamngan/pts) |
| PureImage | Creative coding and 2D | candidate | ◐ | Pure-JS Canvas 2D subset for Node: PNG and JPEG with no native or browser dependency | [pureimage](catalog/tools/pureimage.json) | [joshmarinacci/node-pureimage](https://github.com/joshmarinacci/node-pureimage) |
| Rough.js | Creative coding and 2D | catalogued | ✓ | Hand-drawn, sketchy rendering of shapes and paths to Canvas or SVG | [rough-js](catalog/tools/rough-js.json) | [rough-stuff/rough](https://github.com/rough-stuff/rough) |
| skia-canvas | Creative coding and 2D | catalogued | ✓ | Canvas 2D API on Skia for Node: PNG frames and outlined SVG from one drawing function, no browser | [skia-canvas](catalog/tools/skia-canvas.json) | [samizdatco/skia-canvas](https://github.com/samizdatco/skia-canvas) |
| Ssam | Creative coding and 2D | catalogued | ✓ | Canvas sketch loop with hot reload and export to PNG, GIF, PNG sequence, MP4 and WebM | [ssam](catalog/tools/ssam.json) | [cdaein/ssam](https://github.com/cdaein/ssam) |
| thi.ng/umbrella | Creative coding and 2D | candidate | ◐ | DOM-free geometry to SVG | [thi-ng-umbrella](catalog/tools/thi-ng-umbrella.json) | [codeberg.org/thi.ng/umbrella](https://codeberg.org/thi.ng/umbrella) |
| Two.js | Creative coding and 2D | catalogued | ✓ | Scene graph for flat 2D drawing with one API across SVG, Canvas and WebGL renderers | [two-js](catalog/tools/two-js.json) | [jonobr1/two.js](https://github.com/jonobr1/two.js) |
| Vizzu | Creative coding and 2D | candidate | ◐ | Animated charts that morph between chart types (bar, stacked, scatter) in a browser canvas, seekable | [vizzu](catalog/tools/vizzu.json) | [vizzuhq/vizzu-lib](https://github.com/vizzuhq/vizzu-lib) |
| @shikijs/magic-move | Animation and authored assets | candidate | ✓ | Animated code diffs | [shikijs-magic-move](catalog/tools/shikijs-magic-move.json) | [shikijs/shiki](https://github.com/shikijs/shiki) |
| Anime.js | Animation and authored assets | catalogued | ✓ | DOM/SVG/object tweening with seekable timelines | [anime-js](catalog/tools/anime-js.json) | [juliangarnier/anime](https://github.com/juliangarnier/anime) |
| AVAL | Animation and authored assets | candidate | ✓ | Compiles RGBA PNG frames or video into packed-alpha .avl files for a stateful web player | [aval](catalog/tools/aval.json) | [pixel-point/aval](https://github.com/pixel-point/aval) |
| bezier-easing | Animation and authored assets | candidate | ✓ | CSS cubic-bezier(x1, y1, x2, y2) as a pure easing function f(t), no runtime | [bezier-easing](catalog/tools/bezier-easing.json) | [gre/bezier-easing](https://github.com/gre/bezier-easing) |
| BVHLoader + CMU mocap | Animation and authored assets | candidate | ✓ | Mocap playback | [bvh-mocap](catalog/tools/bvh-mocap.json) | [mrdoob/three.js](https://github.com/mrdoob/three.js) |
| dotLottie | Animation and authored assets | catalogued | ✓ | .lottie container plus ThorVG WASM canvas player with frame seeking | [dotlottie](catalog/tools/dotlottie.json) | [LottieFiles/dotlottie-web](https://github.com/LottieFiles/dotlottie-web) |
| fframes | Animation and authored assets | candidate |  | Rust video framework where each frame is an SVG tree, exported to MP4 | [fframes](catalog/tools/fframes.json) | [dmtrKovalenko/fframes](https://github.com/dmtrKovalenko/fframes) |
| Lottie Web | Animation and authored assets | catalogued | ✓ | Plays frame-addressable Lottie JSON animations in the browser | [lottie-web](catalog/tools/lottie-web.json) | [airbnb/lottie-web](https://github.com/airbnb/lottie-web) |
| maxrects-packer | Animation and authored assets | candidate | ✓ | Pack rectangles into atlas bins with MaxRects in Node; positions only | [maxrects-packer](catalog/tools/maxrects-packer.json) | [soimy/maxrects-packer](https://github.com/soimy/maxrects-packer) |
| morphicons | Animation and authored assets | catalogued | ✓ | Morph one SVG icon path into another by a progress value; DOM-free core runs in Node | [morphicons](catalog/tools/morphicons.json) | [guillermolg00/morphicons](https://github.com/guillermolg00/morphicons) |
| Motion | Animation and authored assets | catalogued | ✓ | Motion (ex Framer Motion): hybrid JS/React animation, springs, layout and scroll | [motion](catalog/tools/motion.json) | [motiondivision/motion](https://github.com/motiondivision/motion) |
| Motion Canvas | Animation and authored assets | catalogued | ✓ | TypeScript generator-based 2D animation editor and renderer for explainers | [motion-canvas](catalog/tools/motion-canvas.json) | [motion-canvas/motion-canvas](https://github.com/motion-canvas/motion-canvas) |
| Ranim | Animation and authored assets | catalogued | ✓ | Rust scenes rendered headless through wgpu and FFmpeg to MP4, PNG frames and timed captures | [ranim](catalog/tools/ranim.json) | [AzurIce/ranim](https://github.com/AzurIce/ranim) |
| React Spring | Animation and authored assets | catalogued | ✓ | Physics-based spring animation for React; velocity-aware, not time-seekable | [react-spring](catalog/tools/react-spring.json) | [pmndrs/react-spring](https://github.com/pmndrs/react-spring) |
| Revideo | Animation and authored assets | candidate | ◐ | Reference: headless Motion Canvas fork | [revideo](catalog/tools/revideo.json) | [midrender/revideo](https://github.com/midrender/revideo) |
| Rive Web | Animation and authored assets | catalogued | ✓ | Plays Rive .riv interactive animations with state machines; authoring is in the Rive app | [rive-web](catalog/tools/rive-web.json) | [rive-app/rive-wasm](https://github.com/rive-app/rive-wasm) |
| Theatre.js | Animation and authored assets | catalogued | ✓ | Visual keyframe editor (Studio) with a code runtime; sequence position is settable | [theatre-js](catalog/tools/theatre-js.json) | [theatre-js/theatre](https://github.com/theatre-js/theatre) |
| thorvg | Animation and authored assets | candidate | ✓ | C++ renderer for SVG and Lottie scenes | [thorvg](catalog/tools/thorvg.json) | [thorvg/thorvg](https://github.com/thorvg/thorvg) |
| tween.js | Animation and authored assets | catalogued | ✓ | Tiny numeric property interpolator with easing; you call update(time) yourself | [tween-js](catalog/tools/tween-js.json) | [tweenjs/tween.js](https://github.com/tweenjs/tween.js) |
| Web Animations API | Animation and authored assets | catalogued | ✓ | Native element.animate() with a seekable Animation.currentTime; no library needed | [web-animations-api](catalog/tools/web-animations-api.json) | [Website](https://developer.mozilla.org/en-US/docs/Web/API/Web_Animations_API) |
| 00GameDevs VFX Library | 3D rendering, shaders and effects | candidate | ◐ | Ready-made procedural 3D effects for Three.js scenes | [gamedevs-vfx](catalog/tools/gamedevs-vfx.json) | [00vchannel/00GameDevs-VFX-Library](https://github.com/00vchannel/00GameDevs-VFX-Library) |
| Babylon.js | 3D rendering, shaders and effects | catalogued | ✓ | Full web 3D engine with built-in PBR, post effects, physics and node materials | [babylon-js](catalog/tools/babylon-js.json) | [BabylonJS/Babylon.js](https://github.com/BabylonJS/Babylon.js) |
| Dawn Node WebGPU | 3D rendering, shaders and effects | candidate | ✓ | Node.js WebGPU binding for offscreen GPU rendering and compute | [dawn-node-webgpu](catalog/tools/dawn-node-webgpu.json) | [dawn-gpu/node-webgpu](https://github.com/dawn-gpu/node-webgpu) |
| Drei | 3D rendering, shaders and effects | catalogued | ✓ | Helper components for React Three Fiber: controls, loaders, text, environments | [drei](catalog/tools/drei.json) | [pmndrs/drei](https://github.com/pmndrs/drei) |
| f3d | 3D rendering, shaders and effects | candidate | ◐ | Headless 3D asset stills | [f3d](catalog/tools/f3d.json) | [f3d-app/f3d](https://github.com/f3d-app/f3d) |
| gl-react | 3D rendering, shaders and effects | catalogued | ✓ | React components that compose GLSL shaders as a node graph over textures | [gl-react](catalog/tools/gl-react.json) | [gre/gl-react](https://github.com/gre/gl-react) |
| gl-transitions | 3D rendering, shaders and effects | candidate | ◐ | GLSL image-transition shader collection | [gl-transitions](catalog/tools/gl-transitions.json) | [gl-transitions/gl-transitions](https://github.com/gl-transitions/gl-transitions) |
| glMatrix | 3D rendering, shaders and effects | candidate | ✓ | Vector and matrix utilities | [glmatrix](catalog/tools/glmatrix.json) | [toji/gl-matrix](https://github.com/toji/gl-matrix) |
| glslify | 3D rendering, shaders and effects | candidate | ✓ | GLSL modules and bundling | [glslify](catalog/tools/glslify.json) | [glslify/glslify](https://github.com/glslify/glslify) |
| glslViewer | 3D rendering, shaders and effects | candidate | ✓ | Headless GLSL renderer | [glslviewer](catalog/tools/glslviewer.json) | [patriciogonzalezvivo/glslViewer](https://github.com/patriciogonzalezvivo/glslViewer) |
| Intel Open Image Denoise | 3D rendering, shaders and effects | candidate | ◐ | Path-traced render denoiser | [open-image-denoise](catalog/tools/open-image-denoise.json) | [RenderKit/oidn](https://github.com/RenderKit/oidn) |
| librashader | 3D rendering, shaders and effects | candidate | ◐ | Apply RetroArch slang shader presets (CRT, scanline) to images headlessly | [librashader](catalog/tools/librashader.json) | [SnowflakePowered/librashader](https://github.com/SnowflakePowered/librashader) |
| Mitsuba 3 | 3D rendering, shaders and effects | candidate | ◐ | Python physically based path tracer with scalar CPU variants, fixed spp and seed, built-in scenes | [mitsuba-3](catalog/tools/mitsuba-3.json) | [mitsuba-renderer/mitsuba3](https://github.com/mitsuba-renderer/mitsuba3) |
| Molecular Nodes | 3D rendering, shaders and effects | candidate | ✓ | Molecules and MD trajectories in Blender | [molecular-nodes](catalog/tools/molecular-nodes.json) | [BradyAJohnston/MolecularNodes](https://github.com/BradyAJohnston/MolecularNodes) |
| MuTracer | 3D rendering, shaders and effects | candidate | ◐ | Path traces a Three.js scene in the browser | [mutracer](catalog/tools/mutracer.json) | [pissang/mutracer](https://github.com/pissang/mutracer) |
| OGL | 3D rendering, shaders and effects | catalogued | ✓ | Tiny zero-dependency WebGL library with a Three.js-like API, about 29 KB | [ogl](catalog/tools/ogl.json) | [oframe/ogl](https://github.com/oframe/ogl) |
| PixiJS Filters | 3D rendering, shaders and effects | catalogued | ✓ | Community filter pack for PixiJS: glow, bloom, shockwave, CRT and more | [pixijs-filters](catalog/tools/pixijs-filters.json) | [pixijs/filters](https://github.com/pixijs/filters) |
| PlayCanvas Engine | 3D rendering, shaders and effects | catalogued | ✓ | Open-source web 3D engine usable standalone; strong glTF and Gaussian splat support | [playcanvas-engine](catalog/tools/playcanvas-engine.json) | [playcanvas/engine](https://github.com/playcanvas/engine) |
| postprocessing | 3D rendering, shaders and effects | catalogued | ✓ | pmndrs effects pipeline for Three.js: merged passes for bloom, DOF, SMAA, SSAO | [postprocessing](catalog/tools/postprocessing.json) | [pmndrs/postprocessing](https://github.com/pmndrs/postprocessing) |
| pygfx | 3D rendering, shaders and effects | catalogued | ✓ | Python scene-graph 3D renderer on wgpu (Metal on macOS) with an offscreen canvas | [pygfx](catalog/tools/pygfx.json) | [pygfx/pygfx](https://github.com/pygfx/pygfx) |
| PyVista | 3D rendering, shaders and effects | catalogued | ✓ | Pythonic VTK wrapper that renders meshes off-screen to PNG with numpy image access | [pyvista](catalog/tools/pyvista.json) | [pyvista/pyvista](https://github.com/pyvista/pyvista) |
| React Three Fiber | 3D rendering, shaders and effects | catalogued | ✓ | React renderer for Three.js: declarative JSX scenes with hooks for the frame loop | [react-three-fiber](catalog/tools/react-three-fiber.json) | [pmndrs/react-three-fiber](https://github.com/pmndrs/react-three-fiber) |
| react-three/postprocessing | 3D rendering, shaders and effects | catalogued | ✓ | Declarative post effects (bloom, DOF, SSAO, LUTs) for R3F, wrapping postprocessing | [react-three-postprocessing](catalog/tools/react-three-postprocessing.json) | [pmndrs/react-postprocessing](https://github.com/pmndrs/react-postprocessing) |
| regl | 3D rendering, shaders and effects | catalogued | ✓ | Functional WebGL: declarative draw commands with state as data | [regl](catalog/tools/regl.json) | [regl-project/regl](https://github.com/regl-project/regl) |
| shaders-smaa (glsl-smaa, wgsl-smaa) | 3D rendering, shaders and effects | catalogued | ✓ | SMAA antialiasing passes as GLSL and WGSL shader strings for raw WebGL and WebGPU renderers | [shaders-smaa](catalog/tools/shaders-smaa.json) | [dmnsgn/shaders-smaa](https://github.com/dmnsgn/shaders-smaa) |
| shaders-tone-map | 3D rendering, shaders and effects | candidate | ◐ | GLSL and WGSL tone mappers | [shaders-tone-map](catalog/tools/shaders-tone-map.json) | [dmnsgn/shaders-tone-map](https://github.com/dmnsgn/shaders-tone-map) |
| Spark | 3D rendering, shaders and effects | catalogued | ✓ | three.js renderer for 3D Gaussian splats (PLY, SPZ, SPLAT, KSPLAT, SOG) as an ordinary Object3D | [spark-splats](catalog/tools/spark-splats.json) | [sparkjsdev/spark](https://github.com/sparkjsdev/spark) |
| Three.js | 3D rendering, shaders and effects | core | ✓ | Browser 3D rendered once per seek with alpha: product shots, hero objects, camera moves | [three-js](catalog/tools/three-js.json) | [mrdoob/three.js](https://github.com/mrdoob/three.js) |
| Three.js Shading Language | 3D rendering, shaders and effects | catalogued | ✓ | Node-based shader authoring in JavaScript that compiles to WGSL or GLSL | [three-js-shading-language](catalog/tools/three-js-shading-language.json) | [mrdoob/three.js](https://github.com/mrdoob/three.js) |
| THREE.MeshLine | 3D rendering, shaders and effects | catalogued | ✓ | Thick camera-facing lines for Three.js; npm three.meshline, pmndrs fork is meshline | [three-meshline](catalog/tools/three-meshline.json) | [spite/THREE.MeshLine](https://github.com/spite/THREE.MeshLine) |
| three.quarks | 3D rendering, shaders and effects | catalogued | ✓ | Particle and VFX emitters for three.js; seek by replaying fixed steps with a seeded Math.random | [three-quarks](catalog/tools/three-quarks.json) | [Alchemist0823/three.quarks](https://github.com/Alchemist0823/three.quarks) |
| Troika Three Text | 3D rendering, shaders and effects | catalogued | ✓ | SDF text meshes for Three.js with font loading and Web Worker typesetting | [troika-three-text](catalog/tools/troika-three-text.json) | [protectwise/troika](https://github.com/protectwise/troika) |
| TWGL | 3D rendering, shaders and effects | catalogued | ✓ | Tiny WebGL helper: programs, buffers, uniforms and framebuffers with less boilerplate | [twgl](catalog/tools/twgl.json) | [greggman/twgl.js](https://github.com/greggman/twgl.js) |
| TypeGPU | 3D rendering, shaders and effects | candidate | ✓ | Typed WebGPU toolkit: TypeScript shader functions and typed buffers that resolve to WGSL | [typegpu](catalog/tools/typegpu.json) | [software-mansion/TypeGPU](https://github.com/software-mansion/TypeGPU) |
| vedo | 3D rendering, shaders and effects | catalogued | ✓ | Scientific 3D visualisation and analysis with VTK and NumPy | [vedo](catalog/tools/vedo.json) | [marcomusy/vedo](https://github.com/marcomusy/vedo) |
| vtk.js | 3D rendering, shaders and effects | catalogued | ✓ | Kitware's VTK for the browser: volumes, meshes, medical and scientific rendering | [vtk-js](catalog/tools/vtk-js.json) | [Kitware/vtk-js](https://github.com/Kitware/vtk-js) |
| WebGL | 3D rendering, shaders and effects | catalogued | ✓ | GPU 3D and shader API (WebGL 1 and 2) beneath Three.js, PixiJS and most canvas libraries | [webgl](catalog/tools/webgl.json) | [Website](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API) |
| WebGPU | 3D rendering, shaders and effects | catalogued | ✓ | Modern GPU and compute API with WGSL; Chromium coverage varies by OS and needs checking | [webgpu](catalog/tools/webgpu.json) | [Website](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) |
| ArchLang | Vector, typography, diagrams and stills | candidate | ◐ | Compiles text floor plans to dimensioned SVG, PNG, PDF or DXF | [archlang](catalog/tools/archlang.json) | [ChanMeng666/archlang](https://github.com/ChanMeng666/archlang) |
| AutoTrace | Vector, typography, diagrams and stills | candidate | ✓ | Bitmap to SVG tracing, outline or centerline strokes | [autotrace](catalog/tools/autotrace.json) | [autotrace/autotrace](https://github.com/autotrace/autotrace) |
| BudouX | Vector, typography, diagrams and stills | candidate | ✓ | CJK and Thai phrase line breaks | [budoux](catalog/tools/budoux.json) | [google/budoux](https://github.com/google/budoux) |
| bwip-js | Vector, typography, diagrams and stills | candidate | ✓ | QR codes and barcodes to SVG | [bwip-js](catalog/tools/bwip-js.json) | [metafloor/bwip-js](https://github.com/metafloor/bwip-js) |
| CeTZ | Vector, typography, diagrams and stills | candidate | ◐ | TikZ-style drawing in Typst | [cetz](catalog/tools/cetz.json) | [cetz-package/cetz](https://github.com/cetz-package/cetz) |
| Clipper2 | Vector, typography, diagrams and stills | catalogued | ✓ | Robust 2D polygon booleans, offsetting and triangulation; Node via the clipper2-wasm port | [clipper2](catalog/tools/clipper2.json) | [ErikSom/Clipper2-WASM](https://github.com/ErikSom/Clipper2-WASM) |
| Coldtype | Vector, typography, diagrams and stills | candidate | ◐ | Kinetic display type from Python, frame by frame | [coldtype](catalog/tools/coldtype.json) | [coldtype/coldtype](https://github.com/coldtype/coldtype) |
| D2 | Vector, typography, diagrams and stills | candidate | ✓ | Text-to-diagram CLI | [d2](catalog/tools/d2.json) | [terrastruct/d2](https://github.com/terrastruct/d2) |
| D3 | Vector, typography, diagrams and stills | catalogued | ✓ | Data-driven scales, layouts and shapes; use its geometry, not its transitions | [d3](catalog/tools/d3.json) | [d3/d3](https://github.com/d3/d3) |
| d3-cloud | Vector, typography, diagrams and stills | candidate | ✓ | Word-cloud layout positions | [d3-cloud](catalog/tools/d3-cloud.json) | [jasondavies/d3-cloud](https://github.com/jasondavies/d3-cloud) |
| DrawBot | Vector, typography, diagrams and stills | candidate | ✓ | macOS Python type drawing | [drawbot](catalog/tools/drawbot.json) | [typemytype/drawbot](https://github.com/typemytype/drawbot) |
| drawsvg | Vector, typography, diagrams and stills | candidate | ✓ | Python library for generating editable SVG drawings and animations | [drawsvg](catalog/tools/drawsvg.json) | [tangled.org/cduck.me/drawsvg](https://tangled.org/cduck.me/drawsvg) |
| elkjs | Vector, typography, diagrams and stills | candidate | ◐ | Graph layout coordinates, ports | [elkjs](catalog/tools/elkjs.json) | [kieler/elkjs](https://github.com/kieler/elkjs) |
| fontkit | Vector, typography, diagrams and stills | candidate | ◐ | Font inspection and layout in JS | [fontkit](catalog/tools/fontkit.json) | [foliojs/fontkit](https://github.com/foliojs/fontkit) |
| Fontspector | Vector, typography, diagrams and stills | candidate | ◐ | Font QA checks | [fontspector](catalog/tools/fontspector.json) | [fonttools/fontspector](https://github.com/fonttools/fontspector) |
| fonttools | Vector, typography, diagrams and stills | candidate | ✓ | Font subsetting and instancing | [fonttools](catalog/tools/fonttools.json) | [fonttools/fonttools](https://github.com/fonttools/fonttools) |
| freeze | Vector, typography, diagrams and stills | candidate | ✓ | Code and terminal stills | [freeze](catalog/tools/freeze.json) | [charmbracelet/freeze](https://github.com/charmbracelet/freeze) |
| GDAL | Vector, typography, diagrams and stills | candidate | ✓ | Geospatial CLI suite that reprojects, clips and converts raster and vector map data | [gdal](catalog/tools/gdal.json) | [OSGeo/gdal](https://github.com/OSGeo/gdal) |
| git-sim | Vector, typography, diagrams and stills | candidate | ◐ | Commit-graph pictures of one Git command | [git-sim](catalog/tools/git-sim.json) | [initialcommit-com/git-sim](https://github.com/initialcommit-com/git-sim) |
| Graphviz | Vector, typography, diagrams and stills | catalogued | ✓ | DOT graph layout to SVG/PNG from one native binary; automatic layout | [graphviz](catalog/tools/graphviz.json) | [gitlab.com/graphviz/graphviz](https://gitlab.com/graphviz/graphviz) |
| Griffo | Vector, typography, diagrams and stills | candidate | ✓ | Splits titles into letters without losing kerning | [griffo](catalog/tools/griffo.json) | [dimicx/griffo](https://github.com/dimicx/griffo) |
| HarfBuzz utilities | Vector, typography, diagrams and stills | candidate | ✓ | Text shaping ground truth | [harfbuzz](catalog/tools/harfbuzz.json) | [harfbuzz/harfbuzz](https://github.com/harfbuzz/harfbuzz) |
| harfbuzzjs | Vector, typography, diagrams and stills | candidate | ✓ | In-process HarfBuzz shaping (WASM) | [harfbuzzjs](catalog/tools/harfbuzzjs.json) | [harfbuzz/harfbuzzjs](https://github.com/harfbuzz/harfbuzzjs) |
| heerich | Vector, typography, diagrams and stills | candidate | ✓ | JavaScript voxel scene engine with SVG output | [heerich](catalog/tools/heerich.json) | [meodai/heerich](https://github.com/meodai/heerich) |
| Hyphenopoly | Vector, typography, diagrams and stills | catalogued | ✓ | TeX-pattern hyphenation: soft hyphens inserted into strings in Node and the browser | [hyphenopoly](catalog/tools/hyphenopoly.json) | [mnater/Hyphenopoly](https://github.com/mnater/Hyphenopoly) |
| isometric (@elchininet/isometric) | Vector, typography, diagrams and stills | candidate | ✓ | Flat isometric SVG scenes from planes, paths and text, built in code | [isometric-js](catalog/tools/isometric-js.json) | [elchininet/isometric](https://github.com/elchininet/isometric) |
| LikeC4 | Vector, typography, diagrams and stills | candidate | ◐ | Derives several matching architecture diagrams from one text model | [likec4](catalog/tools/likec4.json) | [likec4/likec4](https://github.com/likec4/likec4) |
| Maker.js | Vector, typography, diagrams and stills | candidate | ✓ | Parametric 2D line models in Node with union and outline offset, exported to SVG and DXF | [makerjs](catalog/tools/makerjs.json) | [microsoft/maker.js](https://github.com/microsoft/maker.js) |
| markmap | Vector, typography, diagrams and stills | candidate | ◐ | Markdown outline to mind map | [markmap](catalog/tools/markmap.json) | [markmap/markmap](https://github.com/markmap/markmap) |
| MathJax | Vector, typography, diagrams and stills | catalogued | ✓ | TeX, MathML or AsciiMath to self-contained SVG equations in Node, no browser or LaTeX | [mathjax](catalog/tools/mathjax.json) | [mathjax/MathJax-src](https://github.com/mathjax/MathJax-src) |
| Mermaid CLI | Vector, typography, diagrams and stills | catalogued | ✓ | Text diagrams (flowchart, sequence, gantt) to SVG/PNG via headless Chromium | [mermaid-cli](catalog/tools/mermaid-cli.json) | [mermaid-js/mermaid-cli](https://github.com/mermaid-js/mermaid-cli) |
| mermaid-rs-renderer | Vector, typography, diagrams and stills | candidate | ✓ | Native Rust Mermaid diagram renderer | [mermaid-rs-renderer](catalog/tools/mermaid-rs-renderer.json) | [1jehuang/mermaid-rs-renderer](https://github.com/1jehuang/mermaid-rs-renderer) |
| monobit | Vector, typography, diagrams and stills | candidate | ◐ | Converts bitmap fonts between formats and to PNG glyph sheets | [monobit](catalog/tools/monobit.json) | [robhagemans/monobit](https://github.com/robhagemans/monobit) |
| msdfgen | Vector, typography, diagrams and stills | catalogued | ✓ | Signed distance-field generation | [msdfgen](catalog/tools/msdfgen.json) | [Chlumsky/msdfgen](https://github.com/Chlumsky/msdfgen) |
| opentype.js | Vector, typography, diagrams and stills | catalogued | ✓ | Parse fonts to glyph outlines and SVG path data; text without installed fonts | [opentype-js](catalog/tools/opentype-js.json) | [opentypejs/opentype.js](https://github.com/opentypejs/opentype.js) |
| Palt Typesetting | Vector, typography, diagrams and stills | candidate | ◐ | Japanese and Latin typesetting markup: thin spaces at script boundaries, word-break spans, palt CSS | [palt-typesetting](catalog/tools/palt-typesetting.json) | [yamatoiizuka/palt-typesetting](https://github.com/yamatoiizuka/palt-typesetting) |
| Penrose | Vector, typography, diagrams and stills | catalogued | ✓ | Domain, Substance and Style programs to optimised SVG diagrams of sets, geometry and concepts | [penrose](catalog/tools/penrose.json) | [penrose/penrose](https://github.com/penrose/penrose) |
| picosvg | Vector, typography, diagrams and stills | candidate | ◐ | Flatten SVG to filled paths | [picosvg](catalog/tools/picosvg.json) | [googlefonts/picosvg](https://github.com/googlefonts/picosvg) |
| Pikchr | Vector, typography, diagrams and stills | candidate | ✓ | PIC-like diagram script to SVG; every element placed by direction and distance, no auto-layout | [pikchr](catalog/tools/pikchr.json) | [pikchr.org/home](https://pikchr.org/home) |
| PlutoBook | Vector, typography, diagrams and stills | candidate | ◐ | HTML and CSS to PNG or PDF with no browser or JavaScript; Python wheel plutoprint | [plutobook](catalog/tools/plutobook.json) | [plutoprint/plutobook](https://github.com/plutoprint/plutobook) |
| Potrace | Vector, typography, diagrams and stills | catalogued | ✓ | Single-colour bitmap tracing to SVG paths; stable but unreleased since 2019 | [potrace](catalog/tools/potrace.json) | [Website](https://potrace.sourceforge.net/) |
| Pretext | Vector, typography, diagrams and stills | candidate | ✓ | Paragraph line breaks and widths for canvas and SVG scenes | [pretext](catalog/tools/pretext.json) | [chenglou/pretext](https://github.com/chenglou/pretext) |
| pseudo-localization | Vector, typography, diagrams and stills | candidate | ✓ | Pseudo-localise strings in Node to test text expansion, accents and RTL before translations exist | [pseudo-localization](catalog/tools/pseudo-localization.json) | [tryggvigy/pseudo-localization](https://github.com/tryggvigy/pseudo-localization) |
| railroad-diagrams | Vector, typography, diagrams and stills | candidate | ✓ | Grammar and command-syntax diagrams as SVG | [railroad-diagrams](catalog/tools/railroad-diagrams.json) | [tabatkins/railroad-diagrams](https://github.com/tabatkins/railroad-diagrams) |
| reladraw | Vector, typography, diagrams and stills | candidate | ✓ | Text diagram language with author-placed, relative layout; SVG out | [reladraw](catalog/tools/reladraw.json) | [reladraw/reladraw](https://github.com/reladraw/reladraw) |
| resvg | Vector, typography, diagrams and stills | catalogued | ✓ | Static SVG rasterisation | [resvg](catalog/tools/resvg.json) | [linebender/resvg](https://github.com/linebender/resvg) |
| Satori | Vector, typography, diagrams and stills | catalogued | ✓ | React-style flexbox layout to SVG without a browser; pairs with resvg for PNG | [satori](catalog/tools/satori.json) | [vercel/satori](https://github.com/vercel/satori) |
| Schemdraw | Vector, typography, diagrams and stills | candidate | ✓ | Electrical circuit schematics from Python | [schemdraw](catalog/tools/schemdraw.json) | [cdelker/schemdraw](https://github.com/cdelker/schemdraw) |
| Shapely | Vector, typography, diagrams and stills | candidate | ✓ | Planar geometry in Python: Booleans, offsets, points along a line | [shapely](catalog/tools/shapely.json) | [shapely/shapely](https://github.com/shapely/shapely) |
| Spyrrow | Vector, typography, diagrams and stills | candidate |  | Packs irregular polygons into a fixed-height strip; positions only | [spyrrow](catalog/tools/spyrrow.json) | [PaulDL-RS/spyrrow](https://github.com/PaulDL-RS/spyrrow) |
| SVG | Vector, typography, diagrams and stills | core | ✓ | Dependency-free vector source for cards, logos and diagrams; rasterised by resvg or a browser | [svg](catalog/tools/svg.json) | [Website](https://developer.mozilla.org/en-US/docs/Web/SVG) |
| svg-path-commander | Vector, typography, diagrams and stills | catalogued | ✓ | SVG path-string maths in Node: normalise to cubics, transform, measure, no DOM | [svg-path-commander](catalog/tools/svg-path-commander.json) | [thednp/svg-path-commander](https://github.com/thednp/svg-path-commander) |
| SVG.js | Vector, typography, diagrams and stills | catalogued | ✓ | Chainable SVG construction in browser or Node; animation runner is not seekable | [svg-js](catalog/tools/svg-js.json) | [svgdotjs/svg.js](https://github.com/svgdotjs/svg.js) |
| Svgbob | Vector, typography, diagrams and stills | candidate | ◐ | ASCII art to SVG | [svgbob](catalog/tools/svgbob.json) | [ivanceras/svgbob](https://github.com/ivanceras/svgbob) |
| SVGO | Vector, typography, diagrams and stills | catalogued | ✓ | SVG optimisation; preserve IDs needed by animation | [svgo](catalog/tools/svgo.json) | [svg/svgo](https://github.com/svg/svgo) |
| svgpathtools | Vector, typography, diagrams and stills | candidate | ◐ | Python SVG path maths | [svgpathtools](catalog/tools/svgpathtools.json) | [mathandy/svgpathtools](https://github.com/mathandy/svgpathtools) |
| Swirly | Vector, typography, diagrams and stills | candidate |  | Marble diagrams of event streams from text, as SVG | [swirly](catalog/tools/swirly.json) | [timdp/swirly](https://github.com/timdp/swirly) |
| Takumi | Vector, typography, diagrams and stills | candidate | ◐ | JSX/HTML to raster without a browser | [takumi](catalog/tools/takumi.json) | [kane50613/takumi](https://github.com/kane50613/takumi) |
| Tegaki | Vector, typography, diagrams and stills | candidate | ◐ | Font text as handwriting strokes | [tegaki](catalog/tools/tegaki.json) | [gkurt/tegaki](https://github.com/gkurt/tegaki) |
| Typst | Vector, typography, diagrams and stills | candidate | ◐ | Programmable typesetting and vector export CLI | [typst](catalog/tools/typst.json) | [typst/typst](https://github.com/typst/typst) |
| Vello / vello_cpu | Vector, typography, diagrams and stills | candidate | ✓ | Rust 2D vector renderer: GPU (vello) and deterministic CPU (vello_cpu) paths | [vello](catalog/tools/vello.json) | [linebender/vello](https://github.com/linebender/vello) |
| vl-convert | Vector, typography, diagrams and stills | candidate | ✓ | Vega and Vega-Lite static export runtime | [vl-convert](catalog/tools/vl-convert.json) | [vega/vl-convert](https://github.com/vega/vl-convert) |
| VTracer | Vector, typography, diagrams and stills | candidate | ✓ | Colour tracing | [vtracer](catalog/tools/vtracer.json) | [visioncortex/vtracer](https://github.com/visioncortex/vtracer) |
| xyzrender | Vector, typography, diagrams and stills | candidate | ✓ | Molecular structures to vector SVG | [xyzrender](catalog/tools/xyzrender.json) | [aligfellow/xyzrender](https://github.com/aligfellow/xyzrender) |
| zpup (@zpup/core) | Vector, typography, diagrams and stills | candidate | ✓ | JSON-described pseudo-3D scenes rendered to flat SVG in Node | [zpup](catalog/tools/zpup.json) | [rxolve/zpup](https://github.com/rxolve/zpup) |
| ab-av1 | Video, capture and delivery | candidate | ✓ | VMAF-targeted CRF search | [ab-av1](catalog/tools/ab-av1.json) | [alexheretic/ab-av1](https://github.com/alexheretic/ab-av1) |
| asciinema agg | Video, capture and delivery | candidate | ✓ | Asciicast to GIF | [agg](catalog/tools/agg.json) | [asciinema/agg](https://github.com/asciinema/agg) |
| auto-editor | Video, capture and delivery | catalogued | ✓ | CLI that finds silent or static spans and exports the cuts as a timeline or rendered rough cut | [auto-editor](catalog/tools/auto-editor.json) | [WyattBlue/auto-editor](https://github.com/WyattBlue/auto-editor) |
| AXe | Video, capture and delivery | candidate |  | Scripted iOS Simulator input and capture | [axe-simulator](catalog/tools/axe-simulator.json) | [cameroncooke/AXe](https://github.com/cameroncooke/AXe) |
| Baguette | Video, capture and delivery | catalogued | ✓ | Apple Simulator control and capture CLI with multi-device orchestration | [baguette](catalog/tools/baguette.json) | [tddworks/baguette](https://github.com/tddworks/baguette) |
| canvas-record | Video, capture and delivery | catalogued | ✓ | Browser canvas recorder to MP4/WebM/GIF/frames via WebCodecs; real-time or stepped | [canvas-record](catalog/tools/canvas-record.json) | [dmnsgn/canvas-record](https://github.com/dmnsgn/canvas-record) |
| CCapture.js | Video, capture and delivery | catalogued | ✓ | Fixed-framerate canvas capture by hooking browser time; 2.x rewrite on WebCodecs | [ccapture-js](catalog/tools/ccapture-js.json) | [spite/ccapture.js](https://github.com/spite/ccapture.js) |
| Claude Real Video | Video, capture and delivery | catalogued | ✓ | Local video analysis CLI producing scene-aware keyframes and transcripts | [claude-real-video](catalog/tools/claude-real-video.json) | [HUANGCHIHHUNGLeo/claude-real-video](https://github.com/HUANGCHIHHUNGLeo/claude-real-video) |
| ColorVideoVDP | Video, capture and delivery | candidate | ◐ | HDR-aware perceptual video metric | [colorvideovdp](catalog/tools/colorvideovdp.json) | [gfxdisp/ColorVideoVDP](https://github.com/gfxdisp/ColorVideoVDP) |
| Dolly | Video, capture and delivery | candidate | ◐ | UI shots filmed by a virtual camera | [dolly](catalog/tools/dolly.json) | [0xBreadguy/dolly](https://github.com/0xBreadguy/dolly) |
| dovi_tool and hdr10plus_tool | Video, capture and delivery | candidate | ◐ | Rust CLIs for Dolby Vision RPU and HDR10+ dynamic metadata in HEVC streams | [dovi-tool](catalog/tools/dovi-tool.json) | [quietvoid/dovi_tool](https://github.com/quietvoid/dovi_tool) |
| FFmpeg / ffprobe | Video, capture and delivery | core | ✓ | Native encoding, muxing, filtergraphs, probing and sequence assembly; every renderer's delivery path | [ffmpeg-ffprobe](catalog/tools/ffmpeg-ffprobe.json) | [git.ffmpeg.org/ffmpeg.git](https://git.ffmpeg.org/ffmpeg.git) |
| ffmpeg-quality-metrics | Video, capture and delivery | candidate | ◐ | Per-frame PSNR, SSIM, VMAF | [ffmpeg-quality-metrics](catalog/tools/ffmpeg-quality-metrics.json) | [slhck/ffmpeg-quality-metrics](https://github.com/slhck/ffmpeg-quality-metrics) |
| ffmpeg.wasm | Video, capture and delivery | catalogued | ✓ | FFmpeg compiled to WebAssembly for in-browser transcodes; slower, size-limited | [ffmpeg-wasm](catalog/tools/ffmpeg-wasm.json) | [ffmpegwasm/ffmpeg.wasm](https://github.com/ffmpegwasm/ffmpeg.wasm) |
| Framefields | Video, capture and delivery | candidate | ✓ | Reference: TypeScript film renderer on native WebGPU, no browser, MP4 out | [framefields](catalog/tools/framefields.json) | [gatewai-dev/framefields](https://github.com/gatewai-dev/framefields) |
| Frames CLI | Video, capture and delivery | catalogued | ✓ | CLI for framing device screenshots and recordings with bezels | [frames-cli](catalog/tools/frames-cli.json) | [viticci/frames-cli](https://github.com/viticci/frames-cli) |
| frei0r | Video, capture and delivery | candidate | ✓ | Video effects | [frei0r](catalog/tools/frei0r.json) | [dyne/frei0r](https://github.com/dyne/frei0r) |
| gifski | Video, capture and delivery | catalogued | ✓ | Highest-quality GIF encoder from PNG frames or y4m; palette per frame, AGPL | [gifski](catalog/tools/gifski.json) | [ImageOptim/gifski](https://github.com/ImageOptim/gifski) |
| gopro-dashboard-overlay | Video, capture and delivery | candidate | ◐ | Python CLI that renders telemetry gauges and maps as video from GoPro metadata or a GPX or FIT track | [gopro-overlay](catalog/tools/gopro-overlay.json) | [time4tea/gopro-dashboard-overlay](https://github.com/time4tea/gopro-dashboard-overlay) |
| GPAC (MP4Box) | Video, capture and delivery | candidate | ◐ | Packages and inspects MP4, CMAF, DASH and HLS at box level | [gpac](catalog/tools/gpac.json) | [gpac/gpac](https://github.com/gpac/gpac) |
| grav1synth | Video, capture and delivery | candidate | ◐ | AV1 film grain table editor | [grav1synth](catalog/tools/grav1synth.json) | [rust-av/grav1synth](https://github.com/rust-av/grav1synth) |
| GStreamer | Video, capture and delivery | candidate | ◐ | Media pipeline framework and CLI | [gstreamer](catalog/tools/gstreamer.json) | [gitlab.freedesktop.org/gstreamer/gstreamer](https://gitlab.freedesktop.org/gstreamer/gstreamer) |
| Hyperframes | Video, capture and delivery | catalogued | ✓ | HTML-to-MP4 renderer seeking a paused timeline in headless Chrome; reference, not a VCR dependency | [hyperframes](catalog/tools/hyperframes.json) | [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) |
| libplacebo | Video, capture and delivery | candidate | ✓ | Video processing | [libplacebo](catalog/tools/libplacebo.json) | [code.videolan.org/videolan/libplacebo](https://code.videolan.org/videolan/libplacebo) |
| libultrahdr (ultrahdr_app) | Video, capture and delivery | candidate | ◐ | Ultra HDR JPEG encode and decode: SDR base plus gain map in one file | [libultrahdr](catalog/tools/libultrahdr.json) | [google/libultrahdr](https://github.com/google/libultrahdr) |
| Maestro | Video, capture and delivery | candidate |  | Scripted mobile UI flows | [maestro](catalog/tools/maestro.json) | [mobile-dev-inc/Maestro](https://github.com/mobile-dev-inc/Maestro) |
| Mediabunny | Video, capture and delivery | catalogued | ✓ | Pure-TypeScript media toolkit: read, write, convert, WebCodecs-backed; browser and Node | [mediabunny](catalog/tools/mediabunny.json) | [Vanilagy/mediabunny](https://github.com/Vanilagy/mediabunny) |
| Mediabunny server extension | Video, capture and delivery | catalogued | ✓ | Adds FFmpeg-backed codecs and hardware acceleration to Mediabunny in Node, Bun, Deno | [mediabunny-server-extension](catalog/tools/mediabunny-server-extension.json) | [Vanilagy/mediabunny](https://github.com/Vanilagy/mediabunny) |
| MediaConch | Video, capture and delivery | candidate | ◐ | Policy check for media deliverables | [mediaconch](catalog/tools/mediaconch.json) | [MediaArea/MediaConch_SourceCode](https://github.com/MediaArea/MediaConch_SourceCode) |
| MediaInfo | Video, capture and delivery | catalogued | ✓ | Media metadata | [mediainfo](catalog/tools/mediainfo.json) | [MediaArea/MediaInfo](https://github.com/MediaArea/MediaInfo) |
| MLT / melt | Video, capture and delivery | catalogued | ✓ | MLT multitrack framework with melt CLI and XML projects; the engine behind Kdenlive and Shotcut | [mlt-melt](catalog/tools/mlt-melt.json) | [mltframework/mlt](https://github.com/mltframework/mlt) |
| nakkash | Video, capture and delivery | candidate | ◐ | Motion graphics from a JSON scene, checked before rendering | [nakkash](catalog/tools/nakkash.json) | [lefinehq/nakkash](https://github.com/lefinehq/nakkash) |
| node-av | Video, capture and delivery | candidate | ✓ | Node.js FFmpeg bindings for in-process audio/video decoding, filtering and encoding | [node-av](catalog/tools/node-av.json) | [seydx/node-av](https://github.com/seydx/node-av) |
| ntsc-rs | Video, capture and delivery | candidate | ✓ | Analogue NTSC/VHS signal emulation | [ntsc-rs](catalog/tools/ntsc-rs.json) | [ntsc-rs/ntsc-rs](https://github.com/ntsc-rs/ntsc-rs) |
| Omakase Player | Video, capture and delivery | candidate | ✓ | Browser review player: frame-index seeks, timeline, markers; a candidate base for review pages | [omakase-player](catalog/tools/omakase-player.json) | [byomakase/omakase-player](https://github.com/byomakase/omakase-player) |
| Open Assets | Video, capture and delivery | candidate | ✓ | Store screenshot sets from HTML | [open-assets](catalog/tools/open-assets.json) | [Parra-Inc/open-assets](https://github.com/Parra-Inc/open-assets) |
| OpenTimelineIO | Video, capture and delivery | catalogued | ✓ | Timeline exchange | [opentimelineio](catalog/tools/opentimelineio.json) | [AcademySoftwareFoundation/OpenTimelineIO](https://github.com/AcademySoftwareFoundation/OpenTimelineIO) |
| Playwright | Video, capture and delivery | catalogued | ✓ | Headless browser automation; the capture route for every browser-rendered toolkit | [playwright](catalog/tools/playwright.json) | [microsoft/playwright](https://github.com/microsoft/playwright) |
| PyAV | Video, capture and delivery | candidate | ✓ | In-process FFmpeg for Python | [pyav](catalog/tools/pyav.json) | [PyAV-Org/PyAV](https://github.com/PyAV-Org/PyAV) |
| PySceneDetect | Video, capture and delivery | catalogued | ✓ | Shot boundary detection CLI and Python library over OpenCV; splits video via FFmpeg | [pyscenedetect](catalog/tools/pyscenedetect.json) | [Breakthrough/PySceneDetect](https://github.com/Breakthrough/PySceneDetect) |
| PySeq | Video, capture and delivery | candidate | ◐ | Python library and CLI that lists numbered frame files as ranges with missing frames | [pyseq](catalog/tools/pyseq.json) | [rsgalloway/pyseq](https://github.com/rsgalloway/pyseq) |
| scrcpy | Video, capture and delivery | candidate | ◐ | Mirrors and records an Android device or emulator screen to MP4 over adb | [scrcpy](catalog/tools/scrcpy.json) | [Genymobile/scrcpy](https://github.com/Genymobile/scrcpy) |
| SnapshotPreviews | Video, capture and delivery | candidate |  | Renders an app's Xcode previews to PNG through xcodebuild test | [snapshot-previews](catalog/tools/snapshot-previews.json) | [getsentry/SnapshotPreviews](https://github.com/getsentry/SnapshotPreviews) |
| supercut | Video, capture and delivery | candidate |  | Films a running web app from a JSON recipe and renders a staged product video | [supercut](catalog/tools/supercut.json) | [Co-Messi/supercut](https://github.com/Co-Messi/supercut) |
| SVT-AV1 | Video, capture and delivery | candidate | ✓ | AV1 video encoder | [svt-av1](catalog/tools/svt-av1.json) | [gitlab.com/AOMediaCodec/SVT-AV1](https://gitlab.com/AOMediaCodec/SVT-AV1) |
| typed-ffmpeg | Video, capture and delivery | candidate | ✓ | Typed Python and experimental TypeScript APIs for building FFmpeg commands | [typed-ffmpeg](catalog/tools/typed-ffmpeg.json) | [lucemia/typed-ffmpeg](https://github.com/lucemia/typed-ffmpeg) |
| VapourSynth | Video, capture and delivery | candidate | ✓ | Video filtering | [vapoursynth](catalog/tools/vapoursynth.json) | [vapoursynth/vapoursynth](https://github.com/vapoursynth/vapoursynth) |
| VHS | Video, capture and delivery | candidate | ◐ | Scripted terminal recording and capture | [vhs](catalog/tools/vhs.json) | [charmbracelet/vhs](https://github.com/charmbracelet/vhs) |
| VMAF (libvmaf) | Video, capture and delivery | candidate | ✓ | Full-reference perceptual video quality measurement | [vmaf](catalog/tools/vmaf.json) | [Netflix/vmaf](https://github.com/Netflix/vmaf) |
| WebCodecs | Video, capture and delivery | catalogued | ✓ | Frame-exact browser video/audio encoders and decoders; pair with a muxer | [webcodecs](catalog/tools/webcodecs.json) | [Website](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API) |
| AnsiLove/C | Image processing and colour | candidate |  | Renders ANSI and text-mode art files to PNG with period fonts | [ansilove](catalog/tools/ansilove.json) | [ansilove/ansilove](https://github.com/ansilove/ansilove) |
| Caire | Image processing and colour | candidate | ◐ | Content-aware still resizing | [caire](catalog/tools/caire.json) | [esimov/caire](https://github.com/esimov/caire) |
| chaiNNer | Image processing and colour | candidate |  | Image graphs | [chainner](catalog/tools/chainner.json) | [chaiNNer-org/chaiNNer](https://github.com/chaiNNer-org/chaiNNer) |
| color-js | Image processing and colour | candidate | ✓ | JavaScript library | [color-js](catalog/tools/color-js.json) | [color-js/color.js](https://github.com/color-js/color.js) |
| Colour Science for Python | Image processing and colour | candidate | ◐ | Python colour-science library for conversions, models and colour-difference analysis | [colour-science](catalog/tools/colour-science.json) | [colour-science/colour](https://github.com/colour-science/colour) |
| ComfyUI | Image processing and colour | candidate | ✓ | Generative graphs | [comfyui](catalog/tools/comfyui.json) | [Comfy-Org/ComfyUI](https://github.com/Comfy-Org/ComfyUI) |
| Depth Anything V2 | Image processing and colour | candidate | ✓ | Monocular depth maps | [depth-anything-v2](catalog/tools/depth-anything-v2.json) | [DepthAnything/Depth-Anything-V2](https://github.com/DepthAnything/Depth-Anything-V2) |
| DepthFlow | Image processing and colour | candidate | ◐ | Still-to-parallax video | [depthflow](catalog/tools/depthflow.json) | [BrokenSource/DepthFlow](https://github.com/BrokenSource/DepthFlow) |
| dssim | Image processing and colour | candidate | ✓ | Perceptual still difference score | [dssim](catalog/tools/dssim.json) | [kornelski/dssim](https://github.com/kornelski/dssim) |
| exiftool | Image processing and colour | candidate | ✓ | Native Perl CLI or library | [exiftool](catalog/tools/exiftool.json) | [exiftool/exiftool](https://github.com/exiftool/exiftool) |
| Exiv2 | Image processing and colour | candidate | ✓ | C++ CLI and library for editing EXIF, IPTC, XMP and ICC image metadata | [exiv2](catalog/tools/exiv2.json) | [Exiv2/exiv2](https://github.com/Exiv2/exiv2) |
| G'MIC | Image processing and colour | catalogued | ✓ | CLI filter language with ~1000 procedural filters; stylised and generative looks | [g-mic](catalog/tools/g-mic.json) | [GreycLab/gmic](https://github.com/GreycLab/gmic) |
| gifsicle | Image processing and colour | candidate | ✓ | GIF optimisation | [gifsicle](catalog/tools/gifsicle.json) | [kohler/gifsicle](https://github.com/kohler/gifsicle) |
| GIMP batch | Image processing and colour | catalogued | ✓ | Headless GIMP via --batch and a selected interpreter; heavyweight, version-specific procedures | [gimp-batch](catalog/tools/gimp-batch.json) | [gitlab.gnome.org/GNOME/gimp](https://gitlab.gnome.org/GNOME/gimp) |
| Halftone Converter | Image processing and colour | candidate | ✓ | Python CLI that renders stills as halftone screens with set angles per CMYK plate | [halftone-converter](catalog/tools/halftone-converter.json) | [curegit/halftone-converter](https://github.com/curegit/halftone-converter) |
| HDRify | Image processing and colour | candidate | ◐ | Pure-JS EXR, HDR and gain maps | [hdrify](catalog/tools/hdrify.json) | [bhouston/hdrify](https://github.com/bhouston/hdrify) |
| iccDEV | Image processing and colour | candidate | ◐ | Validates ICC profiles and reads or embeds them in PNG and JPEG stills | [iccdev](catalog/tools/iccdev.json) | [InternationalColorConsortium/iccDEV](https://github.com/InternationalColorConsortium/iccDEV) |
| ImageMagick | Image processing and colour | catalogued | ◐ | Baseline CLI for image ops, montage, compare and inspection; the validated stills toolchain | [imagemagick](catalog/tools/imagemagick.json) | [ImageMagick/ImageMagick](https://github.com/ImageMagick/ImageMagick) |
| Jimp | Image processing and colour | catalogued | ✓ | Pure-JavaScript image manipulation, no native dependencies; slow but trivially portable | [jimp](catalog/tools/jimp.json) | [jimp-dev/jimp](https://github.com/jimp-dev/jimp) |
| Leonardo | Image processing and colour | candidate | ◐ | Contrast-targeted colour scales | [leonardo-contrast-colors](catalog/tools/leonardo-contrast-colors.json) | [adobe/leonardo](https://github.com/adobe/leonardo) |
| libavif (avifenc) | Image processing and colour | candidate | ◐ | AVIF stills and animation | [libavif](catalog/tools/libavif.json) | [AOMediaCodec/libavif](https://github.com/AOMediaCodec/libavif) |
| libheif | Image processing and colour | candidate | ◐ | HEIC and AVIF stills in and out | [libheif](catalog/tools/libheif.json) | [strukturag/libheif](https://github.com/strukturag/libheif) |
| libvips | Image processing and colour | candidate | ✓ | Streaming image processing library | [libvips](catalog/tools/libvips.json) | [libvips/libvips](https://github.com/libvips/libvips) |
| libwebp tools | Image processing and colour | candidate | ✓ | WebP stills and animation | [libwebp](catalog/tools/libwebp.json) | [chromium.googlesource.com/webm/libwebp](https://chromium.googlesource.com/webm/libwebp) |
| Material Color Utilities | Image processing and colour | candidate | ◐ | Full light and dark colour scheme from one seed colour or image | [material-color-utilities](catalog/tools/material-color-utilities.json) | [material-foundation/material-color-utilities](https://github.com/material-foundation/material-color-utilities) |
| MediaPipe | Image processing and colour | catalogued | ✓ | Vision and tracking | [mediapipe](catalog/tools/mediapipe.json) | [google-ai-edge/mediapipe](https://github.com/google-ai-edge/mediapipe) |
| NVIDIA FLIP | Image processing and colour | candidate | ✓ | Perceptual render difference maps | [nvidia-flip](catalog/tools/nvidia-flip.json) | [NVlabs/flip](https://github.com/NVlabs/flip) |
| odiff | Image processing and colour | candidate | ◐ | Pixel diff for frame checks | [odiff](catalog/tools/odiff.json) | [dmtrKovalenko/odiff](https://github.com/dmtrKovalenko/odiff) |
| OpenColorIO | Image processing and colour | catalogued | ✓ | Colour-management engine for ACES and config-driven transforms; library plus ocio* CLI utilities | [opencolorio](catalog/tools/opencolorio.json) | [AcademySoftwareFoundation/OpenColorIO](https://github.com/AcademySoftwareFoundation/OpenColorIO) |
| OpenCV.js | Image processing and colour | catalogued | ✓ | OpenCV compiled to WASM: feature detection, filtering, tracking, analysis in browser or Node | [opencv-js](catalog/tools/opencv-js.json) | [opencv/opencv](https://github.com/opencv/opencv) |
| OpenEXR (Python bindings and tools) | Image processing and colour | candidate | ✓ | Reference EXR library: write and read float multi-channel EXR from Python; header and check CLIs | [openexr](catalog/tools/openexr.json) | [AcademySoftwareFoundation/openexr](https://github.com/AcademySoftwareFoundation/openexr) |
| OpenImageIO / oiiotool | Image processing and colour | catalogued | ✓ | VFX-grade CLI for EXR, sequences and OCIO colour conversion; stack-based image operations | [openimageio-oiiotool](catalog/tools/openimageio-oiiotool.json) | [AcademySoftwareFoundation/OpenImageIO](https://github.com/AcademySoftwareFoundation/OpenImageIO) |
| oxipng | Image processing and colour | candidate | ✓ | Lossless PNG optimiser | [oxipng](catalog/tools/oxipng.json) | [oxipng/oxipng](https://github.com/oxipng/oxipng) |
| pixelsort | Image processing and colour | candidate | ✓ | Python pixel-sorting glitch effect for stills: interval functions, masks, angle, sort keys | [pixelsort](catalog/tools/pixelsort.json) | [satyarth/pixelsort](https://github.com/satyarth/pixelsort) |
| pngquant | Image processing and colour | candidate | ✓ | Lossy PNG quantisation | [pngquant](catalog/tools/pngquant.json) | [kornelski/pngquant](https://github.com/kornelski/pngquant) |
| Proper Pixel Art | Image processing and colour | candidate | ◐ | Recovers true-resolution pixel art from noisy, enlarged images | [proper-pixel-art](catalog/tools/proper-pixel-art.json) | [KennethJAllen/proper-pixel-art](https://github.com/KennethJAllen/proper-pixel-art) |
| RawTherapee CLI | Image processing and colour | catalogued | ✓ | Headless RAW development with .pp3 profiles; camera RAW to TIFF or PNG for the pipeline | [rawtherapee-cli](catalog/tools/rawtherapee-cli.json) | [RawTherapee/RawTherapee](https://github.com/RawTherapee/RawTherapee) |
| rawtoaces | Image processing and colour | candidate | ◐ | Camera RAW to ACES | [rawtoaces](catalog/tools/rawtoaces.json) | [AcademySoftwareFoundation/rawtoaces](https://github.com/AcademySoftwareFoundation/rawtoaces) |
| rclip | Image processing and colour | candidate | ✓ | Search local image folders by what they show | [rclip](catalog/tools/rclip.json) | [yurijmikhalevich/rclip](https://github.com/yurijmikhalevich/rclip) |
| Real-ESRGAN | Image processing and colour | candidate |  | Upscaling | [real-esrgan](catalog/tools/real-esrgan.json) | [xinntao/Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) |
| rembg | Image processing and colour | candidate | ✓ | Background removal | [rembg](catalog/tools/rembg.json) | [danielgatis/rembg](https://github.com/danielgatis/rembg) |
| SAM 2 | Image processing and colour | candidate | ◐ | Object masks carried through a video clip | [sam2](catalog/tools/sam2.json) | [facebookresearch/sam2](https://github.com/facebookresearch/sam2) |
| Segment Anything | Image processing and colour | candidate | ✓ | Segmentation | [segment-anything](catalog/tools/segment-anything.json) | [facebookresearch/segment-anything](https://github.com/facebookresearch/segment-anything) |
| Sharp | Image processing and colour | catalogued | ✓ | Fast Node image processing on libvips; resize, composite, convert with low memory | [sharp](catalog/tools/sharp.json) | [lovell/sharp](https://github.com/lovell/sharp) |
| Blender | Native applications and procedural tools | core | ✓ | Headless 3D rendering, Python scene build and compositing from the macOS app bundle | [blender](catalog/tools/blender.json) | [projects.blender.org/blender/blender](https://projects.blender.org/blender/blender) |
| build123d | Native applications and procedural tools | catalogued | ◐ | Python parametric CAD for precise product geometry and SVG technical projections | [build123d](catalog/tools/build123d.json) | [gumyr/build123d](https://github.com/gumyr/build123d) |
| fogleman/sdf | Native applications and procedural tools | candidate | ✓ | Python library for composing signed-distance fields and generating 3D meshes | [fogleman-sdf](catalog/tools/fogleman-sdf.json) | [fogleman/sdf](https://github.com/fogleman/sdf) |
| Godot | Native applications and procedural tools | catalogued | ✓ | Godot headless and --write-movie runs scripted scenes to frames or video, in 2D and 3D | [godot](catalog/tools/godot.json) | [godotengine/godot](https://github.com/godotengine/godot) |
| Gource | Native applications and procedural tools | candidate | ◐ | Animates commit history as a growing tree; writes a PPM frame stream | [gource](catalog/tools/gource.json) | [acaudwell/Gource](https://github.com/acaudwell/Gource) |
| Inkscape | Native applications and procedural tools | catalogued | ✓ | Command-line actions export and convert SVG and other vector source to PNG, PDF and plain SVG | [inkscape](catalog/tools/inkscape.json) | [gitlab.com/inkscape/inkscape](https://gitlab.com/inkscape/inkscape) |
| Manim Community | Native applications and procedural tools | catalogued | ✓ | Python scenes rendered by the manim CLI to video or PNG sequences for maths and diagram motion | [manim-community](catalog/tools/manim-community.json) | [ManimCommunity/manim](https://github.com/ManimCommunity/manim) |
| Natron | Native applications and procedural tools | candidate |  | Native node-based compositor | [natron](catalog/tools/natron.json) | [NatronGitHub/Natron](https://github.com/NatronGitHub/Natron) |
| occt-wasm | Native applications and procedural tools | catalogued | ✓ | OpenCascade CAD kernel in WebAssembly: exact solids, STEP/STL I/O and hidden-line SVG in Node | [occt-wasm](catalog/tools/occt-wasm.json) | [andymai/occt-wasm](https://github.com/andymai/occt-wasm) |
| OpenSCAD | Native applications and procedural tools | candidate | ◐ | Script-only solid modeller (CSG) with a headless CLI for STL, 3MF, SVG and PNG export | [openscad](catalog/tools/openscad.json) | [openscad/openscad](https://github.com/openscad/openscad) |
| POV-Ray | Native applications and procedural tools | catalogued | ✓ | povray renders text scene files and INI settings from the CLI; procedural ray tracing | [pov-ray](catalog/tools/pov-ray.json) | [POV-Ray/povray](https://github.com/POV-Ray/povray) |
| Synfig | Native applications and procedural tools | catalogued | ✓ | synfig CLI renders .sif and .sifz 2D vector animation projects to frames or video | [synfig](catalog/tools/synfig.json) | [synfig/synfig](https://github.com/synfig/synfig) |
| vpype | Native applications and procedural tools | catalogued | ✓ | Command-line pipelines that load, transform, optimise and write plotter-ready SVG paths | [vpype](catalog/tools/vpype.json) | [abey79/vpype](https://github.com/abey79/vpype) |
| vsketch | Native applications and procedural tools | catalogued | ✓ | Python sketches and the vsk CLI generate plotter-oriented line art as SVG | [vsketch](catalog/tools/vsketch.json) | [abey79/vsketch](https://github.com/abey79/vsketch) |
| Box2D v3 (box2d3-wasm) | Physics and simulation | candidate | ◐ | 2D rigid-body physics as WASM in Node, stepped at a fixed timestep and baked to per-frame positions | [box2d](catalog/tools/box2d.json) | [Birch-san/box2d3-wasm](https://github.com/Birch-san/box2d3-wasm) |
| Jolt Physics (JoltPhysics.js) | Physics and simulation | candidate | ◐ | Jolt rigid-body and soft-body physics as WASM in Node or the browser, stepped at a fixed timestep | [jolt-physics-js](catalog/tools/jolt-physics-js.json) | [jrouwe/JoltPhysics](https://github.com/jrouwe/JoltPhysics) |
| Matter.js | Physics and simulation | catalogued | ✓ | 2D rigid-body physics (JS); step it manually with a fixed delta to replay frames from t | [matter-js](catalog/tools/matter-js.json) | [liabru/matter-js](https://github.com/liabru/matter-js) |
| Newton | Physics and simulation | candidate | ✓ | Cloth, soft-body and MPM bakes | [newton-physics](catalog/tools/newton-physics.json) | [newton-physics/newton](https://github.com/newton-physics/newton) |
| NVIDIA Warp | Physics and simulation | candidate | ✓ | Python kernel framework for particle, field and geometry simulation, CPU on macOS | [nvidia-warp](catalog/tools/nvidia-warp.json) | [NVIDIA/warp](https://github.com/NVIDIA/warp) |
| PhiFlow | Physics and simulation | candidate | ◐ | Python grid-based smoke and fluid simulator, stepped in a loop so fields save per frame | [phiflow](catalog/tools/phiflow.json) | [tum-pbs/PhiFlow](https://github.com/tum-pbs/PhiFlow) |
| Pymunk | Physics and simulation | candidate | ✓ | Python 2D rigid-body physics engine with fixed-step simulation | [pymunk](catalog/tools/pymunk.json) | [viblo/pymunk](https://github.com/viblo/pymunk) |
| Rapier | Physics and simulation | catalogued | ✓ | Rust/WASM 2D and 3D physics with optional cross-platform determinism and world snapshots | [rapier](catalog/tools/rapier.json) | [dimforge/rapier](https://github.com/dimforge/rapier) |
| react-three/rapier | Physics and simulation | catalogued | ✓ | Rapier physics for R3F as components: bodies, colliders, joints, manual stepping | [react-three-rapier](catalog/tools/react-three-rapier.json) | [pmndrs/react-three-rapier](https://github.com/pmndrs/react-three-rapier) |
| REBOUND | Physics and simulation | candidate | ◐ | N-body gravity integrator | [rebound](catalog/tools/rebound.json) | [hannorein/rebound](https://github.com/hannorein/rebound) |
| recast-navigation-js | Physics and simulation | candidate | ◐ | Navmesh and crowd steering | [recast-navigation-js](catalog/tools/recast-navigation-js.json) | [isaac-mason/recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js) |
| SPlisHSPlasH + splashsurf | Physics and simulation | candidate | ◐ | SPH fluid simulator paired with splashsurf CLI/library for particle-to-mesh surface reconstruction | [splishsplash](catalog/tools/splishsplash.json) | [InteractiveComputerGraphics/SPlisHSPlasH](https://github.com/InteractiveComputerGraphics/SPlisHSPlasH) |
| abcMIDI | Audio, music and speech | candidate |  | Converts ABC text notation to MIDI files and back | [abcmidi](catalog/tools/abcmidi.json) | [sshlien/abcmidi](https://github.com/sshlien/abcmidi) |
| Ardour | Audio, music and speech | candidate |  | Audio workstation | [ardour](catalog/tools/ardour.json) | [Ardour/ardour](https://github.com/Ardour/ardour) |
| aubio | Audio, music and speech | candidate | ◐ | Onsets and pitch | [aubio](catalog/tools/aubio.json) | [aubio/aubio](https://github.com/aubio/aubio) |
| audiowaveform | Audio, music and speech | candidate | ◐ | Waveform data | [audiowaveform](catalog/tools/audiowaveform.json) | [bbc/audiowaveform](https://github.com/bbc/audiowaveform) |
| Beat This! | Audio, music and speech | candidate | ◐ | Beats and downbeats | [beat-this](catalog/tools/beat-this.json) | [CPJKU/beat_this](https://github.com/CPJKU/beat_this) |
| bibibobo | Audio, music and speech | candidate |  | Gibberish character voice from text, as WAV | [bibibobo](catalog/tools/bibibobo.json) | [hakihakii/bibibobo](https://github.com/hakihakii/bibibobo) |
| CLAP | Audio, music and speech | candidate |  | Plugin standard | [clap](catalog/tools/clap.json) | [free-audio/clap](https://github.com/free-audio/clap) |
| Csound | Audio, music and speech | candidate | ✓ | Audio synthesis | [csound](catalog/tools/csound.json) | [csound/csound](https://github.com/csound/csound) |
| ctc-forced-aligner | Audio, music and speech | candidate | ◐ | Align known text to audio with a CTC model, word-timed JSON | [ctc-forced-aligner](catalog/tools/ctc-forced-aligner.json) | [MahmoudAshraf97/ctc-forced-aligner](https://github.com/MahmoudAshraf97/ctc-forced-aligner) |
| DeepFilterNet | Audio, music and speech | candidate | ◐ | Speech noise suppression (48 kHz) | [deepfilternet](catalog/tools/deepfilternet.json) | [Rikorose/DeepFilterNet](https://github.com/Rikorose/DeepFilterNet) |
| Demucs | Audio, music and speech | candidate | ✓ | Source separation | [demucs](catalog/tools/demucs.json) | [facebookresearch/demucs](https://github.com/facebookresearch/demucs) |
| Echogarden | Audio, music and speech | candidate | ◐ | Node speech toolkit: forced alignment of a known transcript, TTS, recognition; writes SRT/VTT/JSON | [echogarden](catalog/tools/echogarden.json) | [echogarden-project/echogarden](https://github.com/echogarden-project/echogarden) |
| Essentia | Audio, music and speech | candidate | ◐ | Audio features | [essentia](catalog/tools/essentia.json) | [MTG/essentia](https://github.com/MTG/essentia) |
| ffmpeg-normalize | Audio, music and speech | candidate | ✓ | Audio loudness normalisation CLI | [ffmpeg-normalize](catalog/tools/ffmpeg-normalize.json) | [slhck/ffmpeg-normalize](https://github.com/slhck/ffmpeg-normalize) |
| FluidSynth | Audio, music and speech | candidate | ◐ | MIDI synthesis | [fluidsynth](catalog/tools/fluidsynth.json) | [FluidSynth/fluidsynth](https://github.com/FluidSynth/fluidsynth) |
| isobar | Audio, music and speech | candidate | ◐ | Pattern-based MIDI generation | [isobar](catalog/tools/isobar.json) | [ideoforms/isobar](https://github.com/ideoforms/isobar) |
| jsfxr | Audio, music and speech | candidate | ◐ | Parametric UI sound effects | [jsfxr](catalog/tools/jsfxr.json) | [chr15m/jsfxr](https://github.com/chr15m/jsfxr) |
| Kokoro (kokoro-onnx) | Audio, music and speech | candidate | ◐ | Local neural text-to-speech runtime | [kokoro-onnx](catalog/tools/kokoro-onnx.json) | [thewh1teagle/kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) |
| libopenmpt / openmpt123 | Audio, music and speech | candidate | ◐ | Tracker modules to WAV | [libopenmpt](catalog/tools/libopenmpt.json) | [OpenMPT/openmpt](https://github.com/OpenMPT/openmpt) |
| librosa | Audio, music and speech | candidate | ◐ | Rhythm and spectra | [librosa](catalog/tools/librosa.json) | [librosa/librosa](https://github.com/librosa/librosa) |
| libsonare | Audio, music and speech | candidate | ✓ | Beat, onset and loudness analysis | [libsonare](catalog/tools/libsonare.json) | [libraz/libsonare](https://github.com/libraz/libsonare) |
| LMMS | Audio, music and speech | candidate |  | Music workstation | [lmms](catalog/tools/lmms.json) | [LMMS/lmms](https://github.com/LMMS/lmms) |
| LV2 | Audio, music and speech | catalogued | ✓ | Plugin standard | [lv2](catalog/tools/lv2.json) | [lv2/lv2](https://github.com/lv2/lv2) |
| Magenta Studio | Audio, music and speech | candidate |  | MIDI variants | [magenta-studio](catalog/tools/magenta-studio.json) | [magenta/magenta-studio](https://github.com/magenta/magenta-studio) |
| Meyda | Audio, music and speech | catalogued | ✓ | Audio features | [meyda](catalog/tools/meyda.json) | [meyda/meyda](https://github.com/meyda/meyda) |
| Mido | Audio, music and speech | catalogued | ✓ | MIDI processing | [mido](catalog/tools/mido.json) | [mido/mido](https://github.com/mido/mido) |
| Montreal Forced Aligner | Audio, music and speech | candidate | ✓ | Kaldi CLI that aligns a known transcript to speech: word and phone timings as JSON or TextGrid | [montreal-forced-aligner](catalog/tools/montreal-forced-aligner.json) | [MontrealCorpusTools/Montreal-Forced-Aligner](https://github.com/MontrealCorpusTools/Montreal-Forced-Aligner) |
| music21 | Audio, music and speech | catalogued | ✓ | Music analysis | [music21](catalog/tools/music21.json) | [cuthbertLab/music21](https://github.com/cuthbertLab/music21) |
| node-web-audio-api | Audio, music and speech | candidate | ✓ | Web Audio graphs rendered inside Node | [node-web-audio-api](catalog/tools/node-web-audio-api.json) | [ircam-ismm/node-web-audio-api](https://github.com/ircam-ismm/node-web-audio-api) |
| OpenSheetMusicDisplay | Audio, music and speech | catalogued | ✓ | MusicXML scores to SVG notation in Node (with jsdom) or a browser, VexFlow-based | [opensheetmusicdisplay](catalog/tools/opensheetmusicdisplay.json) | [opensheetmusicdisplay/opensheetmusicdisplay](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay) |
| Pedalboard | Audio, music and speech | candidate | ◐ | Audio effects | [pedalboard](catalog/tools/pedalboard.json) | [spotify/pedalboard](https://github.com/spotify/pedalboard) |
| Piper (piper1-gpl) | Audio, music and speech | candidate | ◐ | Local neural text-to-speech engine | [piper](catalog/tools/piper.json) | [OHF-Voice/piper1-gpl](https://github.com/OHF-Voice/piper1-gpl) |
| plinkfx | Audio, music and speech | candidate | ◐ | CC0 procedural sound effects | [plinkfx](catalog/tools/plinkfx.json) | [maximilianfeix/plinkfx](https://github.com/maximilianfeix/plinkfx) |
| Pocket TTS | Audio, music and speech | candidate | ✓ | CPU speech in seven languages, with a voice from a sample | [pocket-tts](catalog/tools/pocket-tts.json) | [kyutai-labs/pocket-tts](https://github.com/kyutai-labs/pocket-tts) |
| pretty_midi | Audio, music and speech | candidate | ✓ | MIDI processing | [pretty-midi](catalog/tools/pretty-midi.json) | [craffel/pretty-midi](https://github.com/craffel/pretty-midi) |
| Pure Data | Audio, music and speech | candidate | ✓ | Audio programming | [pure-data](catalog/tools/pure-data.json) | [pure-data/pure-data](https://github.com/pure-data/pure-data) |
| Rhubarb Lip Sync | Audio, music and speech | candidate |  | Audio-to-mouth-shape timing CLI | [rhubarb-lip-sync](catalog/tools/rhubarb-lip-sync.json) | [DanielSWolf/rhubarb-lip-sync](https://github.com/DanielSWolf/rhubarb-lip-sync) |
| Rubber Band | Audio, music and speech | candidate | ✓ | Time stretch | [rubber-band](catalog/tools/rubber-band.json) | [code.breakfastquay.com/projects/rubberband](https://code.breakfastquay.com/projects/rubberband) |
| Silero VAD | Audio, music and speech | candidate | ◐ | Speech start and end times without a transcript | [silero-vad](catalog/tools/silero-vad.json) | [snakers4/silero-vad](https://github.com/snakers4/silero-vad) |
| Sonic Annotator | Audio, music and speech | candidate | ✓ | Audio annotation | [sonic-annotator](catalog/tools/sonic-annotator.json) | [sonic-visualiser/sonic-annotator](https://github.com/sonic-visualiser/sonic-annotator) |
| SoX | Audio, music and speech | candidate | ✓ | Audio processing | [sox](catalog/tools/sox.json) | [sourceforge.net/p/sox/code/ci/master/tree](https://sourceforge.net/p/sox/code/ci/master/tree/) |
| spessasynth_core | Audio, music and speech | candidate | ✓ | SoundFont MIDI render in JS | [spessasynth-core](catalog/tools/spessasynth-core.json) | [spessasus/spessasynth_core](https://github.com/spessasus/spessasynth_core) |
| SuperCollider | Audio, music and speech | candidate | ◐ | Audio synthesis | [supercollider](catalog/tools/supercollider.json) | [supercollider/supercollider](https://github.com/supercollider/supercollider) |
| Surge XT | Audio, music and speech | candidate |  | Synthesizer | [surge-xt](catalog/tools/surge-xt.json) | [surge-synthesizer/surge](https://github.com/surge-synthesizer/surge) |
| SwiftF0 | Audio, music and speech | candidate | ◐ | Learned pitch tracking | [swift-f0](catalog/tools/swift-f0.json) | [lars76/swift-f0](https://github.com/lars76/swift-f0) |
| syncalong | Audio, music and speech | candidate |  | Aligns supplied lyrics or transcript text to audio and emits LRC timing | [syncalong](catalog/tools/syncalong.json) | [wickeddoc/syncalong](https://github.com/wickeddoc/syncalong) |
| Tone.js | Audio, music and speech | catalogued | ✓ | Web Audio framework for synths, sequencing and effects; Tone.Offline renders faster than real time | [tone-js](catalog/tools/tone-js.json) | [Tonejs/Tone.js](https://github.com/Tonejs/Tone.js) |
| Verovio | Audio, music and speech | catalogued | ✓ | MEI, MusicXML, Humdrum and ABC scores engraved to SVG with a native CLI, Python or WASM | [verovio](catalog/tools/verovio.json) | [rism-digital/verovio](https://github.com/rism-digital/verovio) |
| Web Audio API | Audio, music and speech | catalogued | ✓ | Browser audio graph; OfflineAudioContext renders deterministic audio faster than real time | [web-audio](catalog/tools/web-audio.json) | [Website](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API) |
| whisper.cpp | Audio, music and speech | candidate | ✓ | Speech to text | [whisper-cpp](catalog/tools/whisper-cpp.json) | [ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp) |
| WhisperX | Audio, music and speech | candidate | ✓ | Word-timed speech recognition and diarization | [whisperx](catalog/tools/whisperx.json) | [m-bain/whisperX](https://github.com/m-bain/whisperX) |
| Assimp | 3D assets and interchange | candidate | ◐ | Legacy 3D formats to glTF | [assimp](catalog/tools/assimp.json) | [assimp/assimp](https://github.com/assimp/assimp) |
| CoACD | 3D assets and interchange | candidate | ◐ | Splits a concave mesh into convex collision parts | [coacd](catalog/tools/coacd.json) | [SarahWeiii/CoACD](https://github.com/SarahWeiii/CoACD) |
| COLMAP | 3D assets and interchange | catalogued | ✓ | Reconstruction | [colmap](catalog/tools/colmap.json) | [colmap/colmap](https://github.com/colmap/colmap) |
| glTF Transform | 3D assets and interchange | catalogued | ✓ | Node CLI and library to inspect, optimise and compress glTF/GLB before a scene loads them | [gltf-transform](catalog/tools/gltf-transform.json) | [donmccurdy/glTF-Transform](https://github.com/donmccurdy/glTF-Transform) |
| gltfjsx | 3D assets and interchange | candidate | ◐ | Convert glTF models to React Three Fiber | [gltfjsx](catalog/tools/gltfjsx.json) | [pmndrs/gltfjsx](https://github.com/pmndrs/gltfjsx) |
| KTX-Software | 3D assets and interchange | catalogued | ✓ | Khronos KTX2 texture tools: create, validate, inspect, extract | [ktx-software](catalog/tools/ktx-software.json) | [KhronosGroup/KTX-Software](https://github.com/KhronosGroup/KTX-Software) |
| LightUSD | 3D assets and interchange | candidate | ✓ | Dependency-free USD reader/writer (.usda, .usdc, .usdz) via a pip wheel or npm | [lightusd](catalog/tools/lightusd.json) | [lighttransport/LightUSD](https://github.com/lighttransport/LightUSD) |
| Manifold | 3D assets and interchange | catalogued | ✓ | Fast mesh Booleans (CSG) with guaranteed watertight output, in Node/WASM or Python | [manifold](catalog/tools/manifold.json) | [elalish/manifold](https://github.com/elalish/manifold) |
| mannequin.js | 3D assets and interchange | candidate | ◐ | Posable figure | [mannequin-js](catalog/tools/mannequin-js.json) | [boytchev/mannequin.js](https://github.com/boytchev/mannequin.js) |
| MaterialX | 3D assets and interchange | candidate | ◐ | Read and write .mtlx materials | [materialx](catalog/tools/materialx.json) | [AcademySoftwareFoundation/MaterialX](https://github.com/AcademySoftwareFoundation/MaterialX) |
| Mayo | 3D assets and interchange | candidate |  | CAD viewer and converter based on Qt and OpenCascade | [mayo](catalog/tools/mayo.json) | [fougue/mayo](https://github.com/fougue/mayo) |
| meshoptimizer | 3D assets and interchange | catalogued | ✓ | Mesh optimisation | [meshoptimizer](catalog/tools/meshoptimizer.json) | [zeux/meshoptimizer](https://github.com/zeux/meshoptimizer) |
| MPFB (MakeHuman for Blender) | 3D assets and interchange | candidate | ✓ | Human figures | [mpfb](catalog/tools/mpfb.json) | [makehumancommunity/mpfb2](https://github.com/makehumancommunity/mpfb2) |
| Nerfstudio | 3D assets and interchange | catalogued | ◐ | Reconstruction | [nerfstudio](catalog/tools/nerfstudio.json) | [nerfstudio-project/nerfstudio](https://github.com/nerfstudio-project/nerfstudio) |
| Open3D | 3D assets and interchange | candidate | ◐ | 3D geometry | [open3d](catalog/tools/open3d.json) | [isl-org/Open3D](https://github.com/isl-org/Open3D) |
| OpenUSD | 3D assets and interchange | candidate | ◐ | 3D interchange | [openusd](catalog/tools/openusd.json) | [PixarAnimationStudios/OpenUSD](https://github.com/PixarAnimationStudios/OpenUSD) |
| rocketbox-threejs | 3D assets and interchange | candidate | ◐ | 115 rigged, clothed human avatars as GLB with a three.js loader | [rocketbox-threejs](catalog/tools/rocketbox-threejs.json) | [ch-bas/rocketbox-threejs](https://github.com/ch-bas/rocketbox-threejs) |
| splat-transform | 3D assets and interchange | candidate | ✓ | CLI and JavaScript library for processing and converting 3D Gaussian splats | [splat-transform](catalog/tools/splat-transform.json) | [playcanvas/splat-transform](https://github.com/playcanvas/splat-transform) |
| three-vrm | 3D assets and interchange | candidate | ✓ | VRM avatars | [three-vrm](catalog/tools/three-vrm.json) | [pixiv/three-vrm](https://github.com/pixiv/three-vrm) |
| Trimesh | 3D assets and interchange | candidate | ✓ | Mesh processing | [trimesh](catalog/tools/trimesh.json) | [mikedh/trimesh](https://github.com/mikedh/trimesh) |
| vengi voxconvert | 3D assets and interchange | candidate | ◐ | Voxel format conversion | [vengi](catalog/tools/vengi.json) | [vengi-voxel/vengi](https://github.com/vengi-voxel/vengi) |
| A5 | Maps and geodata | candidate | ✓ | Equal-area pentagonal cell ids for the globe | [a5](catalog/tools/a5.json) | [felixpalmer/a5](https://github.com/felixpalmer/a5) |
| Cartopy | Maps and geodata | candidate | ◐ | Projected maps in Matplotlib | [cartopy](catalog/tools/cartopy.json) | [SciTools/cartopy](https://github.com/SciTools/cartopy) |
| CesiumJS | Maps and geodata | candidate | ◐ | Clock-driven 3D globe fly-throughs | [cesiumjs](catalog/tools/cesiumjs.json) | [CesiumGS/cesium](https://github.com/CesiumGS/cesium) |
| chiitiler | Maps and geodata | candidate | ✓ | Node.js library or CLI server | [chiitiler](catalog/tools/chiitiler.json) | [Kanahiro/chiitiler](https://github.com/Kanahiro/chiitiler) |
| COBE | Maps and geodata | candidate | ✓ | Dotted WebGL globe with arcs | [cobe](catalog/tools/cobe.json) | [shuding/cobe](https://github.com/shuding/cobe) |
| d3-geo-voronoi | Maps and geodata | candidate | ✓ | Spherical Voronoi and Delaunay | [d3-geo-voronoi](catalog/tools/d3-geo-voronoi.json) | [Fil/d3-geo-voronoi](https://github.com/Fil/d3-geo-voronoi) |
| deck.gl | Maps and geodata | catalogued | ✓ | WebGL layers for large geospatial and point-cloud data; view state as props | [deck-gl](catalog/tools/deck-gl.json) | [visgl/deck.gl](https://github.com/visgl/deck.gl) |
| elevation (eio) | Maps and geodata | catalogued | ✓ | Python library and `eio` CLI that fetch, cache and clip global DEM data to a GeoTIFF for bounds | [elevation-eio](catalog/tools/elevation-eio.json) | [bopen/elevation](https://github.com/bopen/elevation) |
| ezu | Maps and geodata | candidate | ✓ | Renders vector tiles as painted map stills on the CPU | [ezu](catalog/tools/ezu.json) | [reearth/ezu](https://github.com/reearth/ezu) |
| flowmap.gl | Maps and geodata | candidate | ✓ | deck.gl layer for origin-destination flow maps: sized nodes, tapered or animated flow lines | [flowmap-gl](catalog/tools/flowmap-gl.json) | [visgl/flowmap.gl](https://github.com/visgl/flowmap.gl) |
| geotiff.js | Maps and geodata | candidate | ◐ | GeoTIFF bands to typed arrays | [geotiff-js](catalog/tools/geotiff-js.json) | [geotiffjs/geotiff.js](https://github.com/geotiffjs/geotiff.js) |
| h3-js | Maps and geodata | candidate | ✓ | H3 hexagonal cell ids | [h3-js](catalog/tools/h3-js.json) | [uber/h3-js](https://github.com/uber/h3-js) |
| mapcast | Maps and geodata | candidate | ◐ | Renders country-highlight map videos from a JSON scene | [mapcast](catalog/tools/mapcast.json) | [21prnv/mapcast](https://github.com/21prnv/mapcast) |
| MapLibre Native | Maps and geodata | candidate | ✓ | GPU-accelerated C++ vector-tile map rendering SDK for native applications | [maplibre-native](catalog/tools/maplibre-native.json) | [maplibre/maplibre-native](https://github.com/maplibre/maplibre-native) |
| Mapnik | Maps and geodata | candidate | ✓ | C++ map renderer with Python bindings: geodata plus XML style to PNG | [mapnik](catalog/tools/mapnik.json) | [mapnik/mapnik](https://github.com/mapnik/mapnik) |
| mapshaper | Maps and geodata | catalogued | ✓ | CLI that dissolves, simplifies, reprojects and styles GeoJSON and exports flat SVG maps | [mapshaper](catalog/tools/mapshaper.json) | [mbloch/mapshaper](https://github.com/mbloch/mapshaper) |
| osm-static-maps | Maps and geodata | candidate | ◐ | Raster map still with GeoJSON overlay from any tile server, via Leaflet in headless Chromium | [osm-static-maps](catalog/tools/osm-static-maps.json) | [jperelli/osm-static-maps](https://github.com/jperelli/osm-static-maps) |
| OSMnx | Maps and geodata | candidate | ✓ | Street networks, routes and OSM features | [osmnx](catalog/tools/osmnx.json) | [gboeing/osmnx](https://github.com/gboeing/osmnx) |
| overturemaps | Maps and geodata | candidate | ✓ | Downloads Overture map data for one area as GeoJSON or GeoParquet | [overturemaps](catalog/tools/overturemaps.json) | [OvertureMaps/overturemaps-py](https://github.com/OvertureMaps/overturemaps-py) |
| prettymapp | Maps and geodata | candidate | ◐ | Styled OSM poster maps | [prettymapp](catalog/tools/prettymapp.json) | [chrieke/prettymapp](https://github.com/chrieke/prettymapp) |
| Rasterio | Maps and geodata | candidate | ✓ | Geospatial rasters as numpy arrays | [rasterio](catalog/tools/rasterio.json) | [rasterio/rasterio](https://github.com/rasterio/rasterio) |
| satellite.js | Maps and geodata | candidate | ✓ | Satellite positions from orbital elements at a given time | [satellite-js](catalog/tools/satellite-js.json) | [shashwatak/satellite-js](https://github.com/shashwatak/satellite-js) |
| Skyfield | Maps and geodata | candidate | ◐ | Sun, Moon, planet and star positions for any time and place | [skyfield](catalog/tools/skyfield.json) | [skyfielders/python-skyfield](https://github.com/skyfielders/python-skyfield) |
| three-globe | Maps and geodata | candidate | ◐ | Three.js geographic globe layers | [three-globe](catalog/tools/three-globe.json) | [vasturiano/three-globe](https://github.com/vasturiano/three-globe) |
| tippecanoe | Maps and geodata | candidate | ✓ | CLI that builds vector tilesets (.pmtiles, .mbtiles) from GeoJSON | [tippecanoe](catalog/tools/tippecanoe.json) | [felt/tippecanoe](https://github.com/felt/tippecanoe) |
| VoxCity | Maps and geodata | candidate |  | Builds a voxel model of a real place and exports OBJ or VOX | [voxcity](catalog/tools/voxcity.json) | [kunifujiwara/VoxCity](https://github.com/kunifujiwara/VoxCity) |
| AudioSeal | Captions, accessibility and provenance | candidate | ✓ | Inaudible watermark for synthetic speech | [audioseal](catalog/tools/audioseal.json) | [facebookresearch/audioseal](https://github.com/facebookresearch/audioseal) |
| c2pa-node | Captions, accessibility and provenance | candidate | ✓ | C2PA signing in Node | [c2pa-node](catalog/tools/c2pa-node.json) | [contentauth/c2pa-js](https://github.com/contentauth/c2pa-js) |
| c2pa-ts | Captions, accessibility and provenance | candidate | ◐ | Pure TypeScript C2PA manifest reader and validator | [c2pa-ts](catalog/tools/c2pa-ts.json) | [TrustNXT/c2pa-ts](https://github.com/TrustNXT/c2pa-ts) |
| c2patool | Captions, accessibility and provenance | catalogued | ✓ | CLI for inspecting and adding C2PA manifests to media assets | [c2patool](catalog/tools/c2patool.json) | [contentauth/c2patool](https://github.com/contentauth/c2patool) |
| caption-checker | Captions, accessibility and provenance | candidate | ✓ | Checks SRT and WebVTT captions against named captioning limits | [caption-checker](catalog/tools/caption-checker.json) | [markksantos/caption-checker](https://github.com/markksantos/caption-checker) |
| ffsubsync | Captions, accessibility and provenance | candidate | ◐ | CLI that shifts an existing subtitle file to match the speech in audio or video, without ASR | [ffsubsync](catalog/tools/ffsubsync.json) | [smacke/ffsubsync](https://github.com/smacke/ffsubsync) |
| imscJS | Captions, accessibility and provenance | catalogued | ✓ | Reference JS renderer drawing IMSC/TTML captions at any time offset into a DOM element | [imscjs](catalog/tools/imscjs.json) | [sandflow/imscJS](https://github.com/sandflow/imscJS) |
| iris-pse-detection | Captions, accessibility and provenance | candidate | ◐ | Python port of EA IRIS: screens video for photosensitive-epilepsy flash risk; advisory only | [iris-pse-detection](catalog/tools/iris-pse-detection.json) | [tokoroten/iris-pse-detection](https://github.com/tokoroten/iris-pse-detection) |
| JASSUB | Captions, accessibility and provenance | candidate | ✓ | ASS subtitles drawn in the browser | [jassub](catalog/tools/jassub.json) | [ThaUnknown/jassub](https://github.com/ThaUnknown/jassub) |
| libass | Captions, accessibility and provenance | candidate | ✓ | ASS/SSA subtitle rendering library | [libass](catalog/tools/libass.json) | [libass/libass](https://github.com/libass/libass) |
| OpenTimestamps client | Captions, accessibility and provenance | candidate | ◐ | Blockchain timestamp proofs | [opentimestamps-client](catalog/tools/opentimestamps-client.json) | [opentimestamps/opentimestamps-client](https://github.com/opentimestamps/opentimestamps-client) |
| PSE Test Media | Captions, accessibility and provenance | candidate | ◐ | Known-answer flash test clips | [pse-test-media](catalog/tools/pse-test-media.json) | [traceRERC/pse-test-media](https://github.com/traceRERC/pse-test-media) |
| pysubs2 | Captions, accessibility and provenance | catalogued | ✓ | Python library and CLI to edit, retime and convert subtitle files, writing ASS styles from code | [pysubs2](catalog/tools/pysubs2.json) | [tkarabela/pysubs2](https://github.com/tkarabela/pysubs2) |
| renderlint | Captions, accessibility and provenance | candidate | ✓ | Clipped, overlapping and low-contrast text found in a rendered page | [renderlint](catalog/tools/renderlint.json) | [ngocanhnckh/renderlint](https://github.com/ngocanhnckh/renderlint) |
| seizurecheck | Captions, accessibility and provenance | candidate | ◐ | Checks a video for seizure-risk flashes against six named rule sets | [seizurecheck](catalog/tools/seizurecheck.json) | [martinfrancois/seizurecheck](https://github.com/martinfrancois/seizurecheck) |
| suba | Captions, accessibility and provenance | candidate | ◐ | Retimes subtitles to a video across cuts, drift and speed changes | [suba](catalog/tools/suba.json) | [xy3/suba](https://github.com/xy3/suba) |
| textstat | Captions, accessibility and provenance | candidate | ◐ | Readability scores for scripts | [textstat](catalog/tools/textstat.json) | [textstat/textstat](https://github.com/textstat/textstat) |
| TrustMark | Captions, accessibility and provenance | candidate | ◐ | Invisible image watermark | [trustmark](catalog/tools/trustmark.json) | [adobe/trustmark](https://github.com/adobe/trustmark) |
| ttconv | Captions, accessibility and provenance | candidate | ✓ | Python library and CLI for converting timed-text subtitle and caption formats | [ttconv](catalog/tools/ttconv.json) | [sandflow/ttconv](https://github.com/sandflow/ttconv) |
| ambientCG API | Reference data and asset sources | candidate | ◐ | Search and pin CC0 PBR materials, HDRIs and models by id over a JSON API; ZIPs by resolution | [ambientcg-api](catalog/tools/ambientcg-api.json) | [Website](https://ambientcg.com) |
| Art Institute of Chicago API | Reference data and asset sources | candidate | ◐ | Public-domain artwork images at set widths | [artic-api](catalog/tools/artic-api.json) | [Website](https://api.artic.edu/docs/) |
| Cleveland Museum of Art Open Access API | Reference data and asset sources | candidate | ◐ | CC0 museum artwork with full-size files | [cma-open-access-api](catalog/tools/cma-open-access-api.json) | [Website](https://openaccess-api.clevelandart.org) |
| Fontsource | Reference data and asset sources | catalogued | ✓ | Open-source (OFL) font families as version-pinned npm packages with CSS and per-subset WOFF2 | [fontsource](catalog/tools/fontsource.json) | [fontsource/fontsource](https://github.com/fontsource/fontsource) |
| Iconify | Reference data and asset sources | catalogued | ✓ | Offline icon data for 280+ open sets as SVG, with per-set licence and author metadata | [iconify](catalog/tools/iconify.json) | [iconify/iconify](https://github.com/iconify/iconify) |
| Internet Archive CLI (ia) | Reference data and asset sources | candidate | ✓ | Search and download archive film and audio | [internetarchive](catalog/tools/internetarchive.json) | [jjjake/internetarchive](https://github.com/jjjake/internetarchive) |
| Openverse API | Reference data and asset sources | candidate | ◐ | Search openly licensed images by licence, with creator and attribution fields | [openverse-api](catalog/tools/openverse-api.json) | [WordPress/openverse](https://github.com/WordPress/openverse) |
| Physically Based API | Reference data and asset sources | candidate | ✓ | CC0 JSON of measured material values: linear sRGB base colour, IOR, metalness, density | [physically-based-api](catalog/tools/physically-based-api.json) | [AntonPalmqvist/physically-based-api](https://github.com/AntonPalmqvist/physically-based-api) |
| SFX Kit | Reference data and asset sources | candidate | ◐ | CC0 sound effects with sync points | [sfx-kit](catalog/tools/sfx-kit.json) | [wyzowl/sfx-kit](https://github.com/wyzowl/sfx-kit) |
| The Met Collection API | Reference data and asset sources | candidate | ✓ | CC0 museum artwork source | [met-open-access-api](catalog/tools/met-open-access-api.json) | [Website](https://metmuseum.github.io/) |
<!-- vcr:catalog-toc:end -->

## Licence

VCR's original software and documentation are licensed under [Apache-2.0](LICENSE). When redistributing VCR or derivative works, preserve the applicable copyright and attribution notices, include the licence, and follow its modification-notice requirements; see [NOTICE](NOTICE). Simply using VCR to create an original video or image does not require a VCR credit. Incorporating existing licensed assets or code can carry their own obligations.

Third-party dependencies, fonts, excerpts and other attributed material retain their own rights and terms; see [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES). Catalogue inclusion is documentation, not a grant of rights to the catalogued tool.
