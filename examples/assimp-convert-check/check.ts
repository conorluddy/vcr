// Converts every input with the assimp CLI, measures the GLBs through three.js and gltf-validator,
// and compares them with the hand-written truth below. Writes output/checks.json.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { openScenePage, settleFrame } from "@vcr/capture";

type V3 = [number, number, number];
interface Corner { p: V3; nl: number | null; n: V3 | null; texel: V3 | null; c: V3 | null; w: number[] | null; i: number }
interface Mesh { name: string; ancestors: string[]; mirrored: boolean; skinned: boolean; vertices: number; color: V3; textured: boolean; corners: Corner[] }
interface Model { error?: string; meshes: Mesh[]; nodes: Array<[string, string]>; failed: string[]; duration: number; clips: number }
interface GlbJson { asset: { version: string }; images?: Array<{ uri?: string; bufferView?: number }>; materials?: unknown[]; extensionsUsed?: string[]; nodes?: Array<{ name?: string; translation?: number[]; matrix?: number[] }> }
interface Issues { numErrors: number; numWarnings: number; messages: Array<{ code: string; severity: number }> }
interface Validator { validateBytes(data: Uint8Array, options: { externalResourceFunction(uri: string): Promise<Uint8Array> }): Promise<{ issues: Issues }>; version(): string }

const here = dirname(fileURLToPath(import.meta.url));
const work = join(here, "output/work");
const binary = join(here, "output/build/bin/assimp");
const validator = createRequire(import.meta.url)("gltf-validator") as Validator;

// === TRUTH, metres and Y-up, written by hand ===
const BOUNDS: Record<string, [V3, V3]> = { Base: [[0.5, 0, 0.25], [0.7, 0.3, 0.35]], Lid: [[0.5, 0.3, 0.25], [0.7, 0.34, 0.35]], Wing: [[0.3, 0.1, 0.25], [0.4, 0.2, 0.4]] };
const WHOLE: [V3, V3] = [[0.3, 0, 0.25], [0.7, 0.34, 0.4]];
// Base 2(.2*.3 + .3*.1 + .2*.1), Lid 2(.2*.04 + .04*.1 + .2*.1), Wing 2(.1*.1 + .1*.15 + .1*.15)
const AREA = 0.22 + 0.064 + 0.08;
const VOLUME = 0.2 * 0.3 * 0.1 + 0.2 * 0.04 * 0.1 + 0.1 * 0.1 * 0.15;
const FRONT: Array<[V3, string]> = [[[0.5, 0, 0.35], "blue"], [[0.7, 0, 0.35], "yellow"], [[0.7, 0.3, 0.35], "green"], [[0.5, 0.3, 0.35], "red"]];
const LINEAR: V3 = [0.6038, 0.1329, 0.0331];
/** The lid's far lower corner starts 0.2 m along X from the hinge at (0.5, 0.3). */
const lidCorner = (degrees: number): V3 => [0.5 + 0.2 * Math.cos((degrees * Math.PI) / 180), 0.3 + 0.2 * Math.sin((degrees * Math.PI) / 180), 0.35];
// Elbow at (0, 0.5) turned 90 degrees: (0.05, 1) goes to (-0.5, 0.55); (0.05, 0.5) goes to (0, 0.55), averaged with its rest position.
const ARM: V3[] = [[0.05, 0, 0.05], [0.025, 0.525, 0.05], [-0.5, 0.55, 0.05]];

