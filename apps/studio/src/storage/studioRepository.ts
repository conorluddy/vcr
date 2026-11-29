import { createId } from "../domain/ids";
import { type Result, succeed } from "../domain/result";
import * as annotations from "./annotationOperations";
import { openStudioDatabase } from "./openDatabase";
import type { RepositoryContext } from "./repositoryContext";
import * as rounds from "./roundOperations";
import type { StudioRepository } from "./storage.types";
import * as workspaces from "./workspaceOperations";

// === PUBLIC API ===

export interface RepositoryOptions {
  factory?: IDBFactory | undefined;
  now?: () => string;
  newId?: RepositoryContext["newId"];
}

/** Opens the `vcr-studio` database and returns the repository over it. Fails with `storage-unavailable` if it cannot. */
export async function createStudioRepository(
  options: RepositoryOptions = {},
): Promise<Result<StudioRepository>> {
  const opened = await openStudioDatabase(options.factory);
  if (!opened.ok) {
    return opened;
  }
  const context: RepositoryContext = {
    database: opened.value,
    now: options.now ?? (() => new Date().toISOString()),
    newId: options.newId ?? createId,
  };
  return succeed(bindRepository(context));
}

// === HELPERS ===

function bindRepository(context: RepositoryContext): StudioRepository {
  return {
    listWorkspaces: () => workspaces.listWorkspaces(context),
    ensureWorkspace: (input) => workspaces.ensureWorkspace(context, input),
    getWorkspace: (id) => workspaces.getWorkspace(context, id),
    updateWorkspace: (id, edit) => workspaces.updateWorkspace(context, id, edit),
    createRound: (input) => rounds.createRound(context, input),
    listRounds: (workspaceId) => rounds.listRounds(context, workspaceId),
    getRound: (id) => rounds.getRound(context, id),
    renameRound: (id, name) => rounds.renameRound(context, id, name),
    listVariants: (roundId) => rounds.listVariants(context, roundId),
    updateVariantGeneration: (id, generation) => rounds.updateVariantGeneration(context, id, generation),
    saveRegion: (input) => annotations.saveRegion(context, input),
    deleteRegion: (id) => annotations.deleteRegion(context, id),
    restoreRegion: (deleted) => annotations.restoreRegion(context, deleted),
    listRegions: (query) => annotations.listRegions(context, query),
    saveJudgment: (input) => annotations.saveJudgment(context, input),
    deleteJudgment: (id) => annotations.deleteJudgment(context, id),
    listJudgments: (query) => annotations.listJudgments(context, query),
    saveCategory: (category) => workspaces.saveCategory(context, category),
    listCategories: (workspaceId) => workspaces.listCategories(context, workspaceId),
    putAssetBlob: (asset, blob) => workspaces.putAssetBlob(context, asset, blob),
    getAssetBlob: (id) => workspaces.getAssetBlob(context, id),
    importWorkspaceBundle: (bundle) => workspaces.importWorkspaceBundle(context, bundle),
  };
}
