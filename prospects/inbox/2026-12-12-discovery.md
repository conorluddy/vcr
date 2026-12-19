---
type: discovery-digest
run_date: 2026-12-12
iso_week: 2026-W50
topics: [delaunay, voronoi, hershey-fonts, isolines, mbtiles, screenshot-tool, frame-extraction, plotter, map-rendering, geotiff, perceptual-hash, fracture, granular, demo-video, lottie-to-video, video-diff, low-poly, stippling, spherical-geometry, image-to-svg, caption-generator, flicker]
seeds: []
searches_used: 39
---
# Discovery leads — 2026-12-12

Summary line: 7 leads (0 in new categories).

## Leads

### geotiff.js (`geotiff-js`) — strong candidate
- [x] triage: assess
  MIT (LICENSE), npm geotiff 3.0.5, repo pushed 2026-12-15. Reads DEM bands into typed arrays inside a JS scene; elevation-eio and gdal only produce files.
- URL: https://github.com/geotiffjs/geotiff.js (docs: https://geotiffjs.github.io/)
- Role: pure-JavaScript reader for TIFF and GeoTIFF (including Cloud Optimized GeoTIFF over HTTP range requests). It returns raster bands as typed arrays plus the GeoTIFF metadata, in Node or the browser.
- Category: A11. Maps and geodata
- Gap vs neighbours: `elevation-eio` and `gdal` produce and reproject GeoTIFF DEMs from the shell, but a Node or browser scene (`three-js`, `deck-gl`, `d3`) has no catalogued way to read those heights itself. Today that means a GDAL round trip to PNG or JSON first. geotiff.js reads the bands into a `Float32Array` (or other typed array) in-process, so a terrain mesh, hillshade or contour can be built inside the scene from the same file.
- Route: library-or-runtime
- Licence: MIT
- Version: 3.0.5 (npm `geotiff`, 2026-03-11)
- Stars: 1061 · Last push: 2026-12-08
- Install: `pnpm add geotiff`
- Caveats: read-focused. The README says it gives the metadata but no higher-level API for transforms or extraction, so reprojection stays with `gdal`. The 3.x line changed some APIs (the README has a migration note). `readRasters` can use a worker pool, but whether pooled reads give the same result as single-threaded reads is unverified; leave the pool out for fixtures. Decompressors for LERC and zstd ship as dependencies.
- Found via: GitHub topic search `geotiff`, README, npm registry

### Triangle (`triangle`) — worth cataloguing
- [x] triage: defer
  MIT, v2.0.1 tagged, brew formula per lead. polygon.go seeds sampling from time.Now() with no seed flag, so runs differ; vtracer is the deterministic trace route. Revisit when a release adds a seed option.
- URL: https://github.com/esimov/triangle
- Role: Go CLI and library that turns a photo into low-poly Delaunay art. It runs Sobel edge detection, samples points along edges and fills the triangles with sampled colour. Output is PNG, JPEG, BMP or SVG, from a file, a folder, a URL or stdin.
- Category: A6. Image processing and colour
- Gap vs neighbours: `vtracer`, `potrace` and `autotrace` trace a raster into flat colour regions or outlines, and `g-mic` and `imagemagick` filter pixels. None of them makes faceted triangle art. Triangle does it in one shell command, with SVG output that `svgo`, `resvg` or a scene can animate triangle by triangle.
- Route: native-cli-or-scripting (`triangle -in in.jpg -out out.svg -pts=3500 -wf=0`)
- Licence: MIT
- Version: v2.0.1 (Go module proxy, 2026-12-07; Homebrew formula `triangle` 2.0.1)
- Stars: 2070 · Last push: 2026-12-07
- Install: `brew install triangle` (Homebrew has arm64 bottles for Sequoia and Tahoe) or `go install github.com/esimov/triangle/v2/cmd/triangle@latest`
- Caveats: **not deterministic as shipped.** `polygon.go` seeds point sampling with `rand.NewSource(time.Now().UnixNano())`, and there is no seed flag, so two runs on the same image give different triangulations. To use it in a pipeline, generate once and keep the SVG as an asset, or call the library from a small Go wrapper with a fixed source. The noise filter in `seed.go` uses a fixed LCG and is repeatable. Concurrent folder mode was not tested.
- Found via: GitHub topic search `delaunay`, README, source (`polygon.go`, `seed.go`), Homebrew formula API, Go module proxy

