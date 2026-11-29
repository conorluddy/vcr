import { asId, type JudgmentId, type RegionId, type RoundId, type WorkspaceId } from "../domain/ids";
import { type Result, succeed } from "../domain/result";
import type { Brief, Variant } from "../domain/studio.types";
import type { StudioServices } from "./StudioServices";

// === PUBLIC API ===

export const DEMO_WORKSPACE_ID = asId<WorkspaceId>("demo-context-poster");
export const DEMO_ROUND_ID = asId<RoundId>("demo-context-poster-r1");

/**
 * Development only: a workspace like the canvas screens show (Context poster, R1 of 20, two marked regions with
 * judgments), so every screen can be built before the brief screen exists. Idempotent: safe to run on every load.
 */
export async function ensureDemoWorkspace(services: StudioServices): Promise<Result<void>> {
  const { repository } = services;
  const workspace = await repository.ensureWorkspace({
    id: DEMO_WORKSPACE_ID,
    name: "Context poster",
    brief: DEMO_BRIEF,
  });
  if (!workspace.ok) {
    return workspace;
  }
  const round = await repository.createRound({
    id: DEMO_ROUND_ID,
    workspaceId: DEMO_WORKSPACE_ID,
    parent: { kind: "root" },
    name: "Open exploration",
    inputs: { brief: DEMO_BRIEF, direction: "", requestedCount: 20, selectedJudgments: [] },
  });
  if (!round.ok) {
    return round;
  }
  const isNewRound = round.value.changes.length > 0;
  if (!isNewRound) {
    return succeed(undefined);
  }
  await services.generation.ensureRunning(DEMO_ROUND_ID);
  return markDemoRegions(services, round.value.data.variants);
}

// === PRIVATE HELPERS ===

const DEMO_BRIEF: Brief = {
  direction:
    "A poster for an app that builds context. Quiet, technical, confident. Open on composition, type and image treatment.",
  requiredCopy: ["Build context, not prompts.", "Available this winter"],
  canvas: { widthPx: 1080, heightPx: 1350 },
  assets: [],
  batchSize: 20,
};

async function markDemoRegions(
  services: StudioServices,
  variants: readonly Variant[],
): Promise<Result<void>> {
  const { repository } = services;
  const variantSeven = variants.find((variant) => variant.number === 7);
  const categories = await repository.listCategories(DEMO_WORKSPACE_ID);
  if (!variantSeven || !categories.ok) {
    return succeed(undefined);
  }
  const [typography, colour] = categories.value;
  const headline = asId<RegionId>("demo-region-headline");
  const caption = asId<RegionId>("demo-region-space");
  const variantId = variantSeven.id;
  const savedHeadline = await repository.saveRegion({
    id: headline,
    variantId,
    rect: { xPx: 66, yPx: 76, widthPx: 704, heightPx: 298 },
    elementLabel: "Headline",
  });
  const savedCaption = await repository.saveRegion({
    id: caption,
    variantId,
    rect: { xPx: 520, yPx: 1080, widthPx: 460, heightPx: 190 },
    elementLabel: null,
  });
  if (!savedHeadline.ok) {
    return savedHeadline;
  }
  if (!savedCaption.ok) {
    return savedCaption;
  }
  const judgments = [
    {
      id: "demo-judgment-1",
      regionId: headline,
      categoryId: typography?.id ?? null,
      rating: 5,
      note: "The letterforms. Light weight at this scale.",
    },
    {
      id: "demo-judgment-2",
      regionId: headline,
      categoryId: typography?.id ?? null,
      rating: 2,
      note: "Line breaks orphan “not prompts.”",
    },
    { id: "demo-judgment-3", regionId: headline, categoryId: colour?.id ?? null, rating: 1, note: null },
  ] as const;
  for (const judgment of judgments) {
    const saved = await repository.saveJudgment({ ...judgment, id: asId<JudgmentId>(judgment.id) });
    if (!saved.ok) {
      return saved;
    }
  }
  services.revision.bump();
  return succeed(undefined);
}
