import { Button } from "@vcr/design-system";
import { useEffect, useLayoutEffect, useMemo } from "react";
import type { WorkspaceId } from "../../domain/ids";
import type { StudioError } from "../../domain/result";
import { RouteLink } from "../../routing/RouteLink";
import type { Navigate } from "../../routing/useRoute";
import { useJudgmentSelection } from "../../services/judgmentSelection";
import { useStudioServices } from "../../services/StudioServices";
import { useStudioQuery } from "../../services/useStudioQuery";
import { ScreenFrame } from "../../shell/ScreenFrame";
import type { ScreenProps } from "../screen.types";
import { CropCard } from "./CropCard";
import { loadMarkedData, type MarkedData } from "./loadMarkedData";
import styles from "./MarkedDetailsScreen.module.css";
import { MarkedFilterBar } from "./MarkedFilterBar";
import { padNumber, pluralise } from "./markedLabels";
import { buildMarkedOverview, DEFAULT_FILTERS } from "./markedOverview";
import { SelectionTray } from "./SelectionTray";
import { useMarkedViewState } from "./useMarkedViewState";

// === PUBLIC API ===

/** Canvas screen: 06 Marked details. PRD-0001 §7. */
export function MarkedDetailsScreen({ route, navigate }: ScreenProps<"marked">) {
  const { workspaceId } = route;
  const query = useStudioQuery(
    (repository) => loadMarkedData(repository, workspaceId as WorkspaceId),
    [workspaceId],
  );
  const { revision } = useStudioServices();

  if (query.status === "loading") {
    return (
      <ScreenFrame title="Marked details" navigate={navigate}>
        <p className={styles.message} role="status">
          Loading marked details…
        </p>
      </ScreenFrame>
    );
  }
  if (query.status === "failed") {
    return (
      <ScreenFrame title="Marked details" navigate={navigate}>
        <LoadFailure error={query.error} onRetry={revision.bump} />
      </ScreenFrame>
    );
  }
  return <MarkedOverviewView data={query.value} navigate={navigate} />;
}

// === PRIVATE HELPERS ===

function LoadFailure({ error, onRetry }: { error: StudioError; onRetry: () => void }) {
  return (
    <div className={styles.screen} role="alert">
      <p className={styles.message}>
        {error.code === "not-found"
          ? "This workspace could not be found. It may have been removed from this browser."
          : `Marked details could not be loaded. ${error.message}`}
      </p>
      {error.code === "not-found" ? null : (
        <div>
          <Button variant="secondary" glyph="↻" onClick={onRetry}>
            RETRY
          </Button>
        </div>
      )}
    </div>
  );
}

function MarkedOverviewView({ data, navigate }: { data: MarkedData; navigate: Navigate }) {
  const { workspace, regions, judgments, categories, rounds, variants } = data;
  const { filters, setFilters, savedScrollPx, saveScrollPx } = useMarkedViewState(workspace.id);
  const selection = useJudgmentSelection(workspace.id);

  useLayoutEffect(() => {
    if (savedScrollPx > 0) {
      window.scrollTo(0, savedScrollPx);
    }
  }, [savedScrollPx]);
  useEffect(() => {
    const remember = () => saveScrollPx(window.scrollY);
    window.addEventListener("scroll", remember, { passive: true });
    return () => window.removeEventListener("scroll", remember);
  }, [saveScrollPx]);

  const overview = useMemo(
    () => buildMarkedOverview({ regions, judgments, categories, rounds, filters }),
    [regions, judgments, categories, rounds, filters],
  );
  const lookups = useMemo(
    () => ({
      variantById: new Map(variants.map((variant) => [variant.id, variant])),
      roundById: new Map(rounds.map((round) => [round.id, round])),
      regionById: new Map(regions.map((region) => [region.id, region])),
      categoryNameById: new Map(categories.map((category) => [category.id as string, category.name])),
    }),
    [variants, rounds, regions, categories],
  );

  const nextRoundSourceId = workspace.lastVisitedRoundId ?? latestRoundId(rounds);
  const selected = selection.selectedJudgmentIds.flatMap((judgmentId) => {
    const judgment = judgments.find((candidate) => candidate.id === judgmentId);
    const region = judgment ? lookups.regionById.get(judgment.regionId) : undefined;
    if (!judgment || !region) {
      return [];
    }
    const categoryName = judgment.categoryId
      ? (lookups.categoryNameById.get(judgment.categoryId) ?? "Category")
      : "No category";
    return [{ judgment, region, categoryName }];
  });

  const { totals } = overview;
  return (
    <ScreenFrame
      title="Marked details"
      navigate={navigate}
      actions={
        <>
          {nextRoundSourceId ? (
            <RouteLink
              className={styles.sheetLink}
              to={{ name: "sheet", workspaceId: workspace.id, roundId: nextRoundSourceId }}
              navigate={navigate}
            >
              SHEET
            </RouteLink>
          ) : null}
          <span className={styles.topCounts}>
            {pluralise(totals.regionCount, "REGION")} · {pluralise(totals.judgmentCount, "JUDGMENT")} ·{" "}
            {padNumber(totals.awaitingReviewCount)} AWAITING REVIEW
          </span>
        </>
      }
    >
      <div className={styles.screen}>
        {regions.length === 0 ? (
          <p className={styles.message}>
            Nothing marked yet. Open a design from a sheet, then click an element or drag across a detail to
            save it here with a rating or a note.
          </p>
        ) : (
          <>
            <MarkedFilterBar
              filters={filters}
              categories={categories}
              rounds={rounds}
              onChange={setFilters}
            />
            <div className={styles.groups}>
              {overview.groups.length === 0 ? (
                <FilteredEmpty
                  onReset={() => setFilters({ ...DEFAULT_FILTERS, browseBy: filters.browseBy })}
                />
              ) : null}
              {overview.groups.map((group) => (
                <section key={group.key} className={styles.group} aria-label={group.title}>
                  <div className={styles.groupHeader}>
                    <h2 className={styles.groupTitle}>{group.title}</h2>
                    <span className={styles.counts}>
                      {pluralise(group.cards.length, "REGION")}
                      {group.judgmentCount > 0
                        ? ` · ${pluralise(group.judgmentCount, "JUDGMENT")} SHOWN`
                        : ""}
                    </span>
                  </div>
                  <ul className={styles.grid}>
                    {group.cards.map((card) => (
                      <li key={card.region.id}>
                        <CropCard
                          {...card}
                          variant={lookups.variantById.get(card.region.variantId)}
                          round={lookups.roundById.get(card.region.roundId)}
                          categoryNameById={lookups.categoryNameById}
                          selectedJudgmentIds={selection.selectedJudgmentIds}
                          onToggleJudgment={selection.toggle}
                          navigate={navigate}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
        <SelectionTray
          selected={selected}
          visibleJudgmentIds={overview.visibleJudgmentIds}
          canStartRound={nextRoundSourceId !== null}
          onRemove={selection.remove}
          onStartRound={() =>
            nextRoundSourceId &&
            navigate({ name: "newRound", workspaceId: workspace.id, roundId: nextRoundSourceId })
          }
        />
      </div>
    </ScreenFrame>
  );
}

function FilteredEmpty({ onReset }: { onReset: () => void }) {
  return (
    <div>
      <p className={styles.message}>Nothing matches these filters.</p>
      <Button variant="text" onClick={onReset}>
        CLEAR FILTERS
      </Button>
    </div>
  );
}

function latestRoundId(rounds: MarkedData["rounds"]) {
  return [...rounds].sort((first, second) => second.number - first.number)[0]?.id ?? null;
}
