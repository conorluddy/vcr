import type { Result } from "../domain/result";
import type { Artwork, Brief, JudgmentSnapshot } from "../domain/studio.types";

// === TYPES ===

/**
 * Makes one candidate design. The procedural engine implements this now; an AI generator can later (PRD §9).
 * Must be deterministic for a given request: the same request yields the same artwork.
 */
export interface Generator {
  readonly id: string;
  generate(request: GenerationRequest, signal: AbortSignal): Promise<Result<Artwork>>;
}

export interface GenerationRequest {
  brief: Brief;
  direction: string;
  /** 1-based position in the round. With roundSeed, fixes the variant's seed. */
  variantNumber: number;
  roundSeed: number;
  /** Earlier designs in this round, so exact duplicates can be avoided. */
  siblingSeeds: readonly number[];
  judgments: readonly JudgmentSnapshot[];
}

/** Draws artwork at its brief's canvas size, composition only: no overlays (PRD §10). */
export interface ArtworkRenderer {
  render(artwork: Artwork, brief: Brief, target: HTMLCanvasElement | OffscreenCanvas): Promise<Result<void>>;
}
