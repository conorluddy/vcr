// The studio session folder (PRD-0002 §1, ADR-0016): the only interface between the agent, which renders
// variants, and the studio app, which shows them and records the person's judgments.
//
// studio/<session>/
//   brief.json                       SessionBrief
//   references/references.json       ReferenceManifest, plus the copied files it lists
//   rounds/<NN>/round.json           RoundRecord
//   rounds/<NN>/variants/<id>.json   VariantRecord, beside its image
//   rounds/<NN>/judgments.json       JudgmentsRecord (written by the app; locked once judged)
//
// Field names are snake_case like every other VCR file contract. Timestamps are ISO 8601 strings.
// JSON Schemas for each file live in catalog/schemas/studio-*.schema.json.

// === CONSTANTS ===

export const SESSION_SCHEMA_VERSION = "1.0.0";
export const DEFAULT_MAX_VARIANTS = 12;

export const SESSION_PATHS = {
  root: "studio",
  brief: "brief.json",
  references: "references",
  referenceManifest: "references/references.json",
  rounds: "rounds",
  roundFile: "round.json",
  variants: "variants",
  judgmentsFile: "judgments.json",
} as const;

/** A session folder name; also what `vcr studio --session` accepts. */
export const SESSION_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,79}$/;
/** A round folder: two digits, 01 upwards. */
export const ROUND_DIRECTORY_PATTERN = /^\d{2}$/;
/** A variant ID: also its JSON file name and image stem. */
export const VARIANT_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;

// === BRIEF AND REFERENCES ===

export interface SessionBrief {
  schema_version: string;
  title: string;
  direction: string;
  /** Rendered exactly, in order. */
  required_copy: string[];
  canvas: { width_px: number; height_px: number };
  /** Upper limit on variants per round; the agent chooses how many up to it. Defaults to DEFAULT_MAX_VARIANTS. */
  max_variants?: number;
  /** Safe-zone preset ID from references/typography/rules.json `safe_zones`, or "none". Set whenever the brief names a platform. */
  safe_zone?: string;
  created_at: string;
}

export interface ReferenceManifest {
  schema_version: string;
  references: ReferenceEntry[];
}

/** fixed: appears unaltered in every variant. guide: steers the look only. */
export type ReferenceRole = "fixed" | "guide";

export interface ReferenceEntry {
  id: string;
  /** Relative to references/. */
  file: string;
  role: ReferenceRole;
  /** sha256 of the copied file, so a changed file is caught. */
  sha256: string;
  provenance: ReferenceProvenance;
  /** The person's words about it, kept apart from any agent observation (ADR-0012). */
  note: string | null;
  added_at: string;
}

/** file: copied from a path the person gave. inspiration: copied from a workspace inspiration-library item (ADR-0011). */
export type ReferenceProvenance = { kind: "file"; source_path: string } | { kind: "inspiration"; item_id: string };

// === ROUNDS ===

export type RoundStatus = "rendering" | "ready" | "judged";

interface RoundBase {
  schema_version: string;
  /** Matches the folder: 1 lives in rounds/01. */
  number: number;
  /** Copied from the brief when the round starts, so a later brief edit leaves the round interpretable. */
  max_variants: number;
  created_at: string;
}

/** The agent is still rendering: variants may be partial and the summary may be unwritten. */
export interface RenderingRound extends RoundBase {
  status: "rendering";
  variant_count: number;
  summary: string | null;
}

/** Every variant is on disk; the person can judge. */
export interface ReadyRound extends RoundBase {
  status: "ready";
  variant_count: number;
  /** What the agent changed and why, including why it chose this many variants. */
  summary: string;
  ready_at: string;
}

/** The person sent the round to the agent. Its judgments are locked. */
export interface JudgedRound extends RoundBase {
  status: "judged";
  variant_count: number;
  summary: string;
  ready_at: string;
  judged_at: string;
  /** The person's note on the whole round, if any. */
  person_note: string | null;
}

export type RoundRecord = RenderingRound | ReadyRound | JudgedRound;

// === VARIANTS ===