// === MEASURES ===
const near = (a: number, b: number, tolerance: number): boolean => Math.abs(a - b) <= tolerance;
const close = (a: readonly number[], b: readonly number[], tolerance: number): boolean => a.length === b.length && a.every((v, i) => near(v, b[i]!, tolerance));
const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const round = (v: number, digits = 3): number => Number(v.toFixed(digits)) + 0;
const corners = (m: Model): Corner[] => m.meshes.flatMap((mesh) => mesh.corners);
function bounds(points: V3[]): [V3, V3] {
  const pick = (f: (...v: number[]) => number): V3 => [0, 1, 2].map((a) => points.reduce((best, p) => f(best, p[a]!), points[0]![a]!)) as V3;
  return [pick(Math.min), pick(Math.max)];
}
const boundsOf = (m: Model): [V3, V3] => bounds(corners(m).map((c) => c.p));
const showBounds = (b: [V3, V3]): string => b.map((v) => `(${v.map((x) => round(x)).join(",")})`).join("..");
function surface(m: Model): { triangles: number; area: number; volume: number } {
  let triangles = 0, area = 0, volume = 0;
  for (const mesh of m.meshes) for (let i = 0; i < mesh.corners.length; i += 3) {
    const [a, b, c] = [mesh.corners[i]!.p, mesh.corners[i + 1]!.p, mesh.corners[i + 2]!.p];
    triangles++;
    area += Math.sqrt(dot(cross(minus(b, a), minus(c, a)), cross(minus(b, a), minus(c, a)))) / 2;
    // A renderer flips the front face of a mirrored node, so its winding counts reversed.
    volume += (dot(a, cross(b, c)) / 6) * (mesh.mirrored ? -1 : 1);
  }
  return { triangles, area, volume };
}
const surfaceOk = (m: Model, scale = 1): boolean => { const s = surface(m); return s.triangles === 36 && near(s.area / scale ** 2, AREA, 1e-4) && near(s.volume / scale ** 3, VOLUME, 1e-5); };
const colourName = (t: V3 | null): string => t === null ? "none" : ({ "255,0,0": "red", "0,255,0": "green", "0,0,255": "blue", "255,255,0": "yellow" })[t.join(",")] ?? t.join(",");
/** Texture colours at the front face of Base, bottom left, bottom right, top right, top left. */
function front(m: Model, scale = 1): string {
  return FRONT.map(([at]) => {
    const hit = corners(m).filter((c) => close(c.p.map((v) => v / scale), at, 1e-4) && c.n !== null && c.n[2] > 0.9 && c.texel !== null);
    return [...new Set(hit.map((c) => colourName(c.texel)))].join("|") || "none";
  }).join(" ");
}
const FRONT_TRUTH = FRONT.map(([, c]) => c).join(" ");
function normalsOk(m: Model): boolean {
  return m.meshes.every((mesh) => mesh.corners.every((corner, i) => {
    const at = i - (i % 3);
    const [a, b, c] = [mesh.corners[at]!.p, mesh.corners[at + 1]!.p, mesh.corners[at + 2]!.p];
    const face = cross(minus(b, a), minus(c, a));
    const length = Math.sqrt(dot(face, face)) * (mesh.mirrored ? -1 : 1);
    return corner.n !== null && corner.nl !== null && near(corner.nl, 1, 1e-4) && dot(corner.n, face) / length > 0.999;
  }));
}
const hasPoint = (m: Model, at: V3, scale = 1): boolean => corners(m).some((c) => close(c.p.map((v) => v / scale), at, 2e-4));
function glbJson(file: string): GlbJson {
  const data = readFileSync(join(work, file));
  return JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString("utf8")) as GlbJson;
}

/** Khronos validator verdict; texture URIs resolve to files beside the GLB. The validator itself turns a backslash into a slash. */
async function validate(file: string): Promise<Issues> {
  const externalResourceFunction = async (uri: string): Promise<Uint8Array> => new Uint8Array(readFileSync(join(work, uri)));
  return (await validator.validateBytes(new Uint8Array(readFileSync(join(work, file))), { externalResourceFunction })).issues;
}

// === RUN ===
interface Run { code: number | null; signal: string | null; wrote: boolean; log: string }
function convert(source: string, target: string, ...flags: string[]): Run {
  const path = join(work, target);
  rmSync(path, { force: true });
  const run = spawnSync(binary, ["export", source, target, ...flags], { cwd: work, encoding: "utf8", timeout: 20_000 });
  return { code: run.status, signal: run.signal, wrote: existsSync(path), log: `${run.stdout}${run.stderr}` };
}
const results: Array<{ check: string; pass: boolean; observed: Record<string, unknown> }> = [];
function report(check: string, observed: Record<string, [boolean, unknown]>): void {
  const pass = Object.values(observed).every(([ok]) => ok);
  results.push({ check, pass, observed: Object.fromEntries(Object.entries(observed).map(([key, [ok, value]]) => [key, `${ok ? "ok" : "FAIL"}: ${typeof value === "string" ? value : JSON.stringify(value)}`])) });
}

