// The page side: builds one effect, steps it, draws it, reads its pixels back. Bundled into output/lab.js.
import * as THREE from "three";
import { registry } from "./output/registry.js";

export { registry };
export const threeRevision = THREE.REVISION;
const nativeRandom = Math.random;
const GREY = 128;

/** mulberry32: repeatable stand-in for Math.random. */
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function createStage(width, height) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height);
  renderer.setClearColor(0x000000, 0);
  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 2000);
  camera.position.set(0, 4.5, 13);
  camera.lookAt(0, 1.5, 0);
  camera.updateMatrixWorld();
  return { renderer, camera, width, height };
}

/** One effect in its own scene. `seed: null` leaves Math.random alone, which is the deliberate wrong input. */
export function mount(stage, id, { seed = 1, options = {}, background = null } = {}) {
  const scene = new THREE.Scene();
  if (background !== null) scene.background = new THREE.Color(background);
  const sun = new THREE.DirectionalLight(0xffffff, 0.9);
  sun.position.set(8, 16, 10);
  scene.add(sun, new THREE.AmbientLight(0x8899bb, 0.6));
  if (seed !== null) Math.random = seededRandom(seed);
  let fx;
  try { fx = registry[id](options); } finally { Math.random = nativeRandom; }
  scene.add(fx.group);
  fx.prepare?.(stage.renderer);
  let dispose = () => fx.dispose();
  if (fx.attachWeapon) {
    const weapon = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), new THREE.MeshStandardMaterial({ color: 0x8b95a5 }));
    weapon.position.set(0, 1.5, 0);
    scene.add(weapon);
    weapon.updateMatrixWorld(true);
    fx.attachWeapon(weapon, { base: [0, -1, 0], tip: [0, 1.1, 0] });
    dispose = () => { fx.dispose(); weapon.geometry.dispose(); weapon.material.dispose(); };
  }
  return { fx, scene, dispose };
}

function update(stage, fx, seconds) {
  fx.setCameraPosition?.(stage.camera.position);
  fx.setCamera?.(stage.camera);
  fx.update(seconds, stage.camera);
}

/** Whole steps of 1/rate, then the remainder. A rate of 0 is one single update(to - from). */
export function advance(stage, { fx }, from, to, rate) {
  const count = rate ? Math.floor((to - from) * rate + 1e-9) : 0;
  for (let i = 0; i < count; i += 1) update(stage, fx, 1 / rate);
  const rest = to - from - (rate ? count / rate : 0);
  if (rest > 1e-9) update(stage, fx, rest);
}

export function draw(stage, { fx, scene }) {
  if (typeof fx.render === "function") fx.render(stage.renderer, scene, stage.camera);
  else stage.renderer.render(scene, stage.camera);
}

/** The whole recipe: new instance, seeded, advanced from zero, drawn, thrown away. */
export function drawFresh(stage, id, t, { rate = 0, seek = false, draws = 1, ...options } = {}) {
  const mounted = mount(stage, id, options);
  if (seek) mounted.fx.seek(t); else advance(stage, mounted, 0, t, rate);
  for (let i = 0; i < draws; i += 1) draw(stage, mounted);
  const elapsed = mounted.fx.elapsed;
  mounted.dispose();
  return elapsed;
}

