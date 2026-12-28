// The Node canvas packages d3-cloud can measure with, each given the shipped font under the same family name.
import { createRequire } from "node:module";
import { GlobalFonts, createCanvas } from "@napi-rs/canvas";
import type { CanvasFactory } from "d3-cloud";
import { Canvas, FontLibrary } from "skia-canvas";
import { FAMILY } from "./layout.js";

const font = createRequire(import.meta.url).resolve("@fontsource/inter/files/inter-latin-700-normal.woff2");
if (!GlobalFonts.registerFromPath(font, FAMILY)) throw new Error(`@napi-rs/canvas did not register ${font}`);
FontLibrary.use(FAMILY, [font]);

export type Backend = "napi" | "skia";
export const BACKENDS: Record<Backend, CanvasFactory> = {
  napi: () => createCanvas(1, 1) as unknown as ReturnType<CanvasFactory>,
  skia: () => new Canvas(1, 1) as unknown as ReturnType<CanvasFactory>,
};
