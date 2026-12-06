# CAMERA: Camera, Lens and Spatial Staging for 3D and 2.5D Motion Graphics

Virtual cinematography for code-first motion graphics comes down to a few things an agent can measure: the lens (field of view per axis, recomputed for each aspect ratio), screen-space camera speed (kept under the judder rule of thumb), a stable horizon and up vector, and the subject's projected size and position inside the safe area. Motivation, staging, reveals and avoiding the generic slow orbit are judgement calls, and a reviewer has to make them while watching in motion, not from stills.

> **Status.** Seed reference for the `CAMERA-*` pillar (`references/cinematography/`). **Scope:** what a virtual camera sees and how it moves through space in three.js, Blender, CSS 3D and 2.5D parallax. **Out of scope:** easing and timing (`MOTION-*`), cuts and shot length (`PACE-*`), flat composition (`ART-*`), light (`LIGHT-*`), surfaces (`MAT-*`), text safe areas and legibility (`TYPO-*`), vestibular thresholds (`A11Y-*`), encoding (`DELIVERY-*`). **Tiers:** `standard` means a published standard or a geometric or optical identity checked by derivation. `platform` means vendor documentation (three.js, Blender, RED, Meta), which can change without notice. `heuristic` means a practitioner rule, a secondary source or a VCR working value. Researched 2026-11-29.

## TL;DR

- **Field of view is the lens, and the tools define it differently.** three.js `fov` is *vertical*, and its default of 50° is a wide lens at 16:9 (about 79° horizontal). Blender's default is 50 mm on a 36 mm sensor, and Sensor Fit Auto fixes the *long* side. Declare each lens as a full-frame-equivalent focal length and derive FOV for every delivery aspect (`CAMERA-LENS-DECLARED`, `CAMERA-FOV-ASPECT`).
- **Screen-space speed is the main delivery risk, and it can be measured.** RED's rule of thumb is "pan no faster than a full image width every seven seconds" (24 fps, 180° shutter). Flag faster moves. Then slow them, add deterministic shutter-accurate blur, or declare a whip (`CAMERA-PAN-SPEED`, `CAMERA-MOTION-BLUR`).
- **The generic 3D look is the default failure for agents.** It means a slow orbit of a centred object, the default lens, unmotivated shake and shallow focus everywhere. Every move needs a stated motivation and every focus pull a target, and both should be reviewed as motion (`CAMERA-MOVE-MOTIVATED`, `CAMERA-GENERIC-ORBIT`).

## Key findings

1. **three.js `fov` is "The vertical field of view, from bottom to top of view, in degrees. Default is 50."** `filmGauge` is the "Film size used for the larger axis. Default is 35 (millimeters)" [1]. In the source, film height = `filmGauge / max(aspect, 1)` [2]. So one `fov` value gives different horizontal coverage, and a different focal length, at every aspect.
2. **Blender's camera defaults are `lens` 50 mm, `sensor_width` 36 mm and `sensor_fit` 'AUTO'** [3]. Auto "Calculates a square sensor size based on the larger of the Resolution dimensions" [4]. Blender holds the long-side FOV, while three.js holds the vertical FOV, so a shot moved between them changes unless converted.
3. **Judder:** "The rule of thumb is to pan no faster than a full image width every seven seconds… based on traditional theatrical viewing at 24 fps with a 180° shutter angle". RED adds that it is "not an all-or-nothing limit", and that for swish pans "the normal rule of thumb doesn't apply" [13].
4. **Blender sets the shutter in frames.** `motion_blur_shutter` is "Time taken in frames between shutter open and close (… default 0.5)", which equals 180°, and motion blur is off by default [5]. EEVEE accumulation rounds the sample count "up to the next multiple of steps" [7].
5. **CSS perspective is a one-parameter pinhole camera.** Scale "is proportional to d/(d − Z) where d… is the distance from the drawing plane to the assumed position of the viewer's eye". Opacity, filters and clipping force `transform-style` to `flat` [11].
6. **Up-vector flips are documented.** For Track To: "If the constraint owner is almost directly above the target, the roll around the tracking axis will become unstable… use the Damped Track Constraint instead" [9]. Damped Track "uses a pure swing rotation to minimize rolling" [10].
7. **WCAG 2.3.3 (AAA) names parallax:** "Another animation that is often non-essential is parallax scrolling" [12]. It covers interaction-triggered motion. `A11Y-*` owns the thresholds.
8. **The evidence that wider FOV causes more cybersickness is mixed.** In a 50-minute game-imagery study, van Emmerik, de Vries and Bos (TNO, *Displays*, 2011) found "more sickness occurred in conditions where internal and external FOV were congruent than otherwise" [15]. Yip and Saunders' 2023 experiment (*Cognitive Research*) calls its result "consistent with previous findings that cybersickness is greater with large FOV" [18]. Arthur's 2000 UNC dissertation tested HMD FOVs of 48°, 112° and 176° and found "no trend of higher total sickness… with wider FOV" [17]. No flat-screen threshold exists.
9. **2.5D photo parallax fails at disocclusions.** 3D Ken Burns needs "context-aware color- and depth-inpainting… in the extreme views of the camera path" [20]. One Shot 3D Photography expands a layered depth image "for 50 iterations" [21].
10. **True isometric needs an orthographic camera at 45° yaw and about 35.264° pitch (arctan 1/√2)** [22]. Game-style "2:1 isometric" is dimetric, with axes at about 26.565° (arctan ½) [23].

## 1. Lens fundamentals

**Formula (`standard`):** `FOV_axis = 2·atan(sensor_axis / (2f))`. A focal length means nothing without a sensor size. VCR states lenses as **full-frame-equivalent (36 × 24 mm)** focal lengths.

| FF-equiv. | H-FOV | V-FOV | Read |
|---|---|---|---|
| 14 mm | 104.3° | 81.2° | ultra-wide, edges stretch |
| 24 mm | 73.7° | 53.1° | wide, environment |
| 35 mm | 54.4° | 37.8° | moderate wide, establishing |
| 50 mm | 39.6° | 27.0° | "normal" (stills vocabulary) |
| 85 mm | 23.9° | 16.1° | product hero, portrait |
| 135 mm | 15.2° | 10.2° | telephoto, compressed, flat |

(Values derived from the formula.)

**Effects of focal length:**
- **Perspective comes from camera distance.** Changing the lens without moving the camera is just a crop.
- **Wide lenses** imply a close camera. They exaggerate depth, give strong parallax and a sense of speed, and stretch the edges of the frame. Close up on a logo or product, the result is caricature, which is a correctness bug for brand marks.
- **Long lenses** imply a distant camera. They compress depth, flatten shapes (good when proportion matters) and give little parallax.

