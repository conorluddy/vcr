import { IDBFactory } from "fake-indexeddb";
import { describe, expect, test } from "vitest";
import { asId, type RoundId, type WorkspaceId } from "../domain/ids";
import { importLegacyWorkspaces, type LegacyProject } from "./legacyImport";
import { newRepository, unwrap } from "./testing";

function seedLegacyDatabase(factory: IDBFactory, projects: LegacyProject[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const opening = factory.open("vcr-design-explorations", 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore("projects", { keyPath: "id" });
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const tx = opening.result.transaction("projects", "readwrite");
      for (const project of projects) {
        tx.objectStore("projects").put(project);
      }
      tx.oncomplete = () => {
        opening.result.close();
        resolve();
      };
    };
  });
}

const minimalProject: LegacyProject = {
  id: "legacy-1",
  name: "Old poster",
  brief: "A poster",
  copy: "Headline\nSupporting",
  width: 1000,
  height: 2000,
  updated: Date.UTC(2025, 0, 1),
  marks: [
    {
      id: "m1",
      round: 0,
      item: 0,
      box: [0.1, 0.2, 0.5, 0.25],
      role: "title",
      note: "Love this",
      selected: true,
    },
  ],
  rounds: [
    {
      id: "lr1",
      count: 3,
      direction: "",
      refs: [],
      items: [
        { layout: 1, palette: 2 },
        { layout: 3, palette: 0 },
      ],
    },
    {
      id: "lr2",
      count: 1,
      direction: "like m1",
      refs: [
        {
          id: "m1",
          round: 0,
          item: 0,
          box: [0.1, 0.2, 0.5, 0.25],
          role: "title",
          note: "Love this",
          selected: true,
        },
      ],
      items: [{ layout: 4 }],
    },
    { id: "lr3", count: 1, direction: "", refs: [], items: [] },
  ],
};

describe("legacy import", () => {
  test("a prototype workspace becomes records with notes as unrated judgments", async () => {
    const legacyFactory = new IDBFactory();
    await seedLegacyDatabase(legacyFactory, [minimalProject]);
    const repository = await newRepository();

    const report = unwrap(await importLegacyWorkspaces(repository, legacyFactory));

    const workspaceId = asId<WorkspaceId>("legacy-1");
    expect(report.importedWorkspaceIds).toEqual([workspaceId]);
    const workspace = unwrap(await repository.getWorkspace(workspaceId));
    expect(workspace).toMatchObject({ name: "Old poster", lastVisitedRoundId: "lr3" });
    expect(workspace.brief.requiredCopy).toEqual(["Headline", "Supporting"]);
    const [judgment] = unwrap(await repository.listJudgments({ workspaceId }));
    expect(judgment).toMatchObject({ rating: 0, note: "Love this" });
    const [region] = unwrap(await repository.listRegions({ workspaceId }));
    expect(region?.rect).toEqual({ xPx: 100, yPx: 400, widthPx: 500, heightPx: 500 });
  });

  test("legacy rounds get a root, a parent from carried marks, or unknown", async () => {
    const legacyFactory = new IDBFactory();
    await seedLegacyDatabase(legacyFactory, [minimalProject]);
    const repository = await newRepository();
    await importLegacyWorkspaces(repository, legacyFactory);
    const rounds = unwrap(await repository.listRounds(asId<WorkspaceId>("legacy-1")));
    expect(rounds.map((round) => round.parent)).toEqual([
      { kind: "root" },
      { kind: "round", roundId: "lr1" },
      { kind: "unknown" },
    ]);
    expect(rounds[1]?.inputs.selectedJudgments).toHaveLength(1);
  });

  test("legacy artwork is procedural at engine version 0 and missing items stay pending", async () => {
    const legacyFactory = new IDBFactory();
    await seedLegacyDatabase(legacyFactory, [minimalProject]);
    const repository = await newRepository();
    await importLegacyWorkspaces(repository, legacyFactory);
    const variants = unwrap(await repository.listVariants(asId<RoundId>("lr1")));
    expect(variants.map((variant) => variant.generation.status)).toEqual(["done", "done", "pending"]);
    expect(variants[0]?.generation).toMatchObject({
      artwork: { kind: "procedural", engineVersion: 0, recipe: { layout: 1, palette: 2 } },
    });
  });

  test("importing twice duplicates nothing", async () => {
    const legacyFactory = new IDBFactory();
    await seedLegacyDatabase(legacyFactory, [minimalProject]);
    const repository = await newRepository();
    await importLegacyWorkspaces(repository, legacyFactory);
    const second = unwrap(await importLegacyWorkspaces(repository, legacyFactory));
    expect(second.skippedWorkspaceIds).toEqual(["legacy-1"]);
    expect(unwrap(await repository.listWorkspaces())).toHaveLength(1);
  });

  test("with no prototype database nothing is imported and none is left behind", async () => {
    const legacyFactory = new IDBFactory();
    const repository = await newRepository();
    const report = unwrap(await importLegacyWorkspaces(repository, legacyFactory));
    expect(report.importedWorkspaceIds).toEqual([]);
    expect((await legacyFactory.databases()).map((database) => database.name)).not.toContain(
      "vcr-design-explorations",
    );
  });

  test("a legacy image is kept as an asset", async () => {
    const legacyFactory = new IDBFactory();
    await seedLegacyDatabase(legacyFactory, [{ ...minimalProject, asset: "data:image/png;base64,QUJD" }]);
    const repository = await newRepository();
    await importLegacyWorkspaces(repository, legacyFactory);
    const workspace = unwrap(await repository.getWorkspace(asId<WorkspaceId>("legacy-1")));
    const assetId = workspace.brief.assets[0]?.assetId;
    expect(assetId).toBeDefined();
    if (assetId) {
      expect(unwrap(await repository.getAssetBlob(assetId)).blob.size).toBe(3);
    }
  });
});
