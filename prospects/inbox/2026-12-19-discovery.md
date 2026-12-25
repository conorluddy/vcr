---
type: discovery-digest
run_date: 2026-12-19
iso_week: 2026-W51
topics: [molecular-visualization, molecular-graphics, isosurface, geometry-nodes, bpy, orbital-mechanics, ephemeris, astronomy, planetarium, lens-correction, window-capture, font-generation, op-art, lyric-video, audio-captioning, ios-simulator-recording]
seeds: []
searches_used: 28
---
# Discovery leads — 2026-12-19

Summary line: 8 leads (0 in new categories).

This run went after areas earlier digests had not covered: molecular graphics, scripted Blender node trees, and orbit and sky positions for geo motion.

## Leads

### xyzrender (`xyzrender`) — strong candidate
- [x] triage: assess
  MIT CLI writing molecules as SVG; no catalogued record covers molecular structure files. Frame sequences go through the Python API, unverified.
- URL: https://github.com/aligfellow/xyzrender (docs https://xyzrender.readthedocs.io)
- Role: Python CLI and library that renders molecular structures (XYZ, mol/SDF, PDB/mmCIF, SMILES, CIF, cube files, quantum-chemistry output) to vector SVG, plus PNG, PDF, TIFF and GIF. It works out bond orders, stereo labels and non-covalent interactions from the geometry, draws pure-SVG protein ribbons and orbital surfaces, and makes rotation, vibration and trajectory GIFs (`xyzrender caffeine.xyz --gif-rot -go caffeine.gif`).
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: nothing in the catalogue draws chemistry. `penrose`, `d2` and `graphviz` lay out abstract diagrams; `pyvista` and `vedo` render meshes, not atoms and bonds. Its SVG output can go straight into `resvg`, `svgo` or a scene.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 0.4.1, 2026-12-17 (PyPI)
- Stars: 630
- Last push: 2026-12-17
- Install: `uv tool install xyzrender` (Python ≥ 3.10); `uvx xyzrender mol.xyz` to try it without installing
- Caveats: the built-in animations come out only as GIF. To get a video-ready frame sequence you would call the Python API (`load`, `render`) once per frame with an explicit rotation; that this works is unverified. Auto-orientation picks a camera from the geometry, so pin the orientation so the output is the same on every run. The optional extras (`[smi]`, `[cif]`) pull in more dependencies.
- Found via: GitHub topic search `molecular-graphics`

### satellite.js (`satellite-js`) — strong candidate
- [x] triage: assess
  MIT, 7.2.0. Orbit positions as a function of time for three-globe or deck-gl scenes; no small catalogued library computes them.
- URL: https://github.com/shashwatak/satellite-js (docs https://shashwatak.github.io/satellite-js/)
- Role: JavaScript SGP4/SDP4 propagator. It turns a TLE or OMM orbital element set and a timestamp into ECI, geodetic latitude/longitude/height and look angles, which is what satellite positions, ground tracks and orbit arcs on a globe or map need.
- Category: A11. Maps and geodata
- Gap vs neighbours: `three-globe`, `deck-gl` and `maplibre-native` draw arcs and points but don't compute where an orbiting object is. This lead gives them positions as a pure function of time. Lighter than astrodynamics suites such as Orekit or nyx (see rejected).
- Route: library-or-runtime
- Licence: MIT
- Version: 7.2.0, 2026-11-11 (npm)
- Stars: 1098
- Last push: 2026-11-11
- Install: `pnpm add satellite.js`
- Caveats: no network or wall clock is involved as long as the scene passes the frame time in. Store the TLE/OMM text with the project, because element sets go stale and live feeds change daily. SGP4 accuracy falls off with distance from the element-set epoch. That doesn't matter on screen, but don't present the output as precise.
- Found via: GitHub topic search `orbital-mechanics` (from the `tle.js` result, which wraps it)

### Molecular Nodes (`molecular-nodes`) — worth cataloguing
- [x] triage: assess
  GPL-3.0-or-later, 520.3.0. Headless Python route to 3D molecules and MD trajectories; bpy 5.2 has macOS arm64 wheels.
