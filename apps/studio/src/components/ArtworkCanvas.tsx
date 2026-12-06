import { useEffect, useMemo, useRef, useState } from "react";
import type { Artwork, Brief, RegionRect } from "../domain/studio.types";
import { useStudioServices } from "../services/StudioServices";

// === PUBLIC API ===

export interface ArtworkCanvasProps {
  artwork: Artwork;
  brief: Brief;
  /** CSS width; the height follows the canvas proportions (or the crop's). */
  displayWidthPx: number;
  /** Show only this part of the artwork, in artwork pixels: crops, thumbnails of regions. */
  crop?: RegionRect | undefined;
  /** What the image shows, for screen readers, e.g. "V-07". */
  label: string;
  className?: string | undefined;
}

/**
 * Draws a design. It renders at the brief's full size, so type fits exactly as it will export, then scales into
 * a canvas sized for the screen. Renders run one at a time through a shared buffer, so a sheet of 100 tiles never
 * holds 100 full-size bitmaps.
 */
export function ArtworkCanvas({
  artwork,
  brief,
  displayWidthPx,
  crop,
  label,
  className,
}: ArtworkCanvasProps) {
  const { createRenderer } = useStudioServices();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);
  const source = useMemo(
    () => crop ?? { xPx: 0, yPx: 0, widthPx: brief.canvas.widthPx, heightPx: brief.canvas.heightPx },
    [crop, brief.canvas.widthPx, brief.canvas.heightPx],
  );
  const displayHeightPx = Math.round((displayWidthPx * source.heightPx) / source.widthPx);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    let isCurrent = true;
    void renderScaled({
      artwork,
      brief,
      source,
      canvas,
      displayWidthPx,
      displayHeightPx,
      createRenderer,
    }).then((message) => {
      if (isCurrent) {
        setError(message);
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [artwork, brief, source, displayWidthPx, displayHeightPx, createRenderer]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      role="img"
      aria-label={error ? `${label}: could not be drawn. ${error}` : label}
      style={{ width: displayWidthPx, height: displayHeightPx, display: "block" }}
    />
  );
}

// === PRIVATE HELPERS ===

interface RenderJob {
  artwork: Artwork;
  brief: Brief;
  source: RegionRect;
  canvas: HTMLCanvasElement;
  displayWidthPx: number;
  displayHeightPx: number;
  createRenderer: ReturnType<typeof useStudioServices>["createRenderer"];
}

let renderChain: Promise<unknown> = Promise.resolve();
let sharedBuffer: OffscreenCanvas | null = null;

/** Queues behind earlier renders; resolves to an error message, or null when drawn. */
function renderScaled(job: RenderJob): Promise<string | null> {
  const next = renderChain.then(() => renderNow(job));
  renderChain = next.catch(() => undefined);
  return next;
}

async function renderNow(job: RenderJob): Promise<string | null> {
  const { brief, source, canvas } = job;
  const renderer = await job.createRenderer(brief);
  if (!renderer.ok) {
    return renderer.error.message;
  }
  const buffer = bufferOfSize(brief.canvas.widthPx, brief.canvas.heightPx);
  const rendered = await renderer.value.render(job.artwork, brief, buffer);
  if (!rendered.ok) {
    return rendered.error.message;
  }
  const pixelRatio = window.devicePixelRatio || 1;
  canvas.width = Math.round(job.displayWidthPx * pixelRatio);
  canvas.height = Math.round(job.displayHeightPx * pixelRatio);
  const context = canvas.getContext("2d");
  if (!context) {
    return "This browser gave no 2D canvas.";
  }
  context.imageSmoothingQuality = "high";
  context.drawImage(
    buffer,
    source.xPx,
    source.yPx,
    source.widthPx,
    source.heightPx,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  return null;
}

function bufferOfSize(widthPx: number, heightPx: number): OffscreenCanvas {
  if (!sharedBuffer) {
    sharedBuffer = new OffscreenCanvas(widthPx, heightPx);
  }
  sharedBuffer.width = widthPx;
  sharedBuffer.height = heightPx;
  return sharedBuffer;
}