const PROPS = ["obj", "dae", "fbx", "3ds", "ply"];
const inputs = [...PROPS.map((k) => `prop.${k}`), "arm.dae", "arm.fbx"];
const runs = new Map(inputs.map((file) => [file, convert(file, file.replace(".", "-") + ".glb")]));
for (const file of ["prop", "arm", "metre"]) convert(`${file}.fbx`, `${file}-fbx-gs.glb`, "-gs");
for (const file of ["five.dae", "ones.dae", "metre.fbx", "flipped.obj", "nomtl.obj", "notexture.obj"]) convert(file, file.replace(".", "-") + ".glb");
convert("prop.obj", "wrong-id.glb", "-fglb");
convert("prop.obj", "right-id.glb", "-fglb2");

mkdirSync(join(here, "output"), { recursive: true });
const scene = await openScenePage({ sceneFile: join(here, "scene.html"), width: 1440, height: 520 });
try {
  const measure = (file: string, t = 0, fixColours = false): Promise<Model> => scene.page.evaluate(([f, at, fix]) => (window as unknown as { __measure(f: string, t: number, fix: boolean): Promise<Model> }).__measure(f as string, at as number, fix as boolean), [file, t, fixColours]);
  const glb = new Map<string, Model>();
  for (const kind of PROPS) glb.set(kind, await measure(`prop-${kind}.glb`));
  const each = (kinds: string[], test: (m: Model, kind: string) => [boolean, unknown]): Record<string, [boolean, unknown]> => Object.fromEntries(kinds.map((k) => [k, test(glb.get(k)!, k)]));

  // The inputs themselves, through three.js's own loaders. FBX stays in centimetres and 3DS in Z-up there.
  const native: Record<string, [boolean, unknown]> = {};
  for (const kind of PROPS) {
    const m = await measure(`prop.${kind}`);
    const scale = kind === "fbx" ? 100 : 1;
    const size = minus(boundsOf(m)[1], boundsOf(m)[0]).map((v) => round(v / scale));
    const truth = kind === "3ds" ? [0.4, 0.15, 0.34] : [0.4, 0.34, 0.15];
    native[kind] = [close(size, truth, 1e-3) && surfaceOk(m, scale), `size ${size.join(" x ")}, ${surface(m).triangles} triangles`];
  }
  report("0 inputs are well formed (three.js's own loaders)", native);

  const verdict: Record<string, [boolean, unknown]> = {};
  for (const [file, run] of runs) {
    const issues = run.wrote ? await validate(file.replace(".", "-") + ".glb") : null;
    const codes = issues ? [...new Set(issues.messages.filter((m) => m.severity < 2).map((m) => m.code))].sort() : [];
    verdict[file] = [run.code === 0 && issues?.numErrors === 0, `exit ${run.code}, ${issues?.numErrors} errors, ${issues?.numWarnings} warnings${codes.length ? ` ${codes.join(" ")}` : ""}`];
  }
  report("1 converts, and the Khronos validator reports no errors", verdict);

  report("2 world bounds in metres, Y-up", each(PROPS, (m) => {
    const b = boundsOf(m);
    return [close(b.flat(), WHOLE.flat(), 1e-4), showBounds(b)];
  }));
  const factor = (kind: string): number => Math.round((boundsOf(glb.get(kind)!)[1][1] / WHOLE[1][1]) * 1000) / 1000;
  report("3 triangles, area and outward winding (scale divided out)", each(PROPS, (m, k) => {
    const s = surface(m), f = factor(k);
    return [surfaceOk(m, f), `${s.triangles} triangles, area ${round(s.area / f ** 2, 4)}, volume ${round(s.volume / f ** 3, 5)}, scale ${f}`];
  }));
  report("4a front-face texels: bottom left, bottom right, top right, top left", each(["obj", "dae", "fbx", "3ds"], (m, k) => { const f = front(m, factor(k)); return [f === FRONT_TRUTH, f]; }));
  report("4b GLB is self-contained", Object.fromEntries(["obj", "dae", "fbx", "3ds"].map((k) => {
    const images = glbJson(`prop-${k}.glb`).images ?? [];
    return [k, [images.length === 1 && images[0]!.uri === undefined, images.map((i) => i.uri ?? "embedded").join(",")]];
  })));
  report("5 normals are unit length and agree with the faces", each(PROPS, (m) => [normalsOk(m), `${corners(m).length} corners`]));
  report("6 sRGB 0.8 0.4 0.2 arrives as linear 0.604 0.133 0.033", each(PROPS, (m, k) => {
    const seen = k === "ply" ? corners(m).map((c) => c.c) : m.meshes.filter((x) => !x.textured).map((x) => x.color);
    const first = seen[0] ?? null;
    return [seen.length > 0 && seen.every((c) => c !== null && close(c, LINEAR, 0.005)), first === null ? "no colour" : first.map((v) => round(v, 2)).join(" ")];
  }));
  report("7 part names kept, Lid under Base", each(["obj", "dae", "fbx", "3ds"], (m, k) => {
    const names = m.meshes.map((x) => x.name).sort();
    const under = m.meshes.find((x) => x.name === "Lid")?.ancestors.includes("Base") ?? false;
    const placed = Object.entries(BOUNDS).every(([name, truth]) => m.meshes.some((x) => x.name === name && close(bounds(x.corners.map((c) => c.p)).flat().map((v) => v / factor(k)), truth.flat(), 1e-4)));
    return [names.join() === "Base,Lid,Wing" && placed && (under || k === "obj" || k === "3ds"), `${names.join(" ")}; Lid under Base: ${under}; ${m.nodes.length - 1} nodes`];
  }));

  const moving: Record<string, [boolean, unknown]> = {};
  for (const kind of ["dae", "fbx"]) {
    const f = factor(kind), at = [await measure(`prop-${kind}.glb`, 0.25), await measure(`prop-${kind}.glb`, 1.25)];
    const hits = [hasPoint(at[0]!, lidCorner(30), f), hasPoint(at[1]!, lidCorner(75), f)];
    moving[kind] = [near(at[0]!.duration, 2, 1e-3) && hits.every(Boolean), `duration ${round(at[0]!.duration)} s, 30 degrees at 0.25 s: ${hits[0]}, 75 degrees at 1.25 s: ${hits[1]}`];
  }
  report("8 animation timing and pose", moving);

  const skin: Record<string, [boolean, unknown]> = {};
  for (const [kind, f] of [["dae", 1], ["fbx", 100]] as const) {
    const m = await measure(`arm-${kind}.glb`, 1);
    const hits = ARM.map((p) => hasPoint(m, p, f));
    skin[kind] = [hits.every(Boolean) && m.meshes[0]!.skinned, `root, elbow, tip in place: ${hits.join(" ")}`];
  }
  const sums = (m: Model): number[] => [...new Set(corners(m).map((c) => round((c.w ?? []).reduce((s, w) => s + w, 0), 2)))].sort();
  const five = await measure("five-dae.glb");
  // GLTFLoader normalises weights as it loads, so the sum is read from the file by the validator instead.
  const fiveIssues = await validate("five-dae.glb");
  const weightErrors = fiveIssues.messages.filter((m) => m.code === "ACCESSOR_WEIGHTS_NON_NORMALIZED").length;
  skin["five influences"] = [weightErrors === 0, `${weightErrors} vertices with weights that do not add up to 1 in the file; sums after GLTFLoader ${sums(five).join(" ")}`];
  report("9 skinning", skin);

  const failures: Record<string, [boolean, unknown]> = {};
  for (const [source, target] of [["missing.fbx", "bad.glb"], ["empty.dae", "bad.glb"], ["garbage.fbx", "bad.glb"], ["truncated.dae", "bad.glb"], ["truncated.fbx", "bad.glb"], ["truncated.obj", "bad.glb"], ["prop.obj", "no-such-folder/bad.glb"]] as const) {
    const run = convert(source, target);
    failures[target === "bad.glb" ? source : target] = [run.code !== 0 && run.signal === null && !run.wrote, `exit ${run.code ?? run.signal}, ${run.wrote ? "GLB written" : "no GLB"}`];
  }
  report("10 bad input gives a failure exit code and no GLB", failures);

  const ones = (await measure("ones-dae.glb")).meshes.find((m) => m.name === "AtOnes");
  const onesMin = ones ? bounds(ones.corners.map((c) => c.p))[0] : [];
  report("11 a node at (1,1,1) in an animated file stays there", { dae: [close(onesMin, [1, 1, 1], 1e-4), `at (${onesMin.map((v) => round(v)).join(",")})`] });

  const scaled: Record<string, [boolean, unknown]> = {};
  for (const [label, file] of [["centimetre file", "prop-fbx-gs.glb"], ["metre file", "metre-fbx-gs.glb"]] as const) {
    const m = await measure(file), b = boundsOf(m);
    scaled[label] = [close(b.flat(), WHOLE.flat(), 1e-4), showBounds(b)];
  }
  report("12 -gs brings an FBX to metres", scaled);

  // === RECORDED WITHOUT A VERDICT ===
  const wrong = await measure("wrong-id.glb");
  const describe = async (file: string): Promise<string> => { const m = await measure(file); return `colours ${m.meshes.map((x) => x.color.map((v) => round(v, 2)).join("/")).join(" ")}, images ${(glbJson(file).images ?? []).map((i) => i.uri).join() || "none"}, not loaded ${m.failed.join() || "none"}`; };
  const recorded = {
    "-fglb": wrong.error ?? "loads",
    "-fglb2": `glTF ${glbJson("right-id.glb").asset.version}`,
    "metre FBX without -gs": showBounds(boundsOf(await measure("metre-fbx.glb"))),
    "arm at 1 s after -gs": (await measure("arm-fbx-gs.glb", 1)).meshes.map((m) => ARM.map((p) => m.corners.some((c) => close(c.p, p, 2e-4))).join(" ")).join(),
    "missing MTL": `exit ${convert("nomtl.obj", "nomtl-obj.glb").code}, ${await describe("nomtl-obj.glb")}`,
    "missing texture": `exit ${convert("notexture.obj", "notexture-obj.glb").code}, ${await describe("notexture-obj.glb")}`,
    "five influences with -lbw": (convert("five.dae", "five-lbw.glb", "-lbw"), `${(await validate("five-lbw.glb")).numErrors} validator errors`),
    "colours after setRGB(..., SRGBColorSpace) in three.js": (await measure("prop-dae.glb", 0, true)).meshes.map((m) => m.color.map((v) => round(v, 3)).join("/")).join(" "),
    "truncated OBJ": `exit ${convert("truncated.obj", "truncated-obj.glb").code}, ${surface(await measure("truncated-obj.glb")).triangles} of 36 triangles`,
    extensions: (glbJson("prop-obj.glb").extensionsUsed ?? []).join(" "),
  };

  // === THE CHECKER MUST REJECT A WRONG INPUT ===
  const flipped = await measure("flipped-obj.glb");
  const proof = { bounds: close(boundsOf(flipped).flat(), WHOLE.flat(), 1e-4), surface: surfaceOk(flipped), normals: normalsOk(flipped), texels: front(flipped) === FRONT_TRUTH, seen: front(flipped) };
  const proved = proof.bounds && proof.surface && proof.normals && !proof.texels;

  const versionText = spawnSync(binary, ["version"], { encoding: "utf8" }).stdout;
  const version = /Version (\d+\.\d+)/.exec(versionText)?.[1] ?? "unknown";
  writeFileSync(join(here, "output/environment.json"), `${JSON.stringify({ assimp: versionText.trim().split("\n").at(-1), chromium: scene.page.context().browser()?.version(), validator: validator.version(), node: process.version }, null, 2)}\n`);
  writeFileSync(join(here, "output/checks.json"), `${JSON.stringify({ version, checks: results, recorded, "flipped-V input": proof }, null, 1)}\n`);

  await scene.page.evaluate(() => (window as unknown as { __scene: { seek(t: number): void } }).__scene.seek(0.5));
  await settleFrame(scene.page);
  await scene.page.screenshot({ path: join(here, "output/sheet.png") });

  for (const r of results) {
    console.log(`${r.pass ? "ok        " : "KNOWN FAIL"} ${r.check}`);
    if (!r.pass) for (const [key, value] of Object.entries(r.observed)) if (String(value).startsWith("FAIL")) console.log(`             ${key}: ${String(value).slice(6)}`);
  }
  if (!proved) throw new Error(`the checker did not single out the flipped UVs: ${JSON.stringify(proof)}`);
} finally {
  await scene.close();
}
