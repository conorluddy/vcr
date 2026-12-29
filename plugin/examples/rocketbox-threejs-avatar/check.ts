// Compares what rocketbox-threejs puts in the scene with glb.ts, an own reader of the same files, and records its traps.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { captureFrames, captureSceneFrame, openScenePage } from "@vcr/capture";
import sharp from "sharp";
import { Glb, type Pose, type Vec3, type Vertex } from "./glb.js";

type Who = "adult" | "child";
type Joints = Record<string, Vec3>;
type Face = Record<string, number>;
type Box = [number, number, number, number];
interface View { fov: number; eye: Vec3; target: Vec3 }
interface Shot {
  width: number; height: number; fps: number; duration: number; clip: string; clipStart: number;
  adult: { id: string; position: Vec3 }; child: { id: string; position: Vec3 };
  smile: { names: string[]; peak: number }; viseme: { name: string; peak: number };
  cameras: { wide: View; face: View; far: View };
}
interface Facts {
  bones: number; mid: number; low: number; clipNames: string[];
  maps: Array<{ slot: string; space: string; width: number }>; lowMaps: Array<{ width: number }>;
  skeletons: Record<Who, string | null>; scales: Record<Who, number>;
}
interface Probe {
  joints(who: Who, seconds: number): Joints;
  vertices(who: Who, seconds: number, face: Face): Record<string, Vec3[]>;
  rest(who: Who): Promise<Joints>;
  facts(): Promise<Facts>;
  silhouette(who: Who, seconds: number): void;
  face(seconds: number, weights: Face): void;
  lowDetail(seconds: number): Promise<void>;
  firstDraw(): Promise<string>;
  secondDraw(): string;
  walk(): { duration: number; stored: Vec3[]; inPlace: Vec3[] };
  pastEnd(visited: number, seconds: number): { plain: Joints; handled: Joints };
  walkedAway(seconds: number): Record<"plain" | "handled", { triangles: number; pixels: number }>;
  crossfade(seconds: number): number;
  unfitted(seconds: number): Record<string, Vec3[]>;
  foreignClip(): { warnings: string[]; moved: boolean };
  mistakes(): Promise<{ misspeltClip: string; misspeltShape: boolean; playUndefined: string | null; customLoader: string | null; bareLoader: string | null; noBaseUrl: string | null }>;
}
interface ProbeWindow { __probe: Probe }

const here = dirname(fileURLToPath(import.meta.url));
const output = join(here, "output");
const assets = join(output, "assets");
const shot = JSON.parse(readFileSync(join(here, "shot.json"), "utf8")) as Shot;
const sceneFile = join(here, "scene.html");
const size = { width: shot.width, height: shot.height };
const PEOPLE = ["adult", "child"] as const;
const JOINT_TOLERANCE_M = 0.0001;
const VERTEX_TOLERANCE_M = 0.0002;
const OUTLINE_TOLERANCE_PX = 4;
const FLOOR_TOLERANCE_MM = 20;
const POSE_TIMES = [0, 0.75, 1.5, 1.7123, 2.6];
const HAND_UP = 1.5;
const FRAMES = shot.duration * shot.fps;

// === THE JUDGE'S SIDE ===

const bodies = { adult: await Glb.open(join(assets, `${shot.adult.id}.mid.glb`)), child: await Glb.open(join(assets, `${shot.child.id}.mid.glb`)) };
const lowDetail = await Glb.open(join(assets, `${shot.adult.id}.low.glb`));
const femaleClips = await Glb.open(join(assets, "rocketbox-anims-female.glb"));
const maleClips = await Glb.open(join(assets, "rocketbox-anims-male.glb"));

const hipHeight = (body: Glb): number => {
  const rest = body.joints();
  return rest["Bip01_Pelvis"]![1] - rest["Bip01_L_Toe0"]![1];
};
const fit = { adult: 1, child: hipHeight(bodies.child) / hipHeight(femaleClips) };
const poseOf = (who: Who, seconds: number, clips = femaleClips): Pose => {
  const pose = clips.sample(shot.clip, seconds);
  const hips = pose.translation.get("Bip01_Pelvis")!;
  pose.translation.set("Bip01_Pelvis", hips.map((v) => v * fit[who]) as Vec3);
  return pose;
};
const placed = (who: Who, [x, y, z]: Vec3): Vec3 => [x + shot[who].position[0], y + shot[who].position[1], z + shot[who].position[2]];
const judgeJoints = (who: Who, pose: Pose): Joints => Object.fromEntries(Object.entries(bodies[who].joints(pose)).map(([name, p]) => [name, placed(who, p)]));
const judgeVertices = (who: Who, pose?: Pose, face: Face = {}): Vertex[] => bodies[who].vertices(pose, face).map((v) => ({ ...v, position: placed(who, v.position) }));