function read(stage) {
  const gl = stage.renderer.getContext();
  const data = new Uint8Array(stage.width * stage.height * 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.readPixels(0, 0, stage.width, stage.height, gl.RGBA, gl.UNSIGNED_BYTE, data);
  return data;
}

/** How many pixels differ in any channel, and by how many levels at worst. */
function differing(a, b) {
  let [count, worst] = [0, 0];
  for (let i = 0; i < a.length; i += 4) {
    const gap = Math.max(...[0, 1, 2, 3].map((c) => Math.abs(a[i + c] - b[i + c])));
    if (gap) count += 1;
    worst = Math.max(worst, gap);
  }
  return [count, worst];
}

function visible(data) {
  let count = 0;
  for (let i = 0; i < data.length; i += 4) if (Math.max(data[i], data[i + 1], data[i + 2]) > 8) count += 1;
  return count;
}

/** Pixels where the transparent frame laid over grey is more than 3 levels away from the effect drawn over grey. */
function wrongOverGrey(clear, over) {
  let count = 0;
  for (let i = 0; i < clear.length; i += 4) {
    const rest = (1 - clear[i + 3] / 255) * GREY;
    if ([0, 1, 2].some((c) => Math.abs(Math.min(255, clear[i + c] + rest) - over[i + c]) > 3)) count += 1;
  }
  return count;
}

/** Non-finite numbers in matrices, vertex attributes and shader inputs. */
function nonFinite(scene) {
  let bad = 0;
  const test = (list) => { for (const value of list) if (typeof value === "number" && !Number.isFinite(value)) bad += 1; };
  scene.traverse((node) => {
    test(node.matrixWorld.elements);
    for (const attribute of Object.values(node.geometry?.attributes ?? {})) test(attribute.array ?? []);
    for (const material of [node.material ?? []].flat()) for (const uniform of Object.values(material.uniforms ?? {})) {
      const value = uniform?.value;
      if (typeof value === "number") test([value]);
      else if (ArrayBuffer.isView(value)) test(value);
      else if (value?.toArray && !value.isTexture) test(value.toArray());
    }
  });
  return bad;
}

// Just off the 1/60 grid, so that rounding cannot pick a neighbouring drawing. The first is early enough for the shortest effects.
const TIMES = [0.304, 1.104, 2.004];

/** Every measurement for one effect. Pairs are [pixels that differ, worst difference in levels]. */
export function examine(stage, id) {
  const started = performance.now();
  const shot = (t, how) => { drawFresh(stage, id, t, how); return read(stage); };
  // A spare instance stays alive so its compiled shaders are reused by the others.
  const spare = mount(stage, id);
  draw(stage, spare);
  const emptyAtZero = visible(read(stage)) === 0;
  const hasSeek = typeof spare.fx.seek === "function";
  const fresh = TIMES.map((t) => shot(t, { rate: 60 }));
  const against = (how) => TIMES.map((t, i) => differing(fresh[i], shot(t, how)));
  const { memory } = stage.renderer.info;
  const texturesBefore = memory.textures;
  const again = against({ rate: 60 });
  const texturesKept = (memory.textures - texturesBefore) / TIMES.length;

  // One instance drawn ten times a second on the way, as a sequential render that keeps its instance would.
  const kept = mount(stage, id);
  const drawnBefore = [];
  let now = 0;
  const goTo = (t) => { advance(stage, kept, now, t, 60); now = t; draw(stage, kept); };
  for (const t of TIMES) {
    while (now + 0.1 < t) goTo(now + 0.1);
    goTo(t);
    drawnBefore.push(differing(fresh[drawnBefore.length], read(stage)));
  }
  const notFinite = nonFinite(kept.scene);
  kept.fx.reset();
  advance(stage, kept, 0, TIMES[2], 60);
  draw(stage, kept);
  const reset = differing(fresh[2], read(stage));
  kept.dispose();

  // Left alone, with nothing calling hit() or stop(). It stays alive while a second instance is drawn.
  const alone = mount(stage, id);
  let end = 0;
  while (!alone.fx.finished && end < 25) { advance(stage, alone, 0, 1 / 20, 0); end += 1 / 20; }
  draw(stage, alone);
  const visibleAtEnd = visible(read(stage));
  const besideAnother = against({ rate: 60 });
  const ending = { statedDuration: alone.fx.duration ?? null, finishedAt: alone.fx.finished ? Number(end.toFixed(2)) : null, visibleAtEnd };
  alone.dispose();

  const result = {
    id, emptyAtZero, hasSeek, notFinite, again, drawnBefore, reset, besideAnother, texturesKept, ...ending,
    visible: fresh.map(visible),
    opaque: fresh.every((data) => data.every((value, i) => i % 4 !== 3 || value === 255)),
    oneUpdate: against({ rate: 0 }),
    tenthSteps: against({ rate: 10 }),
    seek: hasSeek ? against({ seek: true }) : null,
    drawnTwice: against({ rate: 60, draws: 2 }),
    onTheGrid: differing((drawFresh(stage, id, 2, { rate: 60 }), read(stage)), shot(2, { rate: 0 })),
    unseeded: differing(shot(TIMES[0], { seed: null }), shot(TIMES[0], { seed: null })),
    wrongOverGrey: wrongOverGrey(fresh[1], shot(TIMES[1], { rate: 60, background: 0x808080 })),
    glError: stage.renderer.getContext().getError(),
  };
  spare.dispose();
  return { ...result, ms: Math.round(performance.now() - started) };
}

/** An option outside its documented range, against the end of that range. */
export function outOfRange(stage, id) {
  drawFresh(stage, id, 1.104, { options: { size: 6 } });
  const asked = read(stage);
  drawFresh(stage, id, 1.104, { options: { size: 2 } });
  return differing(asked, read(stage));
}

/** The library's own route to a repeat: read variationSeed from one unseeded instance and hand it to another's reset(). */
export function replaysItsSeed(stage, id) {
  const first = mount(stage, id, { seed: null });
  const { variationSeed } = first.fx;
  first.fx.reset({ variationSeed });
  advance(stage, first, 0, 0.704, 0);
  draw(stage, first);
  const wanted = read(stage);
  const second = mount(stage, id, { seed: null });
  second.fx.reset({ variationSeed });
  advance(stage, second, 0, 0.704, 0);
  draw(stage, second);
  const [count] = differing(wanted, read(stage));
  first.dispose();
  second.dispose();
  return Number.isInteger(variationSeed) && visible(wanted) > 0 && count === 0;
}
