import type { HTMLAttributes, ReactNode } from "react";

// === TYPES ===

export interface PanelHeaderProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  /** Set in mono caps, e.g. "R4 · INPUT SUMMARY". */
  title: ReactNode;
  /** At the far end: a count, a meta line or a close IconButton. */
  trailing?: ReactNode;
}
