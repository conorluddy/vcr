import type { Rating } from "@vcr/design-system";
import type { AssetId, CategoryId, JudgmentId, RegionId, RoundId, VariantId, WorkspaceId } from "./ids";

// The studio's data model (PRD-0001). Records are plain, serialisable objects keyed by ID; storage owns persistence.
// Timestamps are ISO 8601 strings.

// === WORKSPACE AND BRIEF ===

export interface Workspace {
  id: WorkspaceId;
  name: string;
  brief: Brief;
  /** Ordered; the first four are offered in the region popover (PRD §6). */
  categoryOrder: readonly CategoryId[];
  createdAt: string;
  updatedAt: string;
  /** Lets home restore the last visited round (PRD §1). */
  lastVisitedRoundId: RoundId | null;
}

export interface Brief {
  direction: string;
  /** Rendered exactly, in order. */
  requiredCopy: readonly string[];
  canvas: CanvasSize;
  assets: readonly BriefAsset[];
  batchSize: BatchSize;
}

export interface CanvasSize {
  widthPx: number;
  heightPx: number;
}

export type BatchSize = 10 | 20 | 50 | 100;

/** fixed: appears unaltered in every design. reference: guides the look only. */
export interface BriefAsset {
  assetId: AssetId;
  role: "fixed" | "reference";
}

/** Binary content (uploads, generated images) is stored separately from records. */
export interface Asset {
  id: AssetId;
  workspaceId: WorkspaceId;
  fileName: string;
  mimeType: string;
  widthPx: number;
  heightPx: number;
  byteLength: number;
}

// === CATEGORIES ===

export interface Category {
  id: CategoryId;
  workspaceId: WorkspaceId;
  name: string;
  /** "What to look for". Future batches use the current wording; past rounds keep their snapshot. */
  guidance: string;
  isArchived: boolean;
}

// === ROUNDS AND VARIANTS ===

export interface Round {
  id: RoundId;
  workspaceId: WorkspaceId;
  /** Sequential label per workspace: 1 shows as R1. */
  number: number;
  name: string | null;
  parent: RoundParent;
  /** Committed when generation starts; never edited afterwards (PRD §9). */
  inputs: RoundInputs;
  createdAt: string;
}

/** root: a first round. round: started from that round. unknown: a legacy round whose parent was never recorded. */
export type RoundParent = { kind: "root" } | { kind: "round"; roundId: RoundId } | { kind: "unknown" };

/** A snapshot, so later edits to notes, ratings or categories leave the round interpretable. */
export interface RoundInputs {
  brief: Brief;
  direction: string;
  requestedCount: number;
  selectedJudgments: readonly JudgmentSnapshot[];
}

export interface JudgmentSnapshot {
  judgmentId: JudgmentId;
  /** Where the crop came from, which may be another branch: a reference link, independent of parentage. */
  source: { roundId: RoundId; variantId: VariantId; regionId: RegionId; rect: RegionRect };
  rating: Rating;
  note: string | null;
  category: { id: CategoryId; name: string; guidance: string } | null;
}

export interface Variant {
  id: VariantId;
  roundId: RoundId;
  /** 1-based position on the sheet, stable from the moment the round starts: 7 shows as V-07. */
  number: number;
  generation: VariantGeneration;
}

/** Tile positions are reserved up front and fill as candidates arrive (PRD §2). */
export type VariantGeneration =
  | { status: "pending"; attempt: number }
  | { status: "done"; artwork: Artwork; completedAt: string }
  | { status: "failed"; attempt: number; error: string };

/** procedural: re-rendered from its recipe. image: a stored raster, for generators that return pixels. */
export type Artwork =
  | { kind: "procedural"; engineVersion: number; seed: number; recipe: JsonValue }
  | { kind: "image"; assetId: AssetId };

// === REGIONS AND JUDGMENTS ===

export interface Region {
  id: RegionId;
  variantId: VariantId;
  roundId: RoundId;
  workspaceId: WorkspaceId;
  /** Sequential label per workspace: 1 shows as M-01. */
  number: number;
  /** In artwork pixels, so it stays on the same detail through zoom and resize. */
  rect: RegionRect;
  /** Set when the person clicked a detectable element rather than drawing. */
  elementLabel: string | null;
  createdAt: string;
}

export interface RegionRect {
  xPx: number;
  yPx: number;
  widthPx: number;
  heightPx: number;
}

/** One opinion about one region: a rating, a note or both, with an optional category (PRD §5). */
export interface Judgment {
  id: JudgmentId;
  regionId: RegionId;
  workspaceId: WorkspaceId;
  categoryId: CategoryId | null;
  /** 0 is unrated. */
  rating: Rating;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export type Polarity = "unrated" | "negative" | "neutral" | "positive";

// === SHARED ===

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };
