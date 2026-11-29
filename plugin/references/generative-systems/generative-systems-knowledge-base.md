# Generative and Procedural Systems (GEN-*): A Knowledge Base for Directing Rules, Randomness and Emergence in Code-First Motion

A generative piece is good when its randomness is directed rather than delegated. In VCR that has four parts: every frame must be a pure function of `(seed, t)`, the distributions and fields are chosen on purpose, each output is curated from many seeds, and the result is checked against flash, delivery and sameness limits that can be measured from rendered frames.

> **Status.** Seeds `references/generative-systems/`. Scope covers rule-based image and motion making: randomness, noise, fields, particles, simulation, pattern, direction, loops, delivery survival, measurement and critique. Out of scope, cite instead: easing and choreography (`MOTION-*`), grain, blend and texture overlays (`FX-*`), palette and composition (`ART-*`), 3D shading (`LIGHT-*`, `MAT-*`), encoding ladders (`DELIVERY-*`), seizure policy (`A11Y-*`), series values (`BRIEF-*`).
> **Tiers.** `standard` means a published standard or regulator guidance, checked against the primary text (WCAG 2.2, ITU-R BT.1702-3, Ofcom). `platform` means vendor or platform documentation that may change without notice (YouTube, FFmpeg). `heuristic` means a practitioner rule, a secondary source, or a VCR starting value that needs calibrating. A heuristic number is labelled as such and is never presented as research-backed.
> **Research date:** 2026-11-29.

## TL;DR

- **Determinism comes first.** `Math.random()` cannot be seeded: ECMA-262 (2023, §21.3.2.27) says it uses "an implementation-defined algorithm or strategy". Accumulating state frame by frame also breaks `seek(t)`. Use a seeded 32-bit PRNG such as xoshiro128** with one stream per element, write fields as pure functions of `(seed, x, y, t)`, and give simulations a fixed timestep with checkpoints. Prove determinism by hashing frames rendered out of order.
- **Craft is choosing and constraining, not adding noise.** Pick the distribution deliberately (uniform for coverage, Gaussian for "similar with outliers", power law for size balance), per Hobbs. Tune fBM gain on purpose, using Quilez's G = 2^-H with G=0.5 as the common default. Avoid the over-used Perlin flow field: Hobbs reports "About 90% of the time, people use Perlin noise". Generate many seeds and curate a few against a focal point (`ART-*`).
- **Generative motion fails in delivery and accessibility in predictable ways.** These include flashing (WCAG 2.3.1, "no more than three general flashes… within any one-second period", or a combined area under 25% of the 10° field), moving stripe patterns (Ofcom's ">40%" stationary or "twenty five per cent" moving limits), loss of chroma in fine detail under 4:2:0, banding, and unintended boil. Every one of them can be measured from VCR's frames.

## Key Findings

1. **Seeding.** The primary spec, ECMA-262 (2023, §21.3.2.27), defines `Math.random()` as "chosen randomly or pseudo randomly with approximately uniform distribution over that range, using an implementation-defined algorithm or strategy", and it takes no seed argument. Any scene that uses it cannot be re-rendered identically.
2. **Recommended 32-bit generator.** Vigna calls xoshiro128** "one of our 32-bit all-purpose, rock-solid generators" and notes that "The state must be seeded so that it is not everywhere zero" (Blackman & Vigna, reference C source). Its 32-bit operations map cleanly to JavaScript's `Math.imul` and `>>>`.
3. **Fixed timestep.** Fiedler shows that variable-dt simulation is not reproducible, and that even a semi-fixed step "is not *exactly the same* due to to the limited precision of floating point arithmetic". A fixed dt plus state interpolation, `alpha = accumulator / dt`, is the reproducible pattern (Fix Your Timestep!, 2004).
4. **fBM gain.** fBM is controlled by the Hurst exponent H with gain G = 2^-H. "G=0.5 is indeed the most popular value", and it gives a spectrum falling at "9 db/Octave". G=1 gives pink noise at 3 dB/octave. Quilez also recommends detuning lacunarity, for example 2.01, to avoid aligned features (Quilez, fBM).
5. **Flow fields.** Hobbs uses a grid of "around 0.5% of the image width" and a step of "0.1% to 0.5% of the image width". He extends the field beyond the frame, with the code using 50% margins, and says of Perlin noise: "it's so overdone" (Flow Fields, 2020).
6. **Distributions.** "Uniform distributions tend to form clumps or runs far more frequently than an untrained person would guess". Gaussians suit "values that should be approximately the same, but with some outliers", and Pareto achieves "a balance of different sized objects" (Hobbs, 2014).
7. **Poisson disc.** Bridson's algorithm takes O(N) time with "typically k = 30" candidates in the annulus between r and 2r, and a grid cell size "bounded by r/√n" (SIGGRAPH 2007 sketch).
8. **Reaction-diffusion.** Karl Sims' Gray-Scott starting values are "DA=1.0, DB=.5, f=.055, k=.062… Δt=1.0", with Laplacian weights −1, .2, .05. Mitosis is "f=.0367, k=.0649" and coral is "f=.0545, k=.062".
9. **Flash limits.** WCAG 2.2 defines a general flash as opposing changes of "10% or more of the maximum relative luminance" where the darker state is "below 0.80". The area limit is ".006 steradians… (25% of any 10 degree visual field)". Looping clips "should be analyzed while looping" (W3C Understanding 2.3.1).
10. **Chroma and dither.** `yuv420p` carries "1 Cr & Cb sample per 2x2 Y samples" (FFmpeg pixfmt.h). Fine coloured detail therefore loses chroma before any platform re-encode. Blue-noise dither turns bands into "finely stippled gradients that are far less distracting" (Christoph Peters, 2016).

## 1. Foundations: system, constraint, parameter space

- **System against output.** The work is the rule set, and any one frame or still is a sample from it. Hobbs: "Every single aspect and detail of the work must either be explicitly handled with a rule, or it must be explicitly turned over to randomness" (Systematic Approaches to Art-Making). His worked example sets a red-to-blue ratio of "1:4 on average, but with randomness added to occasionally swing it all the way to 1:1 or 1:10". In other words, the randomness is designed.
- **Order against chaos.** Vera Molnár's *1% de désordre* (1976) disturbs a strict grid slightly (Right Click Save interview, 2022). She said "I love order, but I can't stand it" (NYT obituary, as reproduced by Galerie BA). In practice, start from a strong order (grid, symmetry, a single field direction) and add a *measured* amount of disorder. Starting from noise and hoping order emerges is the "too random" failure.
- **Precision over randomness.** "Algorithmic artwork gives the artist precision *over* randomness. Probability distributions can be finely tuned to produce results that are both consistent and simultaneously novel" (Hobbs, What Programming Brings to Art).
- **Rarity budgets.** In long-form series, a trait should appear in "as many pieces as it takes to appreciate the trait, and no more" (Hobbs on Fidenza, quoted secondarily by Curated). This maps directly to episode series (`BRIEF-*`).
- **Parameter spaces.** Record each parameter's range, its distribution and the visual axis it controls. Explore with grid sweeps (one parameter, five values), pairwise maps (like Sims' feed/kill map) and random draws, then shrink the ranges to the region where outputs succeed. A system whose good region covers less than half its range will produce failures under random seeds (heuristic).
- **Evidence type.** There are no audience studies here on what reads as "good generative"; treat all craft claims in this document as expert taste.

