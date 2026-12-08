import type { Rating } from "@vcr/design-system";
import type { CategoryId, JudgmentId, RegionId, RoundId, VariantId, WorkspaceId } from "./ids";

// The studio's data model (PRD-0001), mapped from the session folder contract (@vcr/studio-session) in one place:
// src/session/sessionMapping.ts.
// Timestamps are ISO 8601 strings.

// === WORKSPACE AND BRIEF ===

/** A studio session (PRD-0002 §1): the agent renders its rounds; the app shows them and records judgments. */
export interface Workspace {
  /** The session folder name, e.g. "poster-study". */
  id: WorkspaceId;
  name: string;
  brief: Brief;
  references: readonly Reference[];
  /** Ordered; the first four are offered in the region popover (PRD-0001 §6). Kept in this browser. */
  categoryOrder: readonly CategoryId[];
  createdAt: string;
}

/** An image the person gave the agent with the brief (PRD-0002 §4). */
export interface Reference {
  id: string;
  imageUrl: string;
  /** fixed: appears unaltered in every variant. guide: steers the look only. */
  role: "fixed" | "guide";
  /** The person's own words. Agent observations are never merged in (ADR-0012). */
  note: string | null;
  provenance: { kind: "file"; sourcePath: string } | { kind: "inspiration"; itemId: string };
}

export interface Brief {
  direction: string;
  /** Rendered exactly, in order. */
  requiredCopy: readonly string[];
  canvas: CanvasSize;
  /** Upper limit on variants per round; the agent picks how many. */
  maxVariants: number;
  /** The brief's safe-zone preset as fractions of the canvas; absent when the brief sets none. */
  safeZone?: SafeZoneGuide | undefined;
}

/** Insets as fractions of the canvas, so the overlay scales with any display size. */
export interface SafeZoneGuide {
  name: string;
  topFraction: number;
  rightFraction: number;
  bottomFraction: number;
  leftFraction: number;
}

export interface CanvasSize {
  widthPx: number;
  heightPx: number;
}

// === CATEGORIES ===

export interface Category {
  id: CategoryId;
  workspaceId: WorkspaceId;
  name: string;
  /** "What to look for". Judgments carry a snapshot, so past rounds keep the wording they were judged with. */
  guidance: string;
  isArchived: boolean;
}

// === ROUNDS AND VARIANTS ===

/** rendering: the agent is still adding variants. ready: the person can judge. judged: sent to the agent, locked. */
export type RoundStatus = "rendering" | "ready" | "judged";

export interface Round {
  /** The round folder, e.g. "01". */
  id: RoundId;
  workspaceId: WorkspaceId;
  /** 1 shows as R1. */
  number: number;
  name: string | null;
  status: RoundStatus;
  parent: RoundParent;
  inputs: RoundInputs;
  /** What the agent changed and why; null while it is still rendering. */
  summary: string | null;
  /** The person's note sent with the round, once judged. */
  personNote: string | null;
  createdAt: string;
}

/** root: a first round. round: the agent made it after that round was judged. */
export type RoundParent = { kind: "root" } | { kind: "round"; roundId: RoundId } | { kind: "unknown" };

/** What the round was made from, as recorded on disk. */
export interface RoundInputs {
  brief: Brief;
  direction: string;
  /** The round's variant limit, copied from the brief when it started. */
  requestedCount: number;
  /** Earlier judgments the round's variants respond to. */
  selectedJudgments: readonly JudgmentSnapshot[];
}

export interface JudgmentSnapshot {
  judgmentId: JudgmentId;
  source: { roundId: RoundId; variantId: VariantId; regionId: RegionId; rect: RegionRect };
  rating: Rating;
  note: string | null;
  category: { id: CategoryId; name: string; guidance: string } | null;
}

export interface Variant {
  /** Unique in the session: the round folder and the variant file stem, e.g. "01-v03". */
  id: VariantId;
  roundId: RoundId;
  /** 1-based position on the sheet: 7 shows as V-07. */
  number: number;
  artwork: Artwork;
  /** Catalogue tool that rendered it. */
  tool: string;
}

/** An image the agent rendered, served by the studio server. */
export interface Artwork {
  imageUrl: string;
}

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
