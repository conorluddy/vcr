// Runs in the browser. Builds plain Three.js scenes, path traces them, and returns numbers and PNGs. All judging is in check.ts.
import * as THREE from "three";
import { Engine, Render, type RenderSettings } from "@meimu/mutracer";
import { fromTHREEScene, THREESync } from "@meimu/mutracer/three";

type Backend = "auto" | "webgpu" | "webgl";
interface Shot { samples: number; offset?: number }
interface Image { width: number; height: number; data: Float32Array }

const linear = (r: number, g = r, b = r): THREE.Color => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
// No specular layer, so radiance is albedo / pi * irradiance.
const lambert = (albedo: number, side: THREE.Side = THREE.FrontSide): THREE.MeshPhysicalMaterial =>
  new THREE.MeshPhysicalMaterial({ color: linear(albedo), roughness: 1, metalness: 0, specularIntensity: 0, side });

/** One Three.js scene bound to one path-traced image. */
class Still {
  private constructor(readonly engine: Engine, readonly sync: THREESync, readonly render: Render) {}
  static async open(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number, settings: RenderSettings = {}): Promise<Still> {
    const engine = new Engine({ canvas: document.createElement("canvas"), backend: "webgpu" });
    engine.on("error", (error) => console.error(`mutracer: ${error.message}`));
    const info = await engine.init();
    if (info.backend !== "webgpu") throw new Error(`expected webgpu, got ${info.backend}`);
    // Without this the PNG is graded with AgX.
    engine.display.toneMapping = "linear";
    const still = new Still(engine, new THREESync(engine, { scene, camera: camera as THREE.PerspectiveCamera }), new Render(engine, { width, height, bounces: 4, ...settings }));
    still.commit();
    return still;
  }
  /** Three.js edits reach the image only through these two calls. */
  commit(): void { this.sync.update(); this.engine.update(); }
  async shoot({ samples, offset = 0 }: Shot): Promise<Image> {
    await this.render.converge({ samples, sampleSequenceOffset: offset });
    return this.pixels();
  }
  async pixels(): Promise<Image> { const { width, height, data } = await this.render.readPixels("hdr"); return { width, height, data }; }
  async png(): Promise<string> {
    const bytes = new Uint8Array(await (await this.engine.display.toBlob(this.render)).arrayBuffer());
    let text = "";
    for (const byte of bytes) text += String.fromCharCode(byte);
    return btoa(text);
  }
  close(): void { this.render.dispose(); this.sync.dispose(); this.engine.dispose(); }
}

function patch(image: Image, half = 4): number[] {
  const sum = [0, 0, 0, 0];
  const cx = image.width / 2, cy = image.height / 2;
  for (let y = cy - half; y < cy + half; y++) for (let x = cx - half; x < cx + half; x++) for (let k = 0; k < 4; k++) sum[k]! += image.data[(y * image.width + x) * 4 + k]!;
  return sum.map((value) => value / (4 * half * half));
}
const at = (image: Image, x: number, y: number): number[] => [...image.data.slice((y * image.width + x) * 4, (y * image.width + x) * 4 + 4)];
const digest = async (image: Image): Promise<string> =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", image.data.slice().buffer))].map((byte) => byte.toString(16).padStart(2, "0")).join("");

function whiteEnvironment(): THREE.DataTexture {
  const texture = new THREE.DataTexture(new Float32Array(8 * 4 * 4).fill(1), 8, 4, THREE.RGBAFormat, THREE.FloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.needsUpdate = true;
  return texture;
}
function lookDown(z: number, fov: number, aspect = 1): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(fov, aspect, 0.1, 100);
  camera.position.z = z;
  return camera;
}

// === KNOWN ANSWERS ===

/** null means the default white MeshStandardMaterial, specular layer included. */
async function furnace(albedos: Array<number | null>): Promise<Array<{ sphere: number[]; background: number[] }>> {
  const scene = new THREE.Scene();
  scene.environment = whiteEnvironment();
  const ball = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(new THREE.SphereGeometry(1, 48, 32), lambert(1));
  scene.add(ball);
  const still = await Still.open(scene, lookDown(5, 40), 32, 32, { bounces: 8 });
  const out = [];
  for (const albedo of albedos) {
    ball.material = albedo === null ? new THREE.MeshStandardMaterial({ color: 0xffffff }) : lambert(albedo);
    still.commit();
    const image = await still.shoot({ samples: 64 });
    out.push({ sphere: patch(image, 5), background: at(image, 1, 1) });
  }
  still.close();
  return out;
}

