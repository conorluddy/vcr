import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { afterEach, describe, expect, test, vi } from "vitest";
import { asId, type CategoryId, type JudgmentId, type RegionId } from "../domain/ids";
import type { Category } from "../domain/studio.types";
import type { StudioRepository } from "./storage.types";
import { createStudioRepository } from "./studioRepository";
import { brief, newRepository, roundId, roundInputs, unwrap, workspaceId } from "./testing";

afterEach(() => vi.restoreAllMocks());

async function workspaceWithRound(repository: StudioRepository, count = 3) {
  unwrap(await repository.ensureWorkspace({ id: workspaceId, name: "Poster", brief }));
  const created = unwrap(
    await repository.createRound({
      id: roundId("r1"),
      workspaceId,
      parent: { kind: "root" },
      inputs: roundInputs(count),
    }),
  );
  return created.data;
}

async function regionOnFirstVariant(repository: StudioRepository, id = "region-1") {
  const { variants } = await workspaceWithRound(repository);
  const variant = variants[0];
  if (!variant) {
    throw new Error("round has no variants");
  }
  return unwrap(
    await repository.saveRegion({
      id: asId<RegionId>(id),
      variantId: variant.id,
      rect: { xPx: 1, yPx: 2, widthPx: 30, heightPx: 40 },
      elementLabel: null,
    }),
  ).data;
}

describe("workspaces", () => {
  test("a new workspace starts with the four default categories in order", async () => {
    const repository = await newRepository();
    await repository.ensureWorkspace({ id: workspaceId, name: "Poster", brief });
    const categories = unwrap(await repository.listCategories(workspaceId));
    expect(categories.map((category) => category.name)).toEqual([
      "Typography",
      "Colour",
      "Spacing",
      "Imagery",
    ]);
    expect(categories[0]?.guidance).toBe("Look at typeface, scale, weight, line breaks and hierarchy.");
  });

  test("ensuring the same workspace twice creates nothing the second time", async () => {
    const repository = await newRepository();
    await repository.ensureWorkspace({ id: workspaceId, name: "Poster", brief });
    const second = unwrap(await repository.ensureWorkspace({ id: workspaceId, name: "Renamed", brief }));
    expect(second.changes).toEqual([]);
    expect(second.data.name).toBe("Poster");
    expect(unwrap(await repository.listCategories(workspaceId))).toHaveLength(4);
  });

  test("workspaces list most recently updated first with their round counts", async () => {
    let tick = 0;
    const repository = unwrap(
      await createStudioRepository({
        factory: new IDBFactory(),
        now: () => new Date(2026, 0, 1, 0, 0, tick++).toISOString(),
      }),
    );
    const older = asId<typeof workspaceId>("older");
    await repository.ensureWorkspace({ id: older, name: "Older", brief });
    await repository.ensureWorkspace({ id: workspaceId, name: "Newer", brief });
    await repository.createRound({
      id: roundId("r1"),
      workspaceId: older,
      parent: { kind: "root" },
      inputs: roundInputs(2),
    });
    const summaries = unwrap(await repository.listWorkspaces());
    expect(summaries.map((summary) => [summary.name, summary.roundCount])).toEqual([
      ["Older", 1],
      ["Newer", 0],
    ]);
  });

  test("updating a workspace remembers the last visited round", async () => {
    const repository = await newRepository();
    await workspaceWithRound(repository);
    await repository.updateWorkspace(workspaceId, { lastVisitedRoundId: roundId("r1") });
    expect(unwrap(await repository.getWorkspace(workspaceId)).lastVisitedRoundId).toBe("r1");
  });

  test("a missing workspace is not-found", async () => {
    const repository = await newRepository();
    const result = await repository.getWorkspace(workspaceId);
    expect(result).toMatchObject({ ok: false, error: { code: "not-found" } });
  });
});

