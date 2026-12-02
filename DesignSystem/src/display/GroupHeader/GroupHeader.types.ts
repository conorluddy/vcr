import type { HTMLAttributes } from "react";

// === TYPES ===

export interface GroupHeaderProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  /** Group name, set in uppercase mono. */
  title: string;
  /** Section number before the title, e.g. "03" renders 03 · FIXED INPUTS. */
  index?: string | undefined;
  /** Section code at the far end, e.g. "CONT.02". */
  code?: string | undefined;
}