- URL: https://github.com/BradyAJohnston/MolecularNodes (docs https://bradyajohnston.github.io/MolecularNodes/)
- Role: Blender extension and Python package that imports PDB/AlphaFold structures, molecular-dynamics trajectories, oxDNA, EM density maps and cryo-ET `.star` files, styles them as Geometry Nodes trees and renders them. The Python API (`mn.Canvas(mn.scene.Cycles(...))`, `mn.Molecule.fetch(...)`) scripts Blender through the `bpy` module, with no GUI.
- Category: A3. 3D rendering, shaders and effects
- Gap vs neighbours: `blender` gives a headless renderer but no way in for molecular data. `xyzrender` (above) covers 2D vector stills and `3dmol-js` (below) a browser viewer. This lead is the cinematic 3D route, including MD trajectories as animation.
- Route: library-or-runtime
- Licence: GPL-3.0-or-later (flag)
- Version: 520.3.0, 2026-11-23 (PyPI; the version number tracks Blender 5.2)
- Stars: 1434
- Last push: 2026-12-03
- Install: `uv pip install "molecularnodes[bpy]"`. It needs exactly Python 3.13, the version Blender 5.2 uses.
- Caveats: `Molecule.fetch` downloads from the PDB, so cache structure files locally. Cycles renders are only deterministic with a fixed seed and sample count, and are slow on CPU. Each release is pinned to one Blender minor version. The README says tests run on macOS; whether `bpy` wheels exist for macOS arm64 is unverified.
- Found via: GitHub topic search `geometry-nodes` / `molecular-graphics`

### Geometry Script (`geometry-script`) — worth cataloguing
- [x] triage: defer
  GPL-3.0, but distributed only as a rolling nightly build; `blender` already runs bpy scripts headlessly. Revisit when a versioned, non-nightly release ships.
- URL: https://github.com/carson-katri/geometry-script (book https://carson-katri.github.io/geometry-script/)
- Role: Python API that builds Blender Geometry Nodes, shader and compositor node trees from decorated functions (`@tree("Repeat Grid") def …: grid(...).mesh … instance_on_points(...)`). Procedural node setups become reviewable text instead of GUI wiring.
- Category: A7. Native applications and procedural tools
- Gap vs neighbours: `blender` (core) renders `.blend` files and runs scripts. Writing node trees in raw `bpy` is verbose and fragile, and this lead is the code-first layer for Blender's procedural system. Neighbours `build123d` and `openscad` do parametric CAD, not instancing, scattering or shading graphs.
- Route: library-or-runtime
- Licence: GPL-3.0 (flag; Blender add-ons are GPL by convention)
- Version: 1.0.0, from a rolling `nightly` GitHub release only (no tagged stable release found; the release date is unverified)
- Stars: 400
- Last push: 2026-12-15
- Install: download the `geometry_script-1.0.0-blender-5.x.zip` that matches your Blender version, then `blender --command extension install-file` or *Get Extensions › Install from Disk*. Not on PyPI. Installing it headlessly is unverified.
- Caveats: it needs Blender 5.2 or newer. With nightly-only distribution the version has to be pinned by asset hash. Whatever it generates is still rendered by Blender, so the `blender` record's determinism notes apply.
- Found via: GitHub topic search `geometry-nodes`, `bpy`

### Skyfield (`skyfield`) — worth cataloguing
- [x] triage: assess
  MIT, 1.55. Adds planet, star and observer-based positions; `cartopy` covers only the night side of a map. The ephemeris file must be vendored.
- URL: https://github.com/skyfielders/python-skyfield (docs https://rhodesmill.org/skyfield/)
- Role: pure-Python astronomy library for apparent positions of the Sun, Moon, planets, stars and Earth satellites, plus rise and set, phases, eclipses and alt/az from any place on Earth. It is the data source for sky charts, day and night terminators, sun paths and planet-motion explainers.
- Category: A11. Maps and geodata
- Gap vs neighbours: `satellite-js` (above) covers only artificial satellites in JavaScript. Skyfield covers the sky in Python, next to `drawsvg`, `vsketch` and `manim-community`. Nothing in the catalogue computes where the Sun or a planet is.
- Route: library-or-runtime
- Licence: MIT
- Version: 1.55, 2026-08-07 (PyPI)
- Stars: 1825
- Last push: 2026-09-29
- Install: `uv pip install skyfield`
- Caveats: the first call downloads a JPL ephemeris (`de421.bsp`, about 17 MB) and timescale files. Vendor them and load them by path so a run works offline and gives the same output each time. Every time value must be built from the frame time, never from `ts.now()`.
- Found via: GitHub topic search `astronomy` / `ephemeris` (as the long-standing Python reference among the results)