**Orthographic or perspective.** An orthographic camera has parallel rays: no vanishing points and no parallax under a truck. Use it for isometric or axonometric explainers, for diagrams and data landscapes where heights must be compared (`DATA-*`), and for flat UI worlds. Use perspective for products, environments and reveals. An ortho camera that moves reads as a sliding diagram. For three.js ortho, bounds are in world units, and zooming changes the bounds or `zoom`. A perspective camera's near plane cannot be 0 [1]. A perspective camera can never be isometric, however long the lens.

**three.js `fov` against film focal lengths (worked example).** From [1][2], `setFocalLength(f)` sets `fov = 2·atan(0.5·filmHeight/f)`, where the gauge defaults to 35 mm, not 36. Derived:

| Aspect | `fov` | H-FOV | `getFocalLength()` (gauge 35) | FF-equiv. by long side |
|---|---|---|---|---|
| 16:9 | 50° | ≈79.3° | ≈21.1 mm | ≈21.7 mm (wide) |
| 1:1 | 50° | 50° | ≈37.5 mm | ≈38.6 mm |
| 9:16 | 50° | ≈29.4° | ≈37.5 mm | ≈38.6 mm |

So `new PerspectiveCamera(50, w/h)` gives two different lenses when rendered at 16:9 and 9:16. Recipe (a labelled example):

```js
// FF-equivalent lens held on the LONG side (matches Blender Sensor Fit Auto, 36 mm)
function applyLens(camera, ffMm, aspect) {
  const longFov = 2 * Math.atan(36 / (2 * ffMm));
  const vFov = aspect >= 1 ? 2 * Math.atan(Math.tan(longFov / 2) / aspect) : longFov;
  camera.fov = THREE.MathUtils.radToDeg(vFov);
  camera.aspect = aspect;
  camera.updateProjectionMatrix(); // "Must be called after any change of camera properties" [1]
}
```

Choose deliberately which axis stays fixed. Options are the long side, the vertical, the horizontal, or a subject fit, where you solve for the distance at which the subject's projected box fills a target fraction (`ADAPT-*` owns reframing).

**Blender (worked example).** The defaults are `lens` 50, `sensor_width` 36, `sensor_height` 24 and `sensor_fit` 'AUTO' [3]. At 16:9 the default camera gives about 39.6° horizontally. At 9:16 it gives 39.6° *vertically* and only about 22.9° horizontally, so it is tight. The manual describes the dolly zoom: "While the camera is moving towards an object the Focal Length property can be decreased to produce a Dolly Zoom camera effect" [4].

**CSS 3D (worked example).** Set `perspective: d` on the parent, with the eye at `perspective-origin` (default `50% 50%`) [11]. The equivalent vertical FOV is `2·atan(H/(2d))`. At H = 1920 and d = 1000 px that is about 87.7°, an ultra-wide lens. To set a lens, solve `d = H / (2·tan(vFOV/2))`. Small `perspective` values give the cheap card-flip distortion. Three spec gotchas [11]:
- every intermediate element needs `preserve-3d`;
- "opacity, filters and properties that affect clipping" flatten the context;
- interpenetrating planes are sorted with Newell's algorithm.

**FOV across aspects.**
- **9:16:** horizontal FOV is scarce. Prefer vertical subjects, top-down framing, and pedestal or crane moves.
- **16:9:** horizontal moves feel natural. Wide coverage shows empty voids, so dress the environment.
- **1:1:** the centred-orbit cliché is strongest here.

Hold the subject's projected size constant across aspects, not the `fov` number (`CAMERA-FOV-ASPECT`).

## 2. Shot vocabulary for non-human subjects

Canon shot sizes use body landmarks (Mascelli [25]). For products, logos and data, VCR uses the **subject's projected height as a fraction of frame height**. These are working values, not canon:
- **EWS** under 10%: context, scale, isolation.
- **WS** 25–50%: the object in its world.
- **MS** 60–90%: the whole object.
- **CU:** a feature fills the frame and the silhouette is cropped. Reads as material and touch.
- **ECU:** a texture, a glyph or a single data point. Reads as precision and emphasis.

**Angles.** Meanings are expert convention. Mascelli covers "Camera height and angle" and "Point-of-view" [25].
- **Eye level** is neutral. For an object, it means the height people normally see it from.
- **Low angle** reads as monumental. It suits logos and hero products.
- **High angle** reads as an overview and diminishes the subject. It suits system explainers.
- **Top-down** reads as a diagram or flat lay. It looks cheap if nothing in the scene has height.
- **Dutch (roll)** reads as unease or energy. On a logo it looks like a mistake unless it is held and motivated. Declare it to waive `CAMERA-HORIZON-LEVEL`.
- **For data,** low angles exaggerate tall bars, so do not distort encoded magnitudes without a waiver (`DATA-*`).

## 3. Framing in depth

- **Depth cues:** occlusion, relative size, height in frame, atmosphere (`LIGHT-*`/`FX-*`), texture gradient, defocus and, strongest in motion, **motion parallax**. A move with no foreground (FG) and no background (BG) reads as a 2D scale (`CAMERA-DEPTH-LAYERS`).
- **Leading lines** converge on vanishing points, so put the subject near the convergence. Wide lenses strengthen convergence.
- **Scale cues:** "no sense of scale" usually means no reference objects plus a mid lens at mid distance. For big subjects, use a low camera, a wide lens and known objects in frame. For small subjects, use a high camera, a tight frame and shallow focus to get the miniature read.
- **Negative space in depth:** leave empty depth to move into. A flat-colour BG kills parallax.
- **Vertical delivery:** stack FG low, subject in the middle and BG high. Keep the subject inside `TYPO-SAFE`. Reframing belongs to `ADAPT-*` and flat composition to `ART-*`.

## 4. Depth of field

**Optics (`standard`; formulas cross-checked against a secondary source [24]):**
- **Hyperfocal distance:** `H ≈ f²/(N·c) + f`.
- **Focus limits:** near limit `D_n ≈ s·H/(H+s)`, far limit `D_f ≈ s·H/(H−s)`.
- **Circle of confusion (CoC):** 0.03 mm is "a value typically used in 35 mm photography" [24]. For pixel delivery, set CoC to about 1 px: 36 mm / 1920 px ≈ 0.019 mm (derived).
- **Blur grows with f²/N.** Very shallow focus on a wide shot gives the miniature look.

