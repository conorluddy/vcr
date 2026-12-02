import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { asId, type RegionId, type VariantId } from "../../domain/ids";
import type { GenerationRunner } from "../../services/GenerationRunner";
import { createStudioServices, StudioServicesTestProvider } from "../../services/StudioServices";
import { brief, newRepository, roundId, roundInputs, unwrap, workspaceId } from "../../storage/testing";
import { ThemeProvider } from "../../theme/ThemeContext";
import { ContactSheetScreen } from "./ContactSheetScreen";

describe("ContactSheetScreen", () => {
  beforeEach(() => window.sessionStorage.clear());

  test("tiles appear in variant-number order with their states", async () => {
    await renderSheet();
    await screen.findByRole("button", { name: "Open V-01" });
    expect(shownVariantNumbers()).toEqual([1, 2, 3, 4, 5]);
    expect(screen.getAllByText("PENDING")).toHaveLength(1);
    expect(screen.getAllByText(/FAILED/).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Open V-01" })).toBeTruthy();
  });

  test("progress counts follow the variants when no generation is running", async () => {
    await renderSheet();
    await screen.findByText("■ 03 DONE");
    expect(screen.getByText("□ 01 PENDING")).toBeTruthy();
    expect(screen.getByText("◇ 01 FAILED")).toBeTruthy();
  });

  test("the Marked filter shows only variants with regions", async () => {
    await renderSheet();
    fireEvent.click(await screen.findByRole("button", { name: "MARKED · 2" }));
    expect(shownVariantNumbers()).toEqual([1, 5]);
  });

  test("the M key toggles marked only", async () => {
    await renderSheet();
    await screen.findByRole("button", { name: "Open V-01" });
    fireEvent.keyDown(window, { key: "m" });
    expect(screen.queryByRole("button", { name: "Open V-02" })).toBeNull();
    fireEvent.keyDown(window, { key: "m" });
    expect(screen.getByRole("button", { name: "Open V-02" })).toBeTruthy();
  });

  test("retry is offered only on failed tiles and asks the runner to retry that variant", async () => {
    const { retry, variantIds } = await renderSheet();
    const retryButtons = await screen.findAllByRole("button", { name: /RETRY/ });
    expect(retryButtons).toHaveLength(1);
    fireEvent.click(retryButtons[0] as HTMLElement);
    expect(retry).toHaveBeenCalledWith(roundId("r1"), variantIds[2]);
  });

  test("opening a tile goes to inspect", async () => {
    const { navigate, variantIds } = await renderSheet();
    fireEvent.click(await screen.findByRole("button", { name: "Open V-05" }));
    expect(navigate).toHaveBeenCalledWith({
      name: "inspect",
      workspaceId,
      roundId: roundId("r1"),
      variantId: variantIds[4],
    });
  });

  test("returning restores the filter and focuses the tile that was opened", async () => {
    const first = await renderSheet();
    fireEvent.click(await screen.findByRole("button", { name: "MARKED · 2" }));
    fireEvent.click(screen.getByRole("button", { name: "Open V-05" }));
    first.unmount();

    await renderSheet(first.services);
    await screen.findByRole("button", { name: "Open V-05" });
    expect(screen.queryByRole("button", { name: "Open V-02" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Open V-05" }));
  });

  test("an empty Marked filter on a round with no images yet says it is still waiting", async () => {
    await renderSheet(undefined, { variantStates: ["pending", "pending"] });
    fireEvent.click(await screen.findByRole("button", { name: "MARKED · 0" }));
    expect(screen.getByText("Waiting for the first image")).toBeTruthy();
  });

  test("an empty Marked filter on a finished round says nothing is marked", async () => {
    await renderSheet(undefined, { variantStates: ["done", "done"] });
    fireEvent.click(await screen.findByRole("button", { name: "MARKED · 0" }));
    expect(screen.getByText("Nothing marked yet")).toBeTruthy();
  });

  test("a missing round shows not-found with a link home", async () => {
    await renderSheet(undefined, { routeRoundId: "nope" });
    expect(await screen.findByText("This round was not found")).toBeTruthy();
    expect(
      within(document.body).getAllByRole("link", { name: "Back to home" })[0]?.getAttribute("href"),
    ).toBe("/");
  });

  test("visiting records the round as last visited", async () => {
    const { services } = await renderSheet();
    await waitFor(async () => {
      const workspace = unwrap(await services.repository.getWorkspace(workspaceId));
      expect(workspace.lastVisitedRoundId).toBe(roundId("r1"));
    });
  });
});

// === HELPERS ===

function shownVariantNumbers(): number[] {
  return [...document.querySelectorAll("[data-variant-number]")].map((tile) =>
    Number(tile.getAttribute("data-variant-number")),
  );
}

type SeedState = "done" | "pending" | "failed";
const DEFAULT_STATES: readonly SeedState[] = ["done", "done", "failed", "pending", "done"];

interface SheetOptions {
  variantStates?: readonly SeedState[];
  routeRoundId?: string;
}

async function renderSheet(existing?: ReturnType<typeof createStudioServices>, options: SheetOptions = {}) {
  const services = existing ?? (await seedServices(options.variantStates ?? DEFAULT_STATES));
  const retry = vi.fn(async () => ({ ok: true as const, value: undefined }));
  // The runner would otherwise generate the pending tiles; these tests fix each tile's state.
  const quietGeneration = {
    progressOf: () => null,
    subscribe: () => () => undefined,
    ensureRunning: async () => ({ ok: true as const, value: undefined }),
    retry,
  } as unknown as GenerationRunner;
  const navigate = vi.fn();
  const variants = unwrap(await services.repository.listVariants(roundId("r1")));
  const view = render(
    <ThemeProvider>
      <StudioServicesTestProvider services={{ ...services, generation: quietGeneration }}>
        <ContactSheetScreen
          route={{ name: "sheet", workspaceId, roundId: options.routeRoundId ?? "r1" }}
          navigate={navigate}
        />
      </StudioServicesTestProvider>
    </ThemeProvider>,
  );
  return { ...view, services, navigate, retry, variantIds: variants.map((variant) => variant.id) };
}

async function seedServices(states: readonly SeedState[]) {
  const services = createStudioServices(await newRepository());
  const { repository } = services;
  unwrap(await repository.ensureWorkspace({ id: workspaceId, name: "Poster", brief }));
  const created = unwrap(
    await repository.createRound({
      id: roundId("r1"),
      workspaceId,
      parent: { kind: "root" },
      inputs: roundInputs(states.length),
    }),
  );
  const variants = [...created.data.variants].sort((first, second) => first.number - second.number);
  for (const [index, variant] of variants.entries()) {
    await settle(services, variant.id, states[index] ?? "pending", index);
  }
  for (const index of states.length === DEFAULT_STATES.length ? [0, 4] : []) {
    const variant = variants[index];
    if (variant && states[index] === "done") {
      unwrap(
        await repository.saveRegion({
          id: asId<RegionId>(`region-${index}`),
          variantId: variant.id,
          rect: { xPx: 0, yPx: 0, widthPx: 100, heightPx: 100 },
          elementLabel: null,
        }),
      );
    }
  }
  return services;
}

async function settle(
  services: ReturnType<typeof createStudioServices>,
  variantId: VariantId,
  state: SeedState,
  seed: number,
) {
  if (state === "pending") {
    return;
  }
  const generation =
    state === "done"
      ? {
          status: "done" as const,
          artwork: { kind: "procedural" as const, engineVersion: 1, seed, recipe: null },
          completedAt: "2026-01-01T00:00:00.000Z",
        }
      : { status: "failed" as const, attempt: 1, error: "boom" };
  unwrap(await services.repository.updateVariantGeneration(variantId, generation));
}
