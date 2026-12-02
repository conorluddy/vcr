import type { HTMLAttributes, ReactNode } from "react";

// === TYPES ===

/** Corner the bar is pinned to, 24px in; "inline" leaves it in the flow. */
export type HintBarPlacement = "bottom-start" | "bottom-end" | "top-start" | "top-end" | "inline";

export interface HintBarProps extends HTMLAttributes<HTMLDivElement> {
  /** A sentence with inline Kbd keys, e.g. "Click an element. <Kbd>R</Kbd> place". */
  children: ReactNode;
  /** Default "bottom-start". The positioned parent sets the frame. */
  placement?: HintBarPlacement | undefined;
}
