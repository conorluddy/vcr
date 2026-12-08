// Checks studio variant text against the brief's safe zone (TYPO-SAFE presets in references/typography/rules.json).
// Variants are images, so text positions come from the variant JSON (`text_boxes`) or a sidecar <id>.svg/.html measured in Chromium.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { lintScene, loadSafeZone, type Rectangle, type SafeZone } from "@vcr/lint";
import type { SessionBrief, VariantRecord, VariantTextBox } from "@vcr/studio-session";
import { fail, ok, type Result } from "./result.types.js";

// === TYPES ===

export interface SafeZoneCrossing {
  variant: string;
  text: string;
  /** Which edge of the safe rectangle the text crosses, and by how many canvas pixels. */
  edge: "top" | "right" | "bottom" | "left";
  measured_px: number;
  limit_px: number;
  source: "text_boxes" | "sidecar";
}

export interface SafeZoneCheck {
  safe_zone: string;
  verified: boolean;
  crossings: SafeZoneCrossing[];
  /** Variants with neither text_boxes nor a sidecar: their text was not checked. */
  unchecked: string[];
}

// === PUBLIC API ===

/** null when the brief sets no safe zone (or "none"). */
export async function checkVariantSafeZones(harnessRoot: string, brief: SessionBrief, variantsDirectory: string, variants: VariantRecord[]): Promise<Result<SafeZoneCheck | null>> {
  if (!brief.safe_zone || brief.safe_zone === "none") return ok(null);
  const loaded = loadSafeZone(harnessRoot, brief.safe_zone);
  if (!loaded.ok) return loaded;
  const safeZone = loaded.value;
  const safe = safeRectangleFor(safeZone, brief.canvas.width_px, brief.canvas.height_px);
  const check: SafeZoneCheck = { safe_zone: safeZone.name, verified: safeZone.verified, crossings: [], unchecked: [] };
  for (const variant of variants) {
    if (variant.text_boxes && variant.text_boxes.length > 0) {
      check.crossings.push(...variant.text_boxes.flatMap((box) => crossingsFor(variant.id, box.text, rectangleOf(box), safe, "text_boxes")));
      continue;
    }
    const sidecar = ["svg", "html"].map((extension) => join(variantsDirectory, `${variant.id}.${extension}`)).find(existsSync);
    if (!sidecar) {
      check.unchecked.push(variant.id);
      continue;
    }
    const measured = await measureSidecar(variant.id, sidecar, brief, safeZone);
    if (!measured.ok) return measured;
    check.crossings.push(...measured.value);
  }
  return ok(check);
}

export function describeSafeZoneCheck(check: SafeZoneCheck): string {
  const lines = check.crossings.map((crossing) => `  ${crossing.variant}: "${crossing.text}" crosses the ${crossing.edge} edge (${crossing.measured_px} px vs ${crossing.limit_px} px)`);
  if (check.unchecked.length > 0) lines.push(`  not checked (add text_boxes to the variant JSON or a <id>.svg/.html sidecar): ${check.unchecked.join(", ")}`);
  const heading = `safe zone ${check.safe_zone}${check.verified ? "" : " (unverified preset)"}: ${check.crossings.length} crossing${check.crossings.length === 1 ? "" : "s"}`;
  return [heading, ...lines].join("\n");
}

/** Refuses an unknown preset at brief creation, so the mistake surfaces before any round. */
export function checkSafeZoneName(harnessRoot: string, name: unknown): Result<void> {
  if (name === undefined || name === "none") return ok(undefined);
  if (typeof name !== "string") return fail("STUDIO_SCHEMA_INVALID", "safe_zone must be a preset ID from references/typography/rules.json, or none.");
  const loaded = loadSafeZone(harnessRoot, name);
  return loaded.ok ? ok(undefined) : loaded;
}

// === PRIVATE HELPERS ===

function safeRectangleFor(safeZone: SafeZone, width: number, height: number): Rectangle {
  const scaleX = width / safeZone.width;
  const scaleY = height / safeZone.height;
  return { left: safeZone.inset.left * scaleX, top: safeZone.inset.top * scaleY, right: width - safeZone.inset.right * scaleX, bottom: height - safeZone.inset.bottom * scaleY };
}

function rectangleOf(box: VariantTextBox): Rectangle {
  return { left: box.x_px, top: box.y_px, right: box.x_px + box.width_px, bottom: box.y_px + box.height_px };
}

function crossingsFor(variant: string, text: string, rect: Rectangle, safe: Rectangle, source: SafeZoneCrossing["source"]): SafeZoneCrossing[] {
  const preview = text.trim().slice(0, 30);
  const crossings: SafeZoneCrossing[] = [];
  const add = (edge: SafeZoneCrossing["edge"], measured: number, limit: number) => crossings.push({ variant, text: preview, edge, measured_px: Math.round(measured), limit_px: Math.round(limit), source });
  if (rect.top < safe.top) add("top", rect.top, safe.top);
  if (rect.bottom > safe.bottom) add("bottom", rect.bottom, safe.bottom);
  if (rect.left < safe.left) add("left", rect.left, safe.left);
  if (rect.right > safe.right) add("right", rect.right, safe.right);
  return crossings;
}

/** Wraps the sidecar as a one-frame scene next to it (so relative assets resolve) and measures its DOM text in Chromium. */
async function measureSidecar(variant: string, sidecar: string, brief: SessionBrief, safeZone: SafeZone): Promise<Result<SafeZoneCrossing[]>> {
  const source = readFileSync(sidecar, "utf8");
  const stub = `<script>window.__scene ??= { duration: 1, seek() {} };</script>`;
  const page = sidecar.endsWith(".svg") ? `<!doctype html><html><head>${stub}<style>body{margin:0}</style></head><body>${source.replace(/<\?xml[^>]*>/, "")}</body></html>` : `${stub}${source}`;
  // A dotfile beside the sidecar: hidden, obviously temporary, and relative assets still resolve.
  const wrapper = join(dirname(sidecar), `.${basename(sidecar).replace(/\.(svg|html)$/, "")}.vcr-safe-zone-check.html`);
  writeFileSync(wrapper, page);
  try {
    const outcome = await lintScene({ sceneFile: wrapper, width: brief.canvas.width_px, height: brief.canvas.height_px, safeZone, samples: 1, fps: 1 }, sidecar);
    const textFindings = outcome.findings.filter((finding) => finding.rule === "TYPO-SAFE" || finding.rule === "out-of-frame");
    return ok(textFindings.map((finding) => ({ variant, text: finding.text ?? finding.selector, edge: edgeIn(finding.problem), measured_px: Math.round(finding.measured), limit_px: Math.round(finding.limit), source: "sidecar" as const })));
  } catch (cause) {
    return fail("STUDIO_SIDECAR_UNREADABLE", `Could not measure ${sidecar} in Chromium: ${cause instanceof Error ? cause.message : String(cause)}. Fix the sidecar or give the variant text_boxes instead.`);
  } finally {
    rmSync(wrapper, { force: true });
  }
}

/** Lint states the edge in its problem text ("text bottom edge at ..."). */
function edgeIn(problem: string): SafeZoneCrossing["edge"] {
  return (/\b(top|right|bottom|left) edge\b/.exec(problem)?.[1] ?? "bottom") as SafeZoneCrossing["edge"];
}
