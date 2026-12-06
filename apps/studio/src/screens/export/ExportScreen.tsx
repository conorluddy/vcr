import { Button } from "@vcr/design-system";
import { type ReactNode, useEffect } from "react";
import { ArtworkCanvas } from "../../components/ArtworkCanvas";
import { asId, type RoundId, type VariantId, type WorkspaceId } from "../../domain/ids";
import { fail, type Result } from "../../domain/result";
import type { Round, Variant, Workspace } from "../../domain/studio.types";
import { exportFileName } from "../../generation/exportPng";
import { RouteLink } from "../../routing/RouteLink";
import type { Route } from "../../routing/route.types";
import type { Navigate } from "../../routing/useRoute";
import { useStudioQuery } from "../../services/useStudioQuery";
import { ScreenFrame } from "../../shell/ScreenFrame";
import type { StudioRepository } from "../../storage/storage.types";
import type { ScreenProps } from "../screen.types";
import styles from "./ExportScreen.module.css";
import { type DownloadState, useDownloadPng } from "./useDownloadPng";

const PREVIEW_MAX_WIDTH_PX = 480;

interface ExportSubject {
  workspace: Workspace;
  round: Round;
  variant: Variant;
}

// === PUBLIC API ===

/** Canvas screen: 09 Export. PRD-0001 §10. PNG at the brief's size, composition only. */
export function ExportScreen({ route, navigate }: ScreenProps<"export">) {
  const ids = pickIds(route);
  const subject = useStudioQuery(
    (repository) => loadSubject(repository, ids.workspaceId, ids.roundId, ids.variantId),
    [ids.workspaceId, ids.roundId, ids.variantId],
  );
  const inspectRoute: Route = { name: "inspect", ...ids };
  const sheetRoute: Route = { name: "sheet", workspaceId: ids.workspaceId, roundId: ids.roundId };

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        navigate(inspectRoute);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  });

  if (subject.status === "loading") {
    return (
      <Frame navigate={navigate}>
        <p className={styles.status} role="status">
          LOADING…
        </p>
      </Frame>
    );
  }
  if (subject.status === "failed") {
    return (
      <Frame navigate={navigate}>
        <Unavailable heading="◇ NOT FOUND" message={subject.error.message}>
          <RouteLink to={sheetRoute} navigate={navigate}>
            Back to the sheet
          </RouteLink>
        </Unavailable>
      </Frame>
    );
  }
  const { workspace, round, variant } = subject.value;
  const label = `V-${String(variant.number).padStart(2, "0")}`;
  if (variant.generation.status !== "done") {
    const reason =
      variant.generation.status === "pending" ? "is still being generated" : "failed to generate";
    return (
      <Frame navigate={navigate} title={workspace.name}>
        <Unavailable
          heading="◇ CANNOT EXPORT"
          message={`${label} ${reason}, so there is nothing to export yet.`}
        >
          <RouteLink to={sheetRoute} navigate={navigate}>
            Back to the sheet
          </RouteLink>
        </Unavailable>
      </Frame>
    );
  }
  return (
    <Frame navigate={navigate} title={workspace.name}>
      <ExportView
        workspace={workspace}
        round={round}
        variant={variant}
        artwork={variant.generation.artwork}
        label={label}
        navigate={navigate}
        inspectRoute={inspectRoute}
      />
    </Frame>
  );
}

// === PRIVATE COMPONENTS ===

function Frame({
  navigate,
  title = "Export",
  children,
}: {
  navigate: Navigate;
  title?: string;
  children: ReactNode;
}) {
  return (
    <ScreenFrame title={title} navigate={navigate}>
      <div className={styles.layout}>{children}</div>
    </ScreenFrame>
  );
}

function Unavailable({
  heading,
  message,
  children,
}: {
  heading: string;
  message: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.centered} role="alert">
      <span className={styles.noticeTitle}>{heading}</span>
      <span>{message}</span>
      {children}
    </div>
  );
}

interface ExportViewProps {
  workspace: Workspace;
  round: Round;
  variant: Variant;
  artwork: Extract<Variant["generation"], { status: "done" }>["artwork"];
  label: string;
  navigate: Navigate;
  inspectRoute: Route;
}

