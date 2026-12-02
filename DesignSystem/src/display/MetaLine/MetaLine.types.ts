import type { HTMLAttributes, ReactNode } from "react";

// === TYPES ===

export interface MetaLineProps extends HTMLAttributes<HTMLSpanElement> {
  /** Facts in order, e.g. ["M-01", "V-07", "R1"]. Empty items are skipped. */
  items: readonly ReactNode[];
  /** Ends the line with ↗, for a meta line that opens its source. */
  isLink?: boolean | undefined;
}
