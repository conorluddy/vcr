import { Button } from "@vcr/design-system";
import type { JudgmentId } from "../../domain/ids";
import type { Judgment, Region } from "../../domain/studio.types";
import { padNumber, ratingGlyphLabel } from "./markedLabels";
import styles from "./SelectionTray.module.css";

// === PUBLIC API ===

export interface SelectionTrayProps {
  /** Every selected judgment that still exists, hidden by the filters or not. */
  selected: readonly { judgment: Judgment; region: Region; categoryName: string }[];
  visibleJudgmentIds: ReadonlySet<JudgmentId>;
  canStartRound: boolean;
  onRemove: (judgmentId: JudgmentId) => void;
  onStartRound: () => void;
}

/** Exactly what will travel into the next round, including selections the current filters hide. */
export function SelectionTray({
  selected,
  visibleJudgmentIds,
  canStartRound,
  onRemove,
  onStartRound,
}: SelectionTrayProps) {
  const hiddenCount = selected.filter(({ judgment }) => !visibleJudgmentIds.has(judgment.id)).length;
  return (
    <section className={styles.tray} aria-label="Selected for the next round">
      <div className={styles.heading}>
        <span className={styles.title}>TRAVELS TO NEXT ROUND · {padNumber(selected.length)}</span>
        <span className={styles.hint} aria-live="polite">
          {selected.length === 0
            ? "Tick a judgment to send it into the next round."
            : hiddenCount > 0
              ? `${hiddenCount} hidden by the current filter`
              : "Everything selected is showing."}
        </span>
      </div>
      <ul className={styles.items}>
        {selected.map(({ judgment, region, categoryName }) => {
          const isHidden = !visibleJudgmentIds.has(judgment.id);
          const regionLabel = `M-${padNumber(region.number)}`;
          return (
            <li key={judgment.id} className={styles.item} data-hidden={isHidden || undefined}>
              <span className={styles.regionLabel}>
                {regionLabel}
                {isHidden ? " · HIDDEN" : ""}
              </span>
              <span>
                {ratingGlyphLabel(judgment)} {categoryName}
              </span>
              <button
                type="button"
                className={styles.remove}
                aria-label={`Remove ${regionLabel} ${categoryName} from the next round`}
                onClick={() => onRemove(judgment.id)}
              >
                ×
              </button>
            </li>
          );
        })}
      </ul>
      <Button
        variant="primary"
        glyph="→"
        disabled={!canStartRound || selected.length === 0}
        onClick={onStartRound}
      >
        New round with {selected.length}
      </Button>
    </section>
  );
}
