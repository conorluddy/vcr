import { type AssetId, createId, type RoundId, type WorkspaceId } from "../../domain/ids";
import type { BatchSize, Brief } from "../../domain/studio.types";

// The brief form's draft: what the person has typed, kept in this browser until generation succeeds.

// === TYPES ===

export const BATCH_SIZES: readonly BatchSize[] = [10, 20, 50, 100];
export const MIN_CANVAS_PX = 64;
export const MAX_CANVAS_PX = 8000;
export const DRAFT_STORAGE_KEY = "vcr-studio:brief-draft";
const MAX_PERSISTED_IMAGE_BYTES = 1_500_000;

export interface DraftImage {
  fileName: string;
  mimeType: string;
  widthPx: number;
  heightPx: number;
  byteLength: number;
  role: "fixed" | "reference";
  /** Kept so a reload restores the image; absent when the file was too large to keep in local storage. */
  dataUrl: string | null;
}

export interface BriefDraft {
  /** Chosen once per draft so a retried Generate never makes a second workspace, round or asset. */
  workspaceId: WorkspaceId;
  roundId: RoundId;
  assetId: AssetId;
  name: string;
  direction: string;
  requiredCopy: readonly string[];
  /** Strings, so half-typed numbers are kept as typed. */
  widthText: string;
  heightText: string;
  batchSize: BatchSize;
  image: DraftImage | null;
}

export type CanvasValidation =
  | { isValid: true; widthPx: number; heightPx: number }
  | { isValid: false; widthMessage: string | null; heightMessage: string | null };

// === PUBLIC API ===

export function createEmptyDraft(): BriefDraft {
  return {
    workspaceId: createId<WorkspaceId>(),
    roundId: createId<RoundId>(),
    assetId: createId<AssetId>(),
    name: "",
    direction: "",
    requiredCopy: [],
    widthText: "1080",
    heightText: "1350",
    batchSize: 20,
    image: null,
  };
}

export function loadDraft(): BriefDraft {
  try {
    const stored = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (stored) {
      const parsed: unknown = JSON.parse(stored);
      if (isDraft(parsed)) {
        return parsed;
      }
    }
  } catch {
    // Unreadable storage or a broken draft: start clean rather than block the form.
  }
  return createEmptyDraft();
}

/** Returns false when the browser refused the write, so the top bar can stop claiming the draft is saved. */
export function saveDraft(draft: BriefDraft): boolean {
  try {
    window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft(): void {
  try {
    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}

export function shouldPersistImage(byteLength: number): boolean {
  return byteLength <= MAX_PERSISTED_IMAGE_BYTES;
}

export function validateCanvas(draft: Pick<BriefDraft, "widthText" | "heightText">): CanvasValidation {
  const widthMessage = describeDimensionProblem("Width", draft.widthText);
  const heightMessage = describeDimensionProblem("Height", draft.heightText);
  if (widthMessage || heightMessage) {
    return { isValid: false, widthMessage, heightMessage };
  }
  return { isValid: true, widthPx: Number(draft.widthText), heightPx: Number(draft.heightText) };
}

/** The Brief to store, or null while the canvas is invalid. Blank copy lines are dropped. */
export function buildBrief(draft: BriefDraft): Brief | null {
  const canvas = validateCanvas(draft);
  if (!canvas.isValid) {
    return null;
  }
  return {
    direction: draft.direction.trim(),
    requiredCopy: draft.requiredCopy.map((line) => line.trim()).filter((line) => line.length > 0),
    canvas: { widthPx: canvas.widthPx, heightPx: canvas.heightPx },
    assets: draft.image ? [{ assetId: draft.assetId, role: draft.image.role }] : [],
    batchSize: draft.batchSize,
  };
}

export function describeProportions(widthPx: number, heightPx: number): string {
  const divisor = greatestCommonDivisor(widthPx, heightPx);
  const orientation = widthPx === heightPx ? "SQUARE" : widthPx > heightPx ? "LANDSCAPE" : "PORTRAIT";
  return `${widthPx / divisor} : ${heightPx / divisor} · ${orientation}`;
}

export function formatByteLength(byteLength: number): string {
  if (byteLength >= 1_000_000) {
    return `${(byteLength / 1_000_000).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(byteLength / 1000))} KB`;
}

// === PRIVATE HELPERS ===

function describeDimensionProblem(label: string, text: string): string | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) {
    return `${label} must be a whole number of pixels.`;
  }
  const value = Number(trimmed);
  if (value < MIN_CANVAS_PX || value > MAX_CANVAS_PX) {
    return `${label} must be between ${MIN_CANVAS_PX} and ${MAX_CANVAS_PX} px.`;
  }
  return null;
}

function greatestCommonDivisor(first: number, second: number): number {
  return second === 0 ? first : greatestCommonDivisor(second, first % second);
}

function isDraft(value: unknown): value is BriefDraft {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const draft = value as Partial<BriefDraft>;
  return (
    typeof draft.workspaceId === "string" &&
    typeof draft.roundId === "string" &&
    typeof draft.assetId === "string" &&
    typeof draft.name === "string" &&
    typeof draft.direction === "string" &&
    Array.isArray(draft.requiredCopy) &&
    typeof draft.widthText === "string" &&
    typeof draft.heightText === "string" &&
    BATCH_SIZES.includes(draft.batchSize as BatchSize)
  );
}
