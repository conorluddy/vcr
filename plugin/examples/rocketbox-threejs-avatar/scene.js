// An adult and a child from the Rocketbox pack wave with one shared clip; pose and face depend on the requested time alone.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { AvatarAnimator, clipSetUrl, clipSkeletonFor, loadAvatar, loadClipSet } from "rocketbox-threejs";

const shot = await (await fetch("./shot.json")).json();
const ASSETS = "./output/assets";

const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(shot.width, shot.height);
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8078, 1.6));
const key = new THREE.DirectionalLight(0xfff4e6, 2.4);
key.position.set(1.8, 3.2, 3);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.bias = -0.0005;
key.shadow.normalBias = 0.01;
Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 2, bottom: -1.2, near: 0.5, far: 8 });
scene.add(key);
const floor = new THREE.Mesh(new THREE.CircleGeometry(1.7, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd8d2c6, roughness: 1 }));
floor.receiveShadow = true;
scene.add(floor);

const camera = new THREE.PerspectiveCamera(1, shot.width / shot.height, 0.1, 50);
const aim = (name) => {
  const { fov, eye, target } = shot.cameras[name];
  camera.fov = fov;
  camera.position.set(...eye);
  camera.lookAt(...target);
  camera.updateProjectionMatrix();
};

const load = (who, lod = "mid") => loadAvatar({ id: shot[who].id, lod, baseUrl: ASSETS }, { castShadow: true, receiveShadow: true });
const adult = await load("adult");
const child = await load("child");
// A child matches neither skeleton, so its set is chosen by gender; clipFor scales the hips to the body.
const clips = await loadClipSet(clipSetUrl(clipSkeletonFor(adult) ?? "female", ASSETS));

/** The whole pose from a time: undo what a finished play-once clip leaves behind, jump, then let the library move its bounds. */
const seekAnimator = (animator, seconds) => {
  animator.current.paused = false;
  animator.mixer.setTime(seconds);
  animator.update(0);
};
const start = (avatar, name, options = {}) => {
  const animator = new AvatarAnimator(avatar);
  animator.play(clips.clipFor(name, avatar), { fade: 0, ...options });
  return animator;
};

const people = { adult, child };
const animators = {};
for (const who of ["adult", "child"]) {
  people[who].scene.position.set(...shot[who].position);
  scene.add(people[who].scene);
  animators[who] = start(people[who], shot.clip);
}

const setFace = (avatar, weights) => {
  avatar.resetMorphs();
  for (const [name, weight] of Object.entries(weights)) if (!avatar.setMorph(name, weight)) throw new Error(`no face shape ${name}`);
};
const smoothstep = (x) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };
const faceAt = (seconds) => ({
  ...Object.fromEntries(shot.smile.names.map((name) => [name, shot.smile.peak * smoothstep(seconds / 0.8)])),
  [shot.viseme.name]: shot.viseme.peak * Math.max(0, 1 - Math.abs(seconds - 1.2) / 0.2),
});
const poseAt = (clipSeconds) => { for (const animator of Object.values(animators)) seekAnimator(animator, clipSeconds); };
const draw = () => { renderer.render(scene, camera); return renderer.info.render.triangles; };

aim("wide");
window.__scene = {
  duration: shot.duration,
  seek: (seconds) => {
    poseAt(shot.clipStart + seconds);
    for (const avatar of Object.values(people)) setFace(avatar, faceAt(seconds));
    draw();
  },
};

// --- Readings for check.ts. Nothing below changes the shot. ---

