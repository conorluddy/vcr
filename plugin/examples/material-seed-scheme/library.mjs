import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

export const exampleDirectory = path.dirname(fileURLToPath(import.meta.url));
export const packageDirectory = path.join(exampleDirectory, "node_modules/@material/material-color-utilities");
export const packageJson = JSON.parse(fs.readFileSync(path.join(packageDirectory, "package.json"), "utf8"));

/** Bundles the package, which plain Node cannot load, and imports the result. */
export async function loadLibrary() {
  const outfile = path.join(exampleDirectory, "output/material-color-utilities.mjs");
  await build({
    stdin: { contents: 'export * from "@material/material-color-utilities";', resolveDir: exampleDirectory },
    bundle: true,
    format: "esm",
    platform: "neutral",
    mainFields: ["module", "main"],
    outfile,
    logLevel: "error",
  });
  return import(pathToFileURL(outfile).href);
}

/** WCAG 2 contrast ratio of two #rrggbb colours, from the specification's formula. */
export function wcagContrast(hexA, hexB) {
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((start) => {
      const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [a, b] = [luminance(hexA), luminance(hexB)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
