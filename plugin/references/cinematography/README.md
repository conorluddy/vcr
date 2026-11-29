# Cinematography reference

This is the camera, lens and spatial staging knowledge base (`CAMERA-*`), researched on 2026-11-29. It covers what a virtual camera sees and how it moves through space:
- lenses and field of view per aspect ratio in three.js, Blender and CSS 3D;
- shot sizes and angles for non-human subjects (products, logos, data);
- depth of field, camera moves, rigs, up vectors and loop seams;
- 2.5D layered and photo-projection parallax;
- screen-space speed, judder and motion blur at delivery.

It is reference material, not an implemented check. There is no `rules.json`, skill or reviewer agent yet. It is about 10k tokens, so read one section (`vcr refs section cinematography <§>`) or one rule (`vcr rules info CAMERA-…`). Its IDs are already named.

| Task | Read |
| --- | --- |
| Lens, focal length, FOV per aspect; ortho against perspective; three.js, Blender and CSS conversions | §1 |
| Shot sizes and angles for products, logos and data | §2 |
| Depth cues, leading lines, scale cues, vertical framing | §3 |
| Depth of field: optics, tools, rack focus, text in focus | §4 |
| Camera moves, parallax maths, speed and judder, rigs, loop seams, shake | §5 |
| Staging, the 180° line, reveals, series lens kit | §6 |
| 2.5D layered parallax and camera projection on photos | §7 |
| Comfort and vestibular risk | §8 |
| Delivery survival: frame rate, fine detail, shutter, compression | §9 |
| The generic 3D look and how to avoid it | §10 |
| Critique vocabulary mapped to parameters | §11 |
| Measure | §12, §18 |
| VCR rendering notes (seeking, fixed fps, aspect variants) | §13 |
| Medium-specific guidance (9:16, 16:9, 1:1, stills, loops) | §14 |
| Critique or create | §15–16, §19 |
| Check a claim | §20 (caveats), §21 (verification ledger) |

## Relation to Image Direction's camera direction

[Camera direction](../image-direction/camera-direction.md) is Image Direction's handoff for choosing a viewpoint, shot scale, focus and continuity for an image, and it introduces no thresholds. This pillar holds the craft and the measurable checks for a virtual camera: lens and FOV conversions, screen-space speed, horizon and up vector, projected subject size, depth of field and parallax. Image Direction still records the image requirement and viewpoint; this pillar says how the camera meets it.

## Open decisions before building `rules.json`, checks or a skill

1. **Settled: rule owners** ([shared conventions](../README.md)).
   - Loop seams: `CAMERA-LOOP-SEAM` is dropped in favour of `MOTION-RHY-004`. §5 and §14 stay as the camera-specific guidance (orbit 360°·k, no easing at the seam).
   - Shimmer of thin moving detail: `CAMERA-FINE-DETAIL-MOTION` is dropped in favour of `MOTION-FPS-003`.
   - Reduced motion: `CAMERA-REDUCED-MOTION` is dropped in favour of `A11Y-MOTION-REDUCED-VARIANT`. `CAMERA-VECTION-RISK` stays as a flag with no threshold; `A11Y-MOTION-*` owns any limit.
   - Safe zones: `CAMERA-SUBJECT-SAFE` applies `TYPO-SAFE` to the subject's projected box and holds no numbers of its own.
   - Encode: `CAMERA-COMPRESSION-RISK` runs delivery's simulated re-encode; thresholds stay with `DELIVERY-*`.
2. **Open: who owns camera judder.** `CAMERA-PAN-SPEED` and `MOTION-CAM-001` both cite RED's seven-second rule, but they disagree on frame rate. `MOTION-CAM-001` scales the budget by fps; this knowledge base keeps it in widths per second and explicitly does not scale it (§20). One rule must own the budget and the other cite it. The likely split is that this pillar owns camera speed and Motion keeps element motion, but the fps convention needs deciding first.
3. **Open: camera movement between Motion and this pillar.** The owner table gives Motion easing, timing and `MOTION-CAM-004/005/006`. This pillar owns the camera's path, aim, lens and speed. `CAMERA-ACCEL-CONTINUOUS` defers to `MOTION-*` for its threshold; confirm that split when Motion's IDs are renamed.
4. **Needs scene data.** Most checks need the camera and subject bounds at `t`. §12 proposes `window.__scene.camera(t)` and `window.__scene.subjects(t)`; that belongs in [the scene contract](../../skills/start/references/scene-contract.md), not here, and is not yet in VCR.
5. **Uncalibrated heuristics.** These stay advisory until calibrated: the shot-size bands, the wide-close cut-off (28 mm), the roll, seam, orbit, occlusion and still-frame tolerances. The FOV and cybersickness evidence conflicts and has no flat-screen threshold.
6. **No reviewer yet.** `motion-director` covers camera judder today. Whether camera review becomes its own agent or extends `motion-director` and `look-developer` is undecided.
