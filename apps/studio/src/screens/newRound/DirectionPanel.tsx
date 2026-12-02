import { Button, Segmented, StatusMessage, Textarea } from "@vcr/design-system";
import type { StudioError } from "../../domain/result";
import type { BatchSize } from "../../domain/studio.types";
import styles from "./newRound.module.css";

// === PUBLIC API ===

export const BATCH_SIZES: readonly BatchSize[] = [10, 20, 50, 100];

export interface DirectionPanelProps {
  direction: string;
  count: BatchSize;
  nextRoundNumber: number;
  includedJudgmentCount: number;
  categoryCount: number;
  isSaving: boolean;
  error: StudioError | null;
  onDirectionChange(direction: string): void;
  onCountChange(count: BatchSize): void;
  onGenerate(): void;
}

/** Steps 05 and 06, what the generator receives, and Generate with its retryable failure. */
export function DirectionPanel(props: DirectionPanelProps) {
  const { direction, count, nextRoundNumber, includedJudgmentCount, categoryCount, isSaving, error } = props;
  return (
    <section className={styles.panel} aria-label="Direction and count">
      <div className={styles.panelStack}>
        <h2 className={styles.sectionHeading}>05 · DIRECTION · OPTIONAL</h2>
        <Textarea
          label="Direction"
          value={direction}
          onValueChange={props.onDirectionChange}
          placeholder="Push the image larger. Keep everything below the headline quiet."
          rows={4}
        />
        <h2 className={styles.sectionHeadingRuled}>06 · COUNT</h2>
        <Segmented
          aria-label="Variants per round"
          options={BATCH_SIZES.map(String)}
          value={String(count)}
          isStretched
          onValueChange={(value) => props.onCountChange(Number(value) as BatchSize)}
        />
        <h2 className={styles.sectionHeadingRuled}>THE GENERATOR RECEIVES</h2>
        <dl className={styles.receives}>
          <dt>Brief, exact copy, dimensions</dt>
          <dd>✓</dd>
          <dt>Source images and crop locations</dt>
          <dd>{pad(includedJudgmentCount)}</dd>
          <dt>Ratings and notes</dt>
          <dd>{pad(includedJudgmentCount)}</dd>
          <dt>Category definitions, current wording</dt>
          <dd>{pad(categoryCount)}</dd>
        </dl>
      </div>
      {error ? (
        <div className={styles.failure}>
          <StatusMessage code="E-112 · GENERATE FAILED" markShape="diamond-outline" role="alert">
            {error.message} Your choices are kept.
          </StatusMessage>
        </div>
      ) : null}
      <footer className={styles.panelFooter}>
        <span className={styles.hint}>Commits these inputs as R{nextRoundNumber}’s snapshot.</span>
        <Button glyph={error ? "↻" : "→"} disabled={isSaving} onClick={props.onGenerate}>
          {error ? `Retry ${count}` : `Generate ${count}`}
        </Button>
      </footer>
    </section>
  );
}

// === PRIVATE HELPERS ===

function pad(value: number): string {
  return String(value).padStart(2, "0");
}
