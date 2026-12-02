import type { AssetId, CategoryId, WorkspaceId } from "../domain/ids";
import type { Result } from "../domain/result";
import type { Asset, Category, Workspace } from "../domain/studio.types";
import { DEFAULT_CATEGORIES } from "./defaultCategories";
import { changed, type RepositoryContext } from "./repositoryContext";
import type {
  Change,
  Mutation,
  NewWorkspace,
  StoredAssetBlob,
  WorkspaceBundle,
  WorkspaceEdit,
  WorkspaceSummary,
} from "./storage.types";
import {
  getAllByIndex,
  getRecord,
  putRecord,
  reject,
  request,
  requireRecord,
  runTransaction,
} from "./transaction";

// === PUBLIC API ===

export function listWorkspaces(context: RepositoryContext): Promise<Result<readonly WorkspaceSummary[]>> {
  return runTransaction(context.database, ["workspaces", "rounds"], "readonly", async (tx) => {
    const workspaces = await request(tx.objectStore("workspaces").getAll() as IDBRequest<Workspace[]>);
    const summaries = await Promise.all(
      workspaces.map(async (workspace): Promise<WorkspaceSummary> => {
        const roundCount = await request(tx.objectStore("rounds").index("workspaceId").count(workspace.id));
        return {
          id: workspace.id,
          name: workspace.name,
          updatedAt: workspace.updatedAt,
          lastVisitedRoundId: workspace.lastVisitedRoundId,
          roundCount,
        };
      }),
    );
    return summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  });
}

export function ensureWorkspace(
  context: RepositoryContext,
  input: NewWorkspace,
): Promise<Result<Mutation<Workspace>>> {
  return runTransaction(context.database, ["workspaces", "categories"], "readwrite", async (tx) => {
    const existing = await getRecord<Workspace>(tx, "workspaces", input.id);
    if (existing) {
      return { data: existing, changes: [], warnings: [] };
    }
    if (input.name.trim() === "") {
      reject("invalid-input", "A workspace needs a name.");
    }
    const timestamp = context.now();
    const categories = DEFAULT_CATEGORIES.map(
      (definition): Category => ({
        id: context.newId<CategoryId>(),
        workspaceId: input.id,
        name: definition.name,
        guidance: definition.guidance,
        isArchived: false,
      }),
    );
    const workspace: Workspace = {
      id: input.id,
      name: input.name.trim(),
      brief: input.brief,
      categoryOrder: categories.map((category) => category.id),
      createdAt: timestamp,
      updatedAt: timestamp,
      lastVisitedRoundId: null,
    };
    await putRecord(tx, "workspaces", workspace);
    for (const category of categories) {
      await putRecord(tx, "categories", category);
    }
    const changes = [
      changed("created", "workspace", workspace.id),
      ...categories.map((category) => changed("created", "category", category.id)),
    ];
    return { data: workspace, changes, warnings: [] };
  });
}

export function getWorkspace(context: RepositoryContext, id: WorkspaceId): Promise<Result<Workspace>> {
  return runTransaction(context.database, ["workspaces"], "readonly", (tx) =>
    requireRecord<Workspace>(tx, "workspaces", id, "workspace"),
  );
}

export function updateWorkspace(
  context: RepositoryContext,
  id: WorkspaceId,
  edit: WorkspaceEdit,
): Promise<Result<Mutation<Workspace>>> {
  return runTransaction(context.database, ["workspaces"], "readwrite", async (tx) => {
    const current = await requireRecord<Workspace>(tx, "workspaces", id, "workspace");
    const updated: Workspace = { ...current, ...edit, updatedAt: context.now() };
    await putRecord(tx, "workspaces", updated);
    return { data: updated, changes: [changed("updated", "workspace", id)], warnings: [] };
  });
}

export function saveCategory(
  context: RepositoryContext,
  category: Category,
): Promise<Result<Mutation<Category>>> {
  return runTransaction(context.database, ["workspaces", "categories"], "readwrite", async (tx) => {
    if (category.name.trim() === "") {
      reject("invalid-input", "A category needs a name.");
    }
    const workspace = await requireRecord<Workspace>(tx, "workspaces", category.workspaceId, "workspace");
    const existing = await getRecord<Category>(tx, "categories", category.id);
    if (existing && existing.workspaceId !== category.workspaceId) {
      reject("invalid-input", `Category ${category.id} belongs to another workspace and cannot be moved.`);
    }
    await putRecord(tx, "categories", { ...category, name: category.name.trim() });
    if (existing) {
      return { data: category, changes: [changed("updated", "category", category.id)], warnings: [] };
    }
    const joined: Workspace = {
      ...workspace,
      categoryOrder: [...workspace.categoryOrder, category.id],
      updatedAt: context.now(),
    };
    await putRecord(tx, "workspaces", joined);
    return {
      data: category,
      changes: [changed("created", "category", category.id), changed("updated", "workspace", workspace.id)],
      warnings: [],
    };
  });
}