## 2. Randomness and determinism

**PRNG choice (JavaScript/GLSL).**
- On the CPU, use xoshiro128** or xoshiro128++. Vigna describes them as "32-bit all-purpose", notes that "Their state is too small for large-scale parallelism: their intended usage is inside embedded hardware or GPUs", and that xoshiro128+ is for 32-bit floats. Seed the 128-bit state from a 32-bit seed through a mixer such as splitmix32 (a secondary source), and never use an all-zero state.
- On the GPU, there is no sequential state per pixel. Use an integer hash of `(pixel, frame, seed)` instead. The common `fract(sin(dot(p, k))*43758.5453)` is folklore: its precision depends on the GPU, and results can differ between vendors (unverified). Prefer integer hashes, such as Wellons' lowbias32 from his hash-prospector README (`x^=x>>16; x*=0x7feb352d; x^=x>>15; x*=0x846ca68b; x^=x>>16`). It has an "exact bias: 0.17353…" and "even beats the venerable MurmurHash3 32-bit finalizer by a tiny margin". It ports to `Math.imul` and to GLSL/WGSL.
- `Math.random()`, `Date.now()`, `performance.now()`, `crypto.getRandomValues`, and counters that advance on `requestAnimationFrame` or draw calls are all **forbidden inputs** to scene state.

**Pure function of `(seed, t)`.** Each element gets its own stream, `rng_i = PRNG(hash(seed, i))`, so adding element 501 does not reshuffle elements 0–500. This is *stream splitting*. Time enters only through `t`: position `p_i(t) = f(params_i, t)`. Any per-element randomness that varies over time must be noise sampled at `t`, never a fresh draw on each frame. Integration over time (particles, simulation) is deterministic only if it is replayed from `t=0`, or from a checkpoint, at a fixed dt (section 6).

**Distributions (Hobbs, 2014).**
| Distribution | Reads as | Use | Failure |
|---|---|---|---|
| Uniform | "even coverage", static | backgrounds, jitter | clumps and runs, "similar to static" |
| Gaussian (μ, σ) | "approximately the same, but with some outliers" | sizes, angles, hue offsets | unbounded tails, so clamp them |
| Power law / Pareto | "many tiny… very few large" | object sizes, packing radii | a single giant element dominates, so cap the max |
Hobbs: Gaussian "is the distribution that I use most frequently."

**Quasi-random and blue-noise sampling.**
- **R2 (Roberts).** `t_n = frac(α0 + n·α)` with α = (1/g, 1/g²) and g = 1.324717957244746 (the plastic constant). Roberts notes "α0 = 1/2" may be better for symmetry reasons. It is progressive, so you can stop at any n, and it is free to compute.
- **Poisson disc (Bridson).** Minimum spacing r, k=30, O(N). It gives the most "natural" even spacing, but it is order-dependent, so a different seed gives a whole new layout.
- **Jittered grid.** Cell centre plus `U(-j, j)·cell`, with j ≤ 0.5. It is the cheapest option and is stable when the element count changes.
- **Choosing a start layout.** Hobbs: grid "can feel overly stiff"; uniform "will leave some clumps and some sparse areas"; circle packing gives "a nice balance".

## 3. Noise

