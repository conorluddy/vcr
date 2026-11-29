import { fail, type Result, succeed } from "../domain/result";
import type { Artwork } from "../domain/studio.types";
import type { GenerationRequest, Generator } from "./generator.types";
import { deriveInfluences, type JudgedRecipeLookup } from "./judgmentInfluence";
import { mixSeeds } from "./random";
import { createRecipe, fingerprintRecipe } from "./recipe";

export const PROCEDURAL_ENGINE_VERSION = 1;
const MAX_REROLLS = 64;

export interface ProceduralGeneratorOptions {
  /** Lets judgments influence new designs. Without it judgments are ignored (see judgmentInfluence.ts). */
  lookupJudgedRecipe?: JudgedRecipeLookup;
}

// === PUBLIC API ===

/** Deterministic: the same request always yields the same artwork. Re-rolls the seed to avoid exact sibling duplicates. */
export class ProceduralGenerator implements Generator {
  readonly id = "procedural-v1";

  constructor(private readonly options: ProceduralGeneratorOptions = {}) {}

  async generate(request: GenerationRequest, signal: AbortSignal): Promise<Result<Artwork>> {
    if (signal.aborted) {
      return fail("cancelled", "Generation was cancelled before it started.", true);
    }
    const { widthPx, heightPx } = request.brief.canvas;
    if (!Number.isInteger(widthPx) || !Number.isInteger(heightPx) || widthPx <= 0 || heightPx <= 0) {
      return fail("invalid-input", `Canvas must be positive whole pixels; got ${widthPx} x ${heightPx}.`);
    }
    if (!Number.isInteger(request.variantNumber) || request.variantNumber < 1) {
      return fail(
        "invalid-input",
        `variantNumber must be a whole number from 1; got ${request.variantNumber}.`,
      );
    }

    const context = {
      direction: `${request.brief.direction} ${request.direction}`,
      lineCount: request.brief.requiredCopy.filter((line) => line.length > 0).length,
      influences: deriveInfluences(request.judgments, this.options.lookupJudgedRecipe),
    };
    const siblingFingerprints = new Set(
      request.siblingSeeds.map((seed) => fingerprintRecipe(createRecipe(seed, context))),
    );

    for (let reroll = 0; reroll < MAX_REROLLS; reroll++) {
      const seed = mixSeeds(request.roundSeed, request.variantNumber, reroll);
      const recipe = createRecipe(seed, context);
      if (!siblingFingerprints.has(fingerprintRecipe(recipe))) {
        return succeed({ kind: "procedural", engineVersion: PROCEDURAL_ENGINE_VERSION, seed, recipe });
      }
    }
    return fail(
      "generation-failed",
      `No unique design found after ${MAX_REROLLS} re-rolls; try a broader direction.`,
      true,
    );
  }
}
