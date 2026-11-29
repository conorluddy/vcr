import type { AssetId } from "../domain/ids";
import { fail, type Result, succeed } from "../domain/result";
import type { Brief } from "../domain/studio.types";
import type { AssetSource } from "../generation/ProceduralRenderer";
import type { StudioRepository } from "../storage/storage.types";

// === PUBLIC API ===

/** Decodes a brief's stored assets for drawing, caching each image so a sheet of 100 tiles decodes it once. */
export function createAssetImageLoader(repository: StudioRepository) {
  const decoded = new Map<AssetId, Promise<Result<ImageBitmap>>>();

  const decode = (assetId: AssetId): Promise<Result<ImageBitmap>> => {
    const cached = decoded.get(assetId);
    if (cached) {
      return cached;
    }
    const loading = decodeAsset(repository, assetId);
    decoded.set(assetId, loading);
    return loading;
  };

  return async function loadAssetSource(brief: Brief): Promise<Result<AssetSource>> {
    const images = new Map<AssetId, ImageBitmap>();
    for (const { assetId } of brief.assets) {
      const image = await decode(assetId);
      if (!image.ok) {
        return image;
      }
      images.set(assetId, image.value);
    }
    return succeed(images);
  };
}

// === PRIVATE HELPERS ===

async function decodeAsset(repository: StudioRepository, assetId: AssetId): Promise<Result<ImageBitmap>> {
  const stored = await repository.getAssetBlob(assetId);
  if (!stored.ok) {
    return stored;
  }
  try {
    return succeed(await createImageBitmap(stored.value.blob));
  } catch (error) {
    return fail(
      "invalid-input",
      `Image ${stored.value.asset.fileName} could not be decoded: ${String(error)}`,
    );
  }
}