### three-low-poly (`three-low-poly`) — worth cataloguing
- [x] triage: defer
  ISC, npm 1.2.7, 64 stars, one maintainer; seeding is shown on some factories only. No roadmap job needs procedural stylised props. Revisit when a roadmap item needs procedural 3D props or the README documents seeds for every factory.
- URL: https://github.com/jasonsturges/three-low-poly (gallery: https://jasonsturges.com/three-low-poly/)
- Role: parametric `BufferGeometry` subclasses (stars, gems, rocks, plants, buildings) and scatter "factory" helpers for flat-shaded low-poly Three.js scenes. The factories take a `seed`.
- Category: A3. 3D rendering, shaders and effects
- Gap vs neighbours: `three-js` ships only primitive geometries, and `build123d` and `openscad` make CAD solids that have to be exported and loaded. three-low-poly gives ready stylised props that are built in-process from options, so a stylised 3D scene needs no asset files or GLB pipeline.
- Route: library-or-runtime
- Licence: ISC
- Version: 1.2.7 (npm `three-low-poly`, 2026-10-13)
- Stars: 64 · Last push: 2026-10-17
- Install: `pnpm add three-low-poly three`
- Caveats: the README shows `seed` on factory calls such as `scatterMossyRocks({ seed: 1337 })`, but whether every factory and geometry is seeded, and whether output is the same across Three.js versions, is unverified. Pin `three` to the version it was built against. Single maintainer, small user base.
- Found via: GitHub topic search `low-poly`, README, npm registry

### Img2Num (`img2num`) — worth cataloguing
- [x] triage: defer
  MIT, pre-1.0, npm 0.4.2 and PyPI 0.3.1 disagree, 128 stars; K-means seeding undocumented. vtracer covers flat-colour tracing. Revisit when a 1.0 release documents a seed or deterministic K-means.
- URL: https://github.com/Ryan-Millard/Img2Num (docs: https://img2num.dev/)
- Role: C++ library that vectorises natural photos (not only flat art) into layered SVG. It quantises colours with K-means to a chosen K, traces contours and groups the paths by colour. It has bindings for Python (NumPy in, SVG string out), JavaScript (WASM, browser and Node) and C.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `vtracer` handles flat-colour art best, and `potrace` and `autotrace` trace binary or few-colour bitmaps. Img2Num is designed for photographs and gives direct control over the palette size, with paths already grouped per colour. That suits paint-by-numbers or posterised reveals where each colour layer animates in.
- Route: library-or-runtime
- Licence: MIT
- Version: 0.4.2 (npm `img2num`, 2026-08-19); 0.3.1 on PyPI (2026-09-25, macOS arm64 wheels for CPython 3.10–3.13)
- Stars: 128 · Last push: 2026-12-11
- Install: `pnpm add img2num` or `uv pip install img2num`
- Caveats: K-means initialisation and any seed control are unverified, so repeatability across runs is unknown until tested. The README mentions GPU acceleration; whether CPU and GPU paths give the same SVG is unverified. The npm and PyPI versions differ. Pre-1.0.
- Found via: GitHub topic search `image-to-svg`, README, npm and PyPI registries

### CDT / PythonCDT (`cdt`) — niche-keep-in-mind
- [x] triage: defer
  MPL-2.0, PythonCDT 2.1.1 with macOS arm64 wheels, active. Low-level triangulation with no VCR workflow yet. Revisit when a text-to-mesh or polygon-fill job appears in the roadmap.
