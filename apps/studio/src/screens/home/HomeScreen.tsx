import { Button, GlassPanel, StatusMessage, Tag } from "@vcr/design-system";
import { useState } from "react";
import { useStudioServices } from "../../services/StudioServices";
import { useStudioQuery } from "../../services/useStudioQuery";
import { ScreenFrame } from "../../shell/ScreenFrame";
import type { WorkspaceSummary } from "../../storage/storage.types";
import type { ScreenProps } from "../screen.types";
import styles from "./HomeScreen.module.css";
import { describeLastActivity, openWorkspace, sortMostRecentFirst } from "./recentWorkspaces";

// === PUBLIC API ===

/** Canvas screen: Home. PRD-0001 §1. */
export function HomeScreen({ navigate }: ScreenProps<"home">) {
  const workspaces = useStudioQuery((repository) => repository.listWorkspaces(), []);

  return (
    <ScreenFrame title="VCR Studio" navigate={navigate}>
      <div className={styles.layout}>
        <GlassPanel className={styles.panel}>
          <div className={styles.header}>
            <h2 className={styles.title}>Explore designs</h2>
            <p className={styles.subtitle}>Brief it once. Review a sheet of directions. Mark what works.</p>
            <div className={styles.primary}>
              <Button glyph="→" onClick={() => navigate({ name: "brief" })}>
                NEW EXPLORATION
              </Button>
            </div>
          </div>
          <section className={styles.recent} aria-labelledby="recent-heading">
            <h3 className={styles.label} id="recent-heading">
              RECENT WORKSPACES
            </h3>
            {workspaces.status === "loading" ? (
              <p className={styles.quiet} role="status">
                LOADING…
              </p>
            ) : null}
            {workspaces.status === "failed" ? (
              <StatusMessage code="E · COULD NOT LOAD" markShape="diamond-outline" role="alert">
                {workspaces.error.message}
              </StatusMessage>
            ) : null}
            {workspaces.status === "ready" ? (
              <RecentList workspaces={sortMostRecentFirst(workspaces.value)} navigate={navigate} />
            ) : null}
          </section>
        </GlassPanel>
      </div>
    </ScreenFrame>
  );
}

// === PRIVATE HELPERS ===

function RecentList({
  workspaces,
  navigate,
}: {
  workspaces: readonly WorkspaceSummary[];
  navigate: ScreenProps<"home">["navigate"];
}) {
  const { repository } = useStudioServices();
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  if (workspaces.length === 0) {
    return <p className={styles.quiet}>No workspaces yet. Start with a new exploration.</p>;
  }

  const open = async (workspace: WorkspaceSummary) => {
    setOpeningId(workspace.id);
    setProblem(null);
    const result = await openWorkspace(repository, workspace);
    setOpeningId(null);
    if (result.ok) {
      navigate(result.value);
    } else {
      setProblem(result.error.message);
    }
  };

  return (
    <>
      <ul className={styles.list}>
        {workspaces.map((workspace) => (
          <li key={workspace.id}>
            <button
              type="button"
              className={styles.workspace}
              disabled={openingId !== null}
              onClick={() => void open(workspace)}
            >
              <span className={styles.name}>{workspace.name}</span>
              <span className={styles.meta}>{describeLastActivity(workspace.updatedAt)}</span>
              <Tag variant="outline">
                {workspace.roundCount} {workspace.roundCount === 1 ? "ROUND" : "ROUNDS"}
              </Tag>
            </button>
          </li>
        ))}
      </ul>
      {problem ? (
        <StatusMessage code="E · COULD NOT OPEN" markShape="diamond-outline" role="alert">
          {problem}
        </StatusMessage>
      ) : null}
    </>
  );
}
