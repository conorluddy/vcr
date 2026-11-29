import type { RoundId, VariantId, WorkspaceId } from "../domain/ids";
import type { Result } from "../domain/result";
import type { Round, Variant, VariantGeneration, Workspace } from "../domain/studio.types";
import { changed, type RepositoryContext } from "./repositoryContext";
import type { Change, Mutation, NewRound, RoundWithVariants } from "./storage.types";
import {
  getAllByIndex,
  getRecord,
  nextCounterValue,
  putRecord,
  reject,
  requireRecord,
  runTransaction,
} from "./transaction";

// === PUBLIC API ===

export function createRound(
  context: RepositoryContext,
  input: NewRound,
): Promise<Result<Mutation<RoundWithVariants>>> {
  return runTransaction(
    context.database,
    ["workspaces", "rounds", "variants", "counters"],
    "readwrite",
    async (tx) => {
      const existing = await getRecord<Round>(tx, "rounds", input.id);
      if (existing) {
        const variants = await getAllByIndex<Variant>(tx, "variants", "roundId", existing.id);
        return { data: { round: existing, variants: sortByNumber(variants) }, changes: [], warnings: [] };
      }
      const requestedCount = input.inputs.requestedCount;
      if (!Number.isInteger(requestedCount) || requestedCount < 1) {
        reject(
          "invalid-input",
          `A round needs a whole number of variants of at least 1; got ${requestedCount}.`,
        );
      }
      const workspace = await requireRecord<Workspace>(tx, "workspaces", input.workspaceId, "workspace");
      await requireParentInWorkspace(tx, input);

      const timestamp = context.now();
      const round: Round = {
        id: input.id,
        workspaceId: input.workspaceId,
        number: await nextCounterValue(tx, `round:${input.workspaceId}`),
        name: input.name ?? null,
        parent: input.parent,
        inputs: input.inputs,
        createdAt: timestamp,
      };
      const variants = Array.from(
        { length: requestedCount },
        (_, index): Variant => ({
          id: context.newId<VariantId>(),
          roundId: round.id,
          number: index + 1,
          generation: { status: "pending", attempt: 0 },
        }),
      );
      await putRecord(tx, "rounds", round);
      for (const variant of variants) {
        await putRecord(tx, "variants", variant);
      }
      await putRecord(tx, "workspaces", { ...workspace, updatedAt: timestamp });
      const changes: Change[] = [
        changed("created", "round", round.id),
        ...variants.map((variant) => changed("created", "variant", variant.id)),
        changed("updated", "workspace", workspace.id),
      ];
      return { data: { round, variants }, changes, warnings: [] };
    },
  );
}

export function listRounds(
  context: RepositoryContext,
  workspaceId: WorkspaceId,
): Promise<Result<readonly Round[]>> {
  return runTransaction(context.database, ["rounds"], "readonly", async (tx) =>
    sortByNumber(await getAllByIndex<Round>(tx, "rounds", "workspaceId", workspaceId)),
  );
}

export function getRound(context: RepositoryContext, id: RoundId): Promise<Result<Round>> {
  return runTransaction(context.database, ["rounds"], "readonly", (tx) =>
    requireRecord<Round>(tx, "rounds", id, "round"),
  );
}

export function renameRound(
  context: RepositoryContext,
  id: RoundId,
  name: string | null,
): Promise<Result<Mutation<Round>>> {
  const trimmedName = name?.trim() || null;
  return runTransaction(context.database, ["rounds"], "readwrite", async (tx) => {
    const round = await requireRecord<Round>(tx, "rounds", id, "round");
    if (round.name === trimmedName) {
      return { data: round, changes: [], warnings: [] };
    }
    const renamed: Round = { ...round, name: trimmedName };
    await putRecord(tx, "rounds", renamed);
    return { data: renamed, changes: [changed("updated", "round", id)], warnings: [] };
  });
}

export function listVariants(
  context: RepositoryContext,
  roundId: RoundId,
): Promise<Result<readonly Variant[]>> {
  return runTransaction(context.database, ["variants"], "readonly", async (tx) =>
    sortByNumber(await getAllByIndex<Variant>(tx, "variants", "roundId", roundId)),
  );
}

export function updateVariantGeneration(
  context: RepositoryContext,
  id: VariantId,
  generation: VariantGeneration,
): Promise<Result<Mutation<Variant>>> {
  return runTransaction(context.database, ["variants"], "readwrite", async (tx) => {
    const variant = await requireRecord<Variant>(tx, "variants", id, "variant");
    if (variant.generation.status === "done") {
      if (generation.status !== "done") {
        reject("invalid-input", `Variant ${id} is already done and cannot go back to ${generation.status}.`);
      }
      return {
        data: variant,
        changes: [],
        warnings: ["The variant was already complete, so the repeat was ignored."],
      };
    }
    const updated: Variant = { ...variant, generation };
    await putRecord(tx, "variants", updated);
    return { data: updated, changes: [changed("updated", "variant", id)], warnings: [] };
  });
}

// === HELPERS ===

async function requireParentInWorkspace(tx: IDBTransaction, input: NewRound): Promise<void> {
  if (input.parent.kind !== "round") {
    return;
  }
  const parent = await getRecord<Round>(tx, "rounds", input.parent.roundId);
  if (!parent || parent.workspaceId !== input.workspaceId) {
    reject("invalid-input", `Parent round ${input.parent.roundId} is not in workspace ${input.workspaceId}.`);
  }
}

function sortByNumber<T extends { number: number }>(records: T[]): T[] {
  return records.sort((a, b) => a.number - b.number);
}