/** A pinhole camera without roll: where a point lands, in pixels. */
const project = ({ fov, eye, target }: View, point: Vec3): [number, number] => {
  const unit = (v: Vec3): Vec3 => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };
  const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const forward = unit(minus(target, eye));
  const right = unit([-forward[2], 0, forward[0]]);
  const up: Vec3 = [right[1] * forward[2] - right[2] * forward[1], right[2] * forward[0] - right[0] * forward[2], right[0] * forward[1] - right[1] * forward[0]];
  const offset = minus(point, eye);
  const scale = shot.height / 2 / Math.tan((fov * Math.PI) / 360) / dot(offset, forward);
  return [shot.width / 2 + dot(offset, right) * scale, shot.height / 2 - dot(offset, up) * scale];
};
const boxOf = (points: Array<[number, number]>): Box =>
  points.reduce<Box>(([x0, y0, x1, y1], [x, y]) => [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)], [Infinity, Infinity, -Infinity, -Infinity]);
const outline = (vertices: Vertex[]): Box => boxOf(vertices.filter((v) => !v.blended).map((v) => project(shot.cameras.wide, v.position)));

// === COMPARING ===

const distance = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const jointError = (seen: Joints, own: Joints): number => {
  const names = Object.keys(own);
  if (names.length !== Object.keys(seen).length) throw new Error("different bone lists");
  return Math.max(...names.map((name) => distance(seen[name]!, own[name]!)));
};
const vertexError = (seen: Record<string, Vec3[]>, own: Vertex[]): number => {
  const materials = [...new Set(own.map((v) => v.material))];
  return Math.max(...materials.map((material) => {
    const list = own.filter((v) => v.material === material);
    if (seen[material]?.length !== list.length) throw new Error(`different vertex count for ${material}`);
    return list.reduce((worst, v, i) => Math.max(worst, distance(v.position, seen[material]![i]!)), 0);
  }));
};
const lowestMm = (positions: Vec3[]): number => positions.reduce((low, p) => Math.min(low, p[1]), Infinity) * 1000;
const boxError = (a: Box, b: Box): number => Math.max(...a.map((v, i) => Math.abs(v - b[i]!)));
const sha = (data: Buffer): string => createHash("sha256").update(data).digest("hex");
/** Pixels, with the right and bottom edges counted as far as the pixel reaches. */
const pixelBox = async (png: Buffer, hit: (data: Buffer, at: number) => boolean): Promise<{ box: Box; count: number }> => {
  const data = await sharp(png).ensureAlpha().raw().toBuffer();
  const hits: Array<[number, number]> = [];
  for (let at = 0; at < data.length; at += 4) if (hit(data, at)) hits.push([(at / 4) % shot.width, Math.floor(at / 4 / shot.width)]);
  const [x0, y0, x1, y1] = boxOf(hits);
  return { box: [x0, y0, x1 + 1, y1 + 1], count: hits.length };
};

const measured: Record<string, unknown> = {};
const checks: Record<string, boolean> = {};
const rejects: Record<string, boolean> = {};
const smile: Face = Object.fromEntries(shot.smile.names.map((name) => [name, shot.smile.peak]));
const face: Face = { ...smile, [shot.viseme.name]: shot.viseme.peak };

mkdirSync(output, { recursive: true });
const report = await captureFrames({ sceneFile, ...size, fps: shot.fps, outputDirectory: join(output, "frames"), verifyDeterminism: true });
checks["frames_same_when_shuffled"] = report.frames === FRAMES && report.shuffled_matches_sequential === true;

