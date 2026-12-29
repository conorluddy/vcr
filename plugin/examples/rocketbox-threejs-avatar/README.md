# rocketbox-threejs avatar

Status: partial on Linux x86_64, 2026-12-29. 18 checks pass; one planned check is a KNOWN FAIL (the viseme also moves the top of the neck). Everything down to "Checks, before running" was written before the first browser run.

## Intent and scope

- Tool: `rocketbox-threejs` 0.2.1 (npm, published 2026-12-21, MIT) with `three` 0.187.0. 0.3.0 (2026-12-24) is under a week old, so it is not used.
- Claim: a ready clothed human from the Rocketbox pack plays a shared clip in a three.js scene, sought by frame through `@vcr/capture`, with a face shape and a viseme set to chosen values; an adult and a child play the same clip with their feet on the floor.
- Assets: release `v0.2.1` of github.com/ch-bas/rocketbox-threejs, zips `mid` (102 MiB), `low` (38 MiB) and `animations` (1.7 MiB), pinned in `assets.sha256`. Only `Female_Adult_01` (mid, low), `Female_Child_01` (mid) and the two clip sets are kept, in ignored `output/assets/`. No avatar or texture is committed.
- Avatar licence, read at github.com/microsoft/Microsoft-Rocketbox `LICENSE.md` on 2026-12-29: "MIT License", "Copyright (c) 2020 Microsoft"; "The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software." Each zip holds the same text as `LICENSE-ROCKETBOX.md`. The loader's own licence is MIT, "Copyright (c) 2026 bassem chagra".
- The characters are the pack's generic ones, unaltered.
- Not covered: the other 113 avatars, `high` and `full` files, `avatarLod` switching, `FaceExpression`, hand props, seating, crossfades, lip-sync timing from audio, likeness or lighting quality, macOS, GPU rendering.

## The judge

`glb.ts` reads the GLB files with no three.js or rocketbox-threejs code: accessors, quantisation, clip sampling, forward kinematics, morphs and skinning, written from the glTF 2.0 specification. Meshopt decompression comes from `meshoptimizer` 1.3.0; three ships its own build of the same project, so a bug common to both would not show. Before the plan I ran this reader alone on the files to choose the part of the clip where the hand is up; no scene existed yet.

Documented values typed from the project's wiki (Levels of detail): `Female_Adult_01` has 8,732 triangles at `mid`, 5,160 at `low`, 80 bones. From its clip index: the female `walk` lasts 1.2 s and moves the pelvis 1.4565 m.

## Checks, before running

Shot: 2 s at 30 fps, 1280x720, clip `wave` from 0.75 s (`shot.json`).

1. `joints`: at 5 clip times (one between keys) each of the 80 bones in the scene is within 0.1 mm of my forward kinematics, adult and child. My scaling for the child: hip height (pelvis above toe at rest) over that of the clip file's rig.
2. `vertices`: at 2 times with smile and viseme set, every skinned vertex is within 0.2 mm of mine.
3. `silhouette`: with the hair cards hidden, the drawn outline's box is within 4 px of my own vertices put through a pinhole formula, for each avatar.
4. `height`: rest height from my vertices is 1.5 to 2.0 m for the adult, and 1.0 to 1.55 m for the child.
5. `feet`: in all 60 frames the lowest vertex of each is within 20 mm of y = 0.
6. `facing`: left hand on +X and toes ahead of the ankles in +Z at rest, in the scene.
7. `triangles`: mid 8,732 and low 5,160 in the file, in the scene and in the release index.
8. `face_only`: the viseme moves at least 100 vertices, all mostly weighted to `Bip01 Head` or bones under it; in a close-up every changed pixel is inside the box of the moved vertices (4 px margin), shadows off.
9. `frames`: all 60 frames have the same hash in shuffled order; 10 of them again in a second browser, in another order.
10. `textures`: the first draw straight after `loadAvatar` equals the same draw 500 ms later; colour maps are tagged sRGB, normal and roughness maps are not.
11. `offline`: every request goes to the local server, with the proxy variables pointed at a dead port. `loadAvatar({ id })` with no `baseUrl` asks the page's own folder.
12. `in_place`: `walk` jumps back 1.4565 m (5 mm) at its loop; with `inPlace` the pelvis keeps its x and z.
13. `loud errors`: `play(undefined)` throws; a custom `GLTFLoader` without a decoder works through the library, and throws when used bare.
14. `seek_past_end`: with my seek (clear `paused`, `mixer.setTime`, `update(0)`) the pose at 1.5 s after visiting 9 s matches check 1.
15. `stays_visible`: an avatar that has walked 1.3 m out is drawn in a camera that sees only that spot, with my seek.

