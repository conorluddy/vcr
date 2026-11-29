import { Select, Tag } from "@vcr/design-system";
import type { RoundId } from "../../domain/ids";
import type { Round, Variant } from "../../domain/studio.types";
import { formatDayMonth } from "../history/formatDate";
import type { ParentDescription } from "../history/lineage";
import { roundLabel, roundLabelWithName } from "../history/roundsWithVariants";
import styles from "./newRound.module.css";

// === PUBLIC API ===

export interface StartFromPanelProps {
  rounds: readonly Round[];
  parent: Round;
  parentVariants: readonly Variant[];
  nextRoundNumber: number;
  onParentChange(roundId: RoundId): void;
}

/** Steps 01 to 03: the parent round (changeable), the brief it carries, and the inputs fixed in every design. */
export function StartFromPanel({
  rounds,
  parent,
  parentVariants,
  nextRoundNumber,
  onParentChange,
}: StartFromPanelProps) {
  const { brief } = parent.inputs;
  const optionLabels = rounds.map(roundLabelWithName);
  return (
    <section className={styles.panelStack} aria-label="Starting point">
      <h2 className={styles.sectionHeading}>01 · START FROM</h2>
      <div className={styles.parentCard}>
        <div className={styles.parentSummary}>
          <span className={styles.parentName}>{roundLabelWithName(parent)}</span>
          <span className={styles.rowMeta}>
            {describeParent(parent, rounds)} · {parentVariants.length} DESIGNS ·{" "}
            {formatDayMonth(parent.createdAt)}
          </span>
        </div>
        <Select
          label="Start from round"
          options={optionLabels}
          value={roundLabelWithName(parent)}
          onValueChange={(label) => {
            const chosen = rounds[optionLabels.indexOf(label)];
            if (chosen) {
              onParentChange(chosen.id);
            }
          }}
        />
      </div>
      <p className={styles.hint}>
        R{nextRoundNumber} will sit under {roundLabel(parent)} in history. Starting from a parent alone is
        valid.
      </p>
      <h2 className={styles.sectionHeadingRuled}>02 · INHERITED BRIEF</h2>
      <p className={styles.briefText}>{brief.direction || "No brief direction recorded."}</p>
      <h2 className={styles.sectionHeadingRuled}>03 · FIXED INPUTS</h2>
      <ul className={styles.fixedList}>
        {brief.requiredCopy.map((line, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: copy lines are ordered and may repeat.
          <li key={`${index}-${line}`}>
            <span className={styles.fixedText}>{line}</span>
            <Tag variant="solid">FIXED</Tag>
          </li>
        ))}
        <li>
          <span className={styles.mono}>
            {brief.canvas.widthPx} × {brief.canvas.heightPx} PX
          </span>
          <Tag variant="solid">FIXED</Tag>
        </li>
        {brief.assets.map((asset) => (
          <li key={asset.assetId}>
            <span>Asset {asset.assetId.slice(0, 8)}</span>
            <Tag variant={asset.role === "fixed" ? "solid" : "outline"}>{asset.role.toUpperCase()}</Tag>
          </li>
        ))}
      </ul>
    </section>
  );
}

// === PRIVATE HELPERS ===

function describeParent(round: Round, rounds: readonly Round[]): string {
  const description: ParentDescription =
    round.parent.kind === "round"
      ? (() => {
          const parentRoundId = round.parent.roundId;
          const found = rounds.find((candidate) => candidate.id === parentRoundId);
          return found ? { kind: "round", parent: found } : { kind: "unrecorded" };
        })()
      : round.parent.kind === "root"
        ? { kind: "root" }
        : { kind: "unrecorded" };
  if (description.kind === "round") {
    return `FROM ${roundLabel(description.parent)}`;
  }
  return description.kind === "root" ? "ROOT" : "PARENT NOT RECORDED";
}
