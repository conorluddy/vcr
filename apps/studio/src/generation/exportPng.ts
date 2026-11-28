import { fail, type Result, succeed } from "../domain/result";
import type { Artwork, Brief } from "../domain/studio.types";
import type { ArtworkRenderer } from "./generator.types";

export interface ExportFileNameParts {
  workspaceName: string;
  roundNumber: number;
  variantNumber: number;
}

// === PUBLIC API ===

/** `<workspace>-R<round>-V-<nn>.png`, with the workspace name made file-safe. */
export function exportFileName({ workspaceName, roundNumber, variantNumber }: ExportFileNameParts): string {
  const safeName =
    workspaceName
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "design";
  return `${safeName}-R${roundNumber}-V-${String(variantNumber).padStart(2, "0")}.png`;
}

/** Renders the composition alone (no overlays) at exactly the brief's canvas size and encodes it as PNG. */
export async function exportArtworkPng(
  renderer: ArtworkRenderer,
  artwork: Artwork,
  brief: Brief,
): Promise<Result<Blob>> {
  const canvas = createCanvas(brief.canvas.widthPx, brief.canvas.heightPx);
  if (!canvas) {
    return fail(
      "generation-failed",
      "This environment has neither OffscreenCanvas nor a document to draw on.",
    );
  }
  const rendered = await renderer.render(artwork, brief, canvas);
  if (!rendered.ok) {
    return rendered;
  }
  const blob = await encodePng(canvas);
  return blob ? succeed(blob) : fail("generation-failed", "The canvas could not be encoded as PNG.", true);
}

// === HELPERS ===

function createCanvas(widthPx: number, heightPx: number): HTMLCanvasElement | OffscreenCanvas | null {
  if (typeof OffscreenCanvas !== "undefined") {
    return new OffscreenCanvas(widthPx, heightPx);
  }
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = widthPx;
    canvas.height = heightPx;
    return canvas;
  }
  return null;
}

function encodePng(canvas: HTMLCanvasElement | OffscreenCanvas): Promise<Blob | null> {
  if ("convertToBlob" in canvas) {
    return canvas.convertToBlob({ type: "image/png" });
  }
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}