**Tools:**
- **Blender** is physically based. `aperture_fstop` defaults to 2.8 and `aperture_blades` to 0, in the range [0, 16]. The API describes blades as "Number of blades in aperture for polygonal bokeh (at least 3)" [8]. The manual says "the minimum amount of blades to enable the bokeh effect is 3, resulting in a triangular-shaped blur" [4]. With fewer than 3 blades the aperture is circular. An archived Blender wiki puts it as: with "3 or more, a polygonal-shaped aperture will be used instead of a circle" [28]. A Focus Object can drive the focus distance [4].
- **three.js** does DoF in post. `BokehPass(scene, camera, {focus, aperture, maxblur})` [26] blurs from the depth buffer. Its `aperture` is a shader scale, not an f-number. `PerspectiveCamera.focus` (default 10) "does not influence the projection matrix unless a StereoCamera is being used" [1], so set the pass's focus explicitly.
- **Post-process DoF artefacts:** haloes at depth edges, no partial occlusion, and wrong depth for transparent planes such as text and particles.

**Practice:**
- A **rack focus** is a cut inside the shot and needs an attention reason. Its timing belongs to `MOTION-*`.
- **Focus must land on the subject:** check `D_n ≤ subjectDist ≤ D_f` (`CAMERA-FOCUS-ON-SUBJECT`).
- **Blur used to hide unresolved models or empty sets is an agent anti-pattern** (`CAMERA-DOF-PURPOSE`).
- Readable text must be in the sharp band or in a screen-space layer. `TYPO-*` owns legibility (`CAMERA-DOF-TEXT`).
- VR research uses DoF blur to reduce sickness, at a cost: "using blur effects leaves only a portion of the view clearly visible" [29].

## 5. Camera movement

The camera state is position **p(t)**, quaternion **q(t)**, focal length f(t) and focus s(t).

| Move | Changes | Parallax | Typical motivation |
|---|---|---|---|
| Pan/tilt | yaw/pitch | none | follow, survey |
| Roll | roll | none | disorientation, transition |
| Dolly (push/pull) | p along the view axis | radial | approach, emphasis, context |
| Truck | p lateral | strongest | reveal depth, follow |
| Pedestal/crane | p vertical/arc | vertical | rise to reveal, scale |
| Orbit | p on a circle, look-at | rotational | show form |
| Zoom | f only | none (a crop) | punch-in; reads as "video" |
| Dolly zoom | p and f together | depth stretch | realisation |
| Shake | noise on p, q | small | impact, presence |

**The maths:**
- **Parallax:** a lateral move T shifts a point at depth Z by `Δx_px = f_px·T/Z`, where `f_px = (H_px/2)/tan(vFOV/2)`. The speed ratio between two layers is `Z_far/Z_near`.
- **Dolly zoom:** to hold the subject at fraction h at distance D(t), use `vFOV(t) = 2·atan(H_subj/(2·h·D(t)))`.
- **Zoom against dolly:** prefer a dolly for anything meant to feel physical.

**Motivated or decorative.** A move is motivated when it does one of these:
- reveals new information;
- follows a subject;
- relates two things;
- establishes scale;
- lands a beat (timing belongs to `PACE-*`/`MOTION-*`);
- expresses a story state, such as a push-in for realisation or a pull-out for isolation.

Low-amplitude decorative drift is acceptable as a hold, but it must not be the shot's only idea (`CAMERA-MOVE-MOTIVATED`, judgement only).

**Speed and judder.**
- **RED:** judder "is ultimately determined by how fast a scene moves from one side of the screen to the other", "higher contrast and abrupt dark-light transitions are typically more susceptible to strobing", and nearby objects judder first [13].
- **Adobe community KB (secondary):** "Fine detail must move at an even number of pixels per frame" and "Use motion blur. Use as much as it takes to hide problems" [14].
- **Derived budget:** one width per 7 s at 24 fps is about 0.60% of the width per frame. That is about 11.4 px/frame at 1920 wide and about 6.4 px/frame at 1080 wide.
- RED says fps and shutter "can influence… the optimal panning speed" but gives no formula [13]. VCR therefore keeps the rule in widths per second.
- Acceleration and easing belong to `MOTION-*`. This pillar requires only that there are no velocity steps except at declared hits (`CAMERA-ACCEL-CONTINUOUS`).
- **"Floaty"** means long ease tails and an aimless path. **"Robotic"** means linear keys with velocity steps.

**Rigs.**
- **Separate the path from the aim.** Put position on a spline (Catmull-Rom/Bézier, or Blender Follow Path) and aim at a smoothly moving look-at target. In Blender, use Track To or Damped Track on an Empty [9][10]. In three.js, set `camera.up` *before* `lookAt()`, which "directly computes the rotation matrix… and stores it as quaternion" [31].
- **Gimbal lock and up flips.** Euler interpolation can lose an axis, and look-at is undefined when the view is parallel to up [9]. Fixes:
  - slerp quaternions with a sign check;
  - keep elevation under 90° by a margin;
  - for overhead moves, transport the up vector along the path rather than using world up.
- **Loop seams.** p, q, f and s *and their first derivatives* must match at t = 0 and t = duration. Orbit exactly 360°·k with linear timing across the seam. An eased loop hitches (`CAMERA-LOOP-SEAM`).
- **Near and far** default to 0.1 and 2000 [1]. Through-object moves need a small near. A tiny near with a huge far causes z-fighting.

**Shake.** Use seeded noise as a pure function of t, never per-frame `Math.random()`. Rotational shake moves the whole frame and is more vestibular than translation (`heuristic`). Keep it inside the judder budget unless it is meant to blur (`CAMERA-SHAKE-JUSTIFIED`).

## 6. Staging and blocking

- **Block the subject first, then the camera.** Agents often orbit a static subject when moving the subject, or the light (`LIGHT-*`), would be clearer.
- **The 180° line and screen direction.** Keep the camera on one side of the action axis across cuts. Mascelli covers screen direction under Continuity [25]. In graphics this includes *semantic* direction, such as left-to-right timelines (`CULTURE-*`). Crossing the line on screen, with the move visible, is fine (`CAMERA-SCREEN-DIRECTION`).
- **Reveals:**
  - an occlusion reveal needs a real FG object and good parallax;
  - a reveal out of darkness is shared with `LIGHT-*`;
  - going *through* an object needs geometry with thickness and a small near plane;
  - a rack reveal pulls focus;
  - a pull-out reveal goes from ECU to context, the classic product-launch structure.
