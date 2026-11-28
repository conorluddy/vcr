import {
  type AssetId,
  asId,
  type CategoryId,
  type JudgmentId,
  type RegionId,
  type RoundId,
  type VariantId,
  type WorkspaceId,
} from "../domain/ids";
import { fail, type Result, succeed } from "../domain/result";
import type {
  Asset,
  BatchSize,
  Category,
  JsonValue,
  Judgment,
  JudgmentSnapshot,
  Region,
  Round,
  RoundParent,
  Variant,
  Workspace,
} from "../domain/studio.types";
import { DEFAULT_CATEGORIES } from "./defaultCategories";
import type { StoredAssetBlob, StudioRepository, WorkspaceBundle } from "./storage.types";

// Reads the prototype's `vcr-design-explorations` database (apps/design-studio/studio.js) into the new records.
// Legacy shape: project { id, name, brief, copy, width, height, asset?: dataURL, marks[], rounds[] };
// round { id, count, direction, refs[], items[] }; mark { id, round, item, box: [x, y, w, h] as 0..1, role, note, selected }.

const LEGACY_DATABASE_NAME = "vcr-design-explorations";
const BATCH_SIZES: readonly number[] = [10, 20, 50, 100];
const CATEGORY_BY_LEGACY_ROLE: Record<string, string> = {
  title: "Typography",
  palette: "Colour",
  spacing: "Spacing",
  art: "Imagery",
};

// === PUBLIC API ===

export interface LegacyImportReport {
  importedWorkspaceIds: readonly WorkspaceId[];
  /** Already present from an earlier import, so left alone. */
  skippedWorkspaceIds: readonly WorkspaceId[];
  warnings: readonly string[];
}

/** Imports every legacy project into the repository. Safe to repeat: workspaces keep their legacy IDs. */
export async function importLegacyWorkspaces(
  repository: StudioRepository,
  factory: IDBFactory | undefined = globalThis.indexedDB,
): Promise<Result<LegacyImportReport>> {
  const read = await readLegacyProjects(factory);
  if (!read.ok) {
    return read;
  }
  const report = {
    importedWorkspaceIds: [] as WorkspaceId[],
    skippedWorkspaceIds: [] as WorkspaceId[],
    warnings: [] as string[],
  };
  for (const project of read.value) {
    const converted = convertLegacyProject(project, {
      newCategoryId: () => asId<CategoryId>(crypto.randomUUID()),
    });
    report.warnings.push(...converted.warnings);
    const written = await repository.importWorkspaceBundle(converted.bundle);
    if (!written.ok) {
      return written;
    }
    const { wasImported } = written.value.data;
    (wasImported ? report.importedWorkspaceIds : report.skippedWorkspaceIds).push(
      converted.bundle.workspace.id,
    );
  }
  return succeed(report);
}

export interface LegacyProject {
  id: string;
  name?: string;
  brief?: string;
  copy?: string;
  width?: number;
  height?: number;
  asset?: string;
  updated?: number;
  marks?: LegacyMark[];
  rounds?: LegacyRound[];
}

export interface LegacyRound {
  id: string;
  count?: number;
  direction?: string;
  refs?: LegacyMark[];
  items?: Record<string, JsonValue>[];
}

export interface LegacyMark {
  id: string;
  round: number;
  item: number;
  box: [number, number, number, number];
  role?: string;
  note?: string;
  selected?: boolean;
}

