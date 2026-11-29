import { Kbd, Progress, Segmented, VariantTile } from "@vcr/design-system";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RoundId, VariantId } from "../../domain/ids";
import type { Variant } from "../../domain/studio.types";
import type { Navigate } from "../../routing/useRoute";
import { useStudioServices } from "../../services/StudioServices";
import { useRoundProgress } from "../../services/useRoundProgress";
import { releaseThumbnails, useArtworkThumbnailUrl } from "./artworkThumbnail";
import styles from "./SheetView.module.css";
import type { SheetData } from "./sheetData";
import { formatVariantLabel } from "./sheetData";
import { readSheetMemory, type SheetFilter, writeSheetMemory } from "./sheetMemory";

// === PUBLIC API ===

/** Heading with live progress, the All / Marked filter and the grid of tiles. */
export function SheetView({ data, navigate }: { data: SheetData; navigate: Navigate }) {
  const { round, variants, markCountByVariant } = data;
  const progress = useRoundProgress(round.id);
  const counts = progress ?? countFromVariants(variants);
  const [filter, setFilter] = useState<SheetFilter>(() => readSheetMemory(round.id).filter);
  const [openedVariantNumber, setOpenedVariantNumber] = useState(
    () => readSheetMemory(round.id).openedVariantNumber,
  );
  const gridRef = useRef<HTMLDivElement>(null);

  const latestVariantIds = useRef<readonly VariantId[]>([]);
  latestVariantIds.current = variants.map((variant) => variant.id);
  useEffect(() => () => releaseThumbnails(latestVariantIds.current), []);
  useRestoredPosition(round.id, gridRef);
  useRememberScroll(round.id);
  useMarkedShortcut(() => changeFilter((current) => (current === "marked" ? "all" : "marked")));

  const markedVariants = variants.filter((variant) => (markCountByVariant.get(variant.id) ?? 0) > 0);
  const shownVariants = filter === "marked" ? markedVariants : variants;
  const totalCount = counts.total;
  const percentComplete = totalCount === 0 ? 0 : (counts.done / totalCount) * 100;

  function changeFilter(next: SheetFilter | ((current: SheetFilter) => SheetFilter)) {
    setFilter((current) => {
      const resolved = typeof next === "function" ? next(current) : next;
      writeSheetMemory(round.id, { ...readSheetMemory(round.id), filter: resolved });
      return resolved;
    });
  }

  function openVariant(variant: Variant) {
    setOpenedVariantNumber(variant.number);
    writeSheetMemory(round.id, { filter, scrollTopPx: window.scrollY, openedVariantNumber: variant.number });
    navigate({ name: "inspect", workspaceId: data.workspace.id, roundId: round.id, variantId: variant.id });
  }

  return (
    <div className={styles.sheet}>
      <div className={styles.heading}>
        <h2 className={styles.roundName}>{round.name ?? `Round ${round.number}`}</h2>
        <span className={styles.lineage}>{describeLineage(data)}</span>
        <span className={styles.spacer} />
        <div className={styles.progress} aria-live="polite">
          <div className={styles.counts}>
            <span>■ {pad(counts.done)} DONE</span>
            <span>□ {pad(counts.pending)} PENDING</span>
            <span className={counts.failed > 0 ? styles.failedCount : undefined}>
              ◇ {pad(counts.failed)} FAILED
            </span>
          </div>
          <Progress valuePercent={percentComplete} label={`Round ${round.number} generating`} />
        </div>
        <Segmented
          aria-label="Filter variants"
          options={[
            { value: "all", label: `ALL · ${variants.length}` },
            { value: "marked", label: `MARKED · ${markedVariants.length}` },
          ]}
          value={filter}
          onValueChange={(value) => changeFilter(value === "marked" ? "marked" : "all")}
        />
      </div>
      {shownVariants.length === 0 ? (
        <EmptyFilter hasAnyDone={counts.done > 0} />
      ) : (
        <div className={styles.grid} ref={gridRef}>
          {shownVariants.map((variant) => (
            <SheetTile
              key={variant.id}
              variant={variant}
              data={data}
              isOpened={variant.number === openedVariantNumber}
              onOpen={() => openVariant(variant)}
            />
          ))}
        </div>
      )}
      <p className={styles.hint}>
        Inspect while work continues. <Kbd>↵</Kbd> open <Kbd>M</Kbd> marked only
      </p>
    </div>
  );
}

