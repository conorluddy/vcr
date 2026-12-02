import type { HTMLAttributes, ReactNode } from "react";
import type { ControlDensity } from "../../shared/controlDensity.types";

// === TYPES ===

export interface ListRowProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  /** Before the title: an ID, a SignalMark or a thumbnail. */
  leading?: ReactNode;
  /** The row's name, in sans. */
  title: ReactNode;
  /** Under the title, usually a MetaLine. */
  meta?: ReactNode;
  /** At the far end: a count, a Tag, actions or a MetaLine. */
  trailing?: ReactNode;
  /** Default "regular". "compact" for lists inside popovers. */
  density?: ControlDensity | undefined;
  /** Indent level for trees, e.g. the round history. Default 0. */
  depth?: number | undefined;
  isSelected?: boolean | undefined;
  /** Default true: a vcr-line-divider border under the row. */
  hasDivider?: boolean | undefined;
}
