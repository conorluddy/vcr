---
type: discovery-digest
run_date: 2026-12-25
iso_week: 2026-W52
topics: [procedural-animation, text-animation, contrast, geojson, image-quality, android-emulator, subtitle, video, barcode, device-frame, pattern-generator, background-removal, cloth-simulation, typography, wcag, flash-detection, motion-graphics]
seeds: []
searches_used: 24
---
# Discovery leads — 2026-12-25

Summary line: 11 leads (0 in new categories): 10 new, 1 revisited.

Most leads came from comparing the Homebrew formula list with the catalogue and inbox. Five are command-line tools from one publisher (storytold, the ArtCraft project). They are young and alpha, so triage may prefer to assess EffectCraft first and hold the rest until it is proven.

## Leads

### nakkash (`nakkash`) — strong candidate
- [x] triage: assess
  MIT OR Apache-2.0, 1.1.0. Renders scenes held as JSON with no browser and checks legibility and framing first; `hyperframes` checks layout but renders through Chrome, and `ranim` scenes are Rust code.
- URL: https://github.com/lefinehq/nakkash
- Role: Rust command that renders motion graphics from a JSON scene file, with no browser. `nakkash check scene.json` reports layers leaving the frame, text too faint or too brief to read, and flashing, each with a suggested fix. `render` writes numbered PNG frames, one chosen frame, or MP4/MOV.
- Category: A2. Animation and authored assets
- Gap vs neighbours: `hyperframes`, `motion-canvas` and `revideo` render through a browser, and `ranim` scenes are Rust code. Here the scene is data and the layout, legibility and flash checks are in the same tool.
- Route: native-cli-or-scripting
- Licence: MIT or Apache-2.0. Prebuilt binaries embed the Inter font (OFL-1.1).
- Version: 1.0.1, 2026-12-23 (crates.io)
- Stars: 104
- Last push: 2026-12-25
- Install: `cargo install --locked nakkash`, or the macOS Apple silicon binary from GitHub Releases
- Caveats: six weeks old (created 2026-11-13). The GPU path is opt-in and described by the project as approximating the CPU reference, so use the CPU path for repeatable frames. Byte-identical repeat renders were not tested (unverified). Its flash check is not a substitute for `iris-pse-detection`.
- Found via: GitHub topic `video`, Rust only

### EffectCraft CLI (`effectcraft`) — strong candidate
- [x] triage: defer
  MIT OR Apache-2.0, 0.27.0. Fills the gap left by `natron`, but it is alpha and its README advises against production client work. Revisit when the project drops its alpha status.
- URL: https://github.com/storytold/effectcraft
- Role: layer-based compositor in Rust. `effectcraft-cli` edits keyframes and renders a composition from a readable JSON project (`.ecproj`) with no window. The README lists 308 effects, JavaScript expressions, 3D cameras and lights, Lottie import and export, and H.264, ProRes, AV1, WebM, PNG and EXR output.
- Category: A2. Animation and authored assets
- Gap vs neighbours: `natron` is a stalled compositor, After Effects is retired from the catalogue and `synfig` covers 2D animation only. This is a maintained compositor with keyframes and effects that runs from a command.
- Route: native-cli-or-scripting
- Licence: MIT or Apache-2.0
- Version: 0.27.0, 2026-12-20 (GitHub Releases; same version in Homebrew)
- Stars: 10,165
- Last push: 2026-12-25
- Install: `brew install effectcraft-cli`
- Caveats: alpha; first commit 2026-10-01. The README says it is not yet recommended for client work and that rendering fidelity is still being refined. Repeatability was not tested (unverified). Pin the version. The desktop app is an editor, so only the command-line route fits ADR 0002. Star counts across this publisher's repositories are very high for projects under three months old; treat them as a weak signal.
- Found via: Homebrew formula list

### Smelter (`smelter`) — worth cataloguing
- [x] triage: retire
  Fails the free-software gate: the repository licence prohibits or limits live-streaming use and bundling in products, although the npm package says MIT. `mlt-melt` composes offline.
