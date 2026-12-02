import { joinClassNames } from "../../shared/joinClassNames";
import type { StyleWithVariables } from "../../shared/styleWithVariables.types";
import styles from "./ListRow.module.css";
import type { ListRowProps } from "./ListRow.types";

// === PUBLIC API ===

/** One divided row of a list: leading mark or ID, title with an optional meta line, trailing slot. */
export function ListRow({
  leading,
  title,
  meta,
  trailing,
  density = "regular",
  depth = 0,
  isSelected = false,
  hasDivider = true,
  className,
  style,
  ...divAttributes
}: ListRowProps) {
  if (!Number.isInteger(depth) || depth < 0) {
    throw new Error(`ListRow: depth ${depth} must be a whole number of 0 or more.`);
  }
  const rowStyle: StyleWithVariables = { ...style, "--row-depth": String(depth) };
  return (
    <div
      className={joinClassNames(styles.listRow, className)}
      data-density={density}
      data-selected={isSelected || undefined}
      data-divider={hasDivider || undefined}
      style={rowStyle}
      {...divAttributes}
    >
      {leading !== undefined ? <span className={styles.leading}>{leading}</span> : null}
      <span className={styles.body}>
        <span className={styles.title}>{title}</span>
        {meta !== undefined ? <span className={styles.meta}>{meta}</span> : null}
      </span>
      {trailing !== undefined ? <span className={styles.trailing}>{trailing}</span> : null}
    </div>
  );
}
