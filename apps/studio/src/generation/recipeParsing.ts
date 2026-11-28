import { fail, type Result, succeed } from "../domain/result";
import type { JsonValue } from "../domain/studio.types";
import { FONT_COUNT, LAYOUT_COUNT, MOTIF_COUNT, PALETTE_COUNT, type ProceduralRecipe } from "./recipe.types";

export interface LegacyRecipe {
  recipe: ProceduralRecipe;
  insetOffset: number;
}

// === PUBLIC API ===

export function parseCurrentRecipe(json: JsonValue): Result<ProceduralRecipe> {
  const fields = asRecord(json);
  if (!fields) {
    return fail("invalid-input", "Recipe must be an object.");
  }
  const recipe = readTraits(fields);
  return recipe
    ? succeed(recipe)
    : fail("invalid-input", `Recipe is not a valid engine 1 recipe: ${JSON.stringify(json)}`);
}

/** Prototype records held `{layout, palette, font, motif, phase, inset, offset?}` and no hierarchy flag; the prototype always used it. */
export function parseLegacyRecipe(json: JsonValue): Result<LegacyRecipe> {
  const fields = asRecord(json);
  const recipe = fields ? readTraits({ ...fields, hasTypeHierarchy: true }) : null;
  if (!fields || !recipe) {
    return fail("invalid-input", `Recipe is not a valid legacy (engine 0) recipe: ${JSON.stringify(json)}`);
  }
  const offset = fields.offset;
  return succeed({ recipe, insetOffset: typeof offset === "number" ? offset : 0 });
}

// === HELPERS ===

type Fields = { readonly [key: string]: JsonValue };

function asRecord(json: JsonValue): Fields | null {
  return typeof json === "object" && json !== null && !Array.isArray(json) ? (json as Fields) : null;
}

function readTraits(fields: Fields): ProceduralRecipe | null {
  const { layout, palette, font, motif, phase, inset, hasTypeHierarchy } = fields;
  const isValid =
    isIndex(layout, LAYOUT_COUNT) &&
    // Legacy palette 6 was an out-of-range fallback to grey; it is now the monochrome palette.
    isIndex(palette, PALETTE_COUNT) &&
    isIndex(font, FONT_COUNT) &&
    isIndex(motif, MOTIF_COUNT) &&
    typeof phase === "number" &&
    typeof inset === "number" &&
    typeof hasTypeHierarchy === "boolean";
  return isValid ? { layout, palette, font, motif, phase, inset, hasTypeHierarchy } : null;
}

function isIndex(value: JsonValue | undefined, count: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < count;
}