export interface VariantRecord {
  schema_version: string;
  /** Matches the file name: variants/<id>.json. */
  id: string;
  /** 1-based position on the sheet: 7 shows as V-07. */
  number: number;
  /** Relative to the round folder, e.g. variants/v01.png. */
  image: string;
  /** Catalogue tool ID that rendered it. */
  tool: string;
  /** Whatever the tool needs to remake it. */
  settings: { [key: string]: JsonValue };
  seed: number | null;
  /** Judgment IDs from earlier rounds this variant acts on; empty for a fresh direction. */
  responds_to: string[];
  /** Where the variant's text sits, in brief canvas pixels; lets `round ready` check it against the brief's safe zone. */
  text_boxes?: VariantTextBox[];
  created_at: string;
}

export interface VariantTextBox {
  text: string;
  x_px: number;
  y_px: number;
  width_px: number;
  height_px: number;
}

// === JUDGMENTS (PRD-0001 judgment model) ===

/** 0 is unrated; 1 strongest dislike through 5 strongest like. Same scale as the design system's Rating. */
export type SessionRating = 0 | 1 | 2 | 3 | 4 | 5;

export interface JudgmentsRecord {
  schema_version: string;
  round: number;
  /** True once the round is judged; nothing may change afterwards. */
  locked: boolean;
  regions: RegionRecord[];
  judgments: JudgmentRecord[];
}

export interface RegionRecord {
  id: string;
  variant_id: string;
  /** Sequential label across the session: 1 shows as M-01. */
  number: number;
  /** In image pixels. */
  rect: { x_px: number; y_px: number; width_px: number; height_px: number };
  /** Set when the person clicked a detectable element rather than drawing. */
  element_label: string | null;
  created_at: string;
}

/** One opinion about one region: a rating, a note or both, with an optional category snapshot. */
export interface JudgmentRecord {
  id: string;
  region_id: string;
  rating: SessionRating;
  note: string | null;
  category: { id: string; name: string; guidance: string } | null;
  created_at: string;
  updated_at: string;
}

// === LOADED SESSION AND ISSUES ===

/** One session read from disk. Documents that failed to parse or schema-check are absent. */
export interface LoadedSession {
  id: string;
  brief: SessionBrief | undefined;
  references: ReferenceManifest | undefined;
  /** Relative to references/, with each file's sha256. */
  referenceFiles: ReadonlyMap<string, string>;
  rounds: LoadedRound[];
}

export interface LoadedRound {
  /** The folder name, e.g. "01". */
  directory: string;
  round: RoundRecord | undefined;
  variants: LoadedVariant[];
  judgments: JudgmentsRecord | undefined;
  /** Every file under the round folder, relative to it, e.g. variants/v01.png. */
  files: ReadonlySet<string>;
}

export interface LoadedVariant {
  /** The file stem, which must match the record's id. */
  fileId: string;
  variant: VariantRecord | undefined;
}

/** Machine-parseable, with where it was found: `file` relative to the session folder, `path` a JSON pointer. */
export interface SessionIssue {
  code: SessionIssueCode;
  message: string;
  retryable: boolean;
  file: string;
  path: string;
  suggestion?: string;
}

export type SessionIssueCode =
  | "STUDIO_SCHEMA_INVALID"
  | "STUDIO_SESSION_ID"
  | "STUDIO_BRIEF_MISSING"
  | "STUDIO_REFERENCE_MISSING"
  | "STUDIO_REFERENCE_CHANGED"
  | "STUDIO_REFERENCE_DUPLICATE"
  | "STUDIO_ROUND_MISSING"
  | "STUDIO_ROUND_SEQUENCE"
  | "STUDIO_ROUND_NUMBER"
  | "STUDIO_ROUND_OPEN"
  | "STUDIO_ROUND_LIMIT"
  | "STUDIO_VARIANT_COUNT"
  | "STUDIO_VARIANT_ID"
  | "STUDIO_VARIANT_NUMBER"
  | "STUDIO_VARIANT_IMAGE"
  | "STUDIO_VARIANT_RESPONDS_TO"
  | "STUDIO_JUDGMENTS_ROUND"
  | "STUDIO_JUDGMENTS_EARLY"
  | "STUDIO_JUDGMENTS_LOCK"
  | "STUDIO_JUDGMENTS_REFERENCE"
  | "STUDIO_JUDGMENTS_DUPLICATE";

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