// === PRIVATE HELPERS ===

function SheetTile({
  variant,
  data,
  isOpened,
  onOpen,
}: {
  variant: Variant;
  data: SheetData;
  isOpened: boolean;
  onOpen: () => void;
}) {
  const { generation } = useStudioServices();
  const { brief } = data.round.inputs;
  const artwork = variant.generation.status === "done" ? variant.generation.artwork : null;
  const thumbnailUrl = useArtworkThumbnailUrl(variant.id, artwork, brief);
  return (
    <VariantTile
      data-variant-number={variant.number}
      variantId={formatVariantLabel(variant.number)}
      state={variant.generation.status}
      src={thumbnailUrl}
      aspectRatio={`${brief.canvas.widthPx} / ${brief.canvas.heightPx}`}
      markCount={data.markCountByVariant.get(variant.id) ?? 0}
      isSelected={isOpened}
      onOpen={onOpen}
      onRetry={() => void generation.retry(data.round.id, variant.id)}
    />
  );
}

function EmptyFilter({ hasAnyDone }: { hasAnyDone: boolean }) {
  return (
    <div className={styles.empty} role="status">
      <h3 className={styles.emptyHeading}>
        {hasAnyDone ? "Nothing marked yet" : "Waiting for the first image"}
      </h3>
      <p>
        {hasAnyDone
          ? "Open a design and mark a detail to see it here."
          : "Designs appear as they finish. Marking starts once one is ready."}
      </p>
    </div>
  );
}

function describeLineage({ round, parentRound }: SheetData): string {
  const label = `R${round.number}`;
  if (round.parent.kind === "root") {
    return `${label} · ROOT`;
  }
  if (parentRound) {
    return `${label} · FROM R${parentRound.number}`;
  }
  return `${label} · PARENT UNKNOWN`;
}

function countFromVariants(variants: readonly Variant[]) {
  const count = (status: Variant["generation"]["status"]) =>
    variants.filter((variant) => variant.generation.status === status).length;
  return { total: variants.length, done: count("done"), failed: count("failed"), pending: count("pending") };
}

function pad(count: number): string {
  return String(count).padStart(2, "0");
}

/** Puts back the scroll and keyboard focus the person left with, once the tiles are in the page. */
function useRestoredPosition(roundId: RoundId, gridRef: React.RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const memory = readSheetMemory(roundId);
    if (memory.openedVariantNumber !== null) {
      const openedButton = gridRef.current?.querySelector<HTMLElement>(
        `[data-variant-number="${memory.openedVariantNumber}"] button`,
      );
      openedButton?.focus({ preventScroll: true });
    }
    window.scrollTo(0, memory.scrollTopPx);
  }, [roundId, gridRef]);
}

function useRememberScroll(roundId: RoundId) {
  useEffect(() => {
    const remember = () =>
      writeSheetMemory(roundId, { ...readSheetMemory(roundId), scrollTopPx: window.scrollY });
    window.addEventListener("scroll", remember, { passive: true });
    return () => window.removeEventListener("scroll", remember);
  }, [roundId]);
}

function useMarkedShortcut(toggleMarkedOnly: () => void) {
  const latestToggle = useRef(toggleMarkedOnly);
  latestToggle.current = toggleMarkedOnly;
  const handleKey = useCallback((event: KeyboardEvent) => {
    const isModified = event.metaKey || event.ctrlKey || event.altKey;
    if (event.key.toLowerCase() !== "m" || isModified || isTypingTarget(event.target)) {
      return;
    }
    latestToggle.current();
  }, []);
  useEffect(() => {
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [handleKey]);
}

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}