/** Camera inside a glowing sphere: every path ends on the same wall, so the answer is a geometric series. */
async function closedFurnace(cases: Array<{ albedo: number; emission: number[] }>, bounces: number): Promise<number[][]> {
  const scene = new THREE.Scene();
  const material = lambert(0.5, THREE.BackSide);
  material.emissiveIntensity = 3;
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(3, 16, 8), material));
  const still = await Still.open(scene, lookDown(0.5, 40), 32, 32, { bounces });
  const out = [];
  for (const { albedo, emission: [r, g, b] } of cases) {
    material.color.copy(linear(albedo));
    material.emissive.copy(linear(r! / 3, g! / 3, b! / 3));
    still.commit();
    out.push(patch(await still.shoot({ samples: 16 }), 16));
  }
  still.close();
  return out;
}

type LightName = "directional" | "point" | "spot" | "rect" | "ambient";
interface LightCase { name: LightName; moved?: number; units?: "three" | "mutracer" }

/** A Lambert wall and one light of each kind, all off. One scene keeps shader compiles down. */
function bench(): { scene: THREE.Scene; camera: THREE.PerspectiveCamera; occluder: THREE.Mesh; only: (light: LightCase) => void } {
  const scene = new THREE.Scene();
  const occluder = new THREE.Mesh(new THREE.PlaneGeometry(1, 20), lambert(0, THREE.DoubleSide));
  occluder.position.set(0.5, 0, 1);
  const lights = {
    directional: new THREE.DirectionalLight(linear(1, 0.5, 0.25)),
    point: new THREE.PointLight(0xffffff),
    spot: new THREE.SpotLight(0xffffff, 0, 0, 0.4, 0),
    rect: new THREE.RectAreaLight(0xffffff, 0, 2, 1),
    ambient: new THREE.AmbientLight(0xffffff),
  };
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(20, 20), lambert(0.5)), occluder, ...Object.values(lights));
  const only = ({ name, moved = 0, units = "three" }: LightCase): void => {
    occluder.visible = false;
    for (const light of Object.values(lights)) light.intensity = 0;
    lights.directional.position.set(1 + moved, 0, 1);
    lights.point.position.set(1.5 + moved, 0, 2);
    lights.spot.position.set(1.5 + moved, 0, 2);
    lights.rect.position.set(2 + moved, 0, 2);
    lights[name].intensity = { directional: 3, point: 10, spot: 10, rect: 5, ambient: 1 }[name];
    if (units === "mutracer") toMutracerUnits(scene);
  };
  return { scene, camera: lookDown(8, 10), occluder, only };
}
/** The adapter reads a point light's candela as the radiance of a ball, and an ambient light's irradiance as radiance. Run once per scene. */
function toMutracerUnits(scene: THREE.Scene): void {
  scene.traverse((node) => {
    if (node instanceof THREE.PointLight) node.intensity /= Math.PI * ((node.userData["mutracerRadius"] as number | undefined) ?? 0.25) ** 2;
    if (node instanceof THREE.AmbientLight) node.intensity /= Math.PI;
  });
}

async function lights(cases: LightCase[]): Promise<{ radiance: number[][]; shadowRow: number[] }> {
  const { scene, camera, occluder, only } = bench();
  const still = await Still.open(scene, camera, 32, 32, { bounces: 8 });
  const radiance: number[][] = [];
  for (const light of cases) {
    only(light);
    still.commit();
    radiance.push(patch(await still.shoot({ samples: 32 })));
  }
  only({ name: "directional", moved: 0.5 });
  occluder.visible = true;
  Object.assign(camera, { fov: 40, aspect: 160 / 90 }).position.z = 6;
  camera.updateProjectionMatrix();
  still.commit();
  const wide = new Render(still.engine, { width: 160, height: 90, bounces: 8 });
  await wide.converge({ samples: 8 });
  const { data, width, height } = await wide.readPixels("hdr");
  wide.dispose();
  still.close();
  const shadowRow = Array.from({ length: width }, (_, x) => { let sum = 0; for (let y = 0; y < height; y++) sum += data[(y * width + x) * 4]!; return sum / height; });
  return { radiance, shadowRow };
}

/** The same scenes drawn by Three.js into a linear float target: the second opinion on what the light units mean. */
function rasterLights(names: LightName[]): number[][] {
  const renderer = new THREE.WebGLRenderer();
  const target = new THREE.WebGLRenderTarget(32, 32, { type: THREE.FloatType });
  const { scene, camera, only } = bench();
  const out = names.map((name) => {
    only({ name });
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    const data = new Float32Array(32 * 32 * 4);
    renderer.readRenderTargetPixels(target, 0, 0, 32, 32, data);
    return patch({ width: 32, height: 32, data });
  });
  renderer.dispose();
  return out;
}

