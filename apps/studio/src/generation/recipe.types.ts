// === TYPES ===

/** Engine version 1. Plain JSON, so storage can persist it as `Artwork.recipe`. */
export type ProceduralRecipe = {
  /** Index into the layout list (see layout.ts). */
  layout: number;
  /** Index into the palette list (see palettes.ts). */
  palette: number;
  /** 0 serif, 1 bold sans, 2 monospace. */
  font: number;
  /** 0 ellipse, 1 rings, 2 bars, 3 dots. */
  motif: number;
  /** 0..1 position and rotation parameter for the motif and image crop. */
  phase: number;
  /** Margin as a fraction of the canvas. */
  inset: number;
  /** First copy line set as a headline, the rest smaller. Only meaningful with several copy lines. */
  hasTypeHierarchy: boolean;
};

export const LAYOUT_COUNT = 6;
export const PALETTE_COUNT = 7;
export const FONT_COUNT = 3;
export const MOTIF_COUNT = 4;
/** Palette used when the direction asks for black and white. */
export const MONOCHROME_PALETTE = 6;
