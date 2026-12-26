// Checks the SVGs the railroad-diagrams CLI wrote from two text formats.
import { readFileSync, writeFileSync } from "node:fs";
const read = (name) => readFileSync(`output/${name}`, "utf8");
const svg = read("dsl.svg");
const labels = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((match) => match[1]);
const result = {
  version: JSON.parse(readFileSync("node_modules/railroad-diagrams/package.json", "utf8")).version,
  labels,
  terminals: (svg.match(/class="terminal/g) ?? []).length,
  non_terminals: (svg.match(/class="non-terminal/g) ?? []).length,
  standalone: svg.includes('xmlns="http://www.w3.org/2000/svg"') && svg.includes("<style"),
  dsl_equals_kdl: svg === read("kdl.svg"),
  repeat_identical: svg === read("dsl-repeat.svg"),
  text_mode_has_labels: ["-", "digit", "."].every((label) => read("diagram.txt").includes(label)),
};
if (!(result.standalone && result.dsl_equals_kdl && result.repeat_identical && result.text_mode_has_labels)) { console.error(result); process.exit(1); }
writeFileSync("output/result.json", `${JSON.stringify(result, null, 2)}\n`);