describe("rounds and variants", () => {
  test("renaming a round keeps its inputs and lineage, and an empty name clears it", async () => {
    const repository = await newRepository();
    const { round } = await workspaceWithRound(repository, 2);
    const renamed = unwrap(await repository.renameRound(round.id, "  Typography studies "));
    expect([renamed.data.name, renamed.data.inputs, renamed.data.parent]).toEqual([
      "Typography studies",
      round.inputs,
      round.parent,
    ]);
    expect(unwrap(await repository.renameRound(round.id, "")).data.name).toBeNull();
  });

  test("a round reserves its pending variants in one batch", async () => {
    const repository = await newRepository();
    const { round, variants } = await workspaceWithRound(repository, 4);
    expect(round.number).toBe(1);
    expect(variants.map((variant) => [variant.number, variant.generation.status])).toEqual([
      [1, "pending"],
      [2, "pending"],
      [3, "pending"],
      [4, "pending"],
    ]);
  });

  test("retrying a launch with the same round ID makes no second batch", async () => {
    const repository = await newRepository();
    const first = await workspaceWithRound(repository, 3);
    const retry = unwrap(
      await repository.createRound({
        id: roundId("r1"),
        workspaceId,
        parent: { kind: "root" },
        inputs: roundInputs(3),
      }),
    );
    expect(retry.changes).toEqual([]);
    expect(retry.data.variants.map((variant) => variant.id)).toEqual(
      first.variants.map((variant) => variant.id),
    );
    expect(unwrap(await repository.listRounds(workspaceId))).toHaveLength(1);
  });

  test("rounds number sequentially and keep lineage for root, child and sibling", async () => {
    const repository = await newRepository();
    await workspaceWithRound(repository);
    const start = (id: string, parent: Parameters<StudioRepository["createRound"]>[0]["parent"]) =>
      repository.createRound({ id: roundId(id), workspaceId, parent, inputs: roundInputs(1) });
    await start("r2", { kind: "round", roundId: roundId("r1") });
    await start("r3", { kind: "round", roundId: roundId("r1") });
    const rounds = unwrap(await repository.listRounds(workspaceId));
    expect(rounds.map((round) => [round.number, round.parent])).toEqual([
      [1, { kind: "root" }],
      [2, { kind: "round", roundId: "r1" }],
      [3, { kind: "round", roundId: "r1" }],
    ]);
  });

  test("a parent from another workspace is rejected", async () => {
    const repository = await newRepository();
    await workspaceWithRound(repository);
    const result = await repository.createRound({
      id: roundId("r2"),
      workspaceId,
      parent: { kind: "round", roundId: roundId("missing") },
      inputs: roundInputs(1),
    });
    expect(result).toMatchObject({ ok: false, error: { code: "invalid-input" } });
    expect(unwrap(await repository.listRounds(workspaceId))).toHaveLength(1);
  });

  test("a pending variant completes once and a repeat is ignored", async () => {
    const repository = await newRepository();
    const { variants } = await workspaceWithRound(repository);
    const id = variants[0]?.id as NonNullable<(typeof variants)[number]>["id"];
    const artwork = { kind: "procedural", engineVersion: 1, seed: 7, recipe: null } as const;
    const done = { status: "done", artwork, completedAt: "2026-01-01T00:00:00.000Z" } as const;
    const first = unwrap(await repository.updateVariantGeneration(id, done));
    const repeat = unwrap(
      await repository.updateVariantGeneration(id, { ...done, completedAt: "2030-01-01T00:00:00.000Z" }),
    );
    expect(first.changes).toHaveLength(1);
    expect(repeat.changes).toEqual([]);
    expect(repeat.data.generation).toEqual(done);
  });

  test("a done variant cannot go back to pending", async () => {
    const repository = await newRepository();
    const { variants } = await workspaceWithRound(repository);
    const id = variants[0]?.id as NonNullable<(typeof variants)[number]>["id"];
    await repository.updateVariantGeneration(id, {
      status: "done",
      artwork: { kind: "procedural", engineVersion: 1, seed: 1, recipe: null },
      completedAt: "t",
    });
    const result = await repository.updateVariantGeneration(id, { status: "pending", attempt: 1 });
    expect(result).toMatchObject({ ok: false, error: { code: "invalid-input" } });
    expect(unwrap(await repository.listVariants(roundId("r1")))[0]?.generation.status).toBe("done");
  });
});

