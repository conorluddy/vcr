import { Button, Tag } from "@vcr/design-system";
import type { RoundId } from "../../domain/ids";
import { polarityOf } from "../../domain/polarity";
import type { JudgmentSnapshot, Round, Variant } from "../../domain/studio.types";
import { RouteLink } from "../../routing/RouteLink";
import type { Navigate } from "../../routing/useRoute";
import { formatDayMonthTime } from "./formatDate";
import styles from "./history.module.css";
import { JudgmentCrop } from "./JudgmentCrop";
import { type LineageEntry, relationOfSource, type SourceRelation } from "./lineage";
import { roundLabel, roundLabelWithName, variantLabel } from "./roundsWithVariants";

// === PUBLIC API ===

export interface InputSummaryProps {
  entry: LineageEntry;
  rounds: readonly Round[];
  variantsByRoundId: ReadonlyMap<RoundId, readonly Variant[]>;
  workspaceId: string;
  navigate: Navigate;
}

/** What a round was started with, as committed: the snapshot, not today's wording of notes and categories. */
export function InputSummary({ entry, rounds, variantsByRoundId, workspaceId, navigate }: InputSummaryProps) {
  const { round } = entry;
  const { inputs } = round;
  const sheetRoute = { name: "sheet", workspaceId, roundId: round.id } as const;
  return (
    <section className={styles.summary} aria-label={`${roundLabel(round)} input summary`}>
      <header className={styles.summaryHeader}>
        <span className={styles.summaryTitle}>{roundLabel(round)} · INPUT SUMMARY</span>
        <span className={styles.summaryStamp}>SNAPSHOT · {formatDayMonthTime(round.createdAt)}</span>
      </header>
      <div className={styles.summaryBody}>
        <dl className={styles.facts}>
          <dt>STARTED FROM</dt>
          <dd>
            {entry.parent.kind === "round" ? (
              <RouteLink
                to={{ name: "sheet", workspaceId, roundId: entry.parent.parent.id }}
                navigate={navigate}
              >
                {roundLabelWithName(entry.parent.parent)} ↗
              </RouteLink>
            ) : entry.parent.kind === "root" ? (
              "Nothing: a first round"
            ) : (
              "Parent not recorded"
            )}
          </dd>
          <dt>DIRECTION</dt>
          <dd>{inputs.direction || "None given"}</dd>
          <dt>FIXED</dt>
          <dd>
            {inputs.brief.requiredCopy.length} copy lines · {inputs.brief.canvas.widthPx} ×{" "}
            {inputs.brief.canvas.heightPx} PX
          </dd>
          <dt>COUNT</dt>
          <dd className={styles.mono}>{inputs.requestedCount}</dd>
        </dl>
        <h3 className={styles.judgmentsHeading}>
          JUDGMENTS SENT · {String(inputs.selectedJudgments.length).padStart(2, "0")}
        </h3>
        {inputs.selectedJudgments.length === 0 ? (
          <p className={styles.quiet}>None. This round started from its parent alone.</p>
        ) : (
          <ul className={styles.judgmentList}>
            {inputs.selectedJudgments.map((snapshot) => (
              <SentJudgment
                key={snapshot.judgmentId}
                snapshot={snapshot}
                round={round}
                rounds={rounds}
                variantsByRoundId={variantsByRoundId}
                workspaceId={workspaceId}
                navigate={navigate}
              />
            ))}
          </ul>
        )}
      </div>
      <footer className={styles.summaryActions}>
        <Button
          variant="secondary"
          onClick={() => navigate({ name: "newRound", workspaceId, roundId: round.id })}
        >
          {`New round from ${roundLabel(round)}`}
        </Button>
        <Button glyph="→" onClick={() => navigate(sheetRoute)}>
          Open sheet
        </Button>
      </footer>
    </section>
  );
}

// === PRIVATE HELPERS ===

interface SentJudgmentProps {
  snapshot: JudgmentSnapshot;
  round: Round;
  rounds: readonly Round[];
  variantsByRoundId: ReadonlyMap<RoundId, readonly Variant[]>;
  workspaceId: string;
  navigate: Navigate;
}

function SentJudgment({
  snapshot,
  round,
  rounds,
  variantsByRoundId,
  workspaceId,
  navigate,
}: SentJudgmentProps) {
  const { source } = snapshot;
  const sourceRound = rounds.find((candidate) => candidate.id === source.roundId);
  const variant = variantsByRoundId
    .get(source.roundId)
    ?.find((candidate) => candidate.id === source.variantId);
  const relation = relationOfSource(rounds, round, source.roundId);
  const category = snapshot.category?.name ?? "Uncategorised";
  const note = snapshot.note ? ` · “${snapshot.note}”` : "";
  return (
    <li className={styles.sentJudgment}>
      <JudgmentCrop variant={variant} brief={sourceRound?.inputs.brief} rect={source.rect} widthPx={60} />
      <div className={styles.sentText}>
        <div className={styles.sentTitle}>{`${polarityMark(snapshot)} ${category}${note}`}</div>
        <div className={styles.sentMeta}>
          {variant ? (
            <RouteLink
              to={{ name: "inspect", workspaceId, roundId: source.roundId, variantId: source.variantId }}
              navigate={navigate}
              aria-label={`Inspect ${variantLabel(variant)} in ${sourceRound ? roundLabel(sourceRound) : "its round"}`}
            >
              {variantLabel(variant)} · {sourceRound ? roundLabel(sourceRound) : "ROUND REMOVED"} ·{" "}
              {describeRelation(relation)} ↗
            </RouteLink>
          ) : (
            "VARIANT NO LONGER EXISTS · SHOWN AS SENT"
          )}
        </div>
      </div>
      {relation === "other-branch" ? <Tag>REFERENCE</Tag> : null}
    </li>
  );
}

function polarityMark(snapshot: JudgmentSnapshot): string {
  const polarity = polarityOf(snapshot.rating);
  const sign = polarity === "negative" ? "−" : polarity === "positive" ? "+" : "○";
  return polarity === "unrated" ? `${sign} Unrated` : `${sign} ${snapshot.rating}★`;
}

function describeRelation(relation: SourceRelation): string {
  const descriptions: Record<SourceRelation, string> = {
    "same-round": "THIS ROUND",
    parent: "PARENT ROUND",
    ancestor: "EARLIER IN THIS BRANCH",
    "other-branch": "REFERENCE FROM ANOTHER BRANCH",
  };
  return descriptions[relation];
}
