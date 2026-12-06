import { StatusMessage } from "@vcr/design-system";
import { useMemo, useRef, useState } from "react";
import { asId, createId, type JudgmentId, type RoundId, type WorkspaceId } from "../../domain/ids";
import type { BatchSize } from "../../domain/studio.types";
import { useJudgmentSelection } from "../../services/judgmentSelection";
import { useStudioMutation } from "../../services/useStudioMutation";
import { useStudioQuery } from "../../services/useStudioQuery";
import { ScreenFrame } from "../../shell/ScreenFrame";
import type { ScreenProps } from "../screen.types";
import { DirectionPanel } from "./DirectionPanel";
import { JudgmentPicker } from "./JudgmentPicker";
import styles from "./newRound.module.css";
import { loadNewRoundData } from "./newRoundData";
import { buildCandidates, findConflicts, toSnapshot } from "./newRoundModel";
import { StartFromPanel } from "./StartFromPanel";

// === PUBLIC API ===

/** Canvas screen: 08 New round. PRD-0001 §8–9. Pinning two variants to compare (§8) is a follow-up. */
export function NewRoundScreen({ route, navigate }: ScreenProps<"newRound">) {
  const workspaceId = asId<WorkspaceId>(route.workspaceId);
  const data = useStudioQuery((repository) => loadNewRoundData(repository, workspaceId), [workspaceId]);
  const selection = useJudgmentSelection(workspaceId);
  const mutation = useStudioMutation();
  // One ID per form: a double click or a retry carries the same ID, so the repository makes one round.
  const newRoundId = useRef(createId<RoundId>()).current;
  const isSubmitting = useRef(false);
  const [parentRoundId, setParentRoundId] = useState(asId<RoundId>(route.roundId));
  const [direction, setDirection] = useState("");
  const [pickedCount, setPickedCount] = useState<BatchSize | null>(null);
  const [excludedJudgmentIds, setExcludedJudgmentIds] = useState<ReadonlySet<JudgmentId>>(new Set());

  const candidates = useMemo(
    () =>
      data.status === "ready"
        ? buildCandidates(selection.selectedJudgmentIds, {
            ...data.value,
            variants: [...data.value.variantsByRoundId.values()].flat(),
          })
        : [],
    [data, selection.selectedJudgmentIds],
  );
  const included = candidates.filter((candidate) => !excludedJudgmentIds.has(candidate.judgment.id));
  const conflicts = useMemo(() => findConflicts(included), [included]);

  if (data.status !== "ready") {
    return (
      <ScreenFrame title="New round" navigate={navigate}>
        {data.status === "loading" ? (
          <p className={styles.hint} role="status">
            Loading…
          </p>
        ) : (
          <StatusMessage code="E-112 · LOAD FAILED" role="alert">
            {data.error.message}
          </StatusMessage>
        )}
      </ScreenFrame>
    );
  }

  const { rounds, variantsByRoundId, workspace } = data.value;
  const parent = rounds.find((round) => round.id === parentRoundId);
  if (!parent) {
    return (
      <ScreenFrame title="New round" navigate={navigate}>
        <StatusMessage code="E-404 · NOT FOUND" role="alert">
          The round to start from was not found in this workspace.
        </StatusMessage>
      </ScreenFrame>
    );
  }
  const count = pickedCount ?? (parent.inputs.requestedCount as BatchSize);
  const nextRoundNumber = Math.max(0, ...rounds.map((round) => round.number)) + 1;

  const generate = async () => {
    if (isSubmitting.current) {
      return;
    }
    isSubmitting.current = true;
    try {
      const created = await mutation.run((repository) =>
        repository.createRound({
          id: newRoundId,
          workspaceId,
          parent: { kind: "round", roundId: parent.id },
          inputs: {
            brief: parent.inputs.brief,
            direction: direction.trim(),
            requestedCount: count,
            selectedJudgments: included.map(toSnapshot),
          },
        }),
      );
      if (!created.ok) {
        return;
      }
      await mutation.run((repository) =>
        repository.updateWorkspace(workspaceId, { lastVisitedRoundId: newRoundId }),
      );
      selection.clear();
      navigate({ name: "sheet", workspaceId: route.workspaceId, roundId: newRoundId });
    } finally {
      isSubmitting.current = false;
    }
  };

  return (
    <ScreenFrame title={`${workspace.name} · new round R${nextRoundNumber}`} navigate={navigate}>
      <div className={styles.layout}>
        <StartFromPanel
          rounds={rounds}
          parent={parent}
          parentVariants={variantsByRoundId.get(parent.id) ?? []}
          nextRoundNumber={nextRoundNumber}
          onParentChange={setParentRoundId}
        />
        <JudgmentPicker
          candidates={candidates}
          excludedJudgmentIds={excludedJudgmentIds}
          conflicts={conflicts}
          workspaceId={route.workspaceId}
          navigate={navigate}
          onToggle={(judgmentId) =>
            setExcludedJudgmentIds((current) => {
              const next = new Set(current);
              next.has(judgmentId) ? next.delete(judgmentId) : next.add(judgmentId);
              return next;
            })
          }
        />
        <DirectionPanel
          direction={direction}
          count={count}
          nextRoundNumber={nextRoundNumber}
          includedJudgmentCount={included.length}
          categoryCount={new Set(included.map((candidate) => candidate.category?.id)).size}
          isSaving={mutation.state.status === "saving"}
          error={mutation.state.status === "failed" ? mutation.state.error : null}
          onDirectionChange={setDirection}
          onCountChange={setPickedCount}
          onGenerate={() => void generate()}
        />
      </div>
    </ScreenFrame>
  );
}