export function listCategories(
  context: RepositoryContext,
  workspaceId: WorkspaceId,
): Promise<Result<readonly Category[]>> {
  return runTransaction(context.database, ["workspaces", "categories"], "readonly", async (tx) => {
    const workspace = await requireRecord<Workspace>(tx, "workspaces", workspaceId, "workspace");
    const categories = await getAllByIndex<Category>(tx, "categories", "workspaceId", workspaceId);
    const position = (id: CategoryId) => {
      const index = workspace.categoryOrder.indexOf(id);
      return index === -1 ? Number.MAX_SAFE_INTEGER : index;
    };
    return categories.sort((a, b) => position(a.id) - position(b.id));
  });
}

export async function putAssetBlob(
  context: RepositoryContext,
  asset: Asset,
  blob: Blob,
): Promise<Result<Mutation<Asset>>> {
  const content = await readContent(blob);
  return runTransaction(context.database, ["assets", "assetBlobs"], "readwrite", async (tx) => {
    const existing = await getRecord<Asset>(tx, "assets", asset.id);
    await putRecord(tx, "assets", asset);
    await request(tx.objectStore("assetBlobs").put(content, asset.id));
    return {
      data: asset,
      changes: [changed(existing ? "updated" : "created", "asset", asset.id)],
      warnings: [],
    };
  });
}

export function getAssetBlob(context: RepositoryContext, id: AssetId): Promise<Result<StoredAssetBlob>> {
  return runTransaction(context.database, ["assets", "assetBlobs"], "readonly", async (tx) => {
    const asset = await requireRecord<Asset>(tx, "assets", id, "asset");
    const content = (await request(tx.objectStore("assetBlobs").get(id))) as StoredContent | undefined;
    if (!content) {
      reject("not-found", `Asset ${id} has a record but no content. Upload the file again.`);
    }
    return { asset, blob: new Blob([content.bytes], { type: content.mimeType }) };
  });
}

export async function importWorkspaceBundle(
  context: RepositoryContext,
  bundle: WorkspaceBundle,
): Promise<Result<Mutation<{ wasImported: boolean }>>> {
  const stores = [
    "workspaces",
    "rounds",
    "variants",
    "regions",
    "judgments",
    "categories",
    "assets",
    "assetBlobs",
  ] as const;
  const contents = await Promise.all(bundle.assets.map((stored) => readContent(stored.blob)));
  return runTransaction(context.database, stores, "readwrite", async (tx) => {
    if (await getRecord(tx, "workspaces", bundle.workspace.id)) {
      return {
        data: { wasImported: false },
        changes: [],
        warnings: [`Workspace ${bundle.workspace.id} already exists, so it was left as it is.`],
      };
    }
    const changes: Change[] = [changed("created", "workspace", bundle.workspace.id)];
    const writes: [(typeof stores)[number], { id: string }[], Change["record"]][] = [
      ["workspaces", [bundle.workspace], "workspace"],
      ["categories", [...bundle.categories], "category"],
      ["rounds", [...bundle.rounds], "round"],
      ["variants", [...bundle.variants], "variant"],
      ["regions", [...bundle.regions], "region"],
      ["judgments", [...bundle.judgments], "judgment"],
      ["assets", bundle.assets.map((stored) => stored.asset), "asset"],
    ];
    for (const [store, records, kind] of writes) {
      for (const record of records) {
        await putRecord(tx, store, record);
        if (store !== "workspaces") {
          changes.push(changed("created", kind, record.id));
        }
      }
    }
    for (const [index, stored] of bundle.assets.entries()) {
      await request(tx.objectStore("assetBlobs").put(contents[index], stored.asset.id));
    }
    return { data: { wasImported: true }, changes, warnings: [] };
  });
}

// === HELPERS ===

/** Blobs are stored as bytes plus type: every IndexedDB implementation clones those, not all clone Blob. */
interface StoredContent {
  bytes: ArrayBuffer;
  mimeType: string;
}

async function readContent(blob: Blob): Promise<StoredContent> {
  return { bytes: await blob.arrayBuffer(), mimeType: blob.type };
}