- **Continuity across episodes:** record a lens kit of 2–4 FF-equivalent focal lengths, camera-height conventions and a move vocabulary in `BRIEF-*` (`CAMERA-SERIES-KIT`).

## 7. 2.5D and parallax

**Layered parallax from flat art:**
- A layer at depth Z_i moves `f_px·T/Z_i`. Speeds must decrease with depth (`CAMERA-PARALLAX-ORDER`).
- In faked 2D, scale layers by `d/(d−Z)` [11] so that scale and parallax agree.
- Overscan each layer by its maximum displacement plus the blur extent (`CAMERA-PARALLAX-EDGE`).
- **The ratio is a design variable.** A BG near 0.8× the FG speed reads shallow. Near 0.1× it reads deep and fast. Full-frame large ratios are the WCAG-cited trigger [12].

**Camera projection on photos:**
- **Method:** paint or estimate a depth map, displace a subdivided plane, project the photo from the original camera, then move the camera. The technique comes from compositing tools such as After Effects and Nuke. Open equivalents are Blender (Displace plus UV Project) and three.js (`displacementMap` or a vertex shader).
- **Artefacts:** rubber-sheet *stretching* across depth edges, and *tears* where hidden content is exposed. Research systems inpaint colour and depth at the path's extreme views [20], or expand layered depth images [21].
- **Practical limits (`heuristic`):**
  - keep translation small relative to FG depth;
  - prefer push-ins over trucks;
  - keep orbits to a few degrees;
  - split meshes at depth edges;
  - inpaint behind cutouts.

**When 2.5D reads as cheap:** cardboard layers, stretched hair and foliage, parallax on everything, static lighting under a moving viewpoint (`MAT-*`), and moves longer than one gesture. It succeeds with short, single-axis, motivated moves on photos with strong FG/BG separation. It is an established documentary language ("the Ken Burns effect" [20]).

## 8. Comfort and safety

- **Mechanism:** visually induced motion sickness comes from visual–vestibular conflict during vection. "Peripheral motion information increases the visual–vestibular conflict" [18].
- **The evidence (lab audience studies, games and HMDs, limited transfer to phones):**
  - in van Emmerik, de Vries and Bos's 50-minute TNO study (*Displays*, 2011), congruent internal and external FOV caused more sickness [15];
  - "absolute FOV size itself not necessarily affects sickness" [16];
  - in Arthur's 2000 UNC dissertation, which tested HMD FOVs of 48°, 112° and 176°, wide FOV "may… aggravate VR sickness in unusual circumstances with high vection; moving backgrounds, travel by flying, or rotating-scene stimuli" [17].
- **The measurement instrument** is the Simulator Sickness Questionnaire of Kennedy, Lane, Berbaum and Lilienthal (*International Journal of Aviation Psychology* 3(3):203–220, 1993), built from a survey of 3,691 simulator hops. It has 16 symptoms in Nausea, Oculomotor and Disorientation clusters, weighted 9.54, 7.58 and 13.92, and total score = sum × 3.74 [19].
- **High-risk camera patterns (`heuristic`):** sustained wide-lens forward travel, continuous rotation or roll, full-frame large-ratio parallax, and shake (`CAMERA-VECTION-RISK`).
- **WCAG 2.3.3:** "Motion animation triggered by interaction can be disabled, unless the animation is essential". Motion animation is defined as "addition of steps between conditions to create the illusion of movement", and an erratum amends the definition to "*not* exclude blurring" [12]. Thresholds and reduced-motion variants belong to `A11Y-*` (`CAMERA-REDUCED-MOTION`).
- **Safe zones:** the subject's projected box, not just its text, must stay inside `TYPO-SAFE` at key frames (`CAMERA-SUBJECT-SAFE`). For context, Meta's Ads Guide says "Consider leaving roughly 14% of the top, 35% of the bottom, and 6% on each side of your asset free from text, logos, or other key creative elements". At 1080 × 1920 that is 269/672/65 px, and Reels ads with disclaimers should keep the bottom 40% clear [27]. `TYPO-*` owns these values.

## 9. Delivery survival

- **Frame rate:** RED says high-frame-rate playback "can reduce the appearance of judder… without having to decrease the panning speed" [13]. Perception thresholds belong to `MOTION-*`.
- **Fine geometry** (grids, wireframes, thin text) strobes under camera motion. Thicken it, anti-alias it, blur it or slow the move [13][14] (`CAMERA-FINE-DETAIL-MOTION`).
- **Shutter:** shutter angle = 360° × the open fraction. Blender's 0.5 frame equals 180° [5]. In Cycles, "shutter time 1.0 blurs over the length of 1 frame", and the shutter can sit at Start, Center or End on Frame [6]. EEVEE adds post-process vector blur over "three time steps using pixel velocity" plus accumulation steps [7].
- **Headless Chromium has no native motion blur.** Use deterministic sub-frame accumulation (§12). Choose the sample count as `N ≥ ceil(px_per_frame × shutter_fraction)` so each sub-step is at most about 1 px (derived). Too few samples show ghost copies.
- **Compression:** whole-frame motion over high-frequency texture (foliage, grain, particles, grids) is where platform re-encodes break first. Use slower moves, lower-frequency BG detail and blur. Bitrates belong to `DELIVERY-*` (`CAMERA-COMPRESSION-RISK`).

## 10. Sameness and cliché

**The generic 3D look:**
- a centred object on a slow orbit in a gradient void;
- a default lens nobody chose;
- shallow focus everywhere, with post-process haloes;
- constant drift or shake;
- a slow push-in on every shot;
- an unmotivated dolly zoom;
- a straight-on camera at the subject's mid-height with no FG or BG.

**Why agents default to it:** library defaults, OrbitControls demos, the idea that constant motion is "safe", and judging from stills, where each orbit frame looks like a good hero still.

**How to detect it:**
- constant angular velocity about the subject;
- a box centre that never leaves the frame centre;
- `fov` equal to the library default;
- DoF on in every shot;
- shake noise in every shot.

**How to avoid it:** choose the lens for the subject's shape, add FG, use height, let the subject move, hold still where information lands, vary motivated moves, and keep to a series lens kit. **Breaking these is legitimate when intended.** A perfectly centred symmetric orbit is iconic for a ceremonial logo sting if the brief asks for stillness.

## 11. Critique vocabulary to parameters