function quadrants(colorSpace: THREE.ColorSpace): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d")!;
  [["#c83c1e", 0, 0], ["#28a050", 32, 0], ["#3250b4", 0, 32], ["#808080", 32, 32]].forEach(([color, x, y]) => { context.fillStyle = color as string; context.fillRect(x as number, y as number, 32, 32); });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = colorSpace;
  return texture;
}
async function card(options: { colorSpace?: string; toneMapping?: "agx" | "linear"; turn?: number }): Promise<string> {
  const scene = new THREE.Scene();
  scene.userData["mutracerHiddenBackground"] = true;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: quadrants((options.colorSpace ?? THREE.SRGBColorSpace) as THREE.ColorSpace) }));
  mesh.rotation.z = options.turn ?? 0;
  scene.add(mesh);
  const still = await Still.open(scene, lookDown(5, 40), 64, 64);
  still.engine.display.toneMapping = options.toneMapping ?? "linear";
  await still.shoot({ samples: 16 });
  const png = await still.png();
  still.close();
  return png;
}

// === THE PRODUCTION SCENE ===

/** A small product shot. Every animated value comes from t. */
function studio(): { scene: THREE.Scene; camera: THREE.PerspectiveCamera; seek: (t: number) => void } {
  const scene = new THREE.Scene();
  scene.userData["mutracerHiddenBackground"] = true;
  const environment = whiteEnvironment();
  scene.environment = environment;
  scene.environmentIntensity = 0.25;
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.1, 64), new THREE.MeshStandardMaterial({ color: 0xd8d0c4, roughness: 0.8 }));
  floor.position.y = -0.05;
  const metal = new THREE.Mesh(new THREE.SphereGeometry(0.6, 48, 32), new THREE.MeshStandardMaterial({ color: 0xffc070, metalness: 1, roughness: 0.15 }));
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.4, 48, 32), new THREE.MeshPhysicalMaterial({ transmission: 1, roughness: 0, ior: 1.5, thickness: 0.8 }));
  glass.position.set(0.5, 0.4, 1.3);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), new THREE.MeshStandardMaterial({ map: quadrants(THREE.SRGBColorSpace), roughness: 0.6 }));
  box.position.set(1.3, 0.45, 0);
  const key = new THREE.RectAreaLight(0xffffff, 8, 1.5, 1.5);
  key.position.set(-2.5, 3, 2);
  key.lookAt(0, 0.3, 0);
  scene.add(floor, metal, glass, box, key);
  const camera = new THREE.PerspectiveCamera(35, 160 / 90, 0.1, 50);
  const seek = (t: number): void => {
    metal.position.set(-1 + 0.3 * t, 0.6 + 0.4 * Math.sin(t * 2), 0);
    box.rotation.y = 0.4 + t;
    camera.position.set(0.6 * Math.sin(t), 2, 6);
    camera.lookAt(0, 0.45, 0);
  };
  seek(0);
  return { scene, camera, seek };
}

async function frames(times: number[], shot: Shot, png = false): Promise<Array<{ t: number; hash: string; png: string; samples: number; lateChange: boolean }>> {
  const { scene, camera, seek } = studio();
  const still = await Still.open(scene, camera, 160, 90, { bounces: 5 });
  const out = [];
  for (const t of times) {
    seek(t);
    still.commit();
    const hash = await digest(await still.shoot(shot));
    const samples = still.render.samples;
    // Would show a promise that resolves before the image is complete.
    if (t === times[0]) await new Promise((resolve) => setTimeout(resolve, 500));
    out.push({ t, hash, samples, png: png ? await still.png() : "", lateChange: hash !== await digest(await still.pixels()) });
  }
  still.close();
  return out;
}

/** What a missed commit gives: the scene moved, the picture did not. */
async function edits(): Promise<{ before: string; uncommitted: string; committed: string; fresh: string }> {
  const { scene, camera, seek } = studio();
  const ball = scene.children[1] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  const edit = (): void => { seek(0.5); ball.material.color.set(0x60a0ff); ball.material.roughness = 0.4; };
  const still = await Still.open(scene, camera, 80, 48, { bounces: 5 });
  const shot = { samples: 4 };
  const before = await digest(await still.shoot(shot));
  edit();
  const uncommitted = await digest(await still.shoot(shot));
  still.commit();
  const committed = await digest(await still.shoot(shot));
  still.close();
  const again = await Still.open(scene, camera, 80, 48, { bounces: 5 });
  const fresh = await digest(await again.shoot(shot));
  again.close();
  return { before, uncommitted, committed, fresh };
}

