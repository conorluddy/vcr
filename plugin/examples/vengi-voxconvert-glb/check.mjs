// Runs voxconvert on models whose every voxel is known and compares what comes out with the grid, the Khronos validator and three.js.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openScenePage } from "@vcr/capture";
import validator from "gltf-validator";
import sharp from "sharp";
import { areaOf, boundsOf, compareWithGrid, exposedFaces, openEdges, readGlb, sameCells, volumeOf } from "./glb.mjs";
import { boxGlb, boxObj, glass, glassMaterial, hollow, key, letter, PALETTE, readVox, sceneCells, sceneFile, sphereObj, voxFile } from "./model.mjs";

const here = dirname(fileURLToPath(import.meta.url)), out = join(here, "output"), files = join(out, "files"), home = join(out, "home");
const tool = join(out, "tool/build/voxconvert/vengi-voxconvert");
for (const dir of [files, home]) mkdirSync(dir, { recursive: true });
const facts = {}, failures = [];
/** Records a predeclared check. */
const check = (name, pass, detail = {}) => { facts[name] = { pass, ...detail }; if (!pass) failures.push(name); };
const at = (name) => join(files, name);

/** One run in a private HOME, with no display and no settings from the environment. */
function convert(args, { keepHome = false, env = {} } = {}) {
  if (!keepHome) { rmSync(home, { recursive: true, force: true }); mkdirSync(home, { recursive: true }); }
  const run = spawnSync(tool, args, { cwd: files, encoding: "utf8", timeout: 30000, env: { PATH: process.env.PATH, HOME: home, LANG: "C.UTF-8", ...env } });
  return { exit: run.status ?? `signal ${run.signal}`, text: `${run.stdout}${run.stderr}` };
}
const settings = (values) => Object.entries(values).flatMap(([name, value]) => ["-set", name, String(value)]);
const LOG = [];
/** Converts and reads the result back; the output never exists beforehand. */
async function toGlb(input, output, { set = {}, flags = [], ...rest } = {}) {
  rmSync(at(output), { force: true });
  const run = convert([...settings(set), "--input", input, "--output", output, ...flags], rest);
  LOG.push(`# ${input} -> ${output} ${JSON.stringify(set)} ${flags.join(" ")} exit ${run.exit}\n${run.text}`);
  if (!existsSync(at(output))) return { ...run, triangles: null };
  const bytes = readFileSync(at(output));
  return { ...run, bytes, ...(await readGlb(bytes)) };
}
const round = (v) => Math.round(v * 1000) / 1000;
const sizeOf = (triangles) => { const b = boundsOf(triangles); return b.max.map((v, a) => round(v - b.min[a])); };
const placed = ({ axes, mirrored }) => ({ axes, mirrored });

writeFileSync(at("letter.vox"), voxFile(letter));
writeFileSync(at("hollow.vox"), voxFile(hollow));
writeFileSync(at("scene.vox"), sceneFile());
writeFileSync(at("no-palette.vox"), voxFile(letter, { pal: null }));
writeFileSync(at("glass.vox"), voxFile(glass, { extra: [glassMaterial(3)] }));
writeFileSync(at("box.obj"), boxObj());
writeFileSync(at("box.glb"), boxGlb([40, 160, 70]));
writeFileSync(at("sphere.obj"), sphereObj());
facts.vengi = convert(["--version"]).text.match(/voxconvert ([\d.]+)/)[1];

// === 1-3 SHAPE, AXES, FACING ===

facts.hand_counts = { letter: [letter.cells.size, exposedFaces(letter.cells).size], hollow: [hollow.cells.size, exposedFaces(hollow.cells).size] };
if (JSON.stringify(facts.hand_counts) !== '{"letter":[55,168],"hollow":[56,120]}') throw new Error("the fixture's own grid disagrees with the hand counts");
const plain = await toGlb("letter.vox", "letter.glb"), cave = await toGlb("hollow.vox", "hollow.glb");
const match = compareWithGrid(plain.triangles, letter.cells, PALETTE), caveMatch = compareWithGrid(cave.triangles, hollow.cells, PALETTE);
for (const [name, result, found, model] of [["letter", plain, match, letter], ["hollow", cave, caveMatch, hollow]]) {
  const volume = round(volumeOf(result.triangles));
  check(`shape_${name}`, found.exact && volume === model.cells.size, { faces: found.faces, missing: found.missing, extra: found.extra, volume, area: round(areaOf(result.triangles)), size: sizeOf(result.triangles), triangles: result.triangles.length });
}
check("z_becomes_up_and_not_mirrored", match.exact && match.axes.split(", ")[1] === "z" && !match.mirrored, placed(match));
check("front_faces_plus_z", match.axes === "x, z, -y", { axes: match.axes, wanted: "x, z, -y" });