function ExportView({ workspace, round, variant, artwork, label, navigate, inspectRoute }: ExportViewProps) {
  const { state, download } = useDownloadPng();
  const { widthPx, heightPx } = workspace.brief.canvas;
  const fileName = exportFileName({
    workspaceName: workspace.name,
    roundNumber: round.number,
    variantNumber: variant.number,
  });
  const startDownload = () => download({ artwork, brief: workspace.brief, fileName });
  const previewWidthPx = Math.min(PREVIEW_MAX_WIDTH_PX, Math.round((widthPx / heightPx) * 600));

  return (
    <>
      <div className={styles.stage}>
        <div className={styles.backing}>
          <ArtworkCanvas
            artwork={artwork}
            brief={workspace.brief}
            displayWidthPx={previewWidthPx}
            label={`${label} composition`}
          />
        </div>
      </div>
      <section className={styles.panel} aria-label="Export PNG">
        <div className={styles.panelHeader}>
          <span className={`${styles.eyebrow} ${styles.strong}`}>EXPORT PNG</span>
          <RouteLink
            to={inspectRoute}
            navigate={navigate}
            className={styles.closeLink}
            aria-label={`Back to ${label}`}
          >
            ESC ×
          </RouteLink>
        </div>
        <div className={styles.panelBody}>
          <div>
            <span className={styles.eyebrow}>COMPOSITION ONLY</span>
            <p>Outlines, stars, notes and editor controls are left out, even with overlays showing.</p>
          </div>
          <dl className={styles.facts}>
            <dt>VARIANT</dt>
            <dd>
              {label} · R{round.number}
            </dd>
            <dt>SIZE</dt>
            <dd>
              {widthPx} × {heightPx} PX
            </dd>
            <dt>FORMAT</dt>
            <dd>PNG</dd>
            <dt>FILE</dt>
            <dd>{fileName}</dd>
          </dl>
          <div className={styles.spacer} />
          <DownloadFeedback state={state} onRetry={startDownload} />
        </div>
        <div className={styles.panelFooter}>
          <Button
            variant="primary"
            glyph="↓"
            isFullWidth
            disabled={state.status === "working"}
            onClick={startDownload}
          >
            {state.status === "working" ? "Preparing…" : "Download PNG"}
          </Button>
        </div>
      </section>
    </>
  );
}

function DownloadFeedback({ state, onRetry }: { state: DownloadState; onRetry: () => void }) {
  return (
    <div aria-live="polite">
      {state.status === "working" && <p className={styles.status}>RENDERING AT FULL SIZE…</p>}
      {state.status === "done" && <p className={styles.status}>◆ DOWNLOADED</p>}
      {state.status === "failed" && (
        <div className={styles.notice} role="alert">
          <span className={styles.noticeTitle}>◇ EXPORT FAILED</span>
          <span>{state.error.message}</span>
          <Button variant="text" glyph="↻" onClick={onRetry}>
            Retry export
          </Button>
        </div>
      )}
    </div>
  );
}

// === PRIVATE HELPERS ===

function pickIds(route: { workspaceId: string; roundId: string; variantId: string }) {
  return {
    workspaceId: asId<WorkspaceId>(route.workspaceId),
    roundId: asId<RoundId>(route.roundId),
    variantId: asId<VariantId>(route.variantId),
  };
}

async function loadSubject(
  repository: StudioRepository,
  workspaceId: WorkspaceId,
  roundId: RoundId,
  variantId: VariantId,
): Promise<Result<ExportSubject>> {
  const workspace = await repository.getWorkspace(workspaceId);
  if (!workspace.ok) {
    return workspace;
  }
  const round = await repository.getRound(roundId);
  if (!round.ok) {
    return round;
  }
  if (round.value.workspaceId !== workspaceId) {
    return fail("not-found", "That round belongs to a different workspace.");
  }
  const variants = await repository.listVariants(roundId);
  if (!variants.ok) {
    return variants;
  }
  const variant = variants.value.find((candidate) => candidate.id === variantId);
  if (!variant) {
    return fail("not-found", "That variant is not in this round.");
  }
  return { ok: true, value: { workspace: workspace.value, round: round.value, variant } };
}
