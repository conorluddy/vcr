import { polarityOf } from "../domain/polarity";
import type { JudgmentSnapshot } from "../domain/studio.types";
import { pickIndex } from "./random";
import type { ProceduralRecipe } from "./recipe.types";
import { FONT_COUNT, LAYOUT_COUNT, MOTIF_COUNT, PALETTE_COUNT } from "./recipe.types";

// FIRST HEURISTIC. Judgments nudge a few recipe traits; AI generation replaces this later (PRD §9).
// A judgment counts only when it has a category (which says which traits it is about), a positive or negative
// rating, and a source recipe we can look up. Everything else is ignored.

export type TraitName = "layout" | "palette" | "font" | "motif" | "phase" | "inset" | "hasTypeHierarchy";

export interface TraitInfluence {
  trait: TraitName;
  /** The judged treatment's value for the trait. */
  value: number | boolean;
  direction: "toward" | "away";
}

/** Finds the recipe of a judged variant, if the caller still knows it. */
export type JudgedRecipeLookup = (source: JudgmentSnapshot["source"]) => ProceduralRecipe | undefined;

const CHANCE_TO_FOLLOW_POSITIVE = 0.6;
const MAX_REDRAWS_AWAY = 6;
const MIN_CONTINUOUS_DISTANCE = 0.2;

const TRAITS_BY_KEYWORD: readonly { pattern: RegExp; traits: readonly TraitName[] }[] = [
  { pattern: /type|font|letter|headline|title|text/i, traits: ["font", "hasTypeHierarchy"] },
  { pattern: /colou?r|palette|tone|contrast/i, traits: ["palette"] },
  { pattern: /image|art|motif|picture|graphic|illustration|pattern|shape/i, traits: ["motif", "phase"] },
  { pattern: /layout|composition|space|spacing|margin|balance|grid/i, traits: ["layout", "inset"] },
];

// === PUBLIC API ===

export function deriveInfluences(
  judgments: readonly JudgmentSnapshot[],
  lookupRecipe: JudgedRecipeLookup | undefined,
): TraitInfluence[] {
  if (!lookupRecipe) {
    return [];
  }
  return judgments.flatMap((judgment) => {
    const polarity = polarityOf(judgment.rating);
    if (!judgment.category || (polarity !== "positive" && polarity !== "negative")) {
      return [];
    }
    const recipe = lookupRecipe(judgment.source);
    if (!recipe) {
      return [];
    }
    const categoryText = `${judgment.category.name} ${judgment.category.guidance}`;
    const traits = TRAITS_BY_KEYWORD.filter(({ pattern }) => pattern.test(categoryText)).flatMap(
      ({ traits }) => traits,
    );
    return traits.map((trait) => ({
      trait,
      value: recipe[trait],
      direction: polarity === "positive" ? ("toward" as const) : ("away" as const),
    }));
  });
}

/** Mutates the recipe. Uses only the shared random stream, so the result stays deterministic. */
export function applyInfluences(
  recipe: ProceduralRecipe,
  influences: readonly TraitInfluence[],
  random: () => number,
): void {
  for (const influence of influences) {
    if (influence.direction === "toward") {
      if (random() < CHANCE_TO_FOLLOW_POSITIVE) {
        setTrait(recipe, influence.trait, influence.value);
      }
    } else {
      steerAway(recipe, influence, random);
    }
  }
}

// === HELPERS ===

function steerAway(recipe: ProceduralRecipe, influence: TraitInfluence, random: () => number): void {
  for (
    let attempt = 0;
    attempt < MAX_REDRAWS_AWAY && isTooClose(recipe[influence.trait], influence.value);
    attempt++
  ) {
    setTrait(recipe, influence.trait, drawTrait(influence.trait, random));
  }
}

function isTooClose(current: number | boolean, judged: number | boolean): boolean {
  if (typeof current === "boolean" || typeof judged === "boolean") {
    return current === judged;
  }
  // Discrete traits are integers; continuous ones sit in 0..1 and are "close" within a margin.
  return Number.isInteger(current) && Number.isInteger(judged)
    ? current === judged
    : Math.abs(current - judged) < MIN_CONTINUOUS_DISTANCE;
}

function drawTrait(trait: TraitName, random: () => number): number | boolean {
  switch (trait) {
    case "layout":
      return pickIndex(random, LAYOUT_COUNT);
    case "palette":
      return pickIndex(random, PALETTE_COUNT - 1);
    case "font":
      return pickIndex(random, FONT_COUNT);
    case "motif":
      return pickIndex(random, MOTIF_COUNT);
    case "phase":
      return Math.round(random() * 1000) / 1000;
    case "inset":
      return Math.round((0.035 + random() * 0.06) * 1000) / 1000;
    case "hasTypeHierarchy":
      return random() < 0.5;
  }
}

function setTrait(recipe: ProceduralRecipe, trait: TraitName, value: number | boolean): void {
  (recipe as Record<TraitName, number | boolean>)[trait] = value;
}
