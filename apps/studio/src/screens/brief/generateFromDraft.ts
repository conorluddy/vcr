import type { Result } from "../../domain/result";
import { fail, succeed } from "../../domain/result";
import type { Asset } from "../../domain/studio.types";
import type { StudioRepository } from "../../storage/storage.types";
import { type BriefDraft, buildBrief } from "./briefDraft";

// Turns a draft into a workspace and its first round, in an order that is safe to repeat after any failure.

// === PUBLIC API ===

/**
 * Stores the image, the workspace and the first round, then marks the round as last visited.
 * Every record uses an ID kept in the draft, so running this again after a failure completes the work
 * without a second batch. `imageBlob` is required when the draft has an image.
 */
export async function generateFromDraft(
  repository: StudioRepository,
  draft: BriefDraft,
  imageBlob: Blob | null,
): Promise<Result<{ workspaceId: BriefDraft["workspaceId"]; roundId: BriefDraft["roundId"] }>> {
  const brief = buildBrief(draft);
  if (!brief) {
    return fail("invalid-input", "The canvas size is not valid. Fix it, then generate again.");
  }
  if (draft.image) {
    if (!imageBlob) {
      return fail("invalid-input", "The image is no longer available. Add it again, or remove it.");
    }
    const asset: Asset = {
      id: draft.assetId,
      workspaceId: draft.workspaceId,
      fileName: draft.image.fileName,
      mimeType: draft.image.mimeType,
      widthPx: draft.image.widthPx,
      heightPx: draft.image.heightPx,
      byteLength: draft.image.byteLength,
    };
    const stored = await repository.putAssetBlob(asset, imageBlob);
    if (!stored.ok) {
      return stored;
    }
  }
  const workspace = await repository.ensureWorkspace({
    id: draft.workspaceId,
    name: draft.name.trim(),
    brief,
  });
  if (!workspace.ok) {
    return workspace;
  }
  const round = await repository.createRound({
    id: draft.roundId,
    workspaceId: draft.workspaceId,
    parent: { kind: "root" },
    inputs: { brief, direction: "", requestedCount: draft.batchSize, selectedJudgments: [] },
  });
  if (!round.ok) {
    return round;
  }
  const visited = await repository.updateWorkspace(draft.workspaceId, { lastVisitedRoundId: draft.roundId });
  if (!visited.ok) {
    return visited;
  }
  return succeed({ workspaceId: draft.workspaceId, roundId: draft.roundId });
}