/** Pure conversion of one legacy project. Category IDs are injected so tests are deterministic. */
export function convertLegacyProject(
  project: LegacyProject,
  options: { newCategoryId: () => CategoryId },
): { bundle: WorkspaceBundle; warnings: string[] } {
  const warnings: string[] = [];
  const workspaceId = asId<WorkspaceId>(project.id);
  const timestamp = new Date(project.updated ?? Date.now()).toISOString();
  const canvas = { widthPx: project.width ?? 1080, heightPx: project.height ?? 1350 };

  const categories = DEFAULT_CATEGORIES.map(
    (definition): Category => ({
      id: options.newCategoryId(),
      workspaceId,
      ...definition,
      isArchived: false,
    }),
  );
  const categoryIdByName = new Map(categories.map((category) => [category.name, category]));

  const imageAsset = project.asset ? convertAsset(project.asset, workspaceId, canvas, warnings) : null;
  const brief = {
    direction: project.brief ?? "",
    requiredCopy: (project.copy ?? "").split("\n").filter((line) => line.trim() !== ""),
    canvas,
    assets: imageAsset ? [{ assetId: imageAsset.asset.id, role: "reference" as const }] : [],
    batchSize: 20 as BatchSize,
  };

  const legacyRounds = project.rounds ?? [];
  const roundIds = legacyRounds.map((round) => asId<RoundId>(round.id));
  const variantId = (roundIndex: number, itemIndex: number) =>
    asId<VariantId>(`${roundIds[roundIndex]}:${itemIndex}`);
  const marks = project.marks ?? [];
  const markMap = new Map(marks.map((mark) => [mark.id, mark]));

  const regions: Region[] = [];
  const judgments: Judgment[] = [];
  const snapshotByMark = new Map<string, JudgmentSnapshot>();
  marks.forEach((mark, index) => {
    const roundId = roundIds[mark.round];
    if (!roundId) {
      warnings.push(`Mark ${mark.id} points at missing round ${mark.round}; skipped.`);
      return;
    }
    const rect = {
      xPx: mark.box[0] * canvas.widthPx,
      yPx: mark.box[1] * canvas.heightPx,
      widthPx: mark.box[2] * canvas.widthPx,
      heightPx: mark.box[3] * canvas.heightPx,
    };
    const region: Region = {
      id: asId<RegionId>(mark.id),
      variantId: variantId(mark.round, mark.item),
      roundId,
      workspaceId,
      number: index + 1,
      rect,
      elementLabel: null,
      createdAt: timestamp,
    };
    const category = categoryIdByName.get(CATEGORY_BY_LEGACY_ROLE[mark.role ?? ""] ?? "") ?? null;
    const judgment: Judgment = {
      id: asId<JudgmentId>(`${mark.id}:note`),
      regionId: region.id,
      workspaceId,
      categoryId: category?.id ?? null,
      rating: 0,
      note: mark.note?.trim() ? mark.note : null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    regions.push(region);
    judgments.push(judgment);
    snapshotByMark.set(mark.id, {
      judgmentId: judgment.id,
      source: { roundId, variantId: region.variantId, regionId: region.id, rect },
      rating: 0,
      note: judgment.note,
      category: category ? { id: category.id, name: category.name, guidance: category.guidance } : null,
    });
  });

  const rounds: Round[] = [];
  const variants: Variant[] = [];
  legacyRounds.forEach((legacy, roundIndex) => {
    const items = legacy.items ?? [];
    const requestedCount = Math.max(legacy.count ?? items.length, items.length, 1);
    const refs = legacy.refs ?? [];
    rounds.push({
      id: roundIds[roundIndex] as RoundId,
      workspaceId,
      number: roundIndex + 1,
      name: null,
      parent: inferParent(roundIndex, refs, roundIds),
      inputs: {
        brief: {
          ...brief,
          batchSize: (BATCH_SIZES.includes(requestedCount) ? requestedCount : 20) as BatchSize,
        },
        direction: legacy.direction ?? "",
        requestedCount,
        selectedJudgments: refs.flatMap((ref) => snapshotByMark.get(markMap.get(ref.id)?.id ?? ref.id) ?? []),
      },
      createdAt: timestamp,
    });
    for (let index = 0; index < requestedCount; index++) {
      const item = items[index];
      variants.push({
        id: variantId(roundIndex, index),
        roundId: roundIds[roundIndex] as RoundId,
        number: index + 1,
        generation: item
          ? {
              status: "done",
              completedAt: timestamp,
              // The prototype derived its look from a hash of project, round, brief and index, so only the recipe survives.
              artwork: { kind: "procedural", engineVersion: 0, seed: 0, recipe: item },
            }
          : { status: "pending", attempt: 0 },
      });
    }
  });

  const workspace: Workspace = {
    id: workspaceId,
    name: project.name?.trim() || "Untitled exploration",
    brief,
    categoryOrder: categories.map((category) => category.id),
    createdAt: timestamp,
    updatedAt: timestamp,
    lastVisitedRoundId: roundIds.at(-1) ?? null,
  };
  const assets = imageAsset ? [imageAsset] : [];
  return { bundle: { workspace, categories, rounds, variants, regions, judgments, assets }, warnings };
}

// === HELPERS ===

/** The first round is a root; later ones follow the round their first carried-over mark came from, else are unknown. */
function inferParent(roundIndex: number, refs: LegacyMark[], roundIds: RoundId[]): RoundParent {
  if (roundIndex === 0) {
    return { kind: "root" };
  }
  const parentId = refs.length > 0 ? roundIds[refs[0]?.round ?? -1] : undefined;
  return parentId ? { kind: "round", roundId: parentId } : { kind: "unknown" };
}

function convertAsset(
  dataUrl: string,
  workspaceId: WorkspaceId,
  canvas: { widthPx: number; heightPx: number },
  warnings: string[],
): StoredAssetBlob | null {
  const match = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(dataUrl);
  if (!match) {
    warnings.push("The legacy image was not a data URL, so it was not imported.");
    return null;
  }
  const mimeType = match[1] ?? "application/octet-stream";
  const bytes = match[2]
    ? Uint8Array.from(atob(match[3] ?? ""), (char) => char.charCodeAt(0))
    : new TextEncoder().encode(decodeURIComponent(match[3] ?? ""));
  warnings.push(
    "The legacy image's pixel size is unknown without decoding it; the canvas size was recorded instead.",
  );
  const asset: Asset = {
    id: asId<AssetId>(`${workspaceId}:image`),
    workspaceId,
    fileName: "legacy-image",
    mimeType,
    widthPx: canvas.widthPx,
    heightPx: canvas.heightPx,
    byteLength: bytes.byteLength,
  };
  return { asset, blob: new Blob([bytes], { type: mimeType }) };
}

/** Reads all legacy projects, or an empty list when the prototype database never existed (and leaves none behind). */
function readLegacyProjects(factory: IDBFactory | undefined): Promise<Result<LegacyProject[]>> {
  if (!factory) {
    return Promise.resolve(succeed([]));
  }
  return new Promise((resolve) => {
    const opening = factory.open(LEGACY_DATABASE_NAME);
    let didExist = true;
    opening.onupgradeneeded = () => {
      didExist = false;
      opening.transaction?.abort();
    };
    opening.onerror = () => {
      if (!didExist) {
        factory.deleteDatabase(LEGACY_DATABASE_NAME);
        resolve(succeed([]));
        return;
      }
      resolve(
        fail(
          "storage-failed",
          `Could not open the earlier prototype's saved workspaces: ${opening.error?.message ?? "unknown"}.`,
          true,
        ),
      );
    };
    opening.onsuccess = () => {
      const database = opening.result;
      if (!database.objectStoreNames.contains("projects")) {
        database.close();
        resolve(succeed([]));
        return;
      }
      const reading = database.transaction("projects").objectStore("projects").getAll();
      reading.onsuccess = () => {
        database.close();
        resolve(succeed(reading.result as LegacyProject[]));
      };
      reading.onerror = () => {
        database.close();
        resolve(fail("storage-failed", "Could not read the earlier prototype's saved workspaces.", true));
      };
    };
  });
}
