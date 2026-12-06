import { useCallback, useState } from "react";
import type { StudioError } from "../../domain/result";
import type { Artwork, Brief } from "../../domain/studio.types";
import { exportArtworkPng } from "../../generation/exportPng";
import { useStudioServices } from "../../services/StudioServices";

// === TYPES ===

export type DownloadState =
  | { status: "idle" }
  | { status: "working" }
  | { status: "done" }
  | { status: "failed"; error: StudioError };

export interface DownloadRequest {
  artwork: Artwork;
  brief: Brief;
  fileName: string;
}

// === PUBLIC API ===

/** Renders the composition at full size, encodes it as PNG and hands it to the browser as a download. */
export function useDownloadPng(): {
  state: DownloadState;
  download: (request: DownloadRequest) => Promise<void>;
} {
  const { createRenderer } = useStudioServices();
  const [state, setState] = useState<DownloadState>({ status: "idle" });

  const download = useCallback(
    async ({ artwork, brief, fileName }: DownloadRequest) => {
      setState({ status: "working" });
      const renderer = await createRenderer(brief);
      if (!renderer.ok) {
        setState({ status: "failed", error: renderer.error });
        return;
      }
      const png = await exportArtworkPng(renderer.value, artwork, brief);
      if (!png.ok) {
        setState({ status: "failed", error: png.error });
        return;
      }
      saveBlobAs(png.value, fileName);
      setState({ status: "done" });
    },
    [createRenderer],
  );

  return { state, download };
}

// === PRIVATE HELPERS ===

function saveBlobAs(blob: Blob, fileName: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}
