// Builds scene.ts with esbuild, captures it, then reads the baked spring table back out of the page.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { writeFileSync } from "node:fs";
import { buildSync } from "esbuild";
import { captureFrames, openScenePage } from "@vcr/capture";

const here = dirname(fileURLToPath(import.meta.url));
const sceneFile = join(here, "scene.html");
buildSync({
  entryPoints: [join(here, "scene.ts")],
  bundle: true,
  format: "esm",
  target: "es2022",
  outfile: join(here, "output/bundle/scene.js"),
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "error",
});
const report = await captureFrames({
  sceneFile,
  width: 1280,
  height: 720,
  fps: 30,
  outputDirectory: join(here, "output/frames"),
  verifyDeterminism: true,
});
writeFileSync(join(here, "output/report.json"), `${JSON.stringify(report, null, 2)}\n`);

const scene = await openScenePage({ sceneFile, width: 1280, height: 720 });
try {
  const bake = await scene.page.evaluate(() => (window as unknown as { __bake: unknown }).__bake);
  writeFileSync(join(here, "output/bake.json"), `${JSON.stringify(bake)}\n`);
} finally {
  await scene.close();
}
console.log(JSON.stringify({ frames: report.frames, fps: report.frames_per_second, deterministic: report.shuffled_matches_sequential }));
