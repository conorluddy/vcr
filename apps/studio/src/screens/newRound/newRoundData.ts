import type { WorkspaceId } from "../../domain/ids";
import { type Result, succeed } from "../../domain/result";
import type { Category, Judgment, Region, Workspace } from "../../domain/studio.types";
import type { StudioRepository } from "../../storage/storage.types";
import { loadRoundsWithVariants, type RoundsWithVariants } from "../history/roundsWithVariants";

// === TYPES ===

export interface NewRoundData extends RoundsWithVariants {
  workspace: Workspace;
  categories: readonly Category[];
  judgments: readonly Judgment[];
  regions: readonly Region[];
}

// === PUBLIC API ===

export async function loadNewRoundData(
  repository: StudioRepository,
  workspaceId: WorkspaceId,
): Promise<Result<NewRoundData>> {
  const [workspace, rounds, categories, judgments, regions] = await Promise.all([
    repository.getWorkspace(workspaceId),
    loadRoundsWithVariants(repository, workspaceId),
    repository.listCategories(workspaceId),
    repository.listJudgments({ workspaceId }),
    repository.listRegions({ workspaceId }),
  ]);
  if (!workspace.ok) {
    return workspace;
  }
  if (!rounds.ok) {
    return rounds;
  }
  if (!categories.ok) {
    return categories;
  }
  if (!judgments.ok) {
    return judgments;
  }
  if (!regions.ok) {
    return regions;
  }
  return succeed({
    ...rounds.value,
    workspace: workspace.value,
    categories: categories.value,
    judgments: judgments.value,
    regions: regions.value,
  });
}