- URL: https://github.com/software-mansion/smelter
- Role: video and audio compositor driven by React components, from Software Mansion. The Node package exports `OfflineSmelter`, whose `render()` takes a React tree, an output and a duration; MP4 inputs, images, fonts and custom shaders can be registered.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `mlt-melt` and `gstreamer` compose from their own project or pipeline syntax, and `editly` is demoted. This lays out clips, text and shaders with React and does not capture a browser page.
- Route: library-or-runtime
- Licence: custom licence (flag). Offline processing has MIT-like terms. Real-time use is limited by company size, viewers and machines, and bundling it in a distributed product needs a paid licence. The npm packages say MIT, which does not match the repository licence.
- Version: `@swmansion/smelter-node` 0.5.0, 2026-12-16 (npm)
- Stars: 774
- Last push: 2026-12-18
- Install: `pnpm add @swmansion/smelter-node @swmansion/smelter` (the package code has a macOS arm64 branch)
- Caveats: the conflict between the npm and repository licences needs settling before use. The native server appears to be fetched separately from the npm package (unverified). Repeatability of offline renders was not tested (unverified).
- Found via: GitHub topic `video`, Rust only

### ArgyllCMS (`argyll-cms`) — worth cataloguing
- [x] triage: defer
  AGPL-3.0, 3.5.0. Links ICC profiles, which `opencolorio` does not, but VCR has no print or measured-display job. Revisit when a delivery profile or the roadmap names ICC print output.
- URL: https://www.argyllcms.com/
- Role: command-line colour management suite. It makes and inspects ICC profiles, links two profiles into a device link or 3D LUT (`collink`), converts images through profiles (`cctiff`) and looks up single colours (`xicclu`).
- Category: A6. Image processing and colour
- Gap vs neighbours: `opencolorio` applies LUTs and configs, and `colour-science` computes colour in Python. Neither covers building a gamut-mapped link between two measured ICC profiles, for example for a print version of a still.
- Route: native-cli-or-scripting
- Licence: AGPL-3.0 (flag: AGPL)
- Version: 3.5.0, 2026-02-04
- Stars: not applicable (not hosted on GitHub)
- Last push: unverified
- Install: `brew install argyll-cms`
- Caveats: much of the suite is for measuring instruments and is not relevant here. LUT output formats were not checked (unverified).
- Found via: Homebrew formula list

### CoACD (`coacd`) — worth cataloguing
- [x] triage: assess
  MIT, 1.0.14, macOS arm64 wheel. Splits a concave mesh into convex parts so `rapier` or `jolt-physics-js` can collide it properly; no catalogued tool is recorded for this step.
- URL: https://github.com/SarahWeiii/CoACD
- Role: splits a triangle mesh into a small set of convex pieces that keep its collision shape (SIGGRAPH 2022). Python package and command-line program.
- Category: A10. 3D assets and interchange
- Gap vs neighbours: `rapier`, `jolt-physics-js` and `box2d` simulate rigid bodies most reliably with convex shapes, and `manifold`, `trimesh` and `meshoptimizer` edit or simplify meshes. This is the preparation step that lets a concave model such as a cup or a letter collide correctly.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 1.0.14, 2026-08-28 (PyPI)
- Stars: 1,244
- Last push: 2026-12-03
- Install: `brew install coacd` or `uv add coacd` (macOS arm64 wheel on PyPI)
- Caveats: triangle meshes only. The search uses a seed, and the project's own benchmark compares output hashes at a fixed seed; repeatability on macOS was not tested here (unverified).
- Found via: Homebrew formula list

### VectorCraft CLI (`vectorcraft`) — worth cataloguing
- [x] triage: defer
  MIT OR Apache-2.0, 0.27.0, alpha by its own assessment. `inkscape` already converts vector files; reading Affinity documents is the only addition. Revisit when the project drops its alpha status.
- URL: https://github.com/storytold/vectorcraft
- Role: vector illustration engine in Rust. `vectorcraft-cli run --in file --export out.pdf` converts without a window, and the same tool offers scripted edits over MCP. The README lists SVG, PDF, PDF-compatible `.ai`, EPS, DXF, PSD and Affinity files as inputs.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `inkscape` is the catalogued converter. The README's native reading of Affinity documents and layered PSD is the addition, for artwork handed over in those formats.
- Route: native-cli-or-scripting
- Licence: MIT or Apache-2.0
- Version: 0.27.0, 2026-12-21 (GitHub Releases; same version in Homebrew)
- Stars: 12,739
- Last push: 2026-12-25
- Install: `brew install vectorcraft-cli`
- Caveats: alpha by its own assessment. Affinity adjustments, blurs and brushes are dropped with a warning. Conversion quality was not tested (unverified). Star counts across this publisher's repositories are very high for projects under three months old; treat them as a weak signal.
- Found via: Homebrew formula list