- URL: https://github.com/artem-ogre/CDT (Python bindings: https://github.com/artem-ogre/PythonCDT)
- Role: header-only C++ library, with a Python wheel, for constrained and conforming Delaunay triangulation. It forces given edges into the mesh, removes holes, and resolves overlapping or intersecting constraint edges.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `clipper2` does polygon Booleans and offsets but does not triangulate; `manifold` and `trimesh` work on 3D meshes; `three-js` bundles earcut, which ear-clips without Delaunay quality or constraint handling. CDT turns glyph outlines or map polygons with holes into well-shaped triangle meshes for extrusion, shader fills or morphing.
- Route: library-or-runtime
- Licence: MPL-2.0. The PyPI wheel declares `MPL-2.0 AND BSD-3-Clause AND Apache-2.0 WITH LLVM-exception` for bundled parts.
- Version: PythonCDT 2.1.1 (PyPI `pythoncdt`, 2026-11-17, macOS arm64 wheels, Python ≥3.10)
- Stars: 1489 (CDT), 73 (PythonCDT) · Last push: 2026-11-26 (CDT), 2026-11-17 (PythonCDT)
- Install: `uv pip install pythoncdt`
- Caveats: low-level geometry with no rendering. The upstream algorithm uses a deterministic insertion order unless randomisation is requested, but that was not checked in source. Useful only once a text-to-mesh or polygon-fill workflow exists.
- Found via: GitHub topic search `delaunay`, README, PyPI registry

### d3-geo-voronoi (`d3-geo-voronoi`) — niche-keep-in-mind
- [x] triage: assess
  ISC, npm 2.1.0 (2024-05-17), commits to 2026-12-05 by a d3 maintainer; pure function. Spherical cells d3-delaunay and three-globe lack.
- URL: https://github.com/Fil/d3-geo-voronoi
- Role: Voronoi diagrams, Delaunay triangulation, contours (`geoContour`) and nearest-point search on the sphere, returned as GeoJSON that d3-geo projections draw.
- Category: A11. Maps and geodata
- Gap vs neighbours: `d3` includes planar `d3-delaunay` only, so cells cut at the antimeridian or poles go wrong on a globe. `three-globe` draws points, arcs and polygons but makes no tessellation. This module fills that gap for animated globe or world-map scenes (catchment cells, nearest-city regions).
- Route: library-or-runtime
- Licence: ISC
- Version: 2.1.0 (npm, 2024-05-17)
- Stars: 278 · Last push: 2026-12-05
- Install: `pnpm add d3-geo-voronoi`
- Caveats: the last npm release is from 2024, although the repository is still being pushed to, so the activity rule passes only on commits. A pure function of its input, so there are no known determinism issues. The maintainer is also a d3 maintainer.
- Found via: GitHub topic search `voronoi`, README, npm registry

### dem2mesh (`dem2mesh`) — niche-keep-in-mind
- [x] triage: defer
  GPL-3.0, tag v1.0.1, last push 2026-08-05. No Homebrew formula; macOS CMake build against GDAL and OpenMP is unverified. Revisit when a macOS build or formula is documented.
- URL: https://github.com/OpenDroneMap/dem2mesh
- Role: C++ CLI from OpenDroneMap that turns a GDAL-readable DEM into a 2.5D PLY mesh, with a target vertex count and tiling for large rasters.
- Category: A11. Maps and geodata
- Gap vs neighbours: `elevation-eio` and `gdal` stop at raster DEMs, and `trimesh`, `meshoptimizer` and `gltf-transform` start from a mesh. dem2mesh is the missing step from terrain raster to mesh for `blender-background`, `f3d` or a Three.js fly-over.
- Route: native-cli-or-scripting (`dem2mesh -inputFile dem.tif -outputFile mesh.ply -maxVertexCount 100000`)
- Licence: **GPL-3.0**
- Version: no tagged release found (unverified); last push 2026-08-05
- Stars: 104
- Install: no Homebrew formula found. Build with CMake against GDAL and OpenMP (`brew install gdal libomp`, then build; the macOS build is unverified), or use the community Docker image named in the README.
- Caveats: the README warns that the DEM needs matching horizontal and vertical units (for example UTM), so run `gdalwarp` first. OpenMP tiling may affect vertex order between runs (unverified). GPL-3.0 applies only if the tool is redistributed; calling it as a CLI is fine.
- Found via: GitHub topic search `geotiff`, README

