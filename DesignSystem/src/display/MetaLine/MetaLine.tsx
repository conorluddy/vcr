import { Fragment } from "react";
import { joinClassNames } from "../../shared/joinClassNames";
import styles from "./MetaLine.module.css";
import type { MetaLineProps } from "./MetaLine.types";

// === PUBLIC API ===

/** Mono caps facts joined by a middle dot, e.g. M-01 · V-07 · R1 ↗. Owns the separator so no screen types it. */
export function MetaLine({ items, isLink = false, className, ...spanAttributes }: MetaLineProps) {
  const shownItems = items.filter(
    (item) => item !== null && item !== undefined && item !== false && item !== "",
  );
  return (
    <span className={joinClassNames(styles.metaLine, className)} {...spanAttributes}>
      {shownItems.map((item, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: items are positional facts with no identity of their own.
        <Fragment key={index}>
          {index > 0 ? <span aria-hidden="true"> · </span> : null}
          {item}
        </Fragment>
      ))}
      {isLink ? <span aria-hidden="true"> ↗</span> : null}
    </span>
  );
}
