import { type AssetId, asId, type RoundId, type WorkspaceId } from "../domain/ids";
import { fail, type Result, succeed } from "../domain/result";
import type { BatchSize } from "../domain/studio.types";
import { BATCH_SIZES, type BriefDraft, createEmptyDraft, saveDraft } from "../screens/brief/briefDraft";
import { generateFromDraft } from "../screens/brief/generateFromDraft";
import type { StudioRepository } from "../storage/storage.types";

// Seeds a workspace from the brief `vcr studio --session <slug> --input <file>` handed to the local server,
// the way `?demo` seeds the demo workspace. Opened by `?session=<slug>`; safe to run on every load.

// === TYPES ===

/** The wire shape the CLI posts to `/__vcr/seeds/<slug>`. Every field is optional. */
export interface LaunchSeed {
  name?: string;
  brief?: string;
  copy?: string;
  width?: number;
  height?: number;
  count?: number;
  image?: { fileName: string; dataUrl: string };
}

/** Where to land: a path for the address bar. */
export type LaunchOutcome = { path: string };

// === PUBLIC API ===

export const SESSION_PARAMETER = "session";

export function sessionWorkspaceId(slug: string): WorkspaceId {
  return asId<WorkspaceId>(`session-${slug}`);
}

/**
 * With a seed: a complete brief (brief and copy) generates the first round once and lands on its sheet; a partial
 * one prefills the new-exploration form. Without a seed (a reopen): lands on the session's last round, or home.
 */
export async function openLaunchSession(
  repository: StudioRepository,
  slug: string,
  seed: LaunchSeed | null,
): Promise<Result<LaunchOutcome>> {
  const workspaceId = sessionWorkspaceId(slug);
  const existing = await repository.getWorkspace(workspaceId);
  if (existing.ok) {
    return succeed({ path: pathToLastRound(workspaceId, existing.value.lastVisitedRoundId) });
  }
  if (!seed) {
    return succeed({ path: "/" });
  }
  const draft = await buildDraft(slug, seed);
  if (!draft.ok) {
    return draft;
  }
  if (!seed.brief?.trim() || !seed.copy?.trim()) {
    saveDraft(draft.value.draft);
    return succeed({ path: "/new" });
  }
  const generated = await generateFromDraft(repository, draft.value.draft, draft.value.imageBlob);
  if (!generated.ok) {
    return generated;
  }
  return succeed({ path: pathToLastRound(workspaceId, generated.value.roundId) });
}

export async function fetchLaunchSeed(slug: string): Promise<LaunchSeed | null> {
  const response = await fetch(`/__vcr/seeds/${encodeURIComponent(slug)}`);
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`The studio server refused the session seed (${response.status}).`);
  }
  return (await response.json()) as LaunchSeed;
}

// === PRIVATE HELPERS ===

function pathToLastRound(workspaceId: WorkspaceId, roundId: RoundId | null): string {
  return roundId ? `/w/${encodeURIComponent(workspaceId)}/r/${encodeURIComponent(roundId)}` : "/";
}

async function buildDraft(
  slug: string,
  seed: LaunchSeed,
): Promise<Result<{ draft: BriefDraft; imageBlob: Blob | null }>> {
  const batchSize = BATCH_SIZES.includes(seed.count as BatchSize) ? (seed.count as BatchSize) : 20;
  const draft: BriefDraft = {
    ...createEmptyDraft(),
    workspaceId: sessionWorkspaceId(slug),
    roundId: asId<RoundId>(`session-${slug}-r1`),
    assetId: asId<AssetId>(`session-${slug}-image`),
    name: seed.name?.trim() || slug,
    direction: seed.brief?.trim() ?? "",
    requiredCopy: (seed.copy ?? "").split("\n"),
    widthText: String(seed.width ?? 1080),
    heightText: String(seed.height ?? 1350),
    batchSize,
  };
  if (!seed.image) {
    return succeed({ draft, imageBlob: null });
  }
  try {
    const blob = await (await fetch(seed.image.dataUrl)).blob();
    const bitmap = await createImageBitmap(blob);
    const image = {
      fileName: seed.image.fileName,
      mimeType: blob.type,
      widthPx: bitmap.width,
      heightPx: bitmap.height,
      byteLength: blob.size,
      role: "reference" as const,
      dataUrl: seed.image.dataUrl,
    };
    bitmap.close();
    return succeed({ draft: { ...draft, image }, imageBlob: blob });
  } catch {
    return fail(
      "invalid-input",
      `The image ${seed.image.fileName} could not be read. Use a PNG, JPEG or WebP file.`,
    );
  }
}
