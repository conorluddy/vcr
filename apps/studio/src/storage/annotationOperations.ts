import type { CategoryId, JudgmentId, RegionId, VariantId, WorkspaceId } from "../domain/ids";
import type { Result } from "../domain/result";
import type { Judgment, Region, RegionRect, Round, Variant } from "../domain/studio.types";
import { changed, type RepositoryContext } from "./repositoryContext";
import type { DeletedRegion, Mutation, NewJudgment, NewRegion } from "./storage.types";
import {
  getAllByIndex,
  getRecord,
  nextCounterValue,
  putRecord,
  reject,
  request,
  requireRecord,
  runTransaction,
} from "./transaction";

// === REGIONS ===

export function saveRegion(context: RepositoryContext, input: NewRegion): Promise<Result<Mutation<Region>>> {
  return runTransaction(
    context.database,
    ["variants", "rounds", "regions", "counters"],
    "readwrite",
    async (tx) => {
      requireUsableRect(input.rect);
      const existing = await getRecord<Region>(tx, "regions", input.id);
      if (existing) {
        const edited: Region = { ...existing, rect: input.rect, elementLabel: input.elementLabel };
        await putRecord(tx, "regions", edited);
        return { data: edited, changes: [changed("updated", "region", edited.id)], warnings: [] };
      }
      const variant = await requireRecord<Variant>(tx, "variants", input.variantId, "variant");
      const round = await requireRecord<Round>(tx, "rounds", variant.roundId, "round");
      const region: Region = {
        id: input.id,
        variantId: variant.id,
        roundId: round.id,
        workspaceId: round.workspaceId,
        number: await nextCounterValue(tx, `region:${round.workspaceId}`),
        rect: input.rect,
        elementLabel: input.elementLabel,
        createdAt: context.now(),
      };
      await putRecord(tx, "regions", region);
      return { data: region, changes: [changed("created", "region", region.id)], warnings: [] };
    },
  );
}

export function deleteRegion(
  context: RepositoryContext,
  id: RegionId,
): Promise<Result<Mutation<DeletedRegion>>> {
  return runTransaction(context.database, ["regions", "judgments"], "readwrite", async (tx) => {
    const region = await requireRecord<Region>(tx, "regions", id, "region");
    const judgments = await getAllByIndex<Judgment>(tx, "judgments", "regionId", id);
    for (const judgment of judgments) {
      await request(tx.objectStore("judgments").delete(judgment.id));
    }
    await request(tx.objectStore("regions").delete(id));
    return {
      data: { region, judgments },
      changes: [
        changed("deleted", "region", id),
        ...judgments.map((judgment) => changed("deleted", "judgment", judgment.id)),
      ],
      warnings: [],
    };
  });
}

export function restoreRegion(
  context: RepositoryContext,
  deleted: DeletedRegion,
): Promise<Result<Mutation<Region>>> {
  return runTransaction(context.database, ["variants", "regions", "judgments"], "readwrite", async (tx) => {
    await requireRecord<Variant>(tx, "variants", deleted.region.variantId, "variant");
    await putRecord(tx, "regions", deleted.region);
    for (const judgment of deleted.judgments) {
      await putRecord(tx, "judgments", judgment);
    }
    return {
      data: deleted.region,
      changes: [
        changed("created", "region", deleted.region.id),
        ...deleted.judgments.map((judgment) => changed("created", "judgment", judgment.id)),
      ],
      warnings: [],
    };
  });
}

export function listRegions(
  context: RepositoryContext,
  query: { workspaceId: WorkspaceId } | { variantId: VariantId },
): Promise<Result<readonly Region[]>> {
  return runTransaction(context.database, ["regions"], "readonly", async (tx) => {
    const regions =
      "workspaceId" in query
        ? await getAllByIndex<Region>(tx, "regions", "workspaceId", query.workspaceId)
        : await getAllByIndex<Region>(tx, "regions", "variantId", query.variantId);
    return regions.sort((a, b) => a.number - b.number);
  });
}

// === JUDGMENTS ===

export function saveJudgment(
  context: RepositoryContext,
  input: NewJudgment,
): Promise<Result<Mutation<Judgment>>> {
  return runTransaction(context.database, ["regions", "judgments", "categories"], "readwrite", async (tx) => {
    const hasNote = requireJudgmentContent(input);
    const region = await requireRecord<Region>(tx, "regions", input.regionId, "region");
    await requireCategoryInWorkspace(tx, input.categoryId, region.workspaceId);
    const existing = await getRecord<Judgment>(tx, "judgments", input.id);
    const timestamp = context.now();
    const judgment: Judgment = {
      id: input.id,
      regionId: region.id,
      workspaceId: region.workspaceId,
      categoryId: input.categoryId,
      rating: input.rating,
      note: hasNote ? input.note : null,
      createdAt: existing?.createdAt ?? timestamp,
      updatedAt: timestamp,
    };
    await putRecord(tx, "judgments", judgment);
    return {
      data: judgment,
      changes: [changed(existing ? "updated" : "created", "judgment", judgment.id)],
      warnings: [],
    };
  });
}

export function deleteJudgment(
  context: RepositoryContext,
  id: JudgmentId,
): Promise<Result<Mutation<Judgment>>> {
  return runTransaction(context.database, ["judgments"], "readwrite", async (tx) => {
    const judgment = await requireRecord<Judgment>(tx, "judgments", id, "judgment");
    await request(tx.objectStore("judgments").delete(id));
    return { data: judgment, changes: [changed("deleted", "judgment", id)], warnings: [] };
  });
}

export function listJudgments(
  context: RepositoryContext,
  query: { workspaceId: WorkspaceId } | { regionId: RegionId },
): Promise<Result<readonly Judgment[]>> {
  return runTransaction(context.database, ["judgments"], "readonly", async (tx) => {
    const judgments =
      "workspaceId" in query
        ? await getAllByIndex<Judgment>(tx, "judgments", "workspaceId", query.workspaceId)
        : await getAllByIndex<Judgment>(tx, "judgments", "regionId", query.regionId);
    return judgments.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  });
}

// === HELPERS ===

function requireUsableRect(rect: RegionRect): void {
  const isFinitePositive = (value: number) => Number.isFinite(value) && value > 0;
  if (
    !isFinitePositive(rect.widthPx) ||
    !isFinitePositive(rect.heightPx) ||
    !Number.isFinite(rect.xPx) ||
    !Number.isFinite(rect.yPx)
  ) {
    reject("invalid-input", "A region needs a position and a width and height above zero.");
  }
}

function requireJudgmentContent(input: NewJudgment): boolean {
  const hasNote = input.note !== null && input.note.trim() !== "";
  if (!Number.isInteger(input.rating) || input.rating < 0 || input.rating > 5) {
    reject("invalid-input", `A rating is 0 (unrated) to 5; got ${input.rating}.`);
  }
  if (input.rating === 0 && !hasNote) {
    reject("invalid-input", "A judgment needs a rating, a note or both. To clear it entirely, delete it.");
  }
  return hasNote;
}

async function requireCategoryInWorkspace(
  tx: IDBTransaction,
  categoryId: CategoryId | null,
  workspaceId: WorkspaceId,
): Promise<void> {
  if (categoryId === null) {
    return;
  }
  const category = await getRecord<{ workspaceId: WorkspaceId }>(tx, "categories", categoryId);
  if (category?.workspaceId !== workspaceId) {
    reject("invalid-input", `Category ${categoryId} is not in this region's workspace.`);
  }
}
