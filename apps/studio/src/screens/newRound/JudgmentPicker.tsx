import { Checkbox } from "@vcr/design-system";
import type { JudgmentId } from "../../domain/ids";
import { polarityOf } from "../../domain/polarity";
import { RouteLink } from "../../routing/RouteLink";
import type { Navigate } from "../../routing/useRoute";
import { JudgmentCrop } from "../history/JudgmentCrop";
import { roundLabel, variantLabel } from "../history/roundsWithVariants";
import styles from "./newRound.module.css";
import { type CandidateJudgment, type Conflict, usageLabel } from "./newRoundModel";

// === PUBLIC API ===

export interface JudgmentPickerProps {
  candidates: readonly CandidateJudgment[];
  excludedJudgmentIds: ReadonlySet<JudgmentId>;
  conflicts: readonly Conflict[];
  workspaceId: string;
  navigate: Navigate;
  onToggle(judgmentId: JudgmentId): void;
}

/** The selected judgments, conflicts grouped, deselected ones dimmed but kept (PRD §9). */
export function JudgmentPicker({
  candidates,
  excludedJudgmentIds,
  conflicts,
  workspaceId,
  navigate,
  onToggle,
}: JudgmentPickerProps) {
  const conflictedIds = new Set(conflicts.flatMap((conflict) => conflict.members.map((m) => m.judgment.id)));
  const rowProps = { excludedJudgmentIds, workspaceId, navigate, onToggle };
  const includedCount = candidates.filter(
    (candidate) => !excludedJudgmentIds.has(candidate.judgment.id),
  ).length;
  return (
    <section className={styles.panel} aria-labelledby="selected-judgments-heading">
      <header className={styles.panelHeader}>
        <h2 id="selected-judgments-heading" className={styles.sectionHeading}>
          04 · SELECTED JUDGMENTS
        </h2>
        <span className={styles.counter} aria-live="polite">
          {includedCount} OF {candidates.length} INCLUDED · DESELECTING KEEPS THE JUDGMENT
        </span>
      </header>
      {candidates.length === 0 ? (
        <p className={styles.emptyJudgments}>
          None selected. Starting from the parent round alone is fine; select details in Marked details to
          carry them forward.
        </p>
      ) : null}
      {conflicts.map((conflict) => (
        <section
          key={conflict.category.id}
          className={styles.conflict}
          aria-label={`Conflict on ${conflict.category.name}`}
        >
          <div className={styles.conflictHeader}>
            <span>◇ CONFLICT · {conflict.category.name.toUpperCase()} · OPPOSITE RATINGS</span>
            <span className={styles.conflictHint}>DESELECT ONE, OR TRY AS SEPARATE ROUNDS</span>
          </div>
          {conflict.members.map((candidate) => (
            <JudgmentRow key={candidate.judgment.id} candidate={candidate} {...rowProps} />
          ))}
        </section>
      ))}
      {candidates
        .filter((candidate) => !conflictedIds.has(candidate.judgment.id))
        .map((candidate) => (
          <JudgmentRow key={candidate.judgment.id} candidate={candidate} {...rowProps} />
        ))}
    </section>
  );
}

// === PRIVATE HELPERS ===

interface JudgmentRowProps {
  candidate: CandidateJudgment;
  excludedJudgmentIds: ReadonlySet<JudgmentId>;
  workspaceId: string;
  navigate: Navigate;
  onToggle(judgmentId: JudgmentId): void;
}

function JudgmentRow({ candidate, excludedJudgmentIds, workspaceId, navigate, onToggle }: JudgmentRowProps) {
  const { judgment, region, category, sourceRound, variant } = candidate;
  const isIncluded = !excludedJudgmentIds.has(judgment.id);
  const title = [
    category?.name ?? "Uncategorised",
    judgment.rating > 0 ? `${judgment.rating}★` : "Unrated",
    judgment.note ? `“${judgment.note}”` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const regionNumber = `M-${String(region.number).padStart(2, "0")}`;
  return (
    <div className={isIncluded ? styles.row : styles.rowExcluded}>
      <Checkbox
        isChecked={isIncluded}
        onCheckedChange={() => onToggle(judgment.id)}
        aria-label={`Include ${regionNumber} ${category?.name ?? "uncategorised"} judgment`}
      />
      <JudgmentCrop variant={variant} brief={sourceRound?.inputs.brief} rect={region.rect} />
      <div className={styles.rowText}>
        <div className={styles.rowTitle}>{title}</div>
        <div className={styles.rowMeta}>
          {regionNumber} ·{" "}
          {variant && sourceRound ? (
            <RouteLink
              to={{ name: "inspect", workspaceId, roundId: sourceRound.id, variantId: variant.id }}
              navigate={navigate}
            >
              {variantLabel(variant)} · {roundLabel(sourceRound)} ↗
            </RouteLink>
          ) : (
            "SOURCE REMOVED"
          )}
          {isIncluded ? "" : " · NOT INCLUDED"}
        </div>
      </div>
      <span className={styles.usage}>{usageLabel(polarityOf(judgment.rating))}</span>
    </div>
  );
}
