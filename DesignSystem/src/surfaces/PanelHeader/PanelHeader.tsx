import { joinClassNames } from "../../shared/joinClassNames";
import styles from "./PanelHeader.module.css";
import type { PanelHeaderProps } from "./PanelHeader.types";

// === PUBLIC API ===

/** Header row of a tray, sheet or popover: mono heading, trailing slot, divider below. */
export function PanelHeader({ title, trailing, className, ...divAttributes }: PanelHeaderProps) {
  return (
    <div className={joinClassNames(styles.panelHeader, className)} {...divAttributes}>
      <span className={styles.title}>{title}</span>
      {trailing !== undefined ? <span className={styles.trailing}>{trailing}</span> : null}
    </div>
  );
}