### MaterialCraft CLI (`materialcraft`) — worth cataloguing
- [x] triage: defer
  MIT OR Apache-2.0, 0.5.1, two months old. Exports tileable maps from a graph, but its library of ready materials was removed, and `ambientcg-api` supplies finished ones. Revisit when it ships ready-made graphs again.
- URL: https://github.com/storytold/materialcraft
- Role: node-based procedural material tool in Rust. `materialcraft-cli export` writes base colour, normal, roughness, metallic, height and occlusion maps from an `.sbs` graph, with graph inputs set on the command line (`--set wear=0.7`), and `render` previews the material on a sphere.
- Category: A10. 3D assets and interchange
- Gap vs neighbours: `ambientcg-api` downloads finished materials. This generates tileable ones from parameters, so one graph can give a series of variants without opening Blender.
- Route: native-cli-or-scripting
- Licence: MIT or Apache-2.0
- Version: 0.5.1, 2026-12-14 (GitHub Releases; same version in Homebrew)
- Stars: 604
- Last push: 2026-12-24
- Install: `brew install materialcraft-cli`
- Caveats: created 2026-11-01. The earlier library of ready materials was removed in November, so graphs are built from basic nodes. How well it reads third-party `.sbs` files was not checked (unverified).
- Found via: Homebrew formula list

### FilmCraft CLI (`filmcraft`) — worth cataloguing (revisited)
- [x] triage: defer
  Repeat of 2026-11-12 lead. Headless export is now documented and 0.21.1 is in Homebrew, but it is still alpha and `mlt-melt` covers headless timelines. Revisit when the project drops its alpha status.
- URL: https://github.com/storytold/filmcraft
- Role: video editing engine in Rust. `filmcraft-cli export <out>` renders the active sequence to a file and waits for it to finish; `render --seconds S --out f.png` writes one frame.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `mlt-melt` is the catalogued headless timeline renderer. FilmCraft adds an edit command set that an agent can call, and imports FCP7 XML, AAF and OTIO, so it could follow `opentimelineio`.
- Route: native-cli-or-scripting
- Licence: MIT or Apache-2.0
- Version: 0.21.1, 2026-12-07 (GitHub Releases; same version in Homebrew)
- Stars: 20,298
- Last push: 2026-12-24
- Install: `brew install filmcraft-cli`
- Caveats: **What changed since 2026-11-12:** it was deferred because no headless export was documented and there was no Homebrew route. The CLI source now documents `export` and `render`, and Homebrew has a formula. Still alpha. H.264 is the only software delivery codec, and H.265 needs a hardware encoder. GPU export can differ from the CPU renderer; `--gpu-rendering off` selects the CPU. Star counts across this publisher's repositories are very high for projects under three months old; treat them as a weak signal.
- Found via: Homebrew formula list

### TextureCraft CLI (`texturecraft`) — niche-keep-in-mind
- [x] triage: defer
  MIT OR Apache-2.0, 0.7.4, ten weeks old and mostly interactive; `blender` can bake mesh maps from a script. Revisit when the roadmap names scripted texturing of 3D models.
- URL: https://github.com/storytold/texturecraft
- Role: 3D texture painting engine in Rust. `texturecraft-cli` creates a project from a mesh, bakes mesh maps, applies layered materials and exports PBR textures with no window; `render` path traces a still.
- Category: A10. 3D assets and interchange
- Gap vs neighbours: `gltf-transform` and `ktx-software` process textures that already exist, and `blender-background` can bake with a Python script. This applies edge wear and dirt from baked maps as commands.
- Route: native-cli-or-scripting
- Licence: MIT or Apache-2.0
- Version: 0.7.4, 2026-12-18 (GitHub Releases; same version in Homebrew)
- Stars: 944
- Last push: 2026-12-24
- Install: `brew install texturecraft-cli`
- Caveats: created 2026-10-14. Painting is mostly interactive; only fills, masks, smart materials, baking and export suit scripting. Baking and path tracing use the GPU, so results may differ between machines (unverified).
- Found via: Homebrew formula list

### Griffo (`griffo`) — niche-keep-in-mind
- [x] triage: assess
  MIT, 1.1.1. Splits titles into letters without losing kerning, in plain JavaScript and with any animation library; no catalogued splitter is recorded as correcting it.
- URL: https://github.com/dimicx/griffo
- Role: JavaScript library that splits text into characters, words and lines for animation and corrects the kerning lost when each letter gets its own element.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `anime-js` and `motion-js` animate split text. Griffo's kerning correction keeps a large title from shifting when it is split, which matters most at video sizes.
- Route: library-or-runtime
- Licence: MIT
- Version: 1.1.1, 2026-06-27 (npm)
- Stars: 124
- Last push: 2026-06-27
- Install: `pnpm add griffo`
- Caveats: browser layout only. Split after fonts load, and turn off automatic re-splitting during capture. No release for six months. Seekability depends on the animation library used with it.
- Found via: GitHub topic `text-animation`