const { page, cdp, close } = await openScenePage({ sceneFile, ...size });
try {
  const chromium = page.context().browser()!.version();
  const requested: string[] = [];
  page.on("request", (request) => requested.push(request.url()));
  await page.reload();
  await page.waitForFunction(() => "__probe" in window);
  const picture = (): Promise<Buffer> => page.screenshot({ type: "png" });

  const again: boolean[] = [];
  for (const frame of [35, 0, 31, 7, 28, 12, 22, 3]) again.push(sha(await captureSceneFrame({ page, cdp }, frame, shot.fps)) === report.hashes[frame]);
  checks["frames_same_in_second_browser"] = again.every(Boolean);

  // Pose
  const jointErrors: number[] = [];
  for (const who of PEOPLE) for (const seconds of POSE_TIMES) {
    const seen = await page.evaluate(([w, t]) => (window as unknown as ProbeWindow).__probe.joints(w, t), [who, seconds] as const);
    jointErrors.push(jointError(seen, judgeJoints(who, poseOf(who, seconds))));
    if (who === "adult" && seconds === HAND_UP) {
      const late = jointError(seen, judgeJoints(who, poseOf(who, seconds + 1 / shot.fps)));
      const male = jointError(seen, judgeJoints(who, poseOf(who, seconds, maleClips)));
      measured["wrong_input_joint_error_mm"] = { one_frame_late: late * 1000, male_clip_set: male * 1000 };
      rejects["pose_one_frame_late"] = late > JOINT_TOLERANCE_M;
      rejects["male_clip_set"] = male > JOINT_TOLERANCE_M;
    }
  }
  measured["joint_error_mm"] = Math.max(...jointErrors) * 1000;
  checks["joints"] = Math.max(...jointErrors) <= JOINT_TOLERANCE_M;

  const vertexErrors: number[] = [];
  for (const who of PEOPLE) for (const seconds of [HAND_UP, 2.6]) {
    const seen = await page.evaluate(([w, t, f]) => (window as unknown as ProbeWindow).__probe.vertices(w, t, f), [who, seconds, face] as const);
    vertexErrors.push(vertexError(seen, judgeVertices(who, poseOf(who, seconds), face)));
    if (who === "adult" && seconds === HAND_UP) {
      const other = vertexError(seen, judgeVertices(who, poseOf(who, seconds), { ...smile, AA_VI_14_U: shot.viseme.peak }));
      measured["wrong_viseme_vertex_error_mm"] = other * 1000;
      rejects["another_viseme"] = other > VERTEX_TOLERANCE_M;
    }
  }
  measured["vertex_error_mm"] = Math.max(...vertexErrors) * 1000;
  checks["vertices"] = Math.max(...vertexErrors) <= VERTEX_TOLERANCE_M;

  // Outline
  const outlineErrors: Record<string, number> = {};
  for (const who of PEOPLE) {
    await page.evaluate(([w, t]) => (window as unknown as ProbeWindow).__probe.silhouette(w, t), [who, HAND_UP] as const);
    const { box } = await pixelBox(await picture(), (data, at) => data[at + 3]! >= 128);
    outlineErrors[who] = boxError(box, outline(judgeVertices(who, poseOf(who, HAND_UP), face)));
    if (who === "child") outlineErrors["child_unfitted_clip"] = boxError(box, outline(judgeVertices(who, femaleClips.sample(shot.clip, HAND_UP), face)));
  }
  rejects["unfitted_clip_on_child"] = outlineErrors["child_unfitted_clip"]! > OUTLINE_TOLERANCE_PX;
  measured["outline_error_px"] = outlineErrors;
  checks["silhouette"] = PEOPLE.every((who) => outlineErrors[who]! <= OUTLINE_TOLERANCE_PX);

  // Body
  const height = (who: Who): number => { const ys = judgeVertices(who).map((v) => v.position[1]); return Math.max(...ys) - Math.min(...ys); };
  measured["height_m"] = { adult: height("adult"), child: height("child") };
  checks["height"] = height("adult") > 1.5 && height("adult") < 2 && height("child") > 1 && height("child") < 1.55;
  const soles = PEOPLE.map((who) => Array.from({ length: FRAMES }, (_, frame) => lowestMm(judgeVertices(who, poseOf(who, shot.clipStart + frame / shot.fps)).map((v) => v.position))));
  measured["lowest_vertex_mm"] = soles.map((list) => [Math.min(...list), Math.max(...list)]);
  checks["feet_on_the_floor"] = soles.flat().every((mm) => Math.abs(mm) <= FLOOR_TOLERANCE_MM);
  const rest = await page.evaluate(() => (window as unknown as ProbeWindow).__probe.rest("adult"));
  checks["facing_plus_z"] = rest["Bip01_L_Hand"]![0] > 0.2 && rest["Bip01_R_Hand"]![0] < -0.2 && rest["Bip01_L_Toe0"]![2] - rest["Bip01_L_Foot"]![2] > 0.05;

  const facts = await page.evaluate(() => (window as unknown as ProbeWindow).__probe.facts());
  const index = JSON.parse(readFileSync(join(assets, "index.json"), "utf8")) as { avatars: Array<{ id: string; levels: Record<string, { triangles: number }> }> };
  const listed = index.avatars.find((avatar) => avatar.id === shot.adult.id)!.levels;
  checks["triangles"] = [bodies.adult.triangles(), facts.mid, listed["mid"]!.triangles].every((n) => n === 8732)
    && [lowDetail.triangles(), facts.low, listed["low"]!.triangles].every((n) => n === 5160) && facts.bones === 80;
  measured["child_clip_scale"] = { library: facts.scales.child, judge: fit.child };

  // Face
  const pose = poseOf("adult", HAND_UP);
  const neutral = judgeVertices("adult", pose);
  const spoken = judgeVertices("adult", pose, { [shot.viseme.name]: 1 });
  const moved = neutral.flatMap((v, i) => distance(v.position, spoken[i]!.position) > 0.0001 ? [{ from: v, to: spoken[i]! }] : []);
  const pictures: Buffer[] = [];
  for (const weights of [{}, { [shot.viseme.name]: 1 }, smile] as Face[]) {
    await page.evaluate(([t, w]) => (window as unknown as ProbeWindow).__probe.face(t, w), [HAND_UP, weights] as const);
    pictures.push(await picture());
  }
  const [quiet, speaking] = pictures as [Buffer, Buffer, Buffer];
  const quietPixels = await sharp(quiet).ensureAlpha().raw().toBuffer();
  const changed = await pixelBox(speaking, (data, at) => [0, 1, 2, 3].some((c) => data[at + c] !== quietPixels[at + c]));
  const allowed = boxOf(moved.flatMap(({ from, to }) => [project(shot.cameras.face, from.position), project(shot.cameras.face, to.position)]));
  const touched = bodies.adult.touchedBy(shot.viseme.name);
  const reshaded = boxOf([neutral, spoken].flatMap((list) => list.filter((_, i) => touched[i]).map((v) => project(shot.cameras.face, v.position))));
  const onNeck = moved.filter(({ from }) => from.headWeight <= 0.5);
  measured["viseme"] = { neck_moves_mm: Math.max(...onNeck.map(({ from, to }) => distance(from.position, to.position))) * 1000, pixels_changed: changed.count, changed_box: changed.box, allowed_box: allowed, reshaded_box: reshaded };
  const inside = (box: Box): boolean => changed.count > 0 && changed.box[0] >= box[0] - 4 && changed.box[1] >= box[1] - 4 && changed.box[2] <= box[2] + 4 && changed.box[3] <= box[3] + 4;
  checks["viseme_moves_only_the_face"] = moved.length >= 100 && onNeck.length === 0 && inside(allowed);
  // Added after the first run; the planned check above stays as it was.
  const smiling = judgeVertices("adult", pose, smile);
  const smiled = neutral.filter((v, i) => distance(v.position, smiling[i]!.position) > 0.0001);
  checks["smile_moves_only_head_vertices"] = smiled.length >= 100 && smiled.every((v) => v.headWeight > 0.5);
  checks["viseme_pixels_inside_the_triangles_it_touches"] = inside(reshaded);

  // Textures
  const first = await page.evaluate(() => (window as unknown as ProbeWindow).__probe.firstDraw());
  await page.waitForTimeout(500);
  const second = await page.evaluate(() => (window as unknown as ProbeWindow).__probe.secondDraw());
  checks["first_draw_has_textures"] = first === second;
  checks["texture_colour_spaces"] = facts.maps.length === 7 && facts.maps.every(({ slot, space }) => space === (slot === "map" ? "srgb" : ""));

  // Motion and seeking
  const walk = await page.evaluate(() => (window as unknown as ProbeWindow).__probe.walk());
  const jump = walk.stored[1]![2] - walk.stored[2]![2];
  const held = walk.inPlace.every((p) => Math.abs(p[0] - walk.inPlace[0]![0]) < 1e-6 && Math.abs(p[2] - walk.inPlace[0]![2]) < 1e-6);
  measured["walk"] = { duration_s: walk.duration, jump_back_m: jump };
  checks["walk_in_place"] = Math.abs(walk.duration - 1.2) < 0.001 && Math.abs(jump - 1.4565) < 0.005 && held;
  const pastEnd = await page.evaluate((t) => (window as unknown as ProbeWindow).__probe.pastEnd(9, t), HAND_UP);
  const own = judgeJoints("adult", pose);
  const pastEndError = { plain: jointError(pastEnd.plain, own), handled: jointError(pastEnd.handled, own) };
  measured["after_visiting_the_end_joint_error_m"] = pastEndError;
  checks["seek_back_from_past_the_end"] = pastEndError.handled <= JOINT_TOLERANCE_M;
  const away = await page.evaluate(() => (window as unknown as ProbeWindow).__probe.walkedAway(1.1));
  measured["drawn_after_walking_away"] = away;
  checks["stays_visible"] = away.handled.triangles >= 8732 && away.handled.pixels > 0;

  // Mistakes
  const mistakes = await page.evaluate(() => (window as unknown as ProbeWindow).__probe.mistakes());
  measured["messages"] = mistakes;
  checks["loud_errors"] = /expected an AnimationClip/.test(mistakes.playUndefined ?? "") && mistakes.customLoader === null && /setMeshoptDecoder/.test(mistakes.bareLoader ?? "");
  const { origin } = new URL(page.url());
  measured["requests"] = requested.length;
  checks["offline"] = requested.every((url) => url.startsWith(origin) || /^(blob|data):/.test(url)) && requested.includes(`${origin}/${shot.child.id}.mid.glb`);

  const foreign = await page.evaluate(() => (window as unknown as ProbeWindow).__probe.foreignClip());
  const unfitted = await page.evaluate((t) => (window as unknown as ProbeWindow).__probe.unfitted(t), HAND_UP);
  const floating = lowestMm(Object.values(unfitted).flat());
  measured["child_unfitted_lowest_vertex_mm"] = floating;
  const fadeWeight = await page.evaluate((t) => (window as unknown as ProbeWindow).__probe.crossfade(t), HAND_UP);
  const traps = {
    plain_setTime_back_from_past_the_end_shows_the_right_pose: pastEndError.plain <= JOINT_TOLERANCE_M,
    plain_setTime_draws_all_of_an_avatar_that_walked_away: away.plain.pixels === away.handled.pixels,
    setTime_after_a_default_fade_gives_the_new_clip_weight: fadeWeight,
    clip_get_on_a_child_feet_above_floor_cm: Math.round(floating / 10),
    clipFor_with_a_misspelt_name: mistakes.misspeltClip,
    setMorph_with_a_misspelt_name: mistakes.misspeltShape,
    clip_for_another_skeleton: { moves_the_avatar: foreign.moved, console_warnings: foreign.warnings.length },
    clipSkeletonFor_a_child: facts.skeletons.child,
  };

  // Contact sheet: five frames, the low detail level, then neutral, viseme and smile close up
  await page.evaluate((t) => (window as unknown as ProbeWindow).__probe.lowDetail(t), HAND_UP);
  const low = await picture();
  const cell = { width: 640, height: 360 };
  const frames = [0, 8, 16, 29, 35].map((frame) => readFileSync(join(output, `frames/frame-${String(frame).padStart(4, "0")}.png`)));
  const cells = await Promise.all([...frames, low, ...pictures].map((png) => sharp(png).resize(cell).flatten({ background: "#7d8790" }).png().toBuffer()));
  await sharp({ create: { width: cell.width * 3, height: cell.height * 3, channels: 3, background: "#000" } })
    .composite(cells.map((input, i) => ({ input, left: (i % 3) * cell.width, top: Math.floor(i / 3) * cell.height }))).png().toFile(join(output, "contact.png"));

  const pinned = (name: string): string => (JSON.parse(readFileSync(join(here, "node_modules", name, "package.json"), "utf8")) as { version: string }).version;
  const result = {
    versions: Object.fromEntries(["rocketbox-threejs", "three", "meshoptimizer"].map((name) => [name, pinned(name)])),
    frames: report.frames, bones: facts.bones, triangles: { mid: facts.mid, low: facts.low }, face_shapes: bodies.adult.morphNames().length,
    texture_width: { mid: facts.maps[0]!.width, low: facts.lowMaps[0]!.width }, clips: facts.clipNames,
    vertices_moved: { smile: smiled.length, viseme: moved.length, viseme_weighted_to_neck: onNeck.length },
    checks, judge_rejects: rejects, traps,
  };
  writeFileSync(join(output, "result.json"), `${JSON.stringify(result, null, 2)}\n`);
  writeFileSync(join(output, "measured.json"), `${JSON.stringify({ chromium, seconds_per_frame: report.wall_ms / 1000 / report.frames, ...measured }, null, 2)}\n`);
} finally {
  await close();
}
