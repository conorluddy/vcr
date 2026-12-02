import { Tag } from "@vcr/design-system";
import type { RoundId } from "../../domain/ids";
import type { Variant } from "../../domain/studio.types";
import { formatDayMonth } from "./formatDate";
import styles from "./history.module.css";
import type { LineageEntry, ParentDescription } from "./lineage";
import { roundLabel } from "./roundsWithVariants";

// === PUBLIC API ===

export interface LineageListProps {
  entries: readonly LineageEntry[];
  variantsByRoundId: ReadonlyMap<RoundId, readonly Variant[]>;
  markCountByRoundId: ReadonlyMap<RoundId, number>;
  currentRoundId: RoundId | null;
  selectedRoundId: RoundId | null;
  onSelect(roundId: RoundId): void;
}

/** The indented tree. Each round is one button: selecting it shows its input summary beside the tree. */
export function LineageList({
  entries,
  variantsByRoundId,
  markCountByRoundId,
  currentRoundId,
  selectedRoundId,
  onSelect,
}: LineageListProps) {
  return (
    <ul className={styles.lineage} aria-label="Rounds, indented under the round each started from">
      {entries.map((entry) => {
        const { round } = entry;
        const isSelected = round.id === selectedRoundId;
        const variants = variantsByRoundId.get(round.id) ?? [];
        return (
          <li key={round.id} className={entry.isStartOfUnrecordedGroup ? styles.unrecordedStart : undefined}>
            <button
              type="button"
              className={isSelected ? styles.roundRowSelected : styles.roundRow}
              style={{ paddingLeft: 18 + entry.depth * 28 }}
              aria-current={isSelected ? "true" : undefined}
              onClick={() => onSelect(round.id)}
            >
              <span className={styles.branchGlyph} aria-hidden="true">
                {entry.depth > 0 ? "└" : "■"}
              </span>
              <span className={styles.roundNumber}>{roundLabel(round)}</span>
              <span className={round.name ? styles.roundName : styles.roundNameEmpty}>
                {round.name ?? "Unnamed"}
              </span>
              {round.id === currentRoundId ? <Tag variant="solid">CURRENT</Tag> : null}
              <span className={styles.roundMeta}>
                {describeRound(entry, variants, markCountByRoundId.get(round.id) ?? 0)}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// === PRIVATE HELPERS ===

function describeRound(entry: LineageEntry, variants: readonly Variant[], markCount: number): string {
  const sentCount = entry.round.inputs.selectedJudgments.length;
  const parts = [
    describeParent(entry.parent),
    ...(entry.earlierSiblings.length > 0
      ? [`SIBLING OF ${entry.earlierSiblings.map(roundLabel).join(", ")}`]
      : []),
    describeProgress(variants),
    // ◆ means marks everywhere in the studio; judgments sent into the round are named, not glyphed.
    `◆ ${String(markCount).padStart(2, "0")}`,
    ...(sentCount > 0 ? [`${String(sentCount).padStart(2, "0")} SENT`] : []),
    formatDayMonth(entry.round.createdAt),
  ];
  return parts.join(" · ");
}

function describeParent(parent: ParentDescription): string {
  if (parent.kind === "root") {
    return "ROOT";
  }
  return parent.kind === "round" ? `FROM ${roundLabel(parent.parent)}` : "PARENT NOT RECORDED";
}

function describeProgress(variants: readonly Variant[]): string {
  const failedCount = variants.filter((variant) => variant.generation.status === "failed").length;
  const doneCount = variants.filter((variant) => variant.generation.status === "done").length;
  const pendingCount = variants.length - failedCount - doneCount;
  if (failedCount === 0 && pendingCount === 0) {
    return `${variants.length} DESIGNS`;
  }
  const detail = [`${doneCount} DONE`, ...(failedCount > 0 ? [`${failedCount} FAILED`] : [])];
  return `${variants.length} DESIGNS (${detail.join(", ")})`;
}