// === 4-5 COLOURS ===

const colourOf = (result) => ({ wrong_colour_faces: compareWithGrid(result.triangles, letter.cells, PALETTE).wrong_colour, colours_shown: [...new Set(result.triangles.map((t) => t.colour.join()))].sort() });
const attributesOf = ({ json }) => Object.keys(json.meshes[0].primitives[0].attributes);
check("colours_default", match.wrong_colour === 0, { attributes: attributesOf(plain), ...colourOf(plain) });
const texture = await toGlb("letter.vox", "texture.glb", { set: { voxformat_withcolor: false } });
const vertex = await toGlb("letter.vox", "vertex.glb", { set: { voxformat_withtexcoords: false } });
check("colours_texture_only", texture.exit === 0 && colourOf(texture).wrong_colour_faces === 0 && compareWithGrid(texture.triangles, letter.cells, PALETTE).exact, { attributes: attributesOf(texture), ...colourOf(texture) });
check("colours_vertex_only", vertex.exit === 0 && colourOf(vertex).wrong_colour_faces === 0, { attributes: attributesOf(vertex), ...colourOf(vertex) });
const fixed = await toGlb("letter.vox", "fixed.glb", { set: { voxformat_withcolor: false }, flags: ["--rotate", "y:180"] });
const fixedMatch = fixed.triangles && compareWithGrid(fixed.triangles, letter.cells, PALETTE);
facts.texture_only_and_rotate_y_180 = { exit: fixed.exit, ...fixedMatch };

// === 6 SCENE ===

const VISIBLE = ["arm-turned", "post-grouped", "arm-again"], ALL = [...VISIBLE, "post-hidden"];
const world = await toGlb("scene.vox", "scene.glb", { set: { voxformat_withcolor: false } });
const withHidden = compareWithGrid(world.triangles, sceneCells(ALL), PALETTE), withoutHidden = compareWithGrid(world.triangles, sceneCells(VISIBLE), PALETTE);
check("scene_instances_and_transforms", withHidden.exact || withoutHidden.exact, { ...(withHidden.exact ? withHidden : withoutHidden), mesh_nodes: world.meshNodes });
facts.hidden_copy_exported = Boolean(withHidden.exact);
const visibleOnly = await toGlb("scene.vox", "visible.glb", { set: { voxformat_withcolor: false, voxformat_savevisibleonly: true } });
facts.save_visible_only = { leaves_hidden_copy_out: compareWithGrid(visibleOnly.triangles, sceneCells(VISIBLE), PALETTE).exact };
for (const [name, options] of Object.entries({ merge: { flags: ["--merge"] }, bake_off: { set: { voxformat_mvapplytransform: false } }, node_transform_off: { set: { voxformat_transform_mesh: false } }, rotated: { flags: ["--rotate", "y:180"] } })) {
  const result = await toGlb("scene.vox", `scene-${name}.glb`, { ...options, set: { voxformat_withcolor: false, ...options.set } });
  const [all, visible] = [ALL, VISIBLE].map((names) => compareWithGrid(result.triangles, sceneCells(names), PALETTE)), found = all.exact ? all : visible;
  facts[`scene_${name}`] = { exit: result.exit, exact: found.exact, ...(found.exact ? { hidden_copy: all.exact, wrong_colour: found.wrong_colour, axes: found.axes } : { size: sizeOf(result.triangles), size_wanted: sizeOf(world.triangles) }) };
}
// The comparison itself, on a model the tool mirrored and on grids that are wrong on purpose.
const flipped = await toGlb("letter.vox", "mirrored.glb", { flags: ["--mirror", "x"] }), without = new Map(letter.cells);
without.delete(key(4, 0, 4));
check("grid_controls_fail", compareWithGrid(flipped.triangles, letter.cells, PALETTE).mirrored && !compareWithGrid(plain.triangles, without, PALETTE).exact && compareWithGrid(texture.triangles, letter.cells, [...PALETTE.slice(1), PALETTE[0]]).wrong_colour > 0);

