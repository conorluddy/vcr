import { Button } from "@vcr/design-system";
import { useEffect } from "react";
import { asId, type RoundId, type WorkspaceId } from "../../domain/ids";
import { RouteLink } from "../../routing/RouteLink";
import { useStudioMutation } from "../../services/useStudioMutation";
import { useStudioQuery } from "../../services/useStudioQuery";
import { ScreenFrame } from "../../shell/ScreenFrame";
import type { ScreenProps } from "../screen.types";
import styles from "./ContactSheetScreen.module.css";
import { SheetView } from "./SheetView";
import { loadSheetData, type SheetData } from "./sheetData";

// === PUBLIC API ===

/** Canvas screen: 02 Contact sheet. PRD-0001 §3. */
export function ContactSheetScreen({ route, navigate }: ScreenProps<"sheet">) {
  const workspaceId = asId<WorkspaceId>(route.workspaceId);
  const roundId = asId<RoundId>(route.roundId);
  const query = useStudioQuery(
    (repository) => loadSheetData(repository, workspaceId, roundId),
    [workspaceId, roundId],
  );

  if (query.status === "loading") {
    return (
      <ScreenFrame title="Contact sheet" navigate={navigate}>
        <p className={styles.message} role="status">
          Opening the sheet…
        </p>
      </ScreenFrame>
    );
  }
  if (query.status === "failed") {
    return (
      <ScreenFrame title="Contact sheet" navigate={navigate}>
        <div className={styles.message} role={query.error.code === "not-found" ? undefined : "alert"}>
          <h2 className={styles.messageHeading}>
            {query.error.code === "not-found" ? "This round was not found" : "The sheet could not be opened"}
          </h2>
          <p>{query.error.message}</p>
          <RouteLink to={{ name: "home" }} navigate={navigate}>
            Back to home
          </RouteLink>
        </div>
      </ScreenFrame>
    );
  }
  return <LoadedSheet data={query.value} route={route} navigate={navigate} />;
}

// === PRIVATE HELPERS ===

function LoadedSheet({ data, route, navigate }: ScreenProps<"sheet"> & { data: SheetData }) {
  const { workspace, round } = data;
  useRecordVisit(workspace.id, workspace.lastVisitedRoundId, round.id);
  const historyLink = (
    <RouteLink
      className={styles.historyLink}
      to={{ name: "history", workspaceId: route.workspaceId }}
      navigate={navigate}
    >
      R{round.number} · HISTORY ▾
    </RouteLink>
  );
  const topBarActions = (
    <>
      <RouteLink
        className={styles.topBarLink}
        to={{ name: "marked", workspaceId: route.workspaceId }}
        navigate={navigate}
      >
        ◆ MARKED DETAILS · {String(data.regionCount).padStart(2, "0")}
      </RouteLink>
      <Button
        glyph="→"
        onClick={() => navigate({ name: "newRound", workspaceId: route.workspaceId, roundId: route.roundId })}
      >
        New round
      </Button>
    </>
  );
  return (
    <ScreenFrame
      title={workspace.name}
      navigate={navigate}
      actions={topBarActions}
      titleAdornment={historyLink}
    >
      <SheetView data={data} navigate={navigate} />
    </ScreenFrame>
  );
}

/** Home restores the last visited round (PRD §1). Writes only when it changed, so the refresh it causes ends there. */
function useRecordVisit(
  workspaceId: WorkspaceId,
  lastVisitedRoundId: RoundId | null,
  roundId: RoundId,
): void {
  const { run } = useStudioMutation();
  useEffect(() => {
    if (lastVisitedRoundId !== roundId) {
      void run((repository) => repository.updateWorkspace(workspaceId, { lastVisitedRoundId: roundId }));
    }
  }, [run, workspaceId, lastVisitedRoundId, roundId]);
}
