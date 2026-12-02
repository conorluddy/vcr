import type { RoundId } from "../../domain/ids";
import type { Round } from "../../domain/studio.types";

// === TYPES ===

export type ParentDescription = { kind: "root" } | { kind: "round"; parent: Round } | { kind: "unrecorded" };

export interface LineageEntry {
  round: Round;
  /** 0 for roots and for rounds whose parent was not recorded. */
  depth: number;
  parent: ParentDescription;
  /** Earlier rounds started from the same parent: this round is a sibling direction of each. */
  earlierSiblings: readonly Round[];
  /** The first entry of the group of rounds whose parent was not recorded, where a divider is drawn. */
  isStartOfUnrecordedGroup: boolean;
}

/** How the round a crop came from relates to the round that used it (PRD §8: references are not parentage). */
export type SourceRelation = "same-round" | "parent" | "ancestor" | "other-branch";

// === PUBLIC API ===

/** Depth-first, children by round number: roots first, then rounds whose parent was never recorded. */
export function buildLineage(rounds: readonly Round[]): LineageEntry[] {
  const roundsById = new Map(rounds.map((round) => [round.id, round]));
  const childrenByParentId = groupChildren(rounds, roundsById);
  const describe = (round: Round): ParentDescription => describeParent(round, roundsById);
  const entries: LineageEntry[] = [];
  const visited = new Set<RoundId>();

  const visit = (round: Round, depth: number, isStartOfUnrecordedGroup: boolean) => {
    if (visited.has(round.id)) {
      return;
    }
    visited.add(round.id);
    const siblings = siblingsOf(round, rounds, describe);
    entries.push({
      round,
      depth,
      parent: describe(round),
      earlierSiblings: siblings.filter((sibling) => sibling.number < round.number),
      isStartOfUnrecordedGroup,
    });
    for (const child of childrenByParentId.get(round.id) ?? []) {
      visit(child, depth + 1, false);
    }
  };

  const topLevel = rounds.filter((round) => describe(round).kind !== "round");
  for (const round of topLevel.filter((candidate) => describe(candidate).kind === "root")) {
    visit(round, 0, false);
  }
  const unrecorded = topLevel.filter((candidate) => describe(candidate).kind === "unrecorded");
  for (const [index, round] of unrecorded.entries()) {
    visit(round, 0, index === 0);
  }
  // A cycle in corrupt data would leave rounds unreachable; show them rather than lose them.
  for (const round of rounds.filter((candidate) => !visited.has(candidate.id))) {
    visit(round, 0, false);
  }
  return entries;
}

export function relationOfSource(
  rounds: readonly Round[],
  round: Round,
  sourceRoundId: RoundId,
): SourceRelation {
  if (sourceRoundId === round.id) {
    return "same-round";
  }
  if (round.parent.kind === "round" && round.parent.roundId === sourceRoundId) {
    return "parent";
  }
  return ancestorIdsOf(rounds, round).has(sourceRoundId) ? "ancestor" : "other-branch";
}

// === PRIVATE HELPERS ===

function describeParent(round: Round, roundsById: ReadonlyMap<RoundId, Round>): ParentDescription {
  if (round.parent.kind === "root") {
    return { kind: "root" };
  }
  if (round.parent.kind === "round") {
    const parent = roundsById.get(round.parent.roundId);
    if (parent) {
      return { kind: "round", parent };
    }
  }
  return { kind: "unrecorded" };
}

function groupChildren(
  rounds: readonly Round[],
  roundsById: ReadonlyMap<RoundId, Round>,
): Map<RoundId, Round[]> {
  const childrenByParentId = new Map<RoundId, Round[]>();
  for (const round of rounds) {
    const parent = describeParent(round, roundsById);
    if (parent.kind === "round") {
      childrenByParentId.set(parent.parent.id, [...(childrenByParentId.get(parent.parent.id) ?? []), round]);
    }
  }
  return childrenByParentId;
}

function siblingsOf(
  round: Round,
  rounds: readonly Round[],
  describe: (round: Round) => ParentDescription,
): Round[] {
  const parent = describe(round);
  if (parent.kind !== "round") {
    return [];
  }
  return rounds.filter((candidate) => {
    const candidateParent = describe(candidate);
    return (
      candidate.id !== round.id &&
      candidateParent.kind === "round" &&
      candidateParent.parent.id === parent.parent.id
    );
  });
}

function ancestorIdsOf(rounds: readonly Round[], round: Round): Set<RoundId> {
  const roundsById = new Map(rounds.map((candidate) => [candidate.id, candidate]));
  const ancestorIds = new Set<RoundId>();
  let current: Round | undefined = round;
  while (current?.parent.kind === "round" && !ancestorIds.has(current.parent.roundId)) {
    ancestorIds.add(current.parent.roundId);
    current = roundsById.get(current.parent.roundId);
  }
  return ancestorIds;
}