### fx-upscale (`fx-upscale`) — niche-keep-in-mind
- [x] triage: defer
  CC0-1.0, 1.3.2. Upscales footage with Apple's MetalFX on macOS only; VCR scenes render at target size. Revisit when the roadmap names upscaling of supplied footage.
- URL: https://github.com/finnvoor/fx-upscale
- Role: macOS command that upscales a video file with Apple's MetalFX: `fx-upscale clip.mov --width 3840`.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `real-esrgan` upscales with model weights and is unproven in VCR. This needs no model download and takes a video file directly.
- Route: native-cli-or-scripting
- Licence: CC0-1.0
- Version: 1.3.2, 2026-07-23
- Stars: 701
- Last push: 2026-07-23
- Install: `brew install fx-upscale`
- Caveats: macOS 13 or later only, so it cannot run in Linux CI. Above 4K, H.264 and HEVC input is re-encoded as ProRes 422. Output may change with macOS versions (unverified). Rendering at the target size is better when the scene is code.
- Found via: Homebrew formula list

## Seen but rejected
- video-ci-gates — MIT checks for frozen frames, cut timing, text collisions and colour matrix in a rendered video. Close to VCR's needs, but one week old with 3 stars and a single day of pushes; look again if it is maintained
- AniCraft — same publisher as EffectCraft; its README calls it early alpha and not for production animation
- PhotoCraft, LightCraft, SoundCraft, CADCraft, FigCraft, DesignCraft — same publisher; `imagemagick`, `rawtherapee-cli`, `sox` and `build123d` cover the scripted cases, and design-file work is outside this scope
- VideoShell — Apache-2.0 terminal session to MP4; three days old, and `vhs` and `agg` cover it
- Taper — GPL-3.0 parametric 3D language, five days old; `build123d` and `openscad` cover it
- elucidate — AGPL-3.0 plain-text presentation and animation app; 2 stars
- backgroundremover — MIT; `rembg` covers it
- withoutbg, RMBG 3.0 — background removal with non-standard licence terms; `rembg` covers it
- DVR-Scan — finds motion in surveillance footage; `pyscenedetect` covers shot detection
- sox_ng — maintained fork of SoX; belongs as a note on the `sox` record, not as a new one
- ai-cli — Apache-2.0 client for hosted generation models, not a local tool
- dipc — recolours wallpapers to a theme palette; `lutgen` is already in the inbox
- remotion-bits — components for Remotion with no licence stated
- Beutl — MIT compositor; desktop editor with no headless route confirmed
- rsmpeg, vidmerger, muxide — FFmpeg bindings, a clip joiner and an MP4 muxer; `ffmpeg` covers them
- color2k, colorsys.rs — colour conversion; `color-js` covers it
- Agent skills and single films for video (onetake, reelmimic, JIZURA, riso-windowseat and similar) — not tools
- About 60 repositories in the `video` topic offering Windows builds of commercial software (Red Giant, vMix, Video Copilot and others) — near-identical descriptions, star counts and dates; likely unsafe downloads, not opened

## Method notes
- Searches: 17 GitHub topic searches, 3 repository-metadata searches, 3 Hacker News (Algolia) requests and 1 web search: 24 against a budget of about 40. Registry lookups, README and source fetches, and release-page reads are not counted.
- `device-frame` and `flash-detection` returned no repositories in the star range. The three gap-area topics that returned results (`wcag`, `android-emulator`, `cloth-simulation`) gave no lead.
- Homebrew's full formula list was filtered by keyword and compared with the catalogue and inbox, so it shows formulae not seen before, not only those added this week.
- Seeds: none. Reverse-dependency and stargazer-overlap routes were skipped; per-repository GitHub API endpoints are refused outside this session's repository scope. Changelog Nightly was not checked.
- Show HN for the past eight days gave three tools close to scope, all listed as rejected.
- Release dates for the storytold tools and fx-upscale come from GitHub release pages that show day and month only; the year is taken from repository creation and push dates.
- Nothing was installed or run. Capabilities are as stated in each project's README, source or package.
- Dedupe: each lead was searched by name across `catalog/tools`, `catalog/retired` and every inbox digest on main. No discovery pull request was open. FilmCraft is the only repeat.
