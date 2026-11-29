import type {
  AssetId,
  CategoryId,
  JudgmentId,
  RegionId,
  RoundId,
  VariantId,
  WorkspaceId,
} from "../domain/ids";
import type { Result } from "../domain/result";
import type {
  Asset,
  Brief,
  Category,
  Judgment,
  Region,
  RegionRect,
  Round,
  RoundInputs,
  RoundParent,
  Variant,
  VariantGeneration,
  Workspace,
} from "../domain/studio.types";

// The storage contract the screens program against. Every method resolves to a Result; none throws or rejects.

// === OBSERVABLE SIDE EFFECTS ===

export type RecordKind = "workspace" | "round" | "variant" | "region" | "judgment" | "category" | "asset";

export interface Change {
  action: "created" | "updated" | "deleted";
  record: RecordKind;
  id: string;
}

/** What a write returns: the result, what it touched, and anything worth telling the person. */
export interface Mutation<T> {
  data: T;
  changes: readonly Change[];
  warnings: readonly string[];
}

// === INPUTS ===

export interface WorkspaceSummary {
  id: WorkspaceId;
  name: string;
  updatedAt: string;
  lastVisitedRoundId: RoundId | null;
  roundCount: number;
}

export interface NewWorkspace {
  id: WorkspaceId;
  name: string;
  brief: Brief;
}

export type WorkspaceEdit = Partial<
  Pick<Workspace, "name" | "brief" | "categoryOrder" | "lastVisitedRoundId">
>;

export interface NewRound {
  /** Chosen by the caller so a retried launch carries the same ID and never makes a second batch. */
  id: RoundId;
  workspaceId: WorkspaceId;
  name?: string | null;
  parent: RoundParent;
  inputs: RoundInputs;
}

export interface RoundWithVariants {
  round: Round;
  variants: readonly Variant[];
}

export interface NewRegion {
  id: RegionId;
  variantId: VariantId;
  rect: RegionRect;
  elementLabel: string | null;
}

/** Everything needed to undo a region deletion with `restoreRegion`. */
export interface DeletedRegion {
  region: Region;
  judgments: readonly Judgment[];
}

/** workspaceId comes from the region. A judgment needs a rating, a note or both; delete it to clear it. */
export interface NewJudgment {
  id: JudgmentId;
  regionId: RegionId;
  categoryId: CategoryId | null;
  rating: Judgment["rating"];
  note: string | null;
}

export interface StoredAssetBlob {
  asset: Asset;
  blob: Blob;
}

/** A whole workspace written in one transaction, for legacy import. */
export interface WorkspaceBundle {
  workspace: Workspace;
  categories: readonly Category[];
  rounds: readonly Round[];
  variants: readonly Variant[];
  regions: readonly Region[];
  judgments: readonly Judgment[];
  assets: readonly StoredAssetBlob[];
}

// === REPOSITORY ===

export interface StudioRepository {
  listWorkspaces(): Promise<Result<readonly WorkspaceSummary[]>>;
  /** Creates the workspace with the default four categories. Idempotent by ID. */
  ensureWorkspace(input: NewWorkspace): Promise<Result<Mutation<Workspace>>>;
  getWorkspace(id: WorkspaceId): Promise<Result<Workspace>>;
  updateWorkspace(id: WorkspaceId, edit: WorkspaceEdit): Promise<Result<Mutation<Workspace>>>;

  /** Assigns the next number and reserves pending variants atomically. Idempotent by round ID. */
  createRound(input: NewRound): Promise<Result<Mutation<RoundWithVariants>>>;
  listRounds(workspaceId: WorkspaceId): Promise<Result<readonly Round[]>>;
  getRound(id: RoundId): Promise<Result<Round>>;
  /** Names or renames a round; null clears the name. Its inputs and lineage never change. */
  renameRound(id: RoundId, name: string | null): Promise<Result<Mutation<Round>>>;

  listVariants(roundId: RoundId): Promise<Result<readonly Variant[]>>;
  /** A done variant never leaves done: repeating the same completion is a no-op, anything else is rejected. */
  updateVariantGeneration(id: VariantId, generation: VariantGeneration): Promise<Result<Mutation<Variant>>>;

  /** Creates or edits a region; a new one gets the next workspace-wide number, an existing one keeps its own. */
  saveRegion(input: NewRegion): Promise<Result<Mutation<Region>>>;
  /** Removes the region and its judgments, returning what `restoreRegion` needs. */
  deleteRegion(id: RegionId): Promise<Result<Mutation<DeletedRegion>>>;
  restoreRegion(deleted: DeletedRegion): Promise<Result<Mutation<Region>>>;
  listRegions(
    query: { workspaceId: WorkspaceId } | { variantId: VariantId },
  ): Promise<Result<readonly Region[]>>;

  /** Touches only the judgment it names. */
  saveJudgment(input: NewJudgment): Promise<Result<Mutation<Judgment>>>;
  deleteJudgment(id: JudgmentId): Promise<Result<Mutation<Judgment>>>;
  listJudgments(
    query: { workspaceId: WorkspaceId } | { regionId: RegionId },
  ): Promise<Result<readonly Judgment[]>>;

  /** New categories join the end of the workspace's order. Archive is `isArchived`; rename keeps the ID. */
  saveCategory(category: Category): Promise<Result<Mutation<Category>>>;
  /** In the workspace's category order, archived ones included. */
  listCategories(workspaceId: WorkspaceId): Promise<Result<readonly Category[]>>;

  putAssetBlob(asset: Asset, blob: Blob): Promise<Result<Mutation<Asset>>>;
  getAssetBlob(id: AssetId): Promise<Result<StoredAssetBlob>>;

  /** Writes a whole workspace unless its ID already exists, so re-running an import duplicates nothing. */
  importWorkspaceBundle(bundle: WorkspaceBundle): Promise<Result<Mutation<{ wasImported: boolean }>>>;
}