## Seen but rejected

- delaunator (mapbox/delaunator) — fast planar Delaunay, but `d3` already exposes it through `d3-delaunay`.
- Kon (tasercake/lowpoly) — Rust low-poly image generator with no crate or release (you run it with `cargo run` from a clone), last push 2026-04. Triangle covers the same look.
- stripy (underworldcode/stripy) — spherical triangulation, LGPL-3.0, last PyPI release 2023-12, no macOS arm64 wheels.
- Box2D v3 + LiquidFun ports (brotochola/Box2d_3.2_C_-_liquidfun, Birch-san/box2d3-wasm-liquidfun-play; from Show HN "Box2D v3 fluids via liquidfun in WASM SIMD") — particle fluids for the catalogued `box2d` route, but both repositories are days old with 0 stars, and the play repository has no licence. Revisit if it lands in `box2d3-wasm`.
- LiteMatte (discipulab/LiteMatte) — real-time person matting model for video calls, 14 stars; the model-weight terms are unverified, and `rembg` covers cut-outs.
- pintr (javierbyte/pintr) — single-line portrait drawings, but it is a browser web app with no CLI or library entry point.
- aidemo, openvidstudio, make-demo-video, autoRecording — agent demo-video pipelines that overlap VCR itself rather than supplying a tool, all under 50 stars.
- Remocn — a Remotion component library; Remotion's licence is not open source for companies, and it is outside the catalogue's stack.
- s2geometry / s2js — spatial indexing on the sphere, not rendering.
- poly2tri, iTriangle, Tinfour, JTS — triangulation and geometry libraries that overlap CDT and `clipper2`, or that are Java-only.
- Vernier-SUBS, kugiri — subtitle line-breaking engines with 1–2 stars; too early.
- GPXSee, mbview-rs, tile-map-service, geo-downloader — GUI viewers, a .NET tile server and a downloader app, not headless render tools.
- `screenshot-tool` topic hits (better-shot, capcap, Shotnix, SnapX and others) — interactive desktop capture apps, not scriptable.
- function-plot — browser function plotter; `d3` and `vl-convert` cover it.

## Method notes

- Searches: 27 GitHub repository searches (22 topics plus 4 keyword queries, one of them a repeat variant), 1 multi-repository metadata search and 1 code search through the search API, plus 10 hn.algolia.com Show HN queries: 39 against a budget of about 40. Registry lookups (npm, PyPI, crates.io, Go proxy, Homebrew formula API) and raw README or source fetches are not counted.
- Topics were chosen from ones not used in earlier digests. Gap areas covered: maps (`mbtiles`, `geotiff`, `map-rendering`, `spherical-geometry`), simulation (`fracture`, `granular`: FEM research codes and synth plugins only), device capture (`screenshot-tool`, `demo-video`: GUI apps and agent pipelines only), accessibility (`caption-generator`, `flicker`: nothing usable) and provenance (`perceptual-hash`: no results in the window). `isolines`, `stippling`, `lottie-to-video` and `video-diff` returned nothing new. `hershey-fonts` returned only an archive that was already rejected.
- Reverse dependencies and stargazer overlap were not run. Stargazer and "used by" calls are repository-scoped outside this session's repository and are refused, and the budget went to topic search. That is why `seeds` is empty.
- Homebrew new formulae were not checked: the homebrew-core feed was unreachable from this session in earlier runs, and the formula API was used only for the Triangle lookup. Changelog Nightly was not checked.
- Show HN for 2026-12-05 to 2026-12-12 (10 terms) gave only the LiquidFun port above; everything else was web apps, games or agent tooling.
- Stars and last-push dates come from the GitHub search API on 2026-12-12. Nothing was installed or run. Triangle's non-determinism comes from reading its source; every other caveat comes from READMEs and registry metadata.
