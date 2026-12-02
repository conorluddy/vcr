import type { HTMLAttributes, ReactNode } from "react";

// === TYPES ===

/** solid: artwork not supplied yet. hatch: imagery to come, or a failed render. */
export type ArtworkPattern = "solid" | "hatch";

export interface ArtworkPlaceholderProps extends HTMLAttributes<HTMLDivElement> {
  /** Default "solid". Ignored once `src` is set. */
  pattern?: ArtworkPattern | undefined;
  /** Width over height, e.g. 4 / 5 for 1080 × 1350. Omit to fill the parent's height. */
  aspectRatio?: number | undefined;
  /** The real artwork. When set, it replaces the pattern and `children`. */
  src?: string | undefined;
  /** Alt text for `src`. Without it the image is decorative. */
  alt?: string | undefined;
  /** Wireframe boxes drawn over the pattern; give each the `vcr-placeholder-stroke` outline via WireframeBox. */
  children?: ReactNode;
}

export interface WireframeBoxProps extends HTMLAttributes<HTMLDivElement> {
  /** Position and size as fractions of the placeholder, 0 to 1. */
  x: number;
  y: number;
  width: number;
  height: number;
}