describe("regions and judgments", () => {
  test("region numbers keep counting after a delete", async () => {
    const repository = await newRepository();
    const first = await regionOnFirstVariant(repository);
    await repository.deleteRegion(first.id);
    const second = unwrap(
      await repository.saveRegion({
        id: asId<RegionId>("region-2"),
        variantId: first.variantId,
        rect: first.rect,
        elementLabel: "Headline",
      }),
    );
    expect([first.number, second.data.number]).toEqual([1, 2]);
  });

  test("two judgments on one region stay independent when one is edited", async () => {
    const repository = await newRepository();
    const region = await regionOnFirstVariant(repository);
    const [typography, colour] = unwrap(await repository.listCategories(workspaceId));
    const like = {
      id: asId<JudgmentId>("j1"),
      regionId: region.id,
      categoryId: typography?.id ?? null,
      rating: 5,
      note: "Lovely letterforms",
    } as const;
    const dislike = {
      id: asId<JudgmentId>("j2"),
      regionId: region.id,
      categoryId: colour?.id ?? null,
      rating: 1,
      note: null,
    } as const;
    await repository.saveJudgment(like);
    await repository.saveJudgment(dislike);
    await repository.saveJudgment({ ...like, rating: 4, note: "Good letterforms" });
    const judgments = unwrap(await repository.listJudgments({ regionId: region.id }));
    expect(judgments.map((judgment) => [judgment.id, judgment.rating, judgment.note])).toEqual([
      ["j1", 4, "Good letterforms"],
      ["j2", 1, null],
    ]);
  });

  test("deleting one judgment leaves the others", async () => {
    const repository = await newRepository();
    const region = await regionOnFirstVariant(repository);
    for (const id of ["j1", "j2"]) {
      await repository.saveJudgment({
        id: asId<JudgmentId>(id),
        regionId: region.id,
        categoryId: null,
        rating: 3,
        note: null,
      });
    }
    await repository.deleteJudgment(asId<JudgmentId>("j1"));
    expect(unwrap(await repository.listJudgments({ workspaceId })).map((judgment) => judgment.id)).toEqual([
      "j2",
    ]);
  });

  test("a judgment with no rating and no note is rejected", async () => {
    const repository = await newRepository();
    const region = await regionOnFirstVariant(repository);
    const result = await repository.saveJudgment({
      id: asId<JudgmentId>("j1"),
      regionId: region.id,
      categoryId: null,
      rating: 0,
      note: "  ",
    });
    expect(result).toMatchObject({ ok: false, error: { code: "invalid-input" } });
  });

  test("deleting a region returns what restoring needs", async () => {
    const repository = await newRepository();
    const region = await regionOnFirstVariant(repository);
    await repository.saveJudgment({
      id: asId<JudgmentId>("j1"),
      regionId: region.id,
      categoryId: null,
      rating: 2,
      note: null,
    });
    const deleted = unwrap(await repository.deleteRegion(region.id));
    expect(unwrap(await repository.listRegions({ workspaceId }))).toEqual([]);
    expect(unwrap(await repository.listJudgments({ workspaceId }))).toEqual([]);
    await repository.restoreRegion(deleted.data);
    expect(unwrap(await repository.listRegions({ variantId: region.variantId }))).toEqual([region]);
    expect(unwrap(await repository.listJudgments({ regionId: region.id }))).toHaveLength(1);
  });
});

describe("categories", () => {
  test("archiving and renaming a category keeps its judgments findable", async () => {
    const repository = await newRepository();
    const region = await regionOnFirstVariant(repository);
    const [typography] = unwrap(await repository.listCategories(workspaceId)) as [Category];
    await repository.saveJudgment({
      id: asId<JudgmentId>("j1"),
      regionId: region.id,
      categoryId: typography.id,
      rating: 4,
      note: null,
    });
    await repository.saveCategory({ ...typography, name: "Type", isArchived: true });
    const categories = unwrap(await repository.listCategories(workspaceId));
    const judgment = unwrap(await repository.listJudgments({ workspaceId }))[0];
    const category = categories.find((candidate) => candidate.id === judgment?.categoryId);
    expect(category).toMatchObject({ name: "Type", isArchived: true });
    expect(categories).toHaveLength(4);
  });

  test("a new category joins the end of the order", async () => {
    const repository = await newRepository();
    await repository.ensureWorkspace({ id: workspaceId, name: "Poster", brief });
    await repository.saveCategory({
      id: asId<CategoryId>("pop"),
      workspaceId,
      name: "Make it pop",
      guidance: "One focal point.",
      isArchived: false,
    });
    expect(unwrap(await repository.listCategories(workspaceId)).at(-1)?.name).toBe("Make it pop");
  });
});

describe("assets", () => {
  test("asset content round-trips", async () => {
    const repository = await newRepository();
    await repository.ensureWorkspace({ id: workspaceId, name: "Poster", brief });
    const asset = {
      id: asId<import("../domain/ids").AssetId>("a1"),
      workspaceId,
      fileName: "a.png",
      mimeType: "image/png",
      widthPx: 1,
      heightPx: 1,
      byteLength: 3,
    };
    await repository.putAssetBlob(asset, new Blob(["abc"], { type: "image/png" }));
    const stored = unwrap(await repository.getAssetBlob(asset.id));
    expect(stored.asset).toEqual(asset);
    expect(stored.blob.size).toBe(3);
  });
});

describe("failed writes", () => {
  test("a full disk surfaces as storage-quota and writes nothing", async () => {
    const repository = await newRepository();
    await repository.ensureWorkspace({ id: workspaceId, name: "Poster", brief });
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (
      this: IDBObjectStore,
      ...args: Parameters<typeof put>
    ) {
      if (this.name === "rounds") {
        throw new DOMException("full", "QuotaExceededError");
      }
      return put.apply(this, args);
    });
    const result = await repository.createRound({
      id: roundId("r1"),
      workspaceId,
      parent: { kind: "root" },
      inputs: roundInputs(2),
    });
    expect(result).toMatchObject({ ok: false, error: { code: "storage-quota" } });
    vi.restoreAllMocks();
    expect(unwrap(await repository.listRounds(workspaceId))).toEqual([]);
    expect(unwrap(await repository.listVariants(roundId("r1")))).toEqual([]);
  });

  test("a browser without IndexedDB reports storage-unavailable", async () => {
    const result = await createStudioRepository({ factory: undefined });
    expect(result).toMatchObject({ ok: false, error: { code: "storage-unavailable" } });
  });
});
