// Checks 1 to 9, 11 and 12 of the README: files written by the CLI against the hand values.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { compile, guarded, here, out, packageDirectory, read, withSplit } from "./cli.js";
import { A, B, type Rect, type State } from "./hand.js";
import { areaOf, dxfFaults, elements, sequence, svgFaults, within } from "./reader.js";

const plan = readFileSync(join(here, "plan.arch"), "utf8");
const checks: Record<string, unknown> = {};
const states: [string, string, State][] = [["a", plan, A], ["b", withSplit(plan, 4600), B]];
for (const [name, source, state] of states) {
  const svg = compile(source, `${name}.svg`, ["--strict"]), dxf = compile(source, `${name}.dxf`, ["--strict"]);
  checks[`${name}_exit_codes_strict`] = [svg.status, dxf.status];
  checks[`${name}_svg_faults`] = svgFaults(read(`${name}.svg`), state);
  checks[`${name}_dxf_faults`] = dxfFaults(read(`${name}.dxf`), state);
  checks[`${name}_json_area_faults`] = svg.report.summary!.rooms.filter((room) => Math.abs(room.net_area_m2 - areaOf(state.clear[room.label]!)) > 0.005 + 1e-9).map((room) => room.label);
}

// PNG: mean tone of a 5 px square around points picked by hand (mm), as wall, gap, floor or paper.
checks.png_exit_code = compile(plan, "a.png", ["--strict", "--width", "1920"]).status;
const { data, info } = await sharp(out("a.png")).flatten({ background: "#fff" }).greyscale().raw().toBuffer({ resolveWithObject: true });
const [left, top, wide] = read("a.svg").match(/viewBox="([^"]+)"/)![1]!.split(" ").map(Number) as [number, number, number];
const tone = (x: number, y: number): number => {
  const px = Math.round(((x - left) / wide) * info.width), py = Math.round(((y - top) / wide) * info.width);
  let sum = 0;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) sum += data[(py + dy) * info.width + px + dx]!;
  return sum / 25;
};
const points: ["wall" | "open", number, number][] = [
  ["wall", 500, 0], ["wall", 9000, 2000], ["wall", 5400, 1000], ["wall", 6500, 3600], ["wall", 5400, 5600],
  ["open", 1500, 5980], ["open", 5400, 2900], ["open", 5400, 4800], ["open", 2700, 2000], ["open", 6000, 5400],
];
const tones = points.map(([kind, x, y]) => ({ kind, x, y, tone: tone(x, y) }));
checks.png_width = info.width;
checks.png_wrong_points = tones.filter((p) => (p.kind === "wall" ? p.tone >= 235 : p.tone <= 245)).map((p) => `${p.kind} ${p.x},${p.y}`);

// Edit: which elements changed, and do any of them belong to parts that must stay?
const [a, b] = [read("a.svg"), read("b.svg")], [ea, eb] = [elements(a), elements(b)];
checks.same_element_sequence = sequence(a) === sequence(b);
checks.elements = ea.length;
checks.elements_changed = ea.filter((tag, i) => tag !== eb[i]).length;
checks.ids_in_svg = ea.flatMap((tag) => tag.match(/ id="([^"]+)"/)?.[1] ?? []);
checks.viewbox_unchanged = a.match(/viewBox="[^"]+"/)![0] === b.match(/viewBox="[^"]+"/)![0];
// Regions typed by hand around the parts that SPLIT must not touch.
const stays: Record<string, [layer: string, region: Rect]> = {
  entry: ["A-DOOR", [900, 5000, 2100, 6200]], win_w: ["A-GLAZ", [-200, 1900, 200, 4100]], win_e: ["A-GLAZ", [8800, 4400, 9200, 5200]],
  bed: ["A-FURN", [6850, 950, 8950, 2650]], wc: ["A-FURN", [8150, 4550, 8950, 5050]],
};
checks.elements_in_parts_that_stay = Object.fromEntries(Object.entries(stays).map(([id, [name, region]]) => [id, within(a, name, region).length]));
checks.parts_that_changed_but_must_stay = Object.entries(stays).filter(([, [name, region]]) => within(a, name, region).join() !== within(b, name, region).join()).map(([id]) => id);
checks.source_lines_changed = plan.split("\n").filter((line, i) => line !== withSplit(plan, 4600).split("\n")[i]).length;

// Repeat in new processes, and the guard's log.
const again = ["svg", "dxf", "png"].filter((format) => {
  compile(plan, `again.${format}`, ["--strict", ...(format === "png" ? ["--width", "1920"] : [])]);
  return readFileSync(out(`again.${format}`)).equals(readFileSync(out(`a.${format}`)));
});
checks.same_bytes_twice = again;
checks.guard_attempts_by_archlang = existsSync(out("guard.log")) ? read("guard.log") : "none";
guarded(["-e", "fetch('http://192.0.2.1').catch(() => {}).then(() => require('child_process').spawnSync('true'))"], "guard-control.log");
checks.guard_control_records = existsSync(out("guard-control.log")) ? read("guard-control.log").trim().split("\n") : [];

// The judge must reject each wrong input.
const recompiled = (from: string, to: string): string[] => {
  if (!plan.includes(from)) throw new Error(`plan has no ${from}`);
  compile(plan.replace(from, to), "wrong.svg");
  return svgFaults(read("wrong.svg"), A);
};
const edited = (from: string | RegExp, to: string): string[] => {
  const changed = a.replace(from, to);
  if (changed === a) throw new Error(`svg has no ${from}`);
  return svgFaults(changed, A);
};
const dxf = read("a.dxf"), hatch = dxf.indexOf("\nHATCH");
const rejected: Record<string, string[]> = {
  "wall 10 mm off": recompiled("let SPLIT = 5400", "let SPLIT = 5410"),
  "door 10 mm off": recompiled("at 1500 from start", "at 1510 from start"),
  "window 10 mm off": recompiled("at 3000 from start", "at 3010 from start"),
  "door 10 mm wider": recompiled("width 900", "width 910"),
  "window missing": recompiled("  window id=win_e on bath.right at center width 600\n", ""),
  "dimension number": edited(">7150<", ">7510<"),
  "area number": edited(">11.9 m²<", ">12.9 m²<"),
  "page width": edited('width="420mm"', 'width="400mm"'),
  "dxf vertex": dxfFaults(dxf.slice(0, hatch) + dxf.slice(hatch).replace(/\n5350(\r?)\n/, "\n5360$1\n"), A),
  "b judged as a": svgFaults(b, A),
};
checks.wrong_inputs = Object.keys(rejected).length;
checks.wrong_inputs_accepted = Object.entries(rejected).filter(([, faults]) => faults.length === 0).map(([name]) => name);

const installed = JSON.parse(readFileSync(join(packageDirectory, "package.json"), "utf8")) as { version: string };
writeFileSync(out("rejected.json"), `${JSON.stringify({ rejected, tones }, null, 2)}\n`);
writeFileSync(out("drawing.json"), `${JSON.stringify({ archlang: installed.version, ...checks }, null, 2)}\n`);
console.log(JSON.stringify({ archlang: installed.version, ...checks }, null, 1));
