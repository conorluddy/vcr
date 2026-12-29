// Recorded, not pass or fail: what plain compile, --strict and the drawing do with faulty plans.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { compile, here, out, read, remove, withSplit } from "./cli.js";
import { isWall, svgDims, svgWalls } from "./reader.js";

const plan = readFileSync(join(here, "plan.arch"), "utf8"), typed = readFileSync(join(here, "typed.arch"), "utf8");
const faulty: Record<string, [source: string, from: string, to: string]> = {
  "rooms: overlap by 600 mm": [plan, "at (SPLIT, 0)", "at (SPLIT - 600, 0)"],
  "rooms: door wider than its wall": [plan, "2900 from start width 800", "2900 from start width 5000"],
  "rooms: door past the end of its wall": [plan, "1500 from start", "9500 from start"],
  "rooms: window on a partition": [plan, "win_e on bath.right at center", "win_e on bath.left at 1200 from start"],
  "typed: rooms overlap by 1000 mm": [typed, "at (5400,0) size 3600", "at (4400,0) size 4600"],
  "typed: room 1000 mm short of its wall": [typed, "size 3600x6000", "size 2600x6000"],
  "typed: outer wall not closed": [typed, " close }", " }"],
  "typed: partition stops 2000 mm short": [typed, "(5400,6000) }", "(5400,4000) }"],
  "typed: door 7000 wide in a 6000 wall": [typed, "width 800 wall mid", "width 7000 wall mid"],
  "typed: door beyond the building": [typed, "at (1500,6000)", "at (9500,6000)"],
  "typed: window on a partition": [typed, "at (9000,3000) width 1500 wall exterior", "at (5400,1200) width 1500 wall mid"],
  "typed: window 50 mm off its wall line": [typed, "at (9000,3000)", "at (8950,3000)"],
  "typed: window 200 mm off its wall line": [typed, "at (9000,3000)", "at (8800,3000)"],
  "typed: label states a false area": [typed, 'label "Living"', 'label "Living 40 m2"'],
  "typed: dimension text is false": [typed, "\n}\n", '\n  dim (5400,7600)->(0,7600) text "4000"\n}\n'],
  "metres typed as millimetres": [typed, "size 5400x6000", "size 5.4x6"],
  "units m": [typed, "units mm", "units m"],
  "misspelt attribute": [typed, 'label "Study"', 'lable "Study"'],
  "misspelt wall category": [typed, "partition thickness", "partision thickness"],
  "misspelt furniture": [plan, "furniture sofa", "furniture sofaa"],
  "misspelt furniture with a label": [plan, "furniture sofa id=sofa in living anchor top flush size 2000x900", 'furniture sofaa id=sofa in living anchor top flush size 2000x900 label "Sofa"'],
  "misspelt theme key": [plan, "theme { font:", "theme { fnt:"],
  "scale 1:20 too big for A3": [plan, "scale 1:100", "scale 1:20"],
};
const table: Record<string, string> = {}, codes: Record<string, string[]> = {};
for (const [name, [source, from, to]] of Object.entries(faulty)) {
  const wrong = source.replace(from, to);
  if (wrong === source) throw new Error(`no ${from} for ${name}`);
  const plain = compile(wrong, "m-default.svg"), strict = compile(wrong, "m-strict.svg", ["--strict"]);
  const say = ({ status, report }: typeof plain): string => `exit ${status}, ${report.diagnostics.length ? "reported" : "nothing reported"}`;
  table[name] = `default ${say(plain)}; strict ${say(strict)}`;
  codes[name] = [...new Set([...plain.report.diagnostics.map((d) => `default ${d.code}`), ...strict.report.diagnostics.map((d) => `strict ${d.code}`)])];
  for (const file of ["m-default.svg", "m-strict.svg"]) remove(file);
}

// Share of the 200 mm wall still solid where the right-hand window should be, on a 10 mm lattice.
const solidShare = (x: number): number => {
  compile(typed.replace("at (9000,3000)", `at (${x},3000)`), "m-window.svg", ["--strict"]);
  const rings = svgWalls(read("m-window.svg"));
  let solid = 0, all = 0;
  for (let px = 8905; px < 9100; px += 10) for (let py = 2255; py < 3750; py += 10) { all++; if (isWall(rings, px, py)) solid++; }
  return solid / all;
};
const facts = {
  faulty_plans: table,
  wall_left_in_window_opening: { on_line: solidShare(9000), off_50_mm: solidShare(8950), off_200_mm: solidShare(8800) },
  misspelt_wall_category_same_drawing: svgOf(typed) === svgOf(typed.replace("partition thickness", "partision thickness")),
  old_file_after_failed_compile: "",
  grid_50_draws_split_5389_as: 0,
  png_warns_about_arabic: false,
  svg_warns_about_arabic: false,
};
function svgOf(source: string): string { compile(source, "m-one.svg"); return read("m-one.svg"); }
// A failed compile over an existing file.
const before = svgOf(plan), failed = compile(plan.replace("width 800", "width 5000"), "m-one.svg");
facts.old_file_after_failed_compile = `exit ${failed.status}, ${read("m-one.svg") === before ? "old drawing still there" : "file changed"}`;
facts.grid_50_draws_split_5389_as = svgDims(svgOf(withSplit(plan, 5389).replace("units mm", "units mm\n  grid 50"))).filter((dim) => dim.axis === "x" && dim.from === 0)[0]!.to;
const arabic = plan.replace('"Bath"', '"حمام"'), warns = (target: string): boolean => compile(arabic, target).report.diagnostics.some((d) => d.code === "W_GLYPH_UNSUPPORTED");
facts.svg_warns_about_arabic = warns("m-arabic.svg");
facts.png_warns_about_arabic = warns("m-arabic.png");
writeFileSync(out("mistakes.json"), `${JSON.stringify(facts, null, 2)}\n`);
writeFileSync(out("mistake-codes.json"), `${JSON.stringify(codes, null, 2)}\n`);
// Three to look at: both displaced windows and the over-wide door.
compile(typed.replace("at (9000,3000)", "at (8800,3000)"), "look-window.png", ["--width", "1200"]);
compile(typed.replace("width 800 wall mid", "width 7000 wall mid"), "look-door.png", ["--width", "1200"]);
console.log(JSON.stringify(facts, null, 1));