- **Value against gradient (Perlin).** Value noise interpolates random values; gradient noise interpolates random gradients, giving fewer blocky artefacts. Perlin's 2002 "Improving Noise" replaced the 3t²−2t³ fade with "6t^5-15t^4+10t^3, which has zero first and second derivatives at both t=0 and t=1". It also replaced random gradients with a fixed set. In Perlin's own words, the paper "replaces G with the 12 vectors defined by the directions from the center of a cube to its edges", and "to avoid the cost of dividing by 12, we pad to 16 gradient directions". Simplex noise (Perlin 2001; explained in Gustavson's *Simplex noise demystified*, not fetched) has lower cost in higher dimensions and fewer axis-aligned artefacts. Worley (cellular) noise uses distance to the nearest feature points (Worley 1996, not fetched) and suits cells, stone and Voronoi looks.
- **fBM.** `Σ G^i · noise(L^i · p)` over N octaves, with lacunarity L (usually 2) and gain G (Book of Shaders ch. 13; Quilez). G = 2^-H: G=1 is pink (−3 dB/oct), G=0.707 is Brownian (−6 dB/oct), and G=0.5 is "Yellow" (−9 dB/oct), which Quilez's informal measurement matched to mountain profiles. Detune L to 2.01 or 1.99 and rotate each octave so peaks do not stack. **Octave cap:** stop adding octaves once `L^N × base_frequency` reaches about half the pixel frequency. Octaves finer than a pixel add only aliasing and shimmer (GEN-FBM-OCTAVE-CAP, heuristic derived from sampling theory).
- **Domain warping.** `f(p) = fbm(p + fbm(p + fbm(p)))` (Quilez 2002, as cited by the Book of Shaders). Quilez's own "Domain warping" article gives the recipe `q = (fbm(p), fbm(p+(5.2,1.3)))`, `r = (fbm(p+4q+(1.7,9.2)), fbm(p+4q+(8.3,2.8)))`, `fbm(p+4r)`, with a warp strength of 4. He notes that the offsets "don't have any special meaning". Cost multiplies: a double warp of 5-octave fBM is 15 noise evaluations per pixel (secondary). Warp strength is the main control between "marbled" and "obviously Perlin".
- **Curl noise.** Velocity is the curl of a noise potential, so the field is divergence-free (Bridson, Hourihan & Nordenstam, SIGGRAPH 2007). Blender's developers note that non-divergence-free turbulence has "sinks" that trap particles. Use curl noise whenever particles advect for more than about 1 s; otherwise they pool into lines (heuristic). In 2D, `v = (∂ψ/∂y, −∂ψ/∂x)`.
- **Animating noise.**
  - *Time as a dimension:* `noise(x, y, t·speed)` is continuous, but it boils if speed × base frequency is high.
  - *Scrolling:* `noise(p − v·t)` gives coherent drift and reads as wind or flow.
  - *Looping:* sample `noise(x, y, r·cos(2πt/T), r·sin(2πt/T))`, i.e. 4D noise on a circle. It is exactly periodic in T. The radius r controls how much variety one loop holds (standard maths; no source fetched).
- **Tileable noise.** Use periodic lattice hashing (wrap the integer lattice modulo the period), or map the torus into 4D. Sine-based fBM tiles trivially but repeats visibly, a weakness Quilez notes for sin-based fBM.

## 4. Fields, flow and structure

- **Flow fields (Hobbs).** Use an angle grid at about 0.5% of width; Hobbs's pseudocode uses `width * 0.01`, an inconsistency inside his own essay. Extend the grid 50% beyond each edge so curves can re-enter the frame. Use a step of 0.1–0.5% of width. Short curves read as "fur"; long curves "lead the eye". Snapping angles to multiples of π/10 gives "sculpted, rocky forms". Hobbs's main advice: build your own distortion instead of Perlin.
- **Evenly spaced streamlines.** Jobard & Lefer, "Creating evenly-spaced Streamlines of Arbitrary Density", is the standard algorithm (cited by Hobbs). The simpler version stops a curve when it comes within d_min of an existing curve, the method of Hobbs's *Mirror Removal*.
- **Advection.** `p += v(p, t)·dt` using midpoint or RK4 where curvature is high. Euler drifts outward on rotational fields (standard numerics).
- **SDFs.** Compose with min (union), max (intersection) and smooth-min for organic blends. Quilez's articles on SDFs and smooth minimum are canon but were not fetched; treat their specifics as unverified. SDFs give resolution-independent, antialiasable shapes: `alpha = clamp(0.5 − d/fwidth(d))`.
- **Reaction-diffusion (Sims).** Use the values in Key Finding 8. The interesting behaviour lies in a "crescent shaped zone" of the kill 0.045–0.07 × feed 0.01–0.1 map. Varying f and k across space (a "style map") is the art-direction lever. RD is a stepped simulation: it needs to be cached or replayed from t=0.
- **Cellular automata, L-systems, space colonisation, differential growth.** All are iterative. Make iteration count a function of t (`iter = floor(t·rate)`) and cache states. L-systems (Prusinkiewicz & Lindenmayer, *The Algorithmic Beauty of Plants*) and space colonisation (Runions et al.) are canon but were not fetched.
- **Voronoi and Delaunay.** Seed them with Poisson or R2 points, not uniform points, to avoid sliver cells. Lloyd relaxation evens cells out; stop it at 1–3 iterations to keep some irregularity (heuristic).

## 5. Particles and agents

- **Emitters and lifetimes.** Each particle i has a birth time `b_i = i / rate` (or seeded jitter), a lifetime `L_i` drawn from a distribution, and state `s_i(t)` for `t ∈ [b_i, b_i + L_i]`. Closed-form motion (ballistic, noise-driven offset) keeps seeking O(1). Fade alpha in over the first 10% of life and out over the last 20% so births and deaths do not pop (heuristic).
- **Forces and boids.** Reynolds (1987, *Computer Graphics* 21(4)) defines collision avoidance (separation), velocity matching (alignment) and flock centering (cohesion). Agents need integration, so use a fixed step and checkpoints (section 6). Attractors (de Jong, Clifford, Lorenz) are iterated maps that are deterministic given the seed, but chaotic: they are sensitive to float differences between CPU and GPU.
- **GPU particles.** Use ping-pong position textures or WebGPU storage buffers. They are deterministic only with fixed dt, a fixed update order, and the same device and driver. Validate with GEN-DETERMINISM-HASH on the render machine.
- **Density for a 1080 × 1920 frame.** No published perceptual threshold was found. The frame has 2,073,600 px. With N particles spread evenly, mean spacing ≈ √(2,073,600/N): N = 32,400 gives about 8 px and N = 129,600 gives about 4 px. Below 2 px spacing (more than about 518,400 particles), individual particles fall inside one 2×2 chroma block and inside the encoder's smallest prediction blocks, so the field reads, and encodes, as texture or noise. *Heuristic:* if particles must read individually, keep their nearest-neighbour spacing at 6 px or more and their size at 2 px or more. If you want a "dust" texture, deliberately go denser and treat it as texture under `FX-*` rules.
- **Trails and accumulation.** Feedback (`prev·decay + new`) depends on history, so it is not seekable unless replayed. Prefer analytic trails: draw each particle's last K positions computed from `s_i(t − kΔ)`. With decay feedback, low decay values (e.g. 0.9 per frame) leave visible 8-bit quantisation ghosts. Render the accumulation in float and dither on output.

## 6. Simulation: making it seekable

- **Integrators.** Verlet: `x' = 2x − x* + a·Δt²` (Jakobsen, "Advanced Character Physics", GDC 2001). Constraints are solved by relaxation; for stick-built bodies "3 or 4 iterations should be enough". Springs, cloth and rope suit Verlet with relaxation. Stable Fluids (Stam 1999, not fetched) is unconditionally stable and suits smoke and ink. SPH suits liquids but is costly.
- **Fixed timestep.** Choose a simulation dt that is independent of capture fps, e.g. 1/120 s. Then `state(t)` = step `n = floor(t/dt)`, and render the interpolation of `state_n` and `state_{n+1}` at `alpha = (t − n·dt)/dt` (Fiedler). A 24 fps and a 60 fps render then show the same motion.
- **Checkpoints.** Snapshot the state every K steps. Seeking to t costs at most K steps from the nearest earlier checkpoint. Memory is `state_bytes × total_steps / K`. Seeking backwards without checkpoints costs O(n) from t=0. Doing that at every frame of an out-of-order determinism test is quadratic, so precompute.
- **Precompute and bake.** For heavy simulations (fluids, RD, 10⁵ agents), run once offline, store per-frame state or frames (Blender bakes; a JSON or binary cache keyed by seed and params hash), and have `seek(t)` read the cache. The cache key must include every parameter and the code version.
- **Float nondeterminism.** The same code can give different results on a different GPU or driver, under SwiftShader against hardware GL, or with a changed summation order. Chaotic systems amplify these differences. Pin the render environment, and treat cross-machine equality as untested unless it has been measured.

## 7. Pattern, tiling and geometry

- **Symmetry and tiling.** The 17 wallpaper groups and isohedral tilings give strong order to disturb; Hobbs has an "Isohedral V Breakdown" essay (title only seen). Truchet tiles are random rotations of an asymmetric tile; the seeded per-cell rotation is the whole system.
- **Packing.** Hobbs's randomized circle packing lets you choose radii from a Pareto distribution for size balance. Rectangle packing and recursive subdivision (split at Gaussian-distributed ratios around 0.5, stopping by depth or minimum size) give the "Mondrian or quilt" family.
- **Plotter line work.** Hatching, contour lines of fields, and the Molnár-style concentric squares. Line weight and spacing must survive delivery (section 10). Lines thinner than about 1 px shimmer when they move (GEN-THIN-LINE-WIDTH).
- **Photosensitive patterns.** Ofcom treats ">five light-dark pairs of stripes in any orientation" as a potentially harmful pattern, including "rows of repetitive elements such as polka dots". Such patterns are not permitted when they are stationary and cover more than 40% of the screen, or when they move and cover more than 25%, with the luminance conditions. Patterns that "flow smoothly across, into, or out of the screen in one direction" are exempt. Hatching, truchet grids and moiré must be checked against this (GEN-PATTERN-STRIPES).

## 8. Directing a system

- **Brief to parameters.** Translate each adjective into an axis: calm means low warp, long curves, slow `t` scale; urgent means higher frequency and short lifetimes; premium means fewer elements, more negative space and restricted hue. Write the mapping into the scene header so the reviewer can audit it.
- **Seed curation.** Render a contact sheet of 16–64 seeds as thumbnails at t = 0.25, 0.5 and 0.75 of duration. Reject on rule failures first, then choose on composition. Log the chosen seed and why. An agent must never ship seed 0 or 42 by default without a curation step (GEN-SEED-CURATION).
- **Art-directing emergence.**
  - Bias density toward the focal point with an importance map: multiply the spawn probability by a radial or SDF falloff.
  - Calm the field near text, by reducing amplitude in `textBounds()` regions plus a margin.
  - Keep emergence away from platform UI zones (`TYPO-*` and `DELIVERY-*` own the safe-zone values).
  - Composition rules belong to `ART-*`. The GEN-specific check is that a system with uniform density everywhere has no focal hierarchy.
- **Parameter arcs.** Keyframe parameters, not elements: density, warp, speed, coherence, palette mix. The arc should give a beginning (sparse, ordered), a development (rising complexity) and a payoff (resolve into a form or logo, or a still moment). Easing curves and timing belong to `MOTION-*`, and section lengths to `PACE-*`.
- **Audio sync.** Drive parameters from `markers` (beat times) or a precomputed envelope sampled at t. Never drive them from live analysis in the browser. Attack and release smoothing on envelope-driven parameters keeps visuals from strobing; beat-hit design belongs to `SOUND-*`. Re-run the flash check after adding sync, because sync that flashes on every beat at 120 BPM gives 2 flashes per second, and doubled hits reach 4 per second, above the WCAG limit.

## 9. Generative motion and loops

- **Perfect loops.** Every time-varying input must be periodic in T: `sin(2πt/T)`, noise on a circle (section 3), positions `p(t mod T)`, or a crossfade `mix(A(t), A(t−T), smoothstep(window))` for systems that are not periodic. A loop must also wrap its simulations: either simulate a periodic system, or crossfade over the final 10–20% of frames (heuristic).
- **Loop seam.** Frame N (= T·fps) must equal frame 0 and must not be rendered twice. The step from the last frame to the first should be statistically like the interior steps (GEN-LOOP-SEAM).
- **Temporal coherence against boil.** Boil is high-frequency noise re-drawn every frame: a new random draw per frame, noise with too fast a `t`, or a jitter not tied to the element. Unintended boil reads as "cheap" or as a render error. Intentional boil (hand-drawn, stop-motion character, 12 fps "on twos") is a style. Make it intentional by holding values for 2–3 frames, keeping amplitude to a few pixels, and declaring it in the brief. Grain-type boil belongs to `FX-*`.
- **Judging motion.** Never judge temporal qualities from stills. Use frame-difference metrics and, for review, a contact strip or an encoded preview (`REVIEW-*`).

## 10. Delivery survival

- **Chroma.** In `yuv420p`, each 2×2 luma block shares one chroma pair (FFmpeg pixfmt.h). One-pixel saturated features on a background of contrasting hue lose saturation and fringe. Carry fine detail in **luma contrast**, and make coloured detail at least 2 px wide (GEN-CHROMA-DETAIL, heuristic derived from the format). The FFmpeg wiki notes that most players "only support the YUV planar color space with 4:2:0 chroma subsampling for H.264 video".
- **Platform bitrate.** YouTube recommends H.264 High Profile, 4:2:0, and SDR bitrates of 8 Mbps for 1080p at 24/25/30 fps and 12 Mbps at 48/50/60 fps. Platforms re-encode to lower bitrates than you upload. Dense particles, full-frame noise and fine hatching are the worst case for an encoder: expect mush or blocking unless detail is reduced. Instagram and TikTok specs were not verified (see the ledger). The encoding ladder belongs to `DELIVERY-*`.
- **Banding.** Smooth gradients and dark fields quantised to 8 bits band, and encoders make it worse. Add blue-noise dither before quantisation. Peters recommends his 64² textures, with a fresh random texture and offset per frame for animated dither. Note that per-frame dither is itself temporal noise, so keep it at about 1 LSB. Encoders at low bitrate can smooth fine dither away; testing after encoding is the only proof (GEN-BANDING-DITHER). FFmpeg offers `sws_dither` modes (`bayer`, `ed`, `a_dither`, `x_dither`) during pixel-format conversion. It also has a `deband` filter whose defaults, per FFmpeg's own `vf_deband.c` source, are a detection threshold of 0.02 (valid range 0.00003–0.5) and a range of 16 px ("Banding detection range in pixels. Default is 16."). Grain as a look belongs to `FX-*`.
- **Shimmer.** Thin lines, sub-pixel particles and high-frequency noise that move by less than a pixel per frame alias and crawl. Antialias using SDF coverage or supersampling, cap octaves, and keep moving lines at 1.5 px or wider (heuristic). Motion blur policy belongs to `MOTION-*`.
- **Flashing.** Rapid generative change (strobing palettes, beat flashes, full-frame noise inversion) is the main accessibility risk. WCAG's flash definitions and the ITU and Ofcom limits apply (section 15, rules). WCAG exempts "a fine, balanced, pattern such as white noise… squares smaller than 0.1 degree", but full-frame *luminance* oscillation is not exempt. Policy belongs to `A11Y-*`.

## 11. Performance and render cost

- **Fragment-shader cost** is pixels × evaluations. 1080×1920 = 2,073,600 px, so a double-warp 5-octave fBM (15 noise evaluations) is about 31M noise calls per frame, ×4 with 2×2 supersampling. Offline rendering tolerates this; previews should drop octaves and resolution.
- **CPU against GPU.** canvas-2d handles about 10⁴ simple primitives per frame comfortably; WebGL and WebGPU instancing handles 10⁵–10⁶ (heuristic, hardware-dependent, not benchmarked here). Headless Chromium may fall back to software GL, which can change both speed and pixels.
- **Simulation step cost.** Naive boids are O(N²); use a spatial hash to get O(N). RD costs grid cells × steps per frame (several steps per frame are typical).
- **Preview against final.** Preview may lower resolution, octaves and particle count, but **must not change the seed, the dt or the step count**, or the preview shows a different piece (GEN-PREVIEW-FINAL-PARITY). Scale particle *size* with resolution, not count, when the composition must match.

## 12. Sameness and cliché

- **The generic generative look:** a rainbow-hue Perlin flow field on black; a centred noise blob or metaball; default p5 palettes and full-saturation HSB sweeps; uniform density everywhere; Shadertoy-default domain warp with Quilez's exact offsets; plexus lines between particles; slow screensaver drift with no arc.
- **Why agents default to it.** These patterns dominate tutorials and code corpora: Hobbs estimates Perlin initialises flow fields "About 90% of the time". An agent asked for "generative background" will plausibly emit `noise(x*0.005, y*0.005)` → angle → HSB hue.
- **Countermeasures:** a custom field (sum of attractors, SDF-derived angles, quantised angles); a constrained palette from `ART-*`; a density importance map; a parameter arc; curated seeds; a rule from the brief's domain (for example data or brand geometry) driving at least one parameter.
- **Legitimate breaks.** Classic Perlin flow can succeed when it is a deliberate reference, or when it is pushed far (extreme length, collision avoidance, restrained colour), as Hobbs' own Fidenza shows. What makes the break succeed is visible intent: a constraint the viewer can feel.

## 13. Measurement (what an agent can check)

Each measurement below names its inputs, calculation, sampling and failure modes. Thresholds marked "VCR start" are heuristic starting values that need calibrating on approved renders.

- **Determinism (GEN-DETERMINISM-HASH).**
  - Inputs: rendered PNG frames.
  - Calculation: render each sampled frame twice. Sequence A is forward order; sequence B is reversed, then a seeded shuffle, with a page reload between runs. Hash the decoded RGBA buffers with SHA-256 and require identical hashes.
  - Sampling: at least 12 frames, including 0, the last frame, both sides of each marker, and random interior frames.
  - Failure modes: GPU or driver changes between runs; font loading races; antialiasing differences under different device scale factors. Fix DPR and the GPU flags.
- **Static scan (GEN-NO-WALLCLOCK).**
  - Inputs: scene source.
  - Calculation: grep for `Math.random`, `Date.now`, `performance.now`, and `requestAnimationFrame`-driven state, and flag every hit. Also monkey-patch `Math.random` to throw during capture.
  - Failure modes: libraries that call `Math.random` internally (for example UUIDs) for non-visual purposes, which are false positives. Allowlist them per library.
- **Temporal coherence / boil (GEN-TEMPORAL-BOIL).**
  - Inputs: consecutive frames.
  - Calculation: Y = Rec.709 luma. Let `d_t = Y_t − Y_{t−1}`. Boil index = the fraction of pixels where `|d_t| > 4/255` and `|d_{t+1}| > 4/255` and `sign(d_t) ≠ sign(d_{t+1})`.
  - Threshold: VCR start is a boil index ≤ 0.02 unless boil is declared in the brief.
  - Sampling: every frame of 3 windows of 1 s each.
  - Failure modes: legitimate oscillation (vibration, strobe styles), dither noise (exclude ±1 LSB), and scene cuts (skip frames at a cut).
- **Coverage and clustering (GEN-COVERAGE).**
  - Inputs: a frame plus a background estimate (the per-channel mode).
  - Calculation: occupied = pixels with ΔY > 8/255 from the background, giving a coverage fraction. Clustering = the coefficient of variation of occupied fraction over a 12×12 grid of cells. Focal hierarchy = the occupied fraction in the brief's focal region divided by the frame mean.
  - Thresholds (VCR start): coverage 0.15–0.85 unless the brief says otherwise; focal ratio ≥ 1.3 where a focal point is declared.
  - Failure modes: gradients with no background mode, and full-bleed textures.
- **Spatial frequency (GEN-DETAIL-NYQUIST, GEN-CHROMA-DETAIL).**
  - Inputs: master PNG frames, and the same frames after a reference encode (libx264 `yuv420p` at the platform bitrate, e.g. 8 Mbps for 1080p30).
  - Calculation: the 2D FFT luma energy fraction above 0.5 × Nyquist; the chroma (Cb, Cr) energy above the 4:2:0 chroma Nyquist; and PSNR or SSIM of master against encode. Flag when high-band luma energy exceeds a calibrated limit (VCR start 0.25) *and* encoded SSIM drops below 0.95. Flag any chroma energy above the chroma Nyquist.
  - Failure modes: the FFT ignores where detail is; intentional texture triggers it; platform encoders differ from x264.
- **Banding (GEN-BANDING-DITHER).**
  - Calculation: in regions of low gradient magnitude (smooth areas), measure the length of runs of identical luma along rows. Flag runs over 24 px that step by exactly 1 code value into the next run (VCR start).
  - Measure on the decoded delivery video, not only the PNG.
- **Loop seam (GEN-LOOP-SEAM).**
  - Calculation: `seam = mean|Y_0 − Y_last|`. Interior = the distribution of `mean|Y_t − Y_{t−1}|`. Require seam ≤ the interior 95th percentile × 1.25 (VCR start), plus an identical-frame check that frame 0 ≠ the last frame (no duplicate).
  - Failure modes: loops with an intentional cut.
- **Flash (GEN-FLASH-RATE, GEN-FLASH-AREA, GEN-RED-FLASH).**
  - Inputs: frames at the delivery fps.
  - Calculation: per-pixel relative luminance (WCAG formula), averaged over sliding windows of 25% of frame area (ITU and Ofcom) and over the WCAG 341×256-of-1024×768 equivalent scaled to the frame. Find extrema; a transition is ≥ 0.1 with the darker state < 0.80; a flash is a pair of opposing transitions. Count flashes within any 1 s window and fail at more than 3. Red flash: transitions to or from a state with R/(R+G+B) ≥ 0.8 and Δu′v′ > 0.2.
  - Applies to looping playback, so concatenate the loop twice.
  - Failure modes: this is a proxy, not the Harding or PEAT tools; use those for broadcast sign-off. At 24 fps the maximum detectable rate is 12 Hz.
- **Stripes (GEN-PATTERN-STRIPES).**
  - Calculation: a windowed FFT peak finds regular gratings; count light-dark pairs (>5) and measure the area fraction. Classify each as stationary, moving in one direction (exempt), or oscillating.
- **Variety (GEN-SEED-VARIETY, GEN-SERIES-VARIETY).**
  - Calculation: downsample curated outputs to 64×64 Lab and compute pairwise mean ΔE plus a perceptual hash Hamming distance. Flag near-duplicates (pHash distance < 6 of 64, VCR start). Flag collapse, where median pairwise distance falls below 50% of the median across random seeds. For series, variety must sit inside the shared-look bounds set in `BRIEF-*`.

Canvas, WebGL and WebGPU scenes should expose `window.__scene.debug = { seed, params, particles?(t), simStep?(t) }` so that rules based on scene state need no pixel inference. This is a proposed extension to the VCR contract.

## 14. Critique practice: vocabulary to parameter

| Critique | Usually means | Lever or measure |
|---|---|---|
| "too random" | no governing order; uniform draws everywhere | lower disorder %, add a grid or symmetry, Gaussian instead of uniform; clustering CV |
| "screensaver" | no arc, slow drift, centred, endless | parameter arc (`PACE-*`), payoff event; parameter variance over time |
| "no hierarchy" | uniform density | importance map; focal ratio |
| "muddy" | too many overlapping hues or alpha layers, mid-grey average | palette restriction (`ART-*`), fewer layers; chroma variance |
| "noisy" / "busy" | high-frequency energy, too many elements | octave cap, density down; FFT high-band |
| "boiling" | per-frame re-randomisation | stream splitting, slower t; boil index |
| "lifeless" | no variation in rate, perfectly periodic, uniform sizes | power-law sizes, noise-modulated speed, Molnár-style disorder |
| "obviously Perlin" | isotropic blobs at one scale, default 0.005 scale | domain warp, custom field, quantised angles, anisotropy |

## 15. Rules table

Every rule here is `GEN-`. Tier meanings are in the status block. M = measurable; J = judgement only.

| ID | Check | Threshold | Tier | Applies to |
|---|---|---|---|---|
| GEN-NO-WALLCLOCK | No `Math.random`, `Date.now`, `performance.now`, or rAF-accumulated state feeds visuals | zero hits outside allowlist; M (static scan + patched `Math.random`) | heuristic | all browser scenes |
| GEN-SEEDED-PRNG | Seeded PRNG with non-zero state; per-element streams | seed logged; state ≠ 0 (Vigna); M (scene state) | platform | all |
| GEN-PURE-TIME | Visual state is f(seed, t) or replayed at fixed dt | M via GEN-DETERMINISM-HASH | heuristic | all |
| GEN-DETERMINISM-HASH | Same frame identical across out-of-order renders | identical SHA-256 of RGBA; M | heuristic | all |
| GEN-FIXED-STEP | Simulations use fixed dt independent of fps, interpolated by alpha | dt constant; 24/60 fps renders agree at shared times within 1/255; M | heuristic (Fiedler) | particles, sims, agents |
| GEN-SEEK-CHECKPOINT | Seek cost bounded | ≤ K steps per seek with declared K; M (timing) | heuristic | stepped systems |
| GEN-PREVIEW-FINAL-PARITY | Preview changes only resolution and quality, never seed, dt or steps | param diff; M | heuristic | all |
| GEN-DISTRIBUTION-CHOICE | Each random parameter declares its distribution and bounds | declared; J on fitness | heuristic (Hobbs) | all |
| GEN-FBM-OCTAVE-CAP | Finest octave not above ~0.5 cycles/px | L^N·f0 ≤ 0.5 px⁻¹; M (params) | heuristic | noise |
| GEN-CURL-DIVERGENCE | Advected particles over 1 s use divergence-free fields | M (numerical divergence ≈ 0) or J | heuristic (Bridson 2007) | particles |
| GEN-POISSON-SPACING | Even layouts use blue-noise or quasi-random sampling, not raw uniform | min-distance ≥ declared r; M | heuristic | layouts |
| GEN-STREAMLINE-MARGIN | Flow grid extends beyond frame | margin ≥ 0.5×width per side (Hobbs code) as a start; M | heuristic | flow fields |
| GEN-PARTICLE-DENSITY | Particles meant to read individually stay resolvable | NN spacing ≥ 6 px, size ≥ 2 px at 1080 wide; M | heuristic | particles |
| GEN-THIN-LINE-WIDTH | Moving lines wide enough not to shimmer | ≥ 1.5 px at delivery res; M (scene state) | heuristic | line work |
| GEN-CHROMA-DETAIL | Fine detail carried by luma; coloured features ≥ 2 px | no chroma energy above 4:2:0 Nyquist; M | platform (FFmpeg format) | yuv420p delivery |
| GEN-DETAIL-NYQUIST | Detail survives reference encode | SSIM ≥ 0.95 at platform bitrate (VCR start); M | heuristic | video |
| GEN-BANDING-DITHER | Smooth gradients dithered; no visible steps after encode | run test on decoded video; M | heuristic (Peters) | gradients, dark fields |
| GEN-TEMPORAL-BOIL | No unintended per-frame flicker | boil index ≤ 0.02 unless declared; M | heuristic | video |
| GEN-LOOP-SEAM | Seam step like interior steps; no duplicate frame | ≤ p95×1.25; M | heuristic | loops |
| GEN-FLASH-RATE | ≤ 3 general and ≤ 3 red flashes in any 1 s, or below area threshold | WCAG 2.3.1 text; M | standard | all video |
| GEN-FLASH-AREA | Concurrent flashing area under threshold when > 3/s | ≤ 25% of 10° field (WCAG); ≤ 25% of screen (ITU BT.1702-3, Ofcom "one quarter"); M | standard | all video |
| GEN-RED-FLASH | Saturated-red transitions counted separately | R/(R+G+B) ≥ 0.8 and Δu′v′ > 0.2; M | standard | all video |
| GEN-PATTERN-STRIPES | Regular patterns (>5 light-dark pairs) limited | stationary ≤ 40%, moving/oscillating ≤ 25% screen; one-direction flow exempt; M | standard (Ofcom, UK broadcast); heuristic elsewhere | patterns, hatching |
| GEN-FOCAL-HIERARCHY | Emergence concentrates on declared focal region | focal ratio ≥ 1.3; M + J (`ART-*`) | heuristic | compositions |
| GEN-COVERAGE | Coverage within brief range | 0.15–0.85 default; M | heuristic | all |
| GEN-TEXT-CALM | Field amplitude reduced under text and safe zones | amplitude in `textBounds()` + margin ≤ 50% of the frame's own maximum; M | heuristic | scenes with text |
| GEN-ARC-PARAMETERS | System has beginning, development, payoff via parameter keyframes | ≥ 2 parameter changes over duration; M (state) + J | heuristic | pieces over 5 s |
| GEN-AUDIO-SYNC | Audio-driven params from markers or precomputed envelopes, smoothed | no live analysis; flash re-check; M | heuristic | sound-led |
| GEN-SEED-CURATION | Seed chosen from a contact sheet, rationale logged | ≥ 16 seeds reviewed; M (log) | heuristic | all |
| GEN-SEED-VARIETY | Outputs not near-duplicates; no collapse | pHash ≥ 6/64; M | heuristic | sets, series |
| GEN-SERIES-VARIETY | Episodes vary within `BRIEF-*` shared-look bounds | per brief; M + J | heuristic | series |
| GEN-CLICHE-CHECK | Not the default look (rainbow Perlin, centred blob, default palette) | J (reviewer checklist) | heuristic | all |
| GEN-FLOAT-ENV | Render environment pinned (GPU/driver/flags) for chaotic or GPU systems | env recorded; M | heuristic | GPU, chaotic |

Expressive breaks: GEN-TEMPORAL-BOIL, GEN-COVERAGE, GEN-PARTICLE-DENSITY and GEN-CLICHE-CHECK may be waived when the brief declares the style and the reviewer confirms that the intent reads. The GEN-FLASH-*, GEN-RED-FLASH and GEN-PATTERN-STRIPES rules are never waived for public delivery.

## 16. VCR-specific rendering and delivery notes

- **Seeking breaks accumulation.** Anything that depends on the previous frame (feedback trails, `+=` velocities, RD, boids) gives wrong frames when seeked. It needs replay, checkpoints or a bake.
- **Capture fps is not sim fps.** A 24 fps and a 60 fps render of one scene must show the same motion. Only fixed dt plus interpolation guarantees this.
- **Seeks are not real time.** Do not use `setTimeout` or tweens that run on wall-clock time inside generative layers. `seek(t)` must set everything synchronously, or return a promise that the capture awaits.
- **Sub-frame aliasing.** Fast particles at 24 fps strobe. Accumulating sub-frames (render 4–8 times per frame and average) gives motion blur; that policy belongs to `MOTION-*` and it multiplies render cost.
- **`yuv420p` plus platform re-encode** is a two-stage loss. Test the decoded delivery file, not the PNGs. ProRes 4444 alpha masters keep full chroma but are not what audiences see.
- **Loops on social platforms** auto-repeat, so seam quality and flash analysis across the loop boundary both matter.

## 17. Medium-specific guidance

- **9:16 social (1080×1920).** Viewers often watch muted and close up, and the screen fills most of a phone's field of view, so take the conservative flash area of 25% of the screen. UI overlays cover the edges, so keep emergence and focal payoffs out of the zones owned by `TYPO-*` and `DELIVERY-*`. Tall frames tempt uniform vertical flow; break it with a focal band. Heavy re-encoding argues for lower particle density and fewer octaves.
- **16:9.** More horizontal room for flow and field "reading". Viewing is farther away on TV and desktop, so fine detail matters less, but broadcast deliveries carry Ofcom and ITU limits as standards.
- **Square.** Symmetry and radial systems sit naturally. A centred composition risks the "centred blob" cliché, so offset the focal point (`ART-*`).
- **Stills.** There is no temporal risk; resolution and print scale dominate. Hobbs' flow and packing guidance applies directly. Curate seeds at final resolution, since thumbnails hide line quality.
- **Loops.** Apply GEN-LOOP-SEAM and analyse flash while looping (WCAG). Keep loops long enough that the period is not obvious; that length is set in `PACE-*`.

## 18. Analysis and critique process (reviewer)

1. **Safety first (blocker).** Run the GEN-FLASH-RATE, GEN-FLASH-AREA, GEN-RED-FLASH and GEN-PATTERN-STRIPES checks on the decoded delivery, looped. Any failure is **blocker** severity.
2. **Determinism (blocker for production).** Run GEN-DETERMINISM-HASH and GEN-NO-WALLCLOCK. A nondeterministic scene cannot be re-rendered or patched.
3. **Delivery survival (major).** Run GEN-DETAIL-NYQUIST, GEN-CHROMA-DETAIL and GEN-BANDING-DITHER on the reference encode.
4. **Watch the motion at speed**, then frame-step. Check boil and the loop seam (major if unintended).
5. **Composition (major or minor).** Check GEN-FOCAL-HIERARCHY, GEN-COVERAGE and GEN-TEXT-CALM, and defer composition judgement to `ART-*`.
6. **Arc (major for pieces over 5 s).** Check GEN-ARC-PARAMETERS: is there a payoff?
7. **Originality (minor, or major in a series).** Check GEN-CLICHE-CHECK and the variety rules.
8. **Write findings** as `rule ID · severity · timecode or frame · observation in critique vocabulary · lever`. Example: "GEN-TEMPORAL-BOIL · major · 00:03–00:05 · background noise boils (index 0.07) · slow noise t-scale or hold values on twos."
Severity: **blocker** (safety, determinism), **major** (delivery damage, unintended boil, no hierarchy), **minor** (taste, cliché), **note**. Avoid over-applying rules: a declared style overrides the heuristic thresholds.

## 19. Creation process

1. Read the brief. Extract the mood axes, focal subject, durations, palette (`BRIEF-*`, `ART-*`) and audio markers.
2. Choose one core system and at most one secondary system. Write the parameter-to-adjective map.
3. Build determinism in from the first line: seeded PRNG, per-element streams, `f(seed, t)`, fixed dt, a checkpoint plan.
4. Sketch the parameter space with a sweep, then narrow the ranges.
5. Add direction: importance map, text calm zones, parameter arc and audio envelopes.
6. Render a contact sheet of 16–64 seeds at three times. Curate and log the choice.
7. Render a low-resolution preview with the same seed, dt and steps. Watch it at speed.
8. Verify: determinism hash, flash and stripes, reference encode (detail, chroma, banding), boil and seam, coverage and focal ratio.
9. Final render. Archive the seed, params and environment.

## 20. Authoritative sources and canon

- **Standards and regulators (the only `standard` sources):** WCAG 2.2 SC 2.3.1 and its Understanding document; ITU-R BT.1702-3 (2023); Ofcom Section 2 Guidance, Annex 1.
- **Platform:** YouTube recommended upload encoding settings; FFmpeg documentation.
- **Papers:** Perlin 1985 and 2002; Bridson 2007 (Poisson disk; curl noise with Hourihan & Nordenstam); Reynolds 1987; Jakobsen 2001; Stam 1999; Worley 1996; Jobard & Lefer; Runions et al.
- **Practitioner writing:** Hobbs; Quilez; Sims; Fiedler; Roberts; Peters; Vigna; DesLauriers; Lieberman; *The Book of Shaders*; Shiffman; *Generative Design*; Prusinkiewicz & Lindenmayer; Reas and Fry; Molnár.

## 21. Master checklists

**Analysis:** GEN-FLASH-RATE · GEN-FLASH-AREA · GEN-RED-FLASH · GEN-PATTERN-STRIPES · GEN-DETERMINISM-HASH · GEN-NO-WALLCLOCK · GEN-DETAIL-NYQUIST · GEN-CHROMA-DETAIL · GEN-BANDING-DITHER · GEN-TEMPORAL-BOIL · GEN-LOOP-SEAM · GEN-FOCAL-HIERARCHY · GEN-COVERAGE · GEN-TEXT-CALM · GEN-ARC-PARAMETERS · GEN-CLICHE-CHECK · GEN-SEED-VARIETY · GEN-SERIES-VARIETY.

**Creation:** GEN-SEEDED-PRNG · GEN-PURE-TIME · GEN-FIXED-STEP · GEN-SEEK-CHECKPOINT · GEN-DISTRIBUTION-CHOICE · GEN-FBM-OCTAVE-CAP · GEN-CURL-DIVERGENCE · GEN-POISSON-SPACING · GEN-STREAMLINE-MARGIN · GEN-PARTICLE-DENSITY · GEN-THIN-LINE-WIDTH · GEN-AUDIO-SYNC · GEN-SEED-CURATION · GEN-PREVIEW-FINAL-PARITY · GEN-FLOAT-ENV.

## 22. Caveats

- **Sources disagree on flash area.** WCAG uses 25% of a 10° field (341×256 at 1024×768, or 87,296 CSS px), while ITU and Ofcom use 25% of the screen. On a full-screen phone the two differ; VCR takes the stricter figure per check. Ofcom says "one quarter" for flashes and "twenty five per cent" only for moving patterns. The Ofcom text was read from the 2015 Issue 11 copy hosted by Clearcast, because Ofcom's own 2017 Issue 12 PDF blocked fetching.
- **Hobbs's flow-field resolution** is stated as 0.5% of width in prose but written as 1% in code.
- **Weak evidence.** All particle-density, boil, coverage, seam, SSIM and pHash thresholds are VCR starting values without research backing. No audience studies on generative aesthetics were found; the craft claims are expert taste.
- **Likely to go out of date:** platform bitrates and re-encoding behaviour; whether headless Chromium uses a GPU; WebGPU determinism.
- **Not fetched** (claims not relied upon numerically): Stam, Worley, Gustavson, Runions, Prusinkiewicz & Lindenmayer, Quilez's SDF pages, and the TikTok and Instagram specs. The ECMAScript spec, Quilez's warp article, Perlin's gradient set and Wellons' hash-prospector were confirmed against primary sources by the enrichment pass.

## 23. Verification ledger (checked 2026-11-29)

| Claim | Result | Source |
|---|---|---|
| Math.random "implementation-defined algorithm or strategy", no args | confirmed (primary) | ECMA-262 2023 §21.3.2.27 (tc39.es) |
| xoshiro128** 32-bit all-purpose; non-zero state | confirmed | Blackman & Vigna C source; prng.di.unimi.it |
| Semi-fixed not exactly same due to float; alpha interpolation; 0.25 clamp | confirmed | Fiedler, Fix Your Timestep! |
| G=2^-H; G=0.5 most popular; 3/6/9 dB per octave; detune 2.01 | confirmed | Quilez, fBM |
| fbm(p+fbm(p+fbm(p))) attributed to Quilez 2002 | confirmed (secondary) | Book of Shaders ch.13 |
| Warp offsets (5.2,1.3), (1.7,9.2), (8.3,2.8), strength 4 | confirmed (primary) | Quilez, "Domain warping" (iquilezles.org/articles/warp) |
| Flow grid ~0.5% width; step 0.1–0.5%; 50% margin; "About 90%… Perlin" | confirmed (code shows 1%: internal inconsistency) | Hobbs, Flow Fields |
| Uniform clumps; Gaussian outliers; Pareto size balance | confirmed | Hobbs, Probability Distributions |
| k=30; cell r/√n; annulus r–2r; 2N−1 iterations | confirmed | Bridson 2007 PDF |
| RD DA=1.0, DB=.5, f=.055, k=.062; mitosis/coral values; map ranges | confirmed | Sims, rd.html |
| 6t^5−15t^4+10t^3 fade | confirmed | Perlin 2002 PDF |
| 12 cube-edge gradients, padded to 16 | confirmed (primary) | Perlin, "Improving Noise" 2002 (NYU PDF) |
| lowbias32 hash, bias 0.17353 | confirmed | Wellons, hash-prospector README |
| Curl noise divergence-free, 2007 | confirmed | ACM DL record; Blender dev blog |
| Boids 1987, CG 21(4) pp.25–34 | confirmed | red3d.com |
| Verlet update; "3 or 4 iterations" | confirmed | Jakobsen PDF (CMU copy) |
| R2 plastic constant 1.324717957244746 | confirmed | Roberts, Extreme Learning |
| Molnár 1% de désordre 1976 | confirmed | Right Click Save interview |
| WCAG flash, area, red, loop, exemption text | confirmed | W3C Understanding SC 2.3.1 (WCAG 2.2) |
| ITU BT.1702-3 25% area, >3 flashes, 360/334 ms | confirmed | ITU-R BT.1702-3 PDF (via subagent) |
| Ofcom one quarter; 9 frames; stripes >5 pairs, 40%/25% | confirmed (2015 issue); 2017 issue unverified | Ofcom Annex 1 via Clearcast copy |
| Blue noise 64² recommended; 16²–1024²; CC0 | confirmed | Peters, momentsingraphics.de |
| yuv420p 1 Cr & Cb per 2x2 Y | confirmed (search snippet) | FFmpeg pixfmt.h doxygen |
| sws_dither options | confirmed | ffmpeg-scaler docs |
| deband defaults 0.02 / 16 px | confirmed (official source) | FFmpeg vf_deband.c doxygen (ffmpeg.org) |
| YouTube 1080p SDR 8/12 Mbps; 4:2:0; High Profile | confirmed (platform) | YouTube Help 1722171 |
| TikTok/Instagram upload specs | not found (not searched within budget) | — |
| Particle-count perceptual threshold for 1080×1920 | not found; arithmetic only | — |
| Fidenza rarity quote | confirmed (secondary) | Curated.xyz |