| Phrase | Usual cause | Measurement |
|---|---|---|
| "Floaty camera" | long ease tails, aimless drift | acceleration profile; time under 10% of peak velocity; beat alignment (`PACE-*` markers) |
| "Robotic" | linear keys | velocity discontinuities |
| "No sense of scale" | no references, mid lens at mid height | scale cues (judgement), camera height, FOV |
| "Lens too wide" | short focal length close to the subject | FF-equivalent focal length, distance, edge stretch |
| "Too long / flat" | telephoto, no depth | FOV; parallax ratio ≈ 1 |
| "Camera is lost" | no target, drifting aim | subject box off-centre or unsafe; look-at velocity |
| "Unmotivated move" | decorative orbit | motivation field (judgement) |
| "Flat staging" | no FG/BG | number of depth layers; parallax ratio |
| "Judder/strobing" | over budget, high contrast, no blur | screen speed; shutter |
| "Horizon's off" | unintended roll | roll angle |
| "It flipped" | up singularity, Euler wrap | per-frame orientation jump |
| "Cheap 2.5D" | stretch, cardboard layers | overscan; disocclusion; move size |

## 12. Measurement and how to measure in VCR

**Proposed contract extension (not yet in VCR).** `window.__scene.camera(t)` returns `{position, quaternion, fovY, aspect, near, far, projection, focus?, filmGauge?}`. `window.__scene.subjects(t)` returns named world bounding boxes (8 corners) and depth tags for 2.5D layers. Without these, fall back to DOM transforms or frame analysis.

- **Lens and FOV** (`CAMERA-LENS-DECLARED`, `CAMERA-FOV-ASPECT`, `CAMERA-WIDE-CLOSE`).
  - *Inputs:* camera parameters at t.
  - *Calculation:* effective vFOV = `2·atan(tan(fov/2)/zoom)` (`getEffectiveFOV` [1]); hFOV = `2·atan(tan(vFOV/2)·aspect)`; FF-equivalent focal length = `18/tan(longFOV/2)` mm; for CSS, `2·atan(H/(2d))`.
  - *Sampling:* every frame if the lens animates, otherwise once per shot.
  - *Failures:* `setViewOffset` or `filmOffset` crops, custom projection matrices, and per-element CSS `perspective()`.
- **Subject size, safe area and occlusion.**
  - *Calculation:* project the 8 corners with view-projection and take the pixel bounding box. Size is box height over frame height. The box must sit inside the `TYPO-SAFE` rect. Occlusion is the visible ID-mask pixels divided by the silhouette pixels.
  - *Sampling:* every frame, asserted at `markers` and holds.
  - *Failures:* corner boxes overestimate rotated silhouettes, corners behind the camera (w < 0) must be clipped, and skinned meshes need per-frame bounds.
- **Speed and acceleration** (`CAMERA-PAN-SPEED`, `CAMERA-ACCEL-CONTINUOUS`, `CAMERA-STILL-FRAME`).
  - *Calculation:* project reference points (the subject anchor and BG points at several depths) at t and t + 1/fps. Widths per second = `|Δx_px|·fps/width`, flagged above 1/7. Angular speed = `2·acos(min(1,|q1·q2|))·fps`. Flag velocity jumps above k× the local median.
  - *Sampling:* every delivery frame at delivery fps.
  - *Failures:* trucks need points at several depths (FG judders first [13]), whips must be declared, and optical-flow fallbacks fail on textureless voids.
- **Horizon and up vector.**
  - *Calculation:* roll = `asin((q·x̂)·worldUp)`. Flag a sign flip of `(q·ŷ)·worldUp`, or a per-frame angular step above 3× the shot median. Use |dot| because q and −q are the same rotation.
- **Loop seam.**
  - *Calculation:* compare the step from the last frame to frame 0 with its neighbouring steps, for p, angle, FOV and focus.
  - *Failure:* when `seek(duration) = seek(0)`, the seam frame is counted twice.
- **Parallax.**
  - *Calculation:* per-layer screen displacement per frame, its ratio to a reference layer, and monotonicity in depth. The layer bounds, inflated by the blur extent, must cover the frame.
  - *Failure:* a layer's own animation confounds the ratio.
- **Focus.**
  - *Calculation:* for physical renderers, compute D_n and D_f (§4) with CoC in pixels. For BokehPass, check `|focus − subjectViewDepth|` against a project tolerance (it uses view-space depth [26]) and compare text edge contrast with a DoF-off render.
  - *Failure:* transparent planes may not write depth.
- **Motion blur.**
  - *Method:* seek N sub-times across the shutter interval, render, and average **in linear light**.
  - *Failures:* averaging in sRGB darkens highlights, and scenes whose state is not a pure function of t break.
- **Compression.**
  - *Calculation:* SSIM or PSNR (FFmpeg) between master PNGs and the decoded delivery on moving sections, compared with static sections. Thresholds belong to `DELIVERY-*`.

## 13. VCR rendering and delivery notes

- **Seeking makes the camera a pure function of t.** Per-frame damping, springs, physics or `lerp(current, target, 0.1)` give wrong results when frames are seeked out of order. Use closed-form or precomputed curves. This is the most common way agent-written three.js rigs break.
- **Fixed-fps capture** samples exactly at k/fps, so sub-frame peaks vanish. Re-run `CAMERA-PAN-SPEED` for each fps variant: a move that passes at 60 can judder at 24.
- **`yuv420p`** halves chroma, so thin coloured detail under motion smears first (`DELIVERY-*`/`FX-*`).
- **ProRes 4444 alpha:** accumulate blur in alpha too, or composited edges strobe.
- **Aspect variants are separate cameras.** Store a camera definition per aspect, not one `fov`.

## 14. Medium-specific guidance

- **9:16 (1080 × 1920):** recompute FOV and never reuse the 16:9 `fov`. Prefer pedestal, crane, tilt and push-in to long trucks. Lateral moves get a budget of about 6.4 px/frame at 24 fps (derived). Keep the subject box in `TYPO-SAFE`. The story must work muted (`SOUND-*`). Give the hook a decisive first frame instead of a slow establisher (`PACE-*`).
- **16:9:** trucks and pans feel natural, with a budget of about 11.4 px/frame at 1920 wide. Dress the environment.
- **1:1:** offset the subject or use height to escape the centred orbit.
- **Stills:** only lens, angle and DoF remain, so defaults show most here. Pull frames at resolved moments (`CAMERA-STILL-FRAME`).
- **Loops:** keep the state and its derivatives continuous, orbit 360°·k, use no easing at the seam, and make the noise periodic in t.

## 15. Analysis and critique process

