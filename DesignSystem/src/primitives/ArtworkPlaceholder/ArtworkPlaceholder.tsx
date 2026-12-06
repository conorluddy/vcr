import { joinClassNames } from "../../shared/joinClassNames";
import type { StyleWithVariables } from "../../shared/styleWithVariables.types";
import styles from "./ArtworkPlaceholder.module.css";
import type { ArtworkPlaceholderProps, WireframeBoxProps } from "./ArtworkPlaceholder.types";

// === PUBLIC API ===

/** Stand-in for the person's artwork: a solid or hatched field, optional wireframe boxes, or the real image once there is one. */
export function ArtworkPlaceholder({
  pattern = "solid",
  aspectRatio,
  src,
  alt,
  className,
  style,
  children,
  ...divAttributes
}: ArtworkPlaceholderProps) {
  const placeholderStyle: StyleWithVariables = {
    ...style,
    ...(aspectRatio === undefined ? {} : { aspectRatio: String(aspectRatio) }),
  };
  return (
    <div
      className={joinClassNames(styles.artworkPlaceholder, className)}
      data-pattern={src ? undefined : pattern}
      style={placeholderStyle}
      {...divAttributes}
    >
      {src ? <img className={styles.image} src={src} alt={alt ?? ""} /> : children}
    </div>
  );
}

/** A 1px wireframe box over a placeholder, placed by fractions of its size. */
export function WireframeBox({ x, y, width, height, className, style, ...divAttributes }: WireframeBoxProps) {
  const boxStyle: StyleWithVariables = {
    ...style,
    insetInlineStart: toPercent(x),
    insetBlockStart: toPercent(y),
    inlineSize: toPercent(width),
    blockSize: toPercent(height),
  };
  return (
    <div
      aria-hidden="true"
      className={joinClassNames(styles.wireframeBox, className)}
      style={boxStyle}
      {...divAttributes}
    />
  );
}

// === PRIVATE HELPERS ===

function toPercent(fraction: number): string {
  if (fraction < 0 || fraction > 1) {
    throw new Error(`WireframeBox: ${fraction} is outside 0 to 1; pass position and size as fractions.`);
  }
  return `${fraction * 100}%`;
}
