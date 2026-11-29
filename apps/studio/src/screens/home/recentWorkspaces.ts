import { fail, type Result, succeed } from "../../domain/result";
import type { Route } from "../../routing/route.types";
import type { StudioRepository, WorkspaceSummary } from "../../storage/storage.types";

// === PUBLIC API ===

export function sortMostRecentFirst(workspaces: readonly WorkspaceSummary[]): readonly WorkspaceSummary[] {
  return [...workspaces].sort((first, second) => second.updatedAt.localeCompare(first.updatedAt));
}

/**
 * Where opening a workspace goes: its last visited round, else its latest round.
 * A workspace with no rounds fails with a message; opening the brief prefilled is deferred.
 */
export async function openWorkspace(
  repository: StudioRepository,
  workspace: WorkspaceSummary,
): Promise<Result<Extract<Route, { name: "sheet" }>>> {
  if (workspace.lastVisitedRoundId) {
    return succeed({ name: "sheet", workspaceId: workspace.id, roundId: workspace.lastVisitedRoundId });
  }
  const rounds = await repository.listRounds(workspace.id);
  if (!rounds.ok) {
    return rounds;
  }
  const latest = rounds.value.reduce<(typeof rounds.value)[number] | null>(
    (best, round) => (best === null || round.number > best.number ? round : best),
    null,
  );
  if (!latest) {
    return fail("not-found", `${workspace.name} has no rounds yet, so there is no sheet to open.`);
  }
  return succeed({ name: "sheet", workspaceId: workspace.id, roundId: latest.id });
}

export function describeLastActivity(isoTimestamp: string, now: Date = new Date()): string {
  const elapsedMs = now.getTime() - new Date(isoTimestamp).getTime();
  const minutes = Math.floor(elapsedMs / 60_000);
  if (minutes < 1) {
    return "JUST NOW";
  }
  if (minutes < 60) {
    return `${minutes} MIN AGO`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} H AGO`;
  }
  const days = Math.floor(hours / 24);
  return days < 30 ? `${days} D AGO` : new Date(isoTimestamp).toISOString().slice(0, 10);
}