### Blendify (`blendify`) — worth cataloguing
- [x] triage: retire
  GPL-3.0 convenience wrapper over bpy. `blender` renders the same Cycles output from a Python script, and `pyvista` covers quick point-cloud and mesh stills.
- URL: https://github.com/ptrvilya/blendify (docs https://ptrvilya.github.io/blendify/)
- Role: lightweight Python framework over the `bpy` module. It gives a short API for meshes, point clouds, primitives, per-vertex colours, textures, cameras and lights, then renders with Cycles, without a standalone Blender install. It was built for 3D computer-vision figures.
- Category: A3. 3D rendering, shaders and effects
- Gap vs neighbours: `pyvista`, `vedo` and `pygfx` render point clouds and meshes from Python with VTK or wgpu. Blendify gets Cycles path-traced output from the same few lines. `blender` (core) needs a scene file or raw `bpy`.
- Route: library-or-runtime
- Licence: GPL-3.0 (flag)
- Version: 2.2.0, 2026-11-25 (PyPI)
- Stars: 875
- Last push: 2026-11-25
- Install: `uv pip install blendify` (requires Python ≥ 3.13, < 3.14)
- Caveats: it depends on the `bpy` wheel, which is large and pinned to one Blender version. Cycles is deterministic only with a fixed seed and sample count. The scope is stills and turntables of data. Using it for keyframed animation is unverified.
- Found via: GitHub topic search `bpy`

### 3Dmol.js (`3dmol-js`) — niche, keep in mind
- [x] triage: defer
  BSD-3-Clause, 3.0.0. `xyzrender` and `molecular-nodes` cover molecules first, and per-frame seeking is not documented in the README. Revisit when the roadmap names a browser-captured molecular scene.
- URL: https://github.com/3dmol/3Dmol.js (site https://3dmol.org/)
- Role: WebGL JavaScript molecular viewer (PDB, SDF, mol2, XYZ, CIF, cube, PyMOL sessions and more) with cartoon, stick, sphere and surface styles, labels and shapes. In a browser scene it can render one frame per requested camera state.
- Category: A3. 3D rendering, shaders and effects
- Gap vs neighbours: the browser counterpart to `molecular-nodes` (Blender) and `xyzrender` (SVG). Where a scene is already a Playwright-captured page, it adds molecules without Three.js work.
- Route: library-or-runtime
- Licence: BSD-3-Clause (npm metadata; GitHub reports NOASSERTION; the README asks for citation)
- Version: 3.0.0, 2026-11-22 (npm `3dmol`)
- Stars: 1041
- Last push: 2026-12-19
- Install: `pnpm add 3dmol`
- Caveats: its built-in `spin` and `animate` run on wall-clock time. Seeking means setting the view matrix and calling `render()` per frame, which is unverified. Surface computation runs in workers and finishes asynchronously, so capture has to wait for it. Fetching by PDB id goes over the network.
- Found via: GitHub topic search `molecular-graphics`

### Lensfun (`lensfun`) — niche, keep in mind
- [x] triage: defer
  LGPL-3.0; the last stable tag, 0.3.4, dates from 2023 and VCR has no footage-correction job. Revisit when a stable release after 0.3.4 ships or the roadmap names lens correction.
