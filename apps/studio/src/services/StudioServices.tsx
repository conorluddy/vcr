import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import type { Result } from "../domain/result";
import type { Brief } from "../domain/studio.types";
import type { ArtworkRenderer } from "../generation/generator.types";
import { ProceduralGenerator } from "../generation/ProceduralGenerator";
import { ProceduralRenderer } from "../generation/ProceduralRenderer";
import { importLegacyWorkspaces } from "../storage/legacyImport";
import type { StudioRepository } from "../storage/storage.types";
import { createStudioRepository } from "../storage/studioRepository";
import { createAssetImageLoader } from "./assetImages";
import { createDataRevision, type DataRevision } from "./dataRevision";
import { GenerationRunner } from "./GenerationRunner";
import { fetchLaunchSeed, openLaunchSession, SESSION_PARAMETER } from "./launchSession";

// === TYPES ===

/** Everything a screen needs beyond its route. One instance per tab. */
export interface StudioServices {
  repository: StudioRepository;
  generation: GenerationRunner;
  revision: DataRevision;
  /** A renderer with the brief's images decoded. */
  createRenderer(brief: Brief): Promise<Result<ArtworkRenderer>>;
}

type ServicesState =
  | { status: "opening" }
  | { status: "ready"; services: StudioServices }
  | { status: "failed"; message: string };

// === PUBLIC API ===

/** Opens storage (importing prototype workspaces once), then provides the services to every screen. */
export function StudioServicesProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ServicesState>({ status: "opening" });

  useEffect(() => {
    let isCurrent = true;
    let opened: StudioServices | null = null;
    void openServices().then((result) => {
      if (!isCurrent) {
        if (result.ok) {
          result.value.generation.stopAll();
        }
        return;
      }
      if (result.ok) {
        opened = result.value;
        setState({ status: "ready", services: result.value });
      } else {
        setState({ status: "failed", message: result.error.message });
      }
    });
    return () => {
      isCurrent = false;
      opened?.generation.stopAll();
    };
  }, []);

  if (state.status === "opening") {
    return null;
  }
  if (state.status === "failed") {
    return <StorageFailure message={state.message} />;
  }
  return <ServicesContext.Provider value={state.services}>{children}</ServicesContext.Provider>;
}

export function useStudioServices(): StudioServices {
  const services = useContext(ServicesContext);
  if (!services) {
    throw new Error("useStudioServices: render inside <StudioServicesProvider>.");
  }
  return services;
}

/** For tests and stories: provide ready-made services. */
export function StudioServicesTestProvider({
  services,
  children,
}: {
  services: StudioServices;
  children: ReactNode;
}) {
  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>;
}

/** Wires services from a repository; the app opens IndexedDB, tests pass a fake-indexeddb repository. */
export function createStudioServices(repository: StudioRepository): StudioServices {
  const revision = createDataRevision();
  const loadAssetSource = createAssetImageLoader(repository);
  return {
    repository,
    revision,
    generation: new GenerationRunner({
      repository,
      generator: new ProceduralGenerator(),
      onDataChanged: () => revision.bump(),
    }),
    async createRenderer(brief) {
      const assets = await loadAssetSource(brief);
      return assets.ok ? { ok: true, value: new ProceduralRenderer(assets.value) } : assets;
    },
  };
}

// === PRIVATE HELPERS ===

const ServicesContext = createContext<StudioServices | null>(null);

async function openServices(): Promise<Result<StudioServices>> {
  const repository = await createStudioRepository();
  if (!repository.ok) {
    return repository;
  }
  // A failed legacy import must not block the studio; the prototype data stays where it was.
  await importLegacyWorkspaces(repository.value);
  const services = createStudioServices(repository.value);
  if (import.meta.env.DEV && new URLSearchParams(window.location.search).has("demo")) {
    const { ensureDemoWorkspace } = await import("./demoWorkspace");
    await ensureDemoWorkspace(services);
  }
  await openRequestedSession(repository.value);
  return { ok: true, value: services };
}

/** `?session=<slug>` comes from `vcr studio --session`: seed or reopen it, then move the address to its screen. */
async function openRequestedSession(repository: StudioRepository): Promise<void> {
  const slug = new URLSearchParams(window.location.search).get(SESSION_PARAMETER);
  if (!slug) {
    return;
  }
  try {
    const outcome = await openLaunchSession(repository, slug, await fetchLaunchSeed(slug));
    window.history.replaceState(null, "", outcome.ok ? outcome.value.path : "/new");
  } catch {
    window.history.replaceState(null, "", "/");
  }
}

function StorageFailure({ message }: { message: string }) {
  return (
    <main style={{ padding: 24, color: "var(--vcr-text-primary)", fontFamily: "var(--font-vcr-sans)" }}>
      <h1 style={{ fontWeight: 300 }}>The studio could not open its storage</h1>
      <p>{message}</p>
      <p>
        Workspaces are kept in this browser. Private windows and some browser settings block that storage.
      </p>
    </main>
  );
}
