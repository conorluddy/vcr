import { PALETTE_COUNT } from "./recipe.types";

/** [paper, ink, accent]. Index 6 is monochrome. */
export const PALETTES: readonly (readonly [string, string, string])[] = [
  ["#f1eee3", "#1a211c", "#b84a30"],
  ["#b9d4c6", "#182f36", "#346ca1"],
  ["#211e20", "#efe8d6", "#f47751"],
  ["#dde2a2", "#262e20", "#5c7852"],
  ["#c2b9dc", "#232033", "#73548f"],
  ["#e8bb95", "#35251f", "#944c45"],
  ["#ecebe7", "#191919", "#888888"],
];

export const FONT_FAMILIES: readonly string[] = ["Georgia", "Arial", "Courier New"];

if (PALETTES.length !== PALETTE_COUNT) {
  throw new Error("PALETTES must match PALETTE_COUNT");
}
