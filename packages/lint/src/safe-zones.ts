// Safe-zone presets live in references/typography/rules.json (canonical, see the KB §14). Read at
// runtime from the harness root so the repository and the installed plugin resolve the same file.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SafeZone } from "./lint.types.js";

// === TYPES ===

export const TYPOGRAPHY_RULES_PATH = "references/typography/rules.json";

/** Structurally the CLI's Result, so the CLI can pass failures straight through. */
type SafeZoneFailure = { ok: false; error: { code: string; message: string; retryable: boolean } };
export type SafeZoneResult = { ok: true; value: SafeZone } | SafeZoneFailure;

// === PUBLIC API ===

export function loadSafeZone(harnessRoot: string, name: string): SafeZoneResult {
  const presets = readSafeZones(harnessRoot);
  if (typeof presets === "string") return { ok: false, error: { code: "TYPOGRAPHY_RULES_UNREADABLE", message: `Cannot read safe zones from ${join(harnessRoot, TYPOGRAPHY_RULES_PATH)}: ${presets}`, retryable: false } };
  const preset = presets[name];
  if (!preset) return { ok: false, error: { code: "UNKNOWN_SAFE_ZONE", message: `No safe-zone preset "${name}". Use one of: ${Object.keys(presets).join(", ")}, or none.`, retryable: false } };
  return { ok: true, value: { name, ...preset } };
}

/** TYPO-INSET's default `values.min_inset_px` from rules.json. */
export function loadMinimumInset(harnessRoot: string): { ok: true; value: number } | SafeZoneFailure {
  try {
    const data = JSON.parse(readFileSync(join(harnessRoot, TYPOGRAPHY_RULES_PATH), "utf8")) as { rules?: Array<{ id?: string; values?: { min_inset_px?: unknown } }> };
    const minimum = data.rules?.find((rule) => rule.id === "TYPO-INSET")?.values?.min_inset_px;
    if (typeof minimum === "number" && minimum >= 0) return { ok: true, value: minimum };
    return { ok: false, error: { code: "TYPOGRAPHY_RULES_UNREADABLE", message: `${join(harnessRoot, TYPOGRAPHY_RULES_PATH)} has no TYPO-INSET rule with values.min_inset_px; pass --min-inset <px>.`, retryable: false } };
  } catch (cause) {
    return { ok: false, error: { code: "TYPOGRAPHY_RULES_UNREADABLE", message: `Cannot read ${join(harnessRoot, TYPOGRAPHY_RULES_PATH)}: ${cause instanceof Error ? cause.message : String(cause)}`, retryable: false } };
  }
}

// === PRIVATE HELPERS ===

/** The presets, or a message saying why they could not be read. */
function readSafeZones(harnessRoot: string): Record<string, Omit<SafeZone, "name">> | string {
  try {
    const data = JSON.parse(readFileSync(join(harnessRoot, TYPOGRAPHY_RULES_PATH), "utf8")) as { safe_zones?: Record<string, Omit<SafeZone, "name">> };
    return data.safe_zones ?? "the file has no safe_zones";
  } catch (cause) {
    return cause instanceof Error ? cause.message : String(cause);
  }
}
