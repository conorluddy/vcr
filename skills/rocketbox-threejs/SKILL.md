---
name: rocketbox-threejs
description: Put a ready clothed adult or child from Microsoft Rocketbox in a three.js scene, play a shared clip by frame, and set face shapes and visemes. Load when a shot needs people nobody has modelled.
---

# rocketbox-threejs

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

Tested: 0.2.1, three 0.187.0, Chromium 159, Linux x86_64.

## Use cases and limits
- 115 generic people, 25 clips, 67 face shapes a file. Own VRM: [three-vrm](../three-vrm/SKILL.md). Adjustable body: [mpfb](../mpfb/SKILL.md).
- Stylised: flat hair, painted-on clothes. Judge close-ups at delivery size.
- Loader and avatars are MIT; ship `LICENSE-ROCKETBOX.md` (Microsoft) with the files. Do not restyle one into a real person.

## Silent failures
- **Seeking back past a clip's end.** After a play-once clip (`wave`) finishes, `mixer.setTime` leaves it paused in the wrong pose. Clear `paused` first.
- **Walkers vanish in parts.** `mixer.setTime` alone leaves the culling bounds behind: 25,373 of 86,143 pixels drawn. Call `animator.update(0)` after it.
- **Fades ignore seeking.** After a `play` with the default fade, `setTime` leaves the new clip at weight 0. Use `fade: 0`.
- **Floating children.** `clips.get(name)` lifts a child 16 cm. Use `clips.clipFor(name, avatar)`. `clipSkeletonFor(child)` is null: choose the set by gender.
- **Misspelt names.** `clipFor` returns undefined and `setMorph` returns false; throw on both.
- **Walk loops jump back** 1.456 m each 1.2 s. Use `inPlace: true` and move the scene yourself (moving it is untested).
- A clip for another skeleton only warns on the console.
- An open-mouth viseme also moves the top of the neck, up to 2.4 mm (KNOWN FAIL).

## Capability map
- Tested: `loadAvatar`, `loadClipSet`, `clipFor`, `AvatarAnimator`, `setMorph`, `clone`; `mid` (8,732 triangles) and `low` (5,160).
- Untested: `avatarLod`, `FaceExpression`, `attachToHand`, `startForEnd`, crossfades, `high`, `full` (175 shapes). [API](https://github.com/ch-bas/rocketbox-threejs/blob/main/docs/api.md)

## Install and doctor
```bash
pnpm add --save-exact rocketbox-threejs@0.2.1 three@0.187.0
```
Avatars are separate: zips from release `v0.2.1`, pinned in the example's `assets.sha256`; `run.sh` fetches them. Serve them locally; there is no CDN default. `vcr doctor` checks capture, not this package.

## Smoke test
```bash
examples/rocketbox-threejs-avatar/run.sh
# expect: rocketbox-threejs-avatar: OK
```
A KNOWN FAIL line comes first.

## Scene contract
```js
const avatar = await loadAvatar({ id: "Female_Adult_01", lod: "mid", baseUrl: "./avatars" });
const clips = await loadClipSet(clipSetUrl(clipSkeletonFor(avatar) ?? "female", "./avatars"));
const clip = clips.clipFor("wave", avatar);
if (!clip) throw new Error("no such clip");
const animator = new AvatarAnimator(avatar);
animator.play(clip, { fade: 0 });
scene.add(avatar.scene);
window.__scene = { duration: 1.5, seek: (t) => {
  animator.current.paused = false;
  animator.mixer.setTime(t);
  animator.update(0);
  if (!avatar.setMorph("AA_VI_10_aa", weightAt(t))) throw new Error("no such shape");
  renderer.render(scene, camera);
} };
```
Textures are ready when `loadAvatar` resolves. Units are metres, feet at y = 0, facing +Z. Review movement in motion (MOTION-PROC-001).

## Troubleshooting
- `setMeshoptDecoder must be called`: a bare `GLTFLoader`; `loadAvatar` sets the decoder itself.
- `could not load ...glb. Check the path`: wrong `baseUrl`.

## Official docs
https://github.com/ch-bas/rocketbox-threejs · https://github.com/microsoft/Microsoft-Rocketbox
