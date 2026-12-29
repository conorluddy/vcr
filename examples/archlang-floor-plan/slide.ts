// Check 10, first half: recompile the plan for each frame of the slide and judge every one.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { compile, lint } from "@chanmeng666/archlang";
import { here, out, withSplit } from "./cli.js";
import { wallsAt } from "./hand.js";
import { compareWalls, labels, sequence, svgWalls } from "./reader.js";

const plan = readFileSync(join(here, "plan.arch"), "utf8"), slide = plan.replace("dims auto all", "dims auto rooms").replace("north up", "north up hidden");
const fps = 24, frames = 48;
// Hold half a second, ease for one second, hold again. Whole millimetres.
const splitAt = (frame: number): number => {
  const p = Math.min(1, Math.max(0, frame / fps - 0.5));
  return Math.round(5400 - 800 * p * p * (3 - 2 * p));
};
const splits = Array.from({ length: frames }, (_, i) => splitAt(i));
type Jump = { text: string; from: number; to: number; mm: number };
const render = (source: string) => {
  const svgs = splits.map((split) => compile(withSplit(source, split)).svg);
  const jumps: Jump[] = [];
  for (let i = 1; i < frames; i++) {
    const now = labels(svgs[i]!), then = labels(svgs[i - 1]!), step = Math.abs(splits[i]! - splits[i - 1]!);
    now.forEach((label, k) => {
      const mm = then[k] ? Math.hypot(label.x - then[k].x, label.y - then[k].y) : Infinity;
      if (mm > step + 1 || label.size !== then[k]?.size) jumps.push({ text: label.text, from: splits[i - 1]!, to: splits[i]!, mm: Math.round(mm) });
    });
  }
  return { svgs, jumps };
};
const { svgs, jumps } = render(slide);
const wrong = svgs.filter((svg, i) => { const hand = wallsAt(splits[i]!); return compareWalls(svgWalls(svg), hand.solids, hand.openings).wrong_mm2 !== 0; });
const facts = {
  frames,
  distinct_plans: new Set(splits).size,
  frames_with_wrong_walls: wrong.length,
  frames_with_lint_findings: splits.filter((split) => lint(withSplit(slide, split)).length > 0).length,
  element_sequences: new Set(svgs.map(sequence)).size,
  label_jumps: jumps.length,
};
const unpinned = plan.replace(/(label "[^"]+") at \(.*\) uses/g, "$1 uses");
const recorded = { dims_auto_all: render(plan).jumps, labels_left_to_the_tool: render(unpinned.replace("dims auto all", "dims auto rooms")).jumps };
writeFileSync(out("frames.json"), JSON.stringify({ fps, splits, svgs }));
writeFileSync(out("jumps.json"), `${JSON.stringify({ jumps, recorded }, null, 2)}\n`);
writeFileSync(out("slide.json"), `${JSON.stringify({ ...facts, recorded_texts_that_jump: Object.fromEntries(Object.entries(recorded).map(([name, list]) => [name, [...new Set(list.map((jump) => jump.text.replace(/[\d.]+ m²/, "area")))].sort()])) }, null, 2)}\n`);
console.log(readFileSync(out("slide.json"), "utf8"), JSON.stringify(recorded));