// === 7 VALIDATOR ===

const reports = {};
for (const name of ["letter", "hollow", "texture", "vertex", "scene"]) {
  const { issues } = await validator.validateBytes(new Uint8Array(readFileSync(at(`${name}.glb`))), { maxIssues: 0 });
  reports[name] = { errors: issues.numErrors, warnings: issues.numWarnings, codes: [...new Set(issues.messages.filter((m) => m.severity < 2).map((m) => m.code))].sort() };
}
check("khronos_validator", Object.values(reports).every((r) => r.errors === 0), reports);

// === 9 REPEAT ===

const again = await toGlb("letter.vox", "again.glb"), sceneAgain = await toGlb("scene.vox", "scene-again.glb", { set: { voxformat_withcolor: false } });
check("repeat_is_identical", again.bytes.equals(plain.bytes) && sceneAgain.bytes.equals(world.bytes));

// === 10 BACK TO VOXELS ===

/** All voxels of a converted file as one set; a single model is expected. */
const toVox = (input, output, set = {}) => {
  rmSync(at(output), { force: true });
  const run = convert([...settings(set), "--input", input, "--output", output]);
  LOG.push(`# ${input} -> ${output} ${JSON.stringify(set)} exit ${run.exit}\n${run.text}`);
  return { exit: run.exit, models: existsSync(at(output)) ? readVox(readFileSync(at(output))) : [] };
};
const countOf = ({ exit, models }) => {
  const colours = {};
  for (const colour of models.flatMap((m) => [...m.cells.values()])) colours[colour.join()] = (colours[colour.join()] ?? 0) + 1;
  return { exit, sizes: models.map((m) => m.size.join("x")), voxels: models.reduce((s, m) => s + m.cells.size, 0), colours };
};
const boxes = { obj: countOf(toVox("box.obj", "box-obj.vox")), glb: countOf(toVox("box.glb", "box-glb.vox")) };
check("box_voxel_count", boxes.obj.voxels === 240 && boxes.glb.voxels === 240, { wanted: 240, ...boxes });
check("box_colour", Object.keys(boxes.glb.colours).join() === "40,160,70", { wanted: "40,160,70", got: boxes.glb.colours });
const ball = countOf(toVox("sphere.obj", "sphere.vox"));
check("sphere_within_10_percent", Math.abs(ball.voxels / 4188.79 - 1) <= 0.1, { voxels: ball.voxels, sizes: ball.sizes, formula: 4189 });
facts.box_hollow_when_fill_off = countOf(toVox("box.obj", "box-shell.vox", { voxformat_fillhollow: false }));
facts.box_faster_mode = countOf(toVox("box.obj", "box-fast.vox", { voxformat_voxelizemode: 1 }));
facts.box_scale_2 = countOf(toVox("box.obj", "box-scale.vox", { voxformat_scale: 2 }));
facts.box_voxelsize_20 = countOf(toVox("box.obj", "box-20.vox", { voxformat_voxelsize: 20 }));
const back = {};
for (const name of ["texture", "letter", "vertex"]) { const { models } = toVox(`${name}.glb`, `back-${name}.vox`); back[name] = models.length === 1 ? sameCells(models[0].cells, letter.cells, PALETTE) : { models: models.length }; }
const same = (r) => r.extra === 0 && r.missing === 0 && r.wrong_colour === 0 && !r.mirrored;
check("round_trip", same(back.letter), back);

// === 11 BAD INPUT ===