const joints = (avatar) => {
  avatar.scene.updateWorldMatrix(true, true);
  return Object.fromEntries(avatar.skeleton.bones.map((bone) => [bone.name, bone.getWorldPosition(new THREE.Vector3()).toArray()]));
};
const vertices = (avatar) => {
  avatar.scene.updateWorldMatrix(true, true);
  const point = new THREE.Vector3();
  return Object.fromEntries(avatar.skinnedMeshes.map((mesh) => [
    mesh.material.name,
    Array.from({ length: mesh.geometry.attributes.position.count }, (_, i) => mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).toArray()),
  ]));
};
const triangles = (avatar) => avatar.skinnedMeshes.reduce((sum, mesh) => sum + mesh.geometry.index.count / 3, 0);
const maps = (avatar) => avatar.skinnedMeshes.flatMap(({ material }) =>
  ["map", "normalMap", "roughnessMap"].filter((slot) => material[slot]).map((slot) => ({ slot, space: material[slot].colorSpace, width: material[slot].image.width })));
const pelvis = (avatar) => joints(avatar).Bip01_Pelvis;
const failure = async (action) => { try { await action(); return null; } catch (error) { return error.message; } };

window.__probe = {
  joints: (who, clipSeconds) => { poseAt(clipSeconds); return joints(people[who]); },
  vertices: (who, clipSeconds, face) => { poseAt(clipSeconds); setFace(people[who], face); return vertices(people[who]); },
  rest: async (who) => { const fresh = await load(who); const out = joints(fresh); fresh.dispose(); return out; },
  facts: async () => {
    const low = await load("adult", "low");
    const out = {
      bones: adult.skeleton.bones.length, mid: triangles(adult), low: triangles(low), lowMaps: maps(low), maps: maps(adult),
      clipNames: clips.names, skeletons: { adult: clipSkeletonFor(adult), child: clipSkeletonFor(child) },
      scales: { adult: clips.scaleFor(adult), child: clips.scaleFor(child) },
    };
    low.dispose();
    return out;
  },
  /** One avatar's opaque meshes only, without floor or shadows. */
  silhouette: (who, clipSeconds) => {
    poseAt(clipSeconds);
    const hidden = [floor, people[who === "adult" ? "child" : "adult"].scene, ...people[who].skinnedMeshes.filter((mesh) => mesh.material.transparent)];
    hidden.forEach((object) => { object.visible = false; });
    draw();
    hidden.forEach((object) => { object.visible = true; });
  },
  face: (clipSeconds, weights) => {
    key.castShadow = false;
    aim("face");
    poseAt(clipSeconds);
    setFace(adult, weights);
    draw();
    aim("wide");
    key.castShadow = true;
  },
  lowDetail: async (clipSeconds) => {
    const low = await load("adult", "low");
    low.scene.position.copy(adult.scene.position);
    scene.add(low.scene);
    seekAnimator(start(low, shot.clip), clipSeconds);
    adult.scene.visible = false;
    poseAt(clipSeconds);
    draw();
    adult.scene.visible = true;
    low.dispose();
  },
  /** Loads a fresh copy and draws it at once, with nothing awaited between load and draw. */
  firstDraw: async () => {
    const fresh = await loadAvatar(`${ASSETS}/${shot.child.id}.mid.glb`);
    scene.add(fresh.scene);
    window.__fresh = fresh;
    adult.scene.visible = child.scene.visible = false;
    draw();
    return renderer.domElement.toDataURL();
  },
  secondDraw: () => {
    draw();
    const image = renderer.domElement.toDataURL();
    adult.scene.visible = child.scene.visible = true;
    window.__fresh.dispose();
    return image;
  },
  walk: () => {
    const copy = adult.clone();
    copy.scene.position.set(0, 0, 0);
    const read = (options, times) => {
      const animator = start(copy, "walk", options);
      const out = times.map((seconds) => { seekAnimator(animator, seconds); return pelvis(copy); });
      animator.dispose();
      return out;
    };
    const { duration } = clips.get("walk");
    const times = [0, duration - 1e-4, duration + 1e-4, 0.3, 0.6, 0.9];
    const out = { duration, stored: read({}, times), inPlace: read({ inPlace: true }, times) };
    copy.dispose();
    return out;
  },
  pastEnd: (visited, clipSeconds) => {
    const copy = adult.clone();
    const animator = start(copy, shot.clip);
    animator.mixer.setTime(visited);
    animator.update(0);
    animator.mixer.setTime(clipSeconds);
    animator.update(0);
    const plain = joints(copy);
    seekAnimator(animator, visited);
    seekAnimator(animator, clipSeconds);
    const handled = joints(copy);
    copy.dispose();
    return { plain, handled };
  },
  /** Triangles and pixels drawn, without shadows, when a walker has left the place it was loaded in and the camera sees only where it is now. */
  walkedAway: (clipSeconds) => {
    adult.scene.visible = child.scene.visible = floor.visible = key.castShadow = false;
    aim("far");
    const count = (seek) => {
      const copy = adult.clone();
      copy.scene.visible = true;
      copy.scene.position.set(0, 0, 0);
      scene.add(copy.scene);
      const animator = start(copy, "walk");
      seekAnimator(animator, 0);
      draw();
      seek(animator);
      const triangles = draw();
      const gl = renderer.getContext();
      const image = new Uint8Array(shot.width * shot.height * 4);
      gl.readPixels(0, 0, shot.width, shot.height, gl.RGBA, gl.UNSIGNED_BYTE, image);
      copy.dispose();
      return { triangles, pixels: image.filter((value, i) => i % 4 === 3 && value > 0).length };
    };
    const out = { plain: count((animator) => animator.mixer.setTime(clipSeconds)), handled: count((animator) => seekAnimator(animator, clipSeconds)) };
    aim("wide");
    adult.scene.visible = child.scene.visible = floor.visible = key.castShadow = true;
    return out;
  },
  crossfade: (clipSeconds) => {
    const copy = adult.clone();
    const animator = new AvatarAnimator(copy);
    animator.play(clips.clipFor("idle", copy));
    animator.update(0.5);
    const second = animator.play(clips.clipFor(shot.clip, copy));
    animator.mixer.setTime(clipSeconds);
    animator.update(0);
    const weight = second.getEffectiveWeight();
    copy.dispose();
    return weight;
  },
  unfitted: (clipSeconds) => {
    animators.child.dispose();
    const animator = new AvatarAnimator(child);
    animator.play(clips.get(shot.clip), { fade: 0 });
    seekAnimator(animator, clipSeconds);
    const out = vertices(child);
    animator.dispose();
    animators.child = start(child, shot.clip);
    return out;
  },
  foreignClip: () => {
    const warnings = [];
    const { warn } = console;
    console.warn = (message) => warnings.push(message);
    const copy = adult.clone();
    const animator = new AvatarAnimator(copy);
    const turn = new THREE.QuaternionKeyframeTrack("mixamorigHips.quaternion", [0, 1], [0, 0, 0, 1, 1, 0, 0, 0]);
    const before = joints(copy);
    animator.play(new THREE.AnimationClip("foreign", 1, [turn]), { fade: 0 });
    seekAnimator(animator, 0.5);
    const after = joints(copy);
    console.warn = warn;
    copy.dispose();
    return { warnings, moved: Object.keys(before).some((name) => before[name].some((v, i) => Math.abs(v - after[name][i]) > 1e-9)) };
  },
  mistakes: async () => {
    const url = `${ASSETS}/${shot.child.id}.mid.glb`;
    return {
      misspeltClip: clips.clipFor("waves", adult) === undefined ? "undefined" : "a clip",
      misspeltShape: adult.setMorph("AA_VI_10_AA", 1),
      playUndefined: await failure(() => animators.adult.play(clips.clipFor("waves", adult))),
      customLoader: await failure(async () => { (await loadAvatar(url, { loader: new GLTFLoader() })).dispose(); }),
      bareLoader: await failure(() => new GLTFLoader().loadAsync(url)),
      noBaseUrl: await failure(() => loadAvatar({ id: shot.child.id })),
    };
  },
};
