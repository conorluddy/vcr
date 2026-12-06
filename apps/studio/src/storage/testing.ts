import { IDBFactory } from "fake-indexeddb";
import { asId, type RoundId, type WorkspaceId } from "../domain/ids";
import type { Result } from "../domain/result";
import type { Brief, RoundInputs } from "../domain/studio.types";
import type { StudioRepository } from "./storage.types";
import { createStudioRepository } from "./studioRepository";

// Test helpers: an isolated in-memory database per test, and unwrapping of Results.

export async function newRepository(factory: IDBFactory = new IDBFactory()): Promise<StudioRepository> {
  return unwrap(await createStudioRepository({ factory }));
}

export function unwrap<T>(result: Result<T>): T {
  if (!result.ok) {
    throw new Error(`Expected ok but got ${result.error.code}: ${result.error.message}`);
  }
  return result.value;
}

export const brief: Brief = {
  direction: "A poster",
  requiredCopy: ["Hello"],
  canvas: { widthPx: 800, heightPx: 1000 },
  assets: [],
  batchSize: 10,
};

export function roundInputs(requestedCount: number): RoundInputs {
  return { brief, direction: "bolder", requestedCount, selectedJudgments: [] };
}

export const workspaceId = asId<WorkspaceId>("workspace-1");
export const roundId = (name: string) => asId<RoundId>(name);