const whole = readFileSync(at("letter.vox"));
writeFileSync(at("empty.vox"), "");
writeFileSync(at("garbage.vox"), Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * 73 + 11) % 256)));
writeFileSync(at("half.vox"), whole.subarray(0, whole.length / 2));
writeFileSync(at("voxels-cut.vox"), whole.subarray(0, 20 + 24 + 12 + 4 + 4 * 30)); // ends inside the voxel list, after 30 of 55
writeFileSync(at("exists.glb"), "old");
const bad = {};
for (const [name, args] of Object.entries({
  missing_file: ["--input", "nowhere.vox", "--output", "bad-1.glb"],
  empty_file: ["--input", "empty.vox", "--output", "bad-2.glb"],
  garbage: ["--input", "garbage.vox", "--output", "bad-3.glb"],
  cut_in_half: ["-set", "voxformat_withcolor", "false", "--input", "half.vox", "--output", "bad-4.glb"],
  cut_in_voxel_list: ["-set", "voxformat_withcolor", "false", "--input", "voxels-cut.vox", "--output", "bad-5.glb"],
  output_exists: ["--input", "letter.vox", "--output", "exists.glb"],
  output_folder_missing: ["--input", "letter.vox", "--output", "no/such/folder/bad-6.glb"],
  output_unwritable: ["--input", "letter.vox", "--output", "/proc/bad-7.glb"],
  misspelt_option: ["--input", "letter.vox", "--output", "bad-8.glb", "--rotat", "y:180"],
  misspelt_setting: ["-set", "voxformat_withcolour", "false", "--input", "letter.vox", "--output", "bad-9.glb"],
})) {
  const target = at(args[args.indexOf("--output") + 1]);
  if (name !== "output_exists") rmSync(target, { force: true });
  const run = convert(args);
  LOG.push(`# bad: ${name} exit ${run.exit}\n${run.text}`);
  const got = name.startsWith("cut") && existsSync(target) ? await readGlb(readFileSync(target)) : null;
  bad[name] = { ...(got ? { voxels: round(volumeOf(got.triangles)), voxels_wanted: 55, colours: new Set(got.triangles.map((t) => t.colour.join())).size, wrong_colour_faces: compareWithGrid(got.triangles, letter.cells, PALETTE).wrong_colour ?? "shape differs" } : {}), exit: run.exit, wrote_file: existsSync(target), message: /error|warn|unknown|failed/i.test(run.text) };
}
bad.output_exists.wrote_file = readFileSync(at("exists.glb"), "utf8") !== "old";
rmSync(at("no"), { recursive: true, force: true });
for (const [name, result] of Object.entries(bad)) check(`bad_input_${name}`, result.exit !== 0, result);

// === 12 RECORDED ===

facts.mesh_modes = {};
for (const [mode, name] of ["cubes", "marching_cubes", "binary", "greedy_texture", "dual_contouring"].entries()) {
  const result = await toGlb("letter.vox", `mode-${mode}.glb`, { set: { voxformat_meshmode: mode, voxformat_withcolor: false } });
  if (!result.triangles) { facts.mesh_modes[name] = { exit: result.exit, file: false }; continue; }
  const found = compareWithGrid(result.triangles, letter.cells, PALETTE);
  facts.mesh_modes[name] = { exact: found.exact, wrong_colour: found.wrong_colour, size: sizeOf(result.triangles), volume: round(volumeOf(result.triangles)), triangles: result.triangles.length };
}
const unmerged = await toGlb("letter.vox", "unmerged.glb", { set: { voxformat_mergequads: false, voxformat_withcolor: false } });
facts.open_edges = { default: openEdges(plain.triangles), merge_quads_off: openEdges(unmerged.triangles), merge_quads_off_exact: compareWithGrid(unmerged.triangles, letter.cells, PALETTE).exact, triangles_unmerged: unmerged.triangles.length };
const boundsText = ({ triangles }) => { const b = boundsOf(triangles); return { min: b.min.map(round), max: b.max.map(round) }; };
facts.position = { letter: boundsText(plain), scene: boundsText(world) };
facts.sizes = { scale_setting_half: sizeOf((await toGlb("letter.vox", "half.glb", { set: { voxformat_scale: 0.5 } })).triangles), scale_flag: sizeOf((await toGlb("letter.vox", "lod.glb", { flags: ["--scale"] })).triangles) };
const optimised = await toGlb("letter.vox", "optimised.glb", { set: { voxformat_mesh_optimize: true, voxformat_withcolor: false } });
facts.mesh_optimize_exact = compareWithGrid(optimised.triangles, letter.cells, PALETTE).exact;

const normal = await toGlb("letter.vox", "normals.glb", { set: { voxformat_withnormals: true, voxformat_withcolor: false } });
const badNormals = normal.triangles.filter(({ points: [a, b, c], normals }) => {
  const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], length = Math.hypot(...n);
  return normals.some((m) => m.reduce((s, v, i) => s + v * n[i], 0) / length < 0.999);
}).length;
facts.normals = { in_default_file: Boolean(plain.triangles[0].normals), when_asked: Boolean(normal.triangles[0].normals), wrong_triangles: badNormals };

