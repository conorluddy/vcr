import { useCallback, useSyncExternalStore } from "react";
import type { JudgmentId, WorkspaceId } from "../domain/ids";

// === PUBLIC API ===

/**
 * The judgments a person has chosen to send into the next round (PRD §7, §9). Marked details adds and removes them;
 * New round reads them and lets the person deselect without deleting. Kept per workspace in this browser, so the
 * tray survives navigation and reloads. Saving feedback never selects it automatically.
 */
export function useJudgmentSelection(workspaceId: WorkspaceId): {
  selectedJudgmentIds: readonly JudgmentId[];
  isSelected(judgmentId: JudgmentId): boolean;
  toggle(judgmentId: JudgmentId): void;
  remove(judgmentId: JudgmentId): void;
  clear(): void;
} {
  const storageKey = `${STORAGE_PREFIX}${workspaceId}`;
  const serialised = useSyncExternalStore(subscribe, () => window.localStorage.getItem(storageKey) ?? "[]");
  const selectedJudgmentIds = parseSelection(serialised);

  const write = useCallback(
    (next: readonly JudgmentId[]) => {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
      notify();
    },
    [storageKey],
  );

  return {
    selectedJudgmentIds,
    isSelected: (judgmentId) => selectedJudgmentIds.includes(judgmentId),
    toggle: (judgmentId) =>
      write(
        selectedJudgmentIds.includes(judgmentId)
          ? selectedJudgmentIds.filter((id) => id !== judgmentId)
          : [...selectedJudgmentIds, judgmentId],
      ),
    remove: (judgmentId) => write(selectedJudgmentIds.filter((id) => id !== judgmentId)),
    clear: () => write([]),
  };
}

// === PRIVATE HELPERS ===

const STORAGE_PREFIX = "vcr-studio-selection:";
const listeners = new Set<() => void>();
const parsedCache = new Map<string, readonly JudgmentId[]>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

/** Same string, same array, so React sees a stable value between renders. */
function parseSelection(serialised: string): readonly JudgmentId[] {
  const cached = parsedCache.get(serialised);
  if (cached) {
    return cached;
  }
  const parsed: unknown = JSON.parse(serialised);
  const selection = Array.isArray(parsed)
    ? parsed.filter((id): id is JudgmentId => typeof id === "string")
    : [];
  parsedCache.set(serialised, selection);
  return selection;
}