Recorded without an expectation (what a naive production would get): plain `mixer.setTime` in 14 and 15; `setTime` after a `play` with the default fade; `ClipSet.get` instead of `clipFor` on the child; a misspelt clip and face-shape name; a clip for another skeleton.

The judge must also reject wrong input: the pose one frame late, the male clip set, another viseme, and the unfitted clip on the child (outline).

Failing 1, 2 or 9 is a fail; any other failure is partial. Stop and report blocked if a download is refused or a hash differs.

## Observation, 2026-12-29

Linux x86_64, Chromium 159.0.8154.112 (software WebGL), Playwright 1.64.1, Node 22.24.0. `./run.sh --record`, then `./run.sh` from an empty `output/`: OK. A run takes about 45 s on a busy 4-core machine.

| Check | Observed |
| --- | --- |
| joints | worst 0.007 mm over 80 bones, 5 times, adult and child |
| vertices | worst 0.007 mm over all 9,787 vertices, smile 0.8 and viseme 0.9 set |
| silhouette | 0.49 px (adult), 0.38 px (child) |
| height | 1.743 m and 1.433 m, hair included |
| feet | lowest vertex -6.2 to -3.7 mm (adult), -1.8 to 0.2 mm (child) |
| walk | 1.2 s; jumps back 1.4558 m at the loop; held with `inPlace` |
| child's clip scale | 0.8215, library and judge |
| frames | 36 of 36 equal in shuffled order, 8 of 8 in a second browser |
| requests | 74, all to the local server |

**KNOWN FAIL, `viseme_moves_only_the_face`.** `AA_VI_10_aa` at 1 moves 438 vertices; 10 of them, at the top of the neck under the jaw, are weighted mostly to the neck and move up to 2.4 mm. It also changes normals next to the vertices it moves, so shading changes up to 43 px beyond their box in a 960x540 close-up. Two checks were added afterwards: the changed pixels stay inside the triangles that touch an altered vertex, and the smile moves 177 vertices, all on the head.

**Wrong input is rejected.** Joints one frame late: 48 mm off. Male clip set: 224 mm. Another viseme: 20.5 mm at the worst vertex. Unfitted clip on the child: outline 40 px off.

**Silent failures seen.**
- `wave` plays once. After a frame past its end, plain `mixer.setTime` back to 1.5 s leaves the action paused: joints are up to 1.14 m off, with no message.
- Plain `mixer.setTime` does not move the bounding spheres. A walker 1.3 m from its start was partly culled: 25,373 of 86,143 pixels were drawn. `animator.update(0)` afterwards fixes it.
- With the default 0.3 s fade, `play` followed by `setTime` leaves the new clip at weight 0.
- `clips.get(name)` on the child lifts its feet 16 cm; `clipFor(name, avatar)` does not.
- `clipFor("waves")` returns undefined and `setMorph` with a misspelt name returns false; neither throws. `play(undefined)` throws. A clip for another skeleton warns once on the console and moves nothing.
- `clipSkeletonFor(child)` is null: the caller picks the set by gender.

Contact sheet (`output/contact.png`): the woman and the girl raise a hand and wave in step, feet on the disc, with shadows; mouths open in one frame; then the woman at `low`, whose shirt is a little darker and coarser at the waist; then close-ups: neutral, open mouth for "aa", a mild smile. Faces are stylised, hair is a flat cap with a ponytail, clothes are painted on.

**Changed after the first run.** Size 1280x720 at 30 fps for 2 s became 960x540 at 24 fps for 1.5 s, because 0.4 s a frame made the run 75 s or more; the run at 1280x720 stopped on a naming mistake of mine before any result was written; 960x540 at 30 fps for 2 s passed the same checks as the final shot, frames included. Shadow map 2048 to 1024. The wide camera moved back, as the raised hand touched the top edge. The second-browser sample went from 10 frames to 8. In check 15 the first run drew nothing because my copy was hidden; that was fixed, and the camera was narrowed and moved to head height with shadows off, since a wider view and the shadow pass hid the culling. `glb.ts` gained sparse accessors for the normal deltas.

Not established: other avatars, crossfades, `high` and `full`, macOS, a GPU, whether the skin and hair hold up in a large close-up.