const unpainted = await toGlb("no-palette.vox", "no-palette.glb", { set: { voxformat_withcolor: false } });
facts.no_palette_in_file = { index_1_shown_as: colourAt(unpainted, 1), index_2_shown_as: colourAt(unpainted, 2) };
/** The colour of the mesh faces that belong to one palette index. */
function colourAt({ triangles }, index) {
  for (let r = 0; r < 256; r += 51) for (let g = 0; g < 256; g += 51) for (let b = 0; b < 256; b += 51) {
    const pal = PALETTE.map(() => [-9, -9, -9]); pal[index - 1] = [r, g, b];
    const wanted = [...exposedFaces(letter.cells).values()].filter((i) => i !== index).length;
    if (compareWithGrid(triangles, letter.cells, pal).wrong_colour === wanted) return [r, g, b];
  }
  return null;
}
const pane = await toGlb("glass.vox", "glass.glb", { set: { voxformat_withcolor: false } });
const inScene = ({ json, triangles }) => ({ mesh_nodes: json.nodes.length, nodes_in_scene: json.scenes[0].nodes.length, voxels_in_scene: round(volumeOf(triangles)), alpha_modes: [...new Set(triangles.map((t) => t.alphaMode))].sort() });
check("glass_model_keeps_opaque_part", compareWithGrid(pane.triangles, glass.cells, PALETTE).missing === 0, { voxels_wanted: glass.cells.size, ...inScene(pane) });
const paneAtlas = await toGlb("glass.vox", "glass-atlas.glb", { set: { voxformat_withcolor: false, voxformat_meshmode: 3 } });
facts.glass_model_greedy_texture = { ...inScene(paneAtlas), exact: compareWithGrid(paneAtlas.triangles, glass.cells, PALETTE).exact };

rmSync(home, { recursive: true, force: true });
const first = await toGlb("letter.vox", "persist-1.glb", { set: { voxformat_withcolor: false } });
const written = readdirSync(home, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(home.length + 1)).sort();
const second = await toGlb("letter.vox", "persist-2.glb", { keepHome: true });
const byEnvironment = await toGlb("letter.vox", "environment.glb", { env: { VOXFORMAT_WITHCOLOR: "false" } });
const painted = (result) => attributesOf(result).includes("COLOR_0");
facts.settings_between_runs = { vertex_colours_with_setting_off: painted(first), vertex_colours_next_run_without_it: painted(second), vertex_colours_with_environment_variable_off: painted(byEnvironment), files_in_home: written };

// === 8 THREE.JS ===