/** The finished still, with the outline of the same scene drawn by Three.js. */
async function hero(t: number, samples: number): Promise<{ width: number; height: number; png: string; raster: string; traced: number[]; outline: number[] }> {
  const { scene, camera, seek } = studio();
  seek(t);
  const still = await Still.open(scene, camera, 160, 90, { bounces: 5 });
  const { width, height, data } = await still.shoot({ samples });
  const png = await still.png();
  still.close();
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true });
  renderer.setClearColor(0, 0);
  renderer.setSize(160, 90, false);
  renderer.render(scene, camera);
  const flat = document.createElement("canvas");
  Object.assign(flat, { width: 160, height: 90 });
  const context = flat.getContext("2d")!;
  context.drawImage(renderer.domElement, 0, 0);
  const bytes = context.getImageData(0, 0, 160, 90).data;
  renderer.dispose();
  const covered = (length: number, alpha: (i: number) => number): number[] => Array.from({ length }, (_, i) => alpha(i) > 0.5 ? 1 : 0);
  return { width, height, png, raster: flat.toDataURL().split(",")[1]!, traced: covered(width * height, (i) => data[i * 4 + 3]!), outline: covered(160 * 90, (i) => bytes[i * 4 + 3]! / 255) };
}

/** RMS of the difference of two independent images, divided by sqrt(2), for each sample count. */
async function noise(pattern: "random" | "sobol", counts: number[]): Promise<number[]> {
  const { scene, camera } = studio();
  const still = await Still.open(scene, camera, 32, 32, { bounces: 5 });
  still.render.samplingPattern = pattern;
  const out: number[] = [];
  for (const samples of counts) {
    const a = await still.shoot({ samples, offset: 0 }), b = await still.shoot({ samples, offset: 4096 });
    let sum = 0;
    for (let i = 0; i < a.data.length; i++) if (i % 4 !== 3) sum += (a.data[i]! - b.data[i]!) ** 2;
    out.push(Math.sqrt(sum / (a.data.length * 0.75) / 2));
  }
  still.close();
  return out;
}

// === WHAT THE ADAPTER DROPS ===

function dropped(): Array<{ name: string; meshes: number; lights: number; messages: string[] }> {
  const geometry = new THREE.BoxGeometry();
  const mesh = (material: THREE.Material): THREE.Mesh => new THREE.Mesh(geometry, material);
  const cube = new THREE.CubeTexture();
  const cases: Record<string, (scene: THREE.Scene) => void> = {
    MeshLambertMaterial: (scene) => scene.add(mesh(new THREE.MeshLambertMaterial())),
    MeshPhongMaterial: (scene) => scene.add(mesh(new THREE.MeshPhongMaterial())),
    MeshToonMaterial: (scene) => scene.add(mesh(new THREE.MeshToonMaterial())),
    ShaderMaterial: (scene) => scene.add(mesh(new THREE.ShaderMaterial())),
    HemisphereLight: (scene) => scene.add(new THREE.HemisphereLight()),
    LightProbe: (scene) => scene.add(new THREE.LightProbe()),
    Points: (scene) => scene.add(new THREE.Points(geometry)),
    Line: (scene) => scene.add(new THREE.Line(geometry)),
    Sprite: (scene) => scene.add(new THREE.Sprite()),
    "cube environment": (scene) => { scene.environment = cube; },
    fog: (scene) => { scene.fog = new THREE.Fog(0xffffff, 1, 10); },
  };
  return Object.entries(cases).map(([name, add]) => {
    const messages: string[] = [];
    const original = { warn: console.warn, error: console.error };
    console.warn = console.error = (...parts: unknown[]) => { messages.push(parts.map((part) => typeof part === "string" ? part : (part as { type?: string } | null)?.type ?? typeof part).join(" ")); };
    try {
      const scene = new THREE.Scene();
      add(scene);
      const converted = fromTHREEScene(scene);
      return { name, meshes: converted.meshes.length, lights: converted.lights.length, messages };
    } catch (error) {
      return { name, meshes: 0, lights: 0, messages: [`threw: ${(error as Error).message}`] };
    } finally {
      Object.assign(console, original);
    }
  });
}

async function backend(wanted: Backend): Promise<{ backend: string; reason: string | null; error: string | null }> {
  const engine = new Engine({ canvas: document.createElement("canvas"), backend: wanted });
  try {
    const info = await engine.init();
    return { backend: info.backend, reason: info.webgpuFallbackReason ?? null, error: null };
  } catch (error) {
    return { backend: "none", reason: null, error: (error as Error).message };
  } finally {
    engine.dispose();
  }
}

export const lab = { backend, furnace, closedFurnace, lights, rasterLights, card, frames, edits, hero, noise, dropped };
export type Lab = typeof lab;
Object.assign(window, {
  lab,
  __scene: { duration: 1, seek: () => { throw new Error("vcr capture does not wait for seek; await lab.frames instead"); } },
});
