import { Tag } from "@vcr/design-system";
import type { CSSProperties } from "react";
import styles from "./BriefPreview.module.css";
import { type BriefDraft, describeProportions, validateCanvas } from "./briefDraft";

// === PUBLIC API ===

export interface BriefPreviewProps {
  draft: BriefDraft;
  /** Where the uploaded image can be drawn from, if there is one. */
  imageUrl: string | null;
}

/** The canvas proportions with the supplied image, and what the person has fixed. */
export function BriefPreview({ draft, imageUrl }: BriefPreviewProps) {
  const canvas = validateCanvas(draft);
  const widthPx = canvas.isValid ? canvas.widthPx : 1080;
  const heightPx = canvas.isValid ? canvas.heightPx : 1350;
  const artboardStyle = {
    aspectRatio: `${widthPx} / ${heightPx}`,
    "--artboard-ratio": widthPx / heightPx,
  } as CSSProperties;
  const copyLines = draft.requiredCopy.filter((line) => line.trim().length > 0);
  const imageLabel = draft.image
    ? `${draft.image.role.toUpperCase()} · ${draft.image.fileName.toUpperCase()}`
    : null;

  return (
    <section className={styles.preview} aria-label="Preview">
      <figure className={styles.figure}>
        <div className={styles.backing}>
          <div className={styles.artboard} style={artboardStyle} data-testid="canvas-preview">
            {imageUrl && imageLabel ? (
              <>
                <span className={styles.imageLabel}>{imageLabel}</span>
                <img
                  className={styles.image}
                  src={imageUrl}
                  alt={`Uploaded ${draft.image?.fileName ?? "image"}`}
                />
              </>
            ) : null}
          </div>
        </div>
        <figcaption className={styles.caption}>
          <span>
            {widthPx} × {heightPx} PX
          </span>
          <span>{describeProportions(widthPx, heightPx)}</span>
        </figcaption>
        {canvas.isValid ? null : <p className={styles.note}>Showing 4 : 5 until the canvas size is valid.</p>}
      </figure>
      <div className={styles.summary}>
        <h2 className={styles.heading}>FIXED INPUTS</h2>
        <div className={styles.group}>
          <h3 className={styles.label}>COPY</h3>
          {copyLines.length > 0 ? (
            copyLines.map((line, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: lines are positional and may repeat.
              <p className={styles.value} key={index}>
                {line}
              </p>
            ))
          ) : (
            <p className={styles.quiet}>None yet</p>
          )}
          <h3 className={styles.label}>OUTPUT</h3>
          <p className={styles.mono}>
            {widthPx} × {heightPx} PX · PNG
          </p>
          {draft.image?.role === "fixed" ? (
            <>
              <h3 className={styles.label}>IMAGE</h3>
              <p className={styles.value}>
                {draft.image.fileName} <Tag variant="solid">FIXED</Tag>
              </p>
            </>
          ) : null}
        </div>
        <h2 className={styles.heading}>OPEN TO VARIATION</h2>
        <p className={styles.variation}>Composition · typography · image treatment · use of space</p>
      </div>
    </section>
  );
}
