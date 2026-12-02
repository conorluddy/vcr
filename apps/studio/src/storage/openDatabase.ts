import { fail, type Result, succeed } from "../domain/result";
import { DATABASE_NAME, DATABASE_VERSION } from "./transaction";

// === PUBLIC API ===

/** Opens (and on first run, creates) the studio database. */
export function openStudioDatabase(
  factory: IDBFactory | undefined = globalThis.indexedDB,
): Promise<Result<IDBDatabase>> {
  if (!factory) {
    return Promise.resolve(
      fail("storage-unavailable", "This browser has no IndexedDB, so the studio cannot save."),
    );
  }
  return new Promise((resolve) => {
    let opening: IDBOpenDBRequest;
    try {
      opening = factory.open(DATABASE_NAME, DATABASE_VERSION);
    } catch (error) {
      resolve(fail("storage-unavailable", `The browser refused to open storage: ${String(error)}.`));
      return;
    }
    opening.onupgradeneeded = () => createSchema(opening.result);
    opening.onsuccess = () => resolve(succeed(opening.result));
    opening.onerror = () =>
      resolve(
        fail(
          "storage-unavailable",
          `The browser refused to open storage: ${opening.error?.message ?? "unknown"}.`,
        ),
      );
    opening.onblocked = () =>
      resolve(
        fail(
          "storage-unavailable",
          "Another studio tab is using an older version. Close it and reload.",
          true,
        ),
      );
  });
}

// === SCHEMA ===

function createSchema(database: IDBDatabase): void {
  database.createObjectStore("workspaces", { keyPath: "id" });
  database.createObjectStore("rounds", { keyPath: "id" }).createIndex("workspaceId", "workspaceId");
  database.createObjectStore("variants", { keyPath: "id" }).createIndex("roundId", "roundId");
  const regions = database.createObjectStore("regions", { keyPath: "id" });
  regions.createIndex("workspaceId", "workspaceId");
  regions.createIndex("variantId", "variantId");
  const judgments = database.createObjectStore("judgments", { keyPath: "id" });
  judgments.createIndex("regionId", "regionId");
  judgments.createIndex("workspaceId", "workspaceId");
  database.createObjectStore("categories", { keyPath: "id" }).createIndex("workspaceId", "workspaceId");
  database.createObjectStore("assets", { keyPath: "id" });
  database.createObjectStore("assetBlobs");
  database.createObjectStore("counters", { keyPath: "key" });
}