1. **Read the intent:** the brief (`BRIEF-*`), the shot list and the motivation for each move. A missing motivation is already a finding.
2. **Run the measurable checks** on the camera data (§12).
3. **Watch in motion at delivery fps and size, twice:** once for story, once for artefacts. Never judge camera motion from contact sheets alone, because stills hide judder, floatiness, flips and seam hitches.
4. **Scrub the key frames:** first, each beat, last, the loop seam, and the frames where the subject is nearest the edge or most occluded.
5. **Check the decoded delivery file** on moving sections.
6. **Write findings** as rule ID, timecode, measurement, severity and a parameter-level fix.

**Severity:**
- **Blocker:** an up-vector flip; the subject outside the safe area at a beat; readable text out of focus; a seam hitch on a loop; a wide-close distorted brand mark; exposed layer edges.
- **Major:** over the judder budget with no blur or whip intent; an unmotivated hero move; lenses inconsistent across aspects or episodes; a strong vection pattern without the variant `A11Y-*` requires.
- **Minor:** a slight unintended roll; mild floatiness; a generic orbit on a non-hero shot; purposeless shallow DoF.
- **Note:** taste suggestions.

**Example finding:** "CAMERA-PAN-SPEED major @ 00:03.12–00:04.00: BG crosses at 1 width/2.9 s (≈2.4× budget) on a 24 fps master; slow to ≥7 s/width or add 180° accumulation blur (N ≥ 14)."

## 16. Creation process

1. **Write an intent line for each shot:** what the viewer must understand by the end, plus the move's motivation, or "locked off".
2. **Choose the lens kit** and record it in `BRIEF-*`. Pick lenses per subject shape.
3. **Block the subject first, then the camera.** Set the 180° line.
4. **Build FG, subject and BG,** plus scale cues.
5. **Rig it:** spline position, look-at aim, quaternions, pole handling, and near/far set from the scene extent.
6. **Compute FOV per aspect** and verify the subject box is inside `TYPO-SAFE`.
7. **Time it** with `MOTION-*`/`PACE-*`. Check the speed budget and decide the shutter.
8. **Use DoF only with a focus target,** and keep text sharp.
9. **Watch a low-quality motion proof** at delivery fps.
10. **Verify** with §12 and §15. Encode, then re-check the decoded file.

## 17. Authoritative sources and canon

- **three.js docs and source** [1][2]: ground truth for `fov`, `filmGauge`, near/far and focus.
- **Blender Manual and API** [3]–[10]: camera, Sensor Fit, DoF, motion blur and constraints.
- **W3C CSS Transforms 2** [11]: the CSS camera model. It is an Editor's Draft, not a Recommendation.
- **WCAG 2.2 Understanding 2.3.3** [12]: parallax as a vestibular trigger.
- **RED Panning Speed Best Practices** [13]: the citable primary source for the seven-second rule.
- **Mascelli, *The Five C's of Cinematography*** (1965) [25]: angles, continuity, cutting, close-ups and composition.
- **Katz, *Film Directing Shot by Shot*; Brown, *Cinematography: Theory and Practice*; Block, *The Visual Story*:** core canon for staging in depth, lenses and movement, and visual structure. Not fetched, so specific claims are unverified.
- **Niklaus et al. 2019** [20] and **Kopf et al. 2020** [21]: the research basis for depth-map parallax.
- **Cybersickness:** Kennedy SSQ [19], Bos/Toet [15][16], Arthur [17], the attention study [18] and the VR mitigation comparison [29].

## 18. Rules table

| ID | Check | Threshold | Tier | Applies to |
|---|---|---|---|---|
| `CAMERA-LENS-DECLARED` | Lens declared as FF-equivalent or explicit FOV; no silent defaults | value present | heuristic | 3D/CSS-3D; measurable |
| `CAMERA-FOV-ASPECT` | FOV recomputed per aspect from the declared lens and fit | within 0.5° | heuristic on platform defs [1][3][4] | multi-aspect; measurable |
| `CAMERA-WIDE-CLOSE` | No wide-close framing of marks or products | flag FF < 28 mm with box > 50% of height (working value) | heuristic | product/logo; measurable flag + judgement |
| `CAMERA-ORTHO-FOR-MEASURE` | Diagram, iso and comparative data scenes use ortho or a waiver | projection type | heuristic | explainers/data; measurable |
| `CAMERA-ISO-ANGLE` | Isometric = ortho, 45° yaw, 35.264° pitch | ±0.1° | standard [22][23] | isometric; measurable |
| `CAMERA-PAN-SPEED` | Screen speed ≤ 1 width per 7 s unless whip or blurred | ≤ 1/7 width/s | platform [13] | moving cameras; measurable |
| `CAMERA-FINE-DETAIL-MOTION` | Thin high-contrast detail under motion is mitigated | flag detail ≤ 2 px at > 50% of budget (working value) | heuristic [13][14] | detail; flag + judgement |
| `CAMERA-MOTION-BLUR` | Blur is shutter-specified and deterministic, with enough samples | N ≥ ceil(px/frame × shutter fraction) | platform [5][6][7] / heuristic | all; measurable |
| `CAMERA-ACCEL-CONTINUOUS` | No velocity steps except declared hits | per `MOTION-*` | heuristic | moving; measurable |
| `CAMERA-HORIZON-LEVEL` | Roll ≈ 0 unless Dutch declared | ≤ 0.5° (working value) | heuristic | all; measurable |
| `CAMERA-UP-STABLE` | No up flips or orientation jumps | step ≤ 3× median; no up sign flip | heuristic [9][10] | all; measurable |
| `CAMERA-LOOP-SEAM` | State and derivatives continuous at the seam | seam step within 10% of neighbours (working value) | heuristic | loops; measurable |
| `CAMERA-SUBJECT-SAFE` | Subject box inside `TYPO-SAFE` at key frames | 100% | platform via `TYPO-*` | all; measurable |
| `CAMERA-SUBJECT-OCCLUDED` | No unintended occlusion at holds | ≥ 90% visible (working value) | heuristic | all; measurable |
| `CAMERA-SUBJECT-SIZE` | Shot size matches intent per beat | §2 bands | heuristic | all; measurable |
| `CAMERA-FOCUS-ON-SUBJECT` | Subject within DoF when it must be sharp | D_n ≤ d ≤ D_f | standard [24] / platform units | DoF; measurable |
| `CAMERA-DOF-TEXT` | Readable text sharp or screen-space | within DoF | heuristic (`TYPO-*`) | text in 3D; measurable |
| `CAMERA-DOF-PURPOSE` | DoF directs attention, doesn't hide detail | n/a | heuristic | DoF; judgement only |
| `CAMERA-DEPTH-LAYERS` | Moving shots have depth for parallax | ≥ 2 depth bands, ratio ≠ 1 | heuristic | moving; measurable + judgement |
| `CAMERA-PARALLAX-ORDER` | Layer speed monotonic with depth | always | standard (pinhole) | 2.5D; measurable |
| `CAMERA-PARALLAX-EDGE` | No layer edge enters frame | overscan ≥ displacement + blur | heuristic | 2.5D; measurable |
| `CAMERA-PROJECTION-STRETCH` | Depth-projection stretch/tears within tolerance | n/a | heuristic [20][21] | photo parallax; judgement (+ partial) |
| `CAMERA-MOVE-MOTIVATED` | Motivation stated per move | present | heuristic | all; judgement only |
| `CAMERA-GENERIC-ORBIT` | Flag the generic orbit | constant ω about a centred subject > 70% of shot + default lens (working value) | heuristic | 3D; flag + judgement |
| `CAMERA-SHAKE-JUSTIFIED` | Shake seeded f(t) and motivated | no per-frame RNG | heuristic | shake; measurable + judgement |
| `CAMERA-SCREEN-DIRECTION` | Screen direction holds across cuts | sign of screen-x velocity | heuristic [25] | multi-shot; measurable |
| `CAMERA-SERIES-KIT` | Lens within the series kit | lens ∈ kit | heuristic | series; measurable |
| `CAMERA-NEAR-FAR` | Near/far fit the scene; no clipping or z-fight | near > 0 (perspective) | platform [1] | 3D; measurable |
| `CAMERA-CSS-FLATTEN` | No grouping properties on `preserve-3d` ancestors | none | standard [11] | CSS 3D; measurable |
| `CAMERA-REDUCED-MOTION` | Reduced-motion variant per `A11Y-*` | per `A11Y-*` | standard [12] | embeds, all; measurable (presence) |
| `CAMERA-VECTION-RISK` | Flag wide forward travel, long roll, full-frame parallax | no published flat-screen threshold | heuristic [15][17][18] | all; flag + judgement |
| `CAMERA-COMPRESSION-RISK` | Moving sections checked on the decoded delivery | per `DELIVERY-*` | heuristic | all; measurable |
| `CAMERA-STILL-FRAME` | Stills taken at resolved frames | ω ≤ 10% of shot peak (working value) | heuristic | stills; measurable |

