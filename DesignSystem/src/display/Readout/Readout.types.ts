import type { HTMLAttributes, ReactNode } from "react";
import type { ControlSize } from "../../shared/controlSize.types";

// === TYPES ===

export interface ReadoutProps extends HTMLAttributes<HTMLDivElement> {
  /** Uppercase label, e.g. "SIZE". */
  label: string;
  /** The value, set in tabular mono, e.g. "1080 × 1350 PX". Empty is "—". */
  value: ReactNode;
  /** Default "desktop"; mobile sets the value at 13px. */
  size?: ControlSize | undefined;
  /** Default "mono", for facts the machine reports. "text" sets the value in sans, for a person's words such as a brief summary. */
  variant?: "mono" | "text" | undefined;
}
