import { applyInfluences, type TraitInfluence } from "./judgmentInfluence";
import { createRandom, pickIndex } from "./random";
import {
  FONT_COUNT,
  LAYOUT_COUNT,
  MONOCHROME_PALETTE,
  MOTIF_COUNT,
  PALETTE_COUNT,
  type ProceduralRecipe,
} from "./recipe.types";

export interface RecipeContext {
  /** Brief direction and round direction, joined. Keywords steer a few traits, as in the prototype. */
  direction: string;
  lineCount: number;
  influences: readonly TraitInfluence[];
}

// === PUBLIC API ===

/** A recipe is a pure function of its seed and context, so sibling recipes can be rebuilt from their seeds. */
export function createRecipe(seed: number, context: RecipeContext): ProceduralRecipe {
  const random = createRandom(seed);
  const recipe: ProceduralRecipe = {
    layout: pickIndex(random, LAYOUT_COUNT),
    palette: pickIndex(random, PALETTE_COUNT - 1),
    font: pickIndex(random, FONT_COUNT),
    motif: pickIndex(random, MOTIF_COUNT),
    phase: roundTo3(random()),
    inset: roundTo3(0.035 + random() * 0.06),
    hasTypeHierarchy: context.lineCount > 1 && random() < 0.6,
  };
  applyDirectionKeywords(recipe, context.direction);
  applyInfluences(recipe, context.influences, random);
  return recipe;
}

/** Two recipes with the same fingerprint draw identical pixels. */
export function fingerprintRecipe(recipe: ProceduralRecipe): string {
  return JSON.stringify([
    recipe.layout,
    recipe.palette,
    recipe.font,
    recipe.motif,
    recipe.phase,
    recipe.inset,
    recipe.hasTypeHierarchy,
  ]);
}

// === HELPERS ===

function applyDirectionKeywords(recipe: ProceduralRecipe, direction: string): void {
  if (/monochrome|black and white/i.test(direction)) {
    recipe.palette = MONOCHROME_PALETTE;
  }
  if (/serif/i.test(direction)) {
    recipe.font = /sans.serif/i.test(direction) ? 1 : 0;
  }
  if (/minimal|quiet/i.test(direction)) {
    recipe.motif = 0;
  }
}

function roundTo3(value: number): number {
  return Math.round(value * 1000) / 1000;
}