Working values are VCR starting points, not sourced figures. Calibrate them against reviewer judgements.

## 19. Master checklists

**Analysis:**
- [ ] motivation per move (`CAMERA-MOVE-MOTIVATED`)
- [ ] lens and per-aspect FOV (`CAMERA-LENS-DECLARED`, `CAMERA-FOV-ASPECT`)
- [ ] no wide-close distortion (`CAMERA-WIDE-CLOSE`)
- [ ] speed and blur (`CAMERA-PAN-SPEED`, `CAMERA-MOTION-BLUR`, `CAMERA-FINE-DETAIL-MOTION`)
- [ ] continuity of motion (`CAMERA-ACCEL-CONTINUOUS`)
- [ ] horizon and up (`CAMERA-HORIZON-LEVEL`, `CAMERA-UP-STABLE`)
- [ ] subject safe, sized and visible (`CAMERA-SUBJECT-SAFE`, `-SIZE`, `-OCCLUDED`)
- [ ] focus (`CAMERA-FOCUS-ON-SUBJECT`, `CAMERA-DOF-TEXT`, `CAMERA-DOF-PURPOSE`)
- [ ] depth and parallax (`CAMERA-DEPTH-LAYERS`, `-PARALLAX-ORDER`, `-PARALLAX-EDGE`, `-PROJECTION-STRETCH`)
- [ ] cliché (`CAMERA-GENERIC-ORBIT`, `CAMERA-SHAKE-JUSTIFIED`)
- [ ] direction and kit (`CAMERA-SCREEN-DIRECTION`, `CAMERA-SERIES-KIT`)
- [ ] loops and stills (`CAMERA-LOOP-SEAM`, `CAMERA-STILL-FRAME`)
- [ ] comfort (`CAMERA-VECTION-RISK`, `CAMERA-REDUCED-MOTION`)
- [ ] decoded delivery (`CAMERA-COMPRESSION-RISK`)
- [ ] watched in motion at delivery fps

**Creation:**
- [ ] intent line per shot
- [ ] lens kit in `BRIEF-*`
- [ ] ortho and iso angles where needed (`CAMERA-ORTHO-FOR-MEASURE`, `CAMERA-ISO-ANGLE`)
- [ ] subject blocked first; 180° line set
- [ ] FG, subject, BG and scale cues
- [ ] spline, look-at, quaternions, poles, near/far (`CAMERA-UP-STABLE`, `CAMERA-NEAR-FAR`)
- [ ] camera a pure function of t
- [ ] per-aspect FOV and subject in `TYPO-SAFE`
- [ ] speed budget and shutter
- [ ] DoF only with a target
- [ ] CSS `preserve-3d` chain intact (`CAMERA-CSS-FLATTEN`)
- [ ] motion proof watched

## 20. Caveats

- **The seven-second rule is a heuristic** ("not an all-or-nothing limit" [13]) based on 24 fps theatrical viewing. Applying it to phones at 30 or 60 fps is extrapolation. VCR keeps it in widths per second and does not scale it by fps.
- **The FOV and sickness evidence conflicts** [15][17][18] and comes from games and HMDs. No flat-screen threshold was found, so `CAMERA-VECTION-RISK` is a flag, not a gate.
- **Shot-size bands, the wide-close cut-off and the roll, seam, orbit and occlusion tolerances are VCR working values.**
- **Katz, Brown and Block were not fetched.** Mascelli's scope was verified only from the publisher's description [25].
- **Tools drift.** three.js docs moved URLs, BokehPass parameters have changed over versions [26], and old Blender API pages showed a shutter default of 0.0. Re-verify at each update.
- **three.js `filmGauge` is 35 mm, not 36 mm,** so its focal lengths differ from full-frame-equivalent values by about 3%. Always name the convention.
- **The Blender pages could not be fetched directly** (robots block), so the defaults rest on official search snippets.

## 21. Verification ledger (2026-11-29)

