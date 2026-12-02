import { useEffect, useState } from "react";
import type { VariantId } from "../../domain/ids";
import type { Artwork, Brief } from "../../domain/studio.types";
import { type StudioServices, useStudioServices } from "../../services/StudioServices";

// === PUBLIC API ===

/**
 * An object URL of the design drawn at thumbnail size, for the design system's VariantTile (which takes `src`).
 * Undefined while it draws, and when this browser cannot draw off screen; the tile then shows its ID.
 */
export function useArtworkThumbnailUrl(
  variantId: VariantId,
  artwork: Artwork | null,
  brief: Brief,
): string | undefined {
  const services = useStudioServices();
  const [url, setUrl] = useState<string | undefined>(() => thumbnailUrlByVariant.get(variantId));

  useEffect(() => {
    if (!artwork) {
      return;
    }
    let isCurrent = true;
    void thumbnailFor(services, variantId, artwork, brief).then((thumbnailUrl) => {
      if (isCurrent && thumbnailUrl) {
        setUrl(thumbnailUrl);
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [services, variantId, artwork, brief]);

  return url;
}

// === PRIVATE HELPERS ===

const THUMBNAIL_WIDTH_PX = 360;

/**
 * A done design never changes, so its URL is reused and a sheet reopens instantly. The cache is bounded rather
 * than released when a sheet unmounts: a tile may still hold the URL then (React remounts screens in development),
 * and a released URL fails to load. Well above the largest sheet, so a visible tile's URL is never evicted.
 */
const MAX_CACHED_THUMBNAILS = 400;
const thumbnailUrlByVariant = new Map<VariantId, string>();
const thumbnailRequestByVariant = new Map<VariantId, Promise<string | null>>();
let drawQueue: Promise<unknown> = Promise.resolve();

/** Draws one at a time: each render holds a full-size buffer, and a sheet can hold 100 designs. */
function thumbnailFor(
  services: StudioServices,
  variantId: VariantId,
  artwork: Artwork,
  brief: Brief,
): Promise<string | null> {
  const cachedUrl = thumbnailUrlByVariant.get(variantId);
  if (cachedUrl) {
    return Promise.resolve(cachedUrl);
  }
  const inFlight = thumbnailRequestByVariant.get(variantId);
  if (inFlight) {
    return inFlight;
  }
  const request = drawQueue
    .then(() => drawThumbnail(services, artwork, brief))
    .then((thumbnailUrl) => {
      thumbnailRequestByVariant.delete(variantId);
      if (thumbnailUrl) {
        rememberThumbnail(variantId, thumbnailUrl);
      }
      return thumbnailUrl;
    });
  thumbnailRequestByVariant.set(variantId, request);
  drawQueue = request.catch(() => undefined);
  return request;
}

/** Keeps the URL, releasing the oldest once the cache is full (a Map iterates in insertion order). */
function rememberThumbnail(variantId: VariantId, thumbnailUrl: string): void {
  thumbnailUrlByVariant.set(variantId, thumbnailUrl);
  for (const [oldestVariantId, oldestUrl] of thumbnailUrlByVariant) {
    if (thumbnailUrlByVariant.size <= MAX_CACHED_THUMBNAILS) {
      return;
    }
    URL.revokeObjectURL(oldestUrl);
    thumbnailUrlByVariant.delete(oldestVariantId);
  }
}

async function drawThumbnail(
  services: StudioServices,
  artwork: Artwork,
  brief: Brief,
): Promise<string | null> {
  if (typeof OffscreenCanvas === "undefined") {
    return null;
  }
  const renderer = await services.createRenderer(brief);
  if (!renderer.ok) {
    return null;
  }
  const { widthPx, heightPx } = brief.canvas;
  const fullSize = new OffscreenCanvas(widthPx, heightPx);
  const rendered = await renderer.value.render(artwork, brief, fullSize);
  if (!rendered.ok) {
    return null;
  }
  const thumbnail = new OffscreenCanvas(
    THUMBNAIL_WIDTH_PX,
    Math.round((THUMBNAIL_WIDTH_PX * heightPx) / widthPx),
  );
  const context = thumbnail.getContext("2d");
  if (!context) {
    return null;
  }
  context.imageSmoothingQuality = "high";
  context.drawImage(fullSize, 0, 0, thumbnail.width, thumbnail.height);
  const blob = await thumbnail.convertToBlob({ type: "image/png" });
  return URL.createObjectURL(blob);
}
