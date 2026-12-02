import type { AssetId } from "../domain/ids";
import { fail, type Result, succeed } from "../domain/result";
import type { Artwork, Brief } from "../domain/studio.types";
import { drawComposition } from "./draw";
import type { DrawableImage, DrawingContext } from "./drawing.types";
import type { ArtworkRenderer } from "./generator.types";
import { PROCEDURAL_ENGINE_VERSION } from "./ProceduralGenerator";
import { parseCurrentRecipe, parseLegacyRecipe } from "./recipeParsing";

/** Decoded images by asset ID. The caller loads them from storage; the renderer never reaches into storage. */
export type AssetSource = ReadonlyMap<AssetId, DrawableImage>;

const LEGACY_ENGINE_VERSION = 0;

// === PUBLIC API ===

/**
 * Pure function of (artwork, brief, assets): the same recipe draws the same pixels.
 * Engine 1 draws fixed assets whole; engine 0 (prototype records) renders the old way, cropped to cover.
 */
export class ProceduralRenderer implements ArtworkRenderer {
  constructor(private readonly assets: AssetSource) {}

  async render(
    artwork: Artwork,
    brief: Brief,
    target: HTMLCanvasElement | OffscreenCanvas,
  ): Promise<Result<void>> {
    if (artwork.kind !== "procedural") {
      return fail(
        "invalid-input",
        "ProceduralRenderer only draws procedural artwork; image artwork is a stored raster.",
      );
    }
    const { widthPx, heightPx } = brief.canvas;
    if (!Number.isInteger(widthPx) || !Number.isInteger(heightPx) || widthPx <= 0 || heightPx <= 0) {
      return fail("invalid-input", `Canvas must be positive whole pixels; got ${widthPx} x ${heightPx}.`);
    }
    const images = this.resolveFixedImages(brief);
    if (!images.ok) {
      return images;
    }

    const copyLines = brief.requiredCopy.filter((line) => line.length > 0);
    let drawInput: Parameters<typeof drawComposition>[1];
    if (artwork.engineVersion === PROCEDURAL_ENGINE_VERSION) {
      const recipe = parseCurrentRecipe(artwork.recipe);
      if (!recipe.ok) {
        return recipe;
      }
      drawInput = {
        recipe: recipe.value,
        widthPx,
        heightPx,
        copyLines,
        fixedImages: images.value,
        mode: "current",
      };
    } else if (artwork.engineVersion === LEGACY_ENGINE_VERSION) {
      const legacy = parseLegacyRecipe(artwork.recipe);
      if (!legacy.ok) {
        return legacy;
      }
      drawInput = {
        recipe: legacy.value.recipe,
        insetOffset: legacy.value.insetOffset,
        widthPx,
        heightPx,
        copyLines,
        fixedImages: images.value.slice(0, 1),
        mode: "legacy",
      };
    } else {
      return fail(
        "invalid-input",
        `Unknown engineVersion ${artwork.engineVersion}; this renderer supports 0 (legacy) and 1.`,
      );
    }

    target.width = widthPx;
    target.height = heightPx;
    const context = target.getContext("2d") as DrawingContext | null;
    if (!context) {
      return fail("generation-failed", "Could not get a 2D drawing context from the canvas.", true);
    }
    drawComposition(context, drawInput);
    return succeed(undefined);
  }

  private resolveFixedImages(brief: Brief): Result<DrawableImage[]> {
    const images: DrawableImage[] = [];
    for (const asset of brief.assets) {
      if (asset.role !== "fixed") {
        continue;
      }
      const image = this.assets.get(asset.assetId);
      if (!image) {
        return fail(
          "not-found",
          `Fixed asset ${asset.assetId} is not loaded; decode it and pass it in the AssetSource.`,
        );
      }
      images.push(image);
    }
    return succeed(images);
  }
}
