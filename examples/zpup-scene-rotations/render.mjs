// Renders every fixture scene to <outDir>. Usage: node render.mjs <outDir> [--trap-random]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const [outDir, flag] = process.argv.slice(2);
if (flag === "--trap-random") {
  const trap = (name) => () => { throw new Error(`${name} was called`); };
  Math.random = trap("Math.random");
  Date.now = trap("Date.now");
}
const { renderSvg } = await import("./output/pkg/node_modules/@zpup/core/dist/index.js");
const spec = JSON.parse(readFileSync("scenes.json", "utf8"));
mkdirSync(outDir, { recursive: true });
for (const [name, view] of Object.entries(spec.views)) {
  writeFileSync(`${outDir}/corners-${name}.svg`, renderSvg({ ...spec.corners, ...view }));
}
spec.depthViews.forEach((rotate, index) => {
  writeFileSync(`${outDir}/depth-${index}.svg`, renderSvg({ ...spec.depth, rotate }));
});