/** Voxels where the default export puts them, or facing +Z as they should, as boxes in glTF axes. */
const boxList = (cells, facing, pal = PALETTE) => [...cells].map(([k, index]) => { const [x, y, z] = k.split(",").map(Number); return [...(facing === "+z" ? [x, z, -1 - y] : [-1 - x, z, y]), ...pal[index - 1].slice(0, 3)]; });
const VIEWS = [[0, 10], [35, 25], [125, 20], [180, 10], [215, -30], [300, 40]];
const session = await openScenePage({ sceneFile: join(here, "view.html"), width: 480, height: 480 });
const show = async (kind, value, options, distance) => {
  await session.page.evaluate(([k, v, o]) => window.probe[k](v, o), [kind, value, options]);
  return Promise.all(VIEWS.map(async ([yaw, pitch]) => Buffer.from(await session.page.evaluate(([y, p, d]) => window.probe.pixels(y, p, d), [yaw, pitch, distance]), "base64")));
};
const differ = (a, b) => {
  let solid = 0, wrong = 0;
  a.forEach((view, n) => { for (let i = 0; i < view.length; i += 4) { const other = b[n], lit = (p) => p[i] + p[i + 1] + p[i + 2] > 0; if (!lit(view) && !lit(other)) continue; solid++; if ([0, 1, 2].some((c) => Math.abs(view[i + c] - other[i + c]) > 2)) wrong++; } });
  return { percent: round((100 * wrong) / solid), solid };
};
const sheet = [];
try {
  facts.three = JSON.parse(readFileSync(join(here, "node_modules/three/package.json"), "utf8")).version;
  const wanted = await show("boxes", boxList(letter.cells, "+z")), turned = await show("boxes", boxList(letter.cells, "-z"));
  const asIs = await show("glb", "output/files/letter.glb"), clean = await show("glb", "output/files/fixed.glb"), pale = await show("glb", "output/files/vertex.glb", { turn: Math.PI }), spun = await show("glb", "output/files/texture.glb", { turn: Math.PI });
  const paneWanted = await show("boxes", boxList(glass.cells, "+z"), {}, 9), paneAsIs = await show("glb", "output/files/glass.glb", { turn: Math.PI }, 9), paneWhole = await show("glb", "output/files/glass.glb", { turn: Math.PI, orphans: true }, 9);
  const small = (r) => r.percent <= 0.1, verdict = (r) => ({ pixels: small(r) ? "at most 0.1%" : "more than 0.1%" });
  const results = { as_it_comes: differ(asIs, wanted), fixed_by_flags: differ(clean, wanted), fixed_by_turning_in_three: differ(spun, wanted), colour_only: differ(asIs, turned), vertex_colours_only: differ(pale, wanted), glass_as_it_comes: differ(paneAsIs, paneWanted), glass_with_lost_nodes_added: differ(paneWhole, paneWanted) };
  check("three_default_file", small(results.as_it_comes), verdict(results.as_it_comes));
  check("three_fixed_file", small(results.fixed_by_flags), verdict(results.fixed_by_flags));
  check("three_texture_only_turned_in_scene", small(results.fixed_by_turning_in_three), verdict(results.fixed_by_turning_in_three));
  facts.three_vertex_colours_only = verdict(results.vertex_colours_only).pixels;
  facts.three_glass = { as_it_comes: verdict(results.glass_as_it_comes).pixels, with_lost_nodes_added: verdict(results.glass_with_lost_nodes_added).pixels };
  const lost = new Map(letter.cells); lost.delete(key(4, 0, 4));
  const controls = {
    mirrored: await show("boxes", boxList(letter.cells, "+z").map(([x, ...rest]) => [-1 - x, ...rest])),
    one_voxel_removed: await show("boxes", boxList(lost, "+z")),
    palette_shifted_by_one: await show("boxes", boxList(letter.cells, "+z", [...PALETTE.slice(1), PALETTE[0]])),
  };
  facts.controls_rejected = Object.fromEntries(Object.entries(controls).map(([name, view]) => { results[name] = differ(clean, view); return [name, !small(results[name])]; }));
  check("controls_fail", Object.values(facts.controls_rejected).every(Boolean));
  writeFileSync(join(out, "measured.json"), JSON.stringify({ chromium: session.page.context().browser()?.version(), pixels_different: results }, null, 1));
  sheet.push(wanted, asIs, clean);
  sheet.push(await show("glb", "output/files/letter.glb", { flat: false }), await show("glb", "output/files/fixed.glb", { flat: false }), await show("glb", "output/files/scene.glb", { flat: false }, 70));
  const litPane = await show("glb", "output/files/glass.glb", { flat: false, turn: Math.PI }, 9), litWhole = await show("glb", "output/files/glass.glb", { flat: false, turn: Math.PI, orphans: true }, 9);
  sheet.push([...litPane.slice(0, 3), ...litWhole.slice(0, 3)]);
} finally { await session.close(); }

const tiles = await Promise.all(sheet.flatMap((row, r) => row.map(async (view, c) => ({ left: c * 200, top: r * 200, input: await sharp(view, { raw: { width: 480, height: 480, channels: 4 } }).flip().removeAlpha().resize(200, 200).png().toBuffer() }))));
await sharp({ create: { width: 1200, height: 200 * sheet.length, channels: 3, background: "#000" } }).composite(tiles).png().toFile(join(out, "sheet.png"));
writeFileSync(join(out, "voxconvert.log"), LOG.join("\n"));
writeFileSync(join(out, "result.json"), `${JSON.stringify({ known_failures: failures, ...facts }, null, 1)}\n`);
for (const [name, value] of Object.entries(facts)) if (value?.pass !== undefined) console.log(`${value.pass ? "pass" : "KNOWN FAIL"} ${name}`);