- URL: https://github.com/lensfun/lensfun (site https://lensfun.github.io)
- Role: library and community database of lens profiles (distortion, transverse chromatic aberration, vignetting) that corrects camera footage and stills by make, lens and focal length. It ships with `lensfun-update-data`, and Python bindings come from `lensfunpy`.
- Category: A6. Image processing and colour
- Gap vs neighbours: covers the stabilisation and proxies lower-priority area. `ffmpeg` has a `lensfun` filter only when built with it, and `opencv-js` needs hand-measured calibration. Lensfun gives profile-driven correction of real footage before it is composited. It is also what `darktable-cli` (inbox) and `rawtherapee-cli` use.
- Route: library-or-runtime
- Licence: LGPL-3.0 (library; the database is CC-BY-SA, unverified per file); `lensfunpy` licence unverified
- Version: Homebrew stable 0.3.4, release date unverified; `lensfunpy` 1.18.0, 2026-01-26 (PyPI)
- Stars: 905
- Last push: 2026-12-07 (whether these are code or database-only commits is unverified)
- Install: `brew install lensfun`; `uv pip install lensfunpy`
- Caveats: the last tagged library release is old even though the database keeps moving, so pin the database snapshot. Correction depends on EXIF lens metadata being present, so synthetic or stripped footage won't match.
- Found via: GitHub topic search `lens-correction` (empty), then a direct check because earlier `lens-distortion` searches had not surfaced it

## Seen but rejected
- MIDIAnimator (jamesa08) — GPL Blender MIDI-to-animation add-on, but the README says development on the add-on has stopped while it is rewritten in Rust/Tauri
- Frostline (Crowd-Volt) — GPL-3.0 iOS Simulator runner, but it runs on arm64 Linux only, is alpha, and installs by `curl | bash`. No macOS route, and VCR already has `baguette` for the simulator
- Mol* / molstar — MIT, but a large viewer application. `3dmol-js` covers the browser case more simply, and its headless image path is unverified
- K3D-jupyter — MIT, but plots inside Jupyter widgets. No headless render path
- nyx, Orekit, lox, ANISE, SpiceyPy, brahe, dSGP4 — astrodynamics toolkits far beyond what on-screen orbits need (nyx is AGPL; dSGP4 is GPL). `satellite-js` and `skyfield` cover the use
- tle.js — MIT convenience wrapper over satellite.js; catalogue the base library instead
- Celestia, OpenSpace, Cosmonium — GUI planetarium applications, no scripted headless render
- linecast — a terminal dashboard, not a rendering tool
- NodeToPython, nodebpy — GPL helpers for Blender node trees that overlap `geometry-script` and are less mature
- blenderwright, dcc-mcp-blender, blendrelay-mcp, design-os-3d-blender, video-to-blender, BlendClone, gaussian-splat-to-blender-nodes — agent or MCP wrappers around live Blender, or AI pipelines, not tools in their own right
- Kerykeion, stellium, xalen-ephemeris, sweph, astrologyjs — astrology charting (AGPL or Swiss Ephemeris terms on several); out of scope
- lyric-video skill repos (opus-video-skills, wish-motion/skills, kinetic-typography-skills, vocaloid-style-mv-pipeline) — agent skill bundles, not tools
- coot — GPL macromolecular model-building GUI
- dicom2stl — no licence declared
- ferreus_rbf — RBF interpolation library, too far from production
- fonthx — Haxe font generation, no macOS package route found

## Method notes
- Searches: 16 GitHub topic searches through the search API (stars 50–3000, pushed after 2026-09-20), 10 hn.algolia.com Show HN queries for 2026-12-11 onwards, 1 batched repository-metadata search and 1 web fetch (Frostline): 28 against a budget of about 40. Registry lookups (PyPI, npm, Homebrew formula API) and raw README fetches are not counted.
- Per-repository GitHub REST endpoints (`repos/{owner}/{repo}`, `/releases`) are refused outside this session's repository scope, and unauthenticated api.github.com returned 403. Stars, licences and last-push dates come from the search API. Versions and dates come from PyPI and npm. GitHub release tags were not read, which is why the Geometry Script and Lensfun release dates are marked unverified.
- The topics `window-capture`, `op-art`, `audio-captioning` and `ios-simulator-recording` returned nothing in range. `font-generation` and `lyric-video` returned only rejects.
- None of the core gap areas (accessibility, provenance, simulation, app-preview capture) gave a new lead this run; earlier digests have covered them heavily. Maps and geo motion is represented by `satellite-js` and `skyfield`.
- Show HN for the week surfaced nothing in scope apart from Frostline (rejected). The Homebrew new-formulae feed, Changelog Nightly, reverse dependencies and stargazer overlap were not run this time.
- Nothing was installed or run. Determinism notes come from the documentation and are unverified.
