import { GlassPanel } from "../../primitives/GlassPanel/GlassPanel";
import { joinClassNames } from "../../shared/joinClassNames";
import styles from "./HintBar.module.css";
import type { HintBarProps } from "./HintBar.types";

// === PUBLIC API ===

/** One line of help with inline keys, on tip glass, pinned to a corner of the stage. */
export function HintBar({ placement = "bottom-start", className, children, ...divAttributes }: HintBarProps) {
  return (
    <GlassPanel
      level="tip"
      role="note"
      className={joinClassNames(styles.hintBar, className)}
      data-placement={placement}
      {...divAttributes}
    >
      {children}
    </GlassPanel>
  );
}
