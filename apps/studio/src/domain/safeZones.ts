// Safe-zone presets are canonical in references/typography/rules.json (TYPO-SAFE); the app reads the same file as `vcr lint`.
import rules from "../../../../references/typography/rules.json";
import type { SafeZoneGuide } from "./studio.types";

interface SafeZonePreset {
  width: number;
  height: number;
  inset: { top: number; right: number; bottom: number; left: number };
}

const PRESETS: Record<string, SafeZonePreset> = rules.safe_zones;

// === PUBLIC API ===

/** The preset as canvas fractions; undefined for no preset, "none" or an unknown ID (the CLI refuses those at brief creation). */
export function safeZoneGuideFor(presetId: string | undefined): SafeZoneGuide | undefined {
  const preset = presetId ? PRESETS[presetId] : undefined;
  if (!presetId || !preset) {
    return undefined;
  }
  return {
    name: presetId,
    topFraction: preset.inset.top / preset.height,
    rightFraction: preset.inset.right / preset.width,
    bottomFraction: preset.inset.bottom / preset.height,
    leftFraction: preset.inset.left / preset.width,
  };
}
