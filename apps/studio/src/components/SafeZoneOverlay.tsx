import { Button } from "@vcr/design-system";
import { useSyncExternalStore } from "react";
import type { SafeZoneGuide } from "../domain/studio.types";
import styles from "./SafeZoneOverlay.module.css";

// === PUBLIC API ===

/** Dashed outline of the brief's safe zone over a variant; shown only while the toggle is on. */
export function SafeZoneOverlay({
  guide,
  inset = "artboard",
}: {
  guide: SafeZoneGuide | undefined;
  inset?: "artboard" | "tile";
}) {
  const isVisible = useSafeZoneVisibility();
  if (!guide || !isVisible) {
    return null;
  }
  return (
    <div
      className={inset === "tile" ? styles.tileFrame : styles.artboardFrame}
      aria-hidden="true"
      data-testid="safe-zone-overlay"
    >
      <div
        className={styles.zone}
        style={{
          top: percent(guide.topFraction),
          right: percent(guide.rightFraction),
          bottom: percent(guide.bottomFraction),
          left: percent(guide.leftFraction),
        }}
      >
        <span className={styles.label}>{guide.name}</span>
      </div>
    </div>
  );
}

/** Shows or hides the safe-zone overlay on every variant; remembered in this browser. */
export function SafeZoneToggle({ guide }: { guide: SafeZoneGuide | undefined }) {
  const isVisible = useSafeZoneVisibility();
  if (!guide) {
    return null;
  }
  return (
    <Button variant="secondary" aria-pressed={isVisible} onClick={() => writeVisibility(!isVisible)}>
      Safe zone · {guide.name}
    </Button>
  );
}

// === PRIVATE HELPERS ===

const STORAGE_KEY = "vcr-studio-safe-zone-visible";
const listeners = new Set<() => void>();

function useSafeZoneVisibility(): boolean {
  return useSyncExternalStore(subscribe, readVisibility, () => false);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function readVisibility(): boolean {
  return globalThis.localStorage?.getItem(STORAGE_KEY) === "true";
}

function writeVisibility(isVisible: boolean): void {
  globalThis.localStorage?.setItem(STORAGE_KEY, String(isVisible));
  for (const listener of listeners) {
    listener();
  }
}

function percent(fraction: number): string {
  return `${fraction * 100}%`;
}