| Claim | Result | Source |
|---|---|---|
| three.js `fov` vertical, default 50; `filmGauge` larger axis, 35 mm | confirmed | [1] |
| Film height = gauge / max(aspect, 1) | confirmed (source snippet) | [2] |
| near 0.1, far 2000; near 0 invalid for perspective; `focus` default 10, projection only via StereoCamera | confirmed | [1] |
| 16:9 default ≈ 79.3° hFOV, ≈ 21.1 mm | confirmed by derivation | [1][2] |
| Blender lens 50, sensor 36 × 24, fit AUTO | confirmed (API snippet; fetch blocked) | [3] |
| Sensor Fit Auto wording; dolly zoom note | confirmed (manual snippet) | [4] |
| Shutter default 0.5 frames; blur off by default | confirmed (API snippet); old API showed 0.0 | [5] |
| "shutter time 1.0 blurs over the length of 1 frame" | confirmed (snippet) | [6] |
| EEVEE steps rounding; three-step vector blur | confirmed (snippet) | [7] |
| f-stop default 2.8; blades default 0, range [0, 16], ≥ 3 polygonal | confirmed (API, manual snippets) | [8][4] |
| < 3 blades = circular aperture | confirmed (archived official wiki, semi-primary) | [28] |
| Track To pole instability; Damped Track swing | confirmed (snippets) | [9][10] |
| CSS d/(d − Z); grouping forces flat | confirmed | [11] |
| WCAG 2.3.3 text, parallax note, definition, blur erratum | confirmed | [12] |
| Seven-second rule, 24 fps/180° basis, swish exemption, contrast note | confirmed | [13] |
| Adobe KB rules | confirmed (community, secondary) | [14] |
| 11.4 / 6.4 px per frame budgets | derived, heuristic | [13] |
| FOV–sickness findings | confirmed (abstracts/snippets) | [15]–[18] |
| SSQ 16 items, weights 9.54/7.58/13.92 | confirmed (secondary report of Kennedy 1993) | [19] |
| 3D Ken Burns inpainting; LDI 50 iterations | confirmed | [20][21] |
| Iso 35.264°; dimetric 26.565° | confirmed (secondary) + derivation | [22][23] |
| Hyperfocal formula; 0.03 mm CoC | confirmed (secondary) | [24] |
| Five C's list (1965) | confirmed (publisher) | [25] |
| BokehPass focus/aperture/maxblur | confirmed (source PR); "non-physical units" is an inference | [26] |
| Meta 14% / 35% / 6% | confirmed (secondary quoting Meta) | [27] |
| Cycles deformation steps 2^(steps−1) | unverified (secondary only) | [30] |
| Katz/Brown/Block specifics | unverified | n/a |
| Flat-screen vestibular threshold for camera speed or FOV | not found | n/a |

## 22. Sources

1. three.js docs, PerspectiveCamera. https://threejs.org/docs/pages/PerspectiveCamera.html
2. three.js source, PerspectiveCamera.js. https://github.com/mrdoob/three.js/blob/master/src/cameras/PerspectiveCamera.js
3. Blender API, bpy.types.Camera. https://docs.blender.org/api/current/bpy.types.Camera.html
4. Blender Manual, Cameras. https://docs.blender.org/manual/en/latest/render/cameras.html
5. Blender API, RenderSettings. https://docs.blender.org/api/current/bpy.types.RenderSettings.html
6. Blender Manual, Cycles Motion Blur. https://docs.blender.org/manual/en/latest/render/cycles/render_settings/motion_blur.html
7. Blender Manual, EEVEE Motion Blur. https://docs.blender.org/manual/en/latest/render/eevee/render_settings/motion_blur.html
8. Blender API, CameraDOFSettings. https://docs.blender.org/api/current/bpy.types.CameraDOFSettings.html
9. Blender Manual, Track To Constraint. https://docs.blender.org/manual/en/latest/animation/constraints/tracking/track_to.html
10. Blender Manual, Damped Track Constraint. https://docs.blender.org/manual/en/latest/animation/constraints/tracking/damped_track.html
11. W3C CSS Transforms Module Level 2 (Editor's Draft). https://drafts.csswg.org/css-transforms-2/
12. W3C WAI, Understanding SC 2.3.3. https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html
13. RED, Panning Speed Best Practices. https://www.reddigitalcinema.com/red-101/camera-panning-speed
14. Adobe Community Publishing (secondary), Avoiding Judder in Motion Graphics. http://kb2.adobe.com/community/publishing/908/cpsid_90843.html
15. Internal and external fields of view affect cybersickness, *Displays*. https://www.sciencedirect.com/science/article/abs/pii/S0141938210000934
16. Toet et al. 2008, Cybersickness and desktop simulations (TNO). https://publications.tno.nl/publication/34606587/yP0Sml/toet-2008-cybersickness.pdf
17. Arthur 2000, Effects of FOV with HMDs (UNC). http://www.cs.unc.edu/Research/eve/dissertations/2000-Arthur.pdf
18. Restricting the distribution of visual attention reduces cybersickness (PMC). https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10020407/
19. Factors Influencing VR Sickness in Emergency Simulation Training (PMC). https://pmc.ncbi.nlm.nih.gov/articles/PMC11699192/
20. Niklaus et al. 2019, 3D Ken Burns Effect from a Single Image. https://arxiv.org/pdf/1909.05483
21. Kopf et al. 2020, One Shot 3D Photography. https://arxiv.org/html/2008.12298v2
22. Wikipedia (secondary), Isometric projection. https://en.wikipedia.org/wiki/Isometric_projection
23. Wikipedia (secondary), Isometric video game graphics. https://en.wikipedia.org/wiki/Isometric_video_game_graphics
24. Wikipedia (secondary), Hyperfocal distance. https://en.wikipedia.org/wiki/Hyperfocal_distance
25. Silman-James Press, The Five C's of Cinematography. https://www.silmanjamespress.com/shop/filmmaking-directing/the-five-cs-of-cinematography/
26. three.js PR #4197, BokehPass. https://github.com/mrdoob/three.js/pull/4197/files
27. adsap.ai (secondary, quotes Meta Ads Guide). https://adsap.ai/blog/instagram-reels-stories-safe-zones
28. Blender archived wiki, 2.6 Cycles Camera. https://archive.blender.org/wiki/2015/index.php/Doc:2.6/Manual/Render/Cycles/Camera/
29. VR Sickness Mitigation Methods: A Comparative Study (arXiv). https://arxiv.org/pdf/2103.05200
30. iRendering (secondary), Blender Cycles Motion Blur. https://irendering.net/blender-cycles-motion-blur-animation/
31. UW CS559 notes (secondary), three.js lookAt/up. https://pages.cs.wisc.edu/~yw/CS559F25W7.html
