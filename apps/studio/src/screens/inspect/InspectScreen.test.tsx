import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { asId, type RegionId, type RoundId, type VariantId } from "../../domain/ids";
import type { Route } from "../../routing/route.types";
import { createStudioServices, StudioServicesTestProvider } from "../../services/StudioServices";
import type { StudioRepository } from "../../storage/storage.types";
import { brief, newRepository, roundInputs, unwrap, workspaceId } from "../../storage/testing";
import { ThemeProvider } from "../../theme/ThemeContext";
import { InspectScreen } from "./InspectScreen";

// The test brief is 800 × 1000. Without layout the viewport falls back to 800 × 600, so Fit is
// min(744 / 800, 544 / 1000) = 0.544: screen pixels are artwork pixels × 0.544.
const FIT_SCALE = 0.544;
const round = asId<RoundId>("round-1");

describe("InspectScreen", () => {
  test("drawing a rectangle saves a region in artwork pixels at the fit scale", async () => {
    const { repository, firstVariantId } = await renderInspect();
    fireEvent.click(await screen.findByRole("button", { name: "◆ Marking" }));
    const viewport = screen.getByTestId("inspect-viewport");
    fireEvent.pointerDown(viewport, { button: 0, clientX: 100 * FIT_SCALE, clientY: 100 * FIT_SCALE });
    fireEvent.pointerMove(viewport, { clientX: 300 * FIT_SCALE, clientY: 200 * FIT_SCALE });
    fireEvent.pointerUp(viewport, { clientX: 300 * FIT_SCALE, clientY: 200 * FIT_SCALE });
    await waitFor(async () => {
      const regions = unwrap(await repository.listRegions({ variantId: firstVariantId }));
      expect(regions.map((region) => region.rect)).toEqual([
        { xPx: 100, yPx: 100, widthPx: 200, heightPx: 100 },
      ]);
    });
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });

  test("the keyboard places, moves, resizes and saves a region", async () => {
    const { repository, firstVariantId } = await renderInspect();
    fireEvent.click(await screen.findByRole("button", { name: "◆ Marking" }));
    fireEvent.keyDown(window, { key: "r" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "ArrowDown", shiftKey: true });
    fireEvent.keyDown(window, { key: "Enter" });
    await waitFor(async () => {
      const regions = unwrap(await repository.listRegions({ variantId: firstVariantId }));
      // R places 200 × 250 at the centre (300, 375); → moves 10 right; ⇧↓ grows 10 taller.
      expect(regions.map((region) => region.rect)).toEqual([
        { xPx: 310, yPx: 375, widthPx: 200, heightPx: 260 },
      ]);
    });
  });

  test("escape cancels an unfinished region", async () => {
    const { repository, firstVariantId } = await renderInspect();
    fireEvent.click(await screen.findByRole("button", { name: "◆ Marking" }));
    fireEvent.keyDown(window, { key: "R" });
    expect(screen.getByTestId("region-draft")).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("region-draft")).toBeNull();
    fireEvent.keyDown(window, { key: "Enter" });
    expect(unwrap(await repository.listRegions({ variantId: firstVariantId }))).toEqual([]);
  });

  test("stars on two categories save two independent judgments", async () => {
    const { repository, regionId } = await renderInspectWithRegion();
    await openPopover();
    rate("Typography", 4);
    await waitFor(async () => expect(await judgmentsOn(repository, regionId)).toHaveLength(1));
    rate("Colour", 2);
    await waitFor(async () => expect(await judgmentsOn(repository, regionId)).toHaveLength(2));
    rate("Typography", 5);
    await waitFor(async () => {
      const judgments = await judgmentsOn(repository, regionId);
      expect(judgments.map((judgment) => judgment.rating)).toEqual([5, 2]);
    });
  });

  test("add note creates a separate judgment and leaves the row's judgment alone", async () => {
    const { repository, regionId } = await renderInspectWithRegion();
    await openPopover();
    rate("Typography", 5);
    await waitFor(async () => expect(await judgmentsOn(repository, regionId)).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "+ Add note" }));
    const form = screen.getByRole("region", { name: "Separate note" });
    fireEvent.click(within(form).getByRole("button", { name: "TYPOGRAPHY" }));
    fireEvent.click(within(form).getByRole("radio", { name: "2 of 5, Dislike" }));
    fireEvent.change(within(form).getByLabelText("Note"), {
      target: { value: "Line breaks orphan a word." },
    });
    fireEvent.click(within(form).getByRole("button", { name: "SAVE NOTE" }));
    await waitFor(async () => {
      const judgments = await judgmentsOn(repository, regionId);
      expect(judgments.map(({ rating, note }) => ({ rating, note }))).toEqual([
        { rating: 5, note: null },
        { rating: 2, note: "Line breaks orphan a word." },
      ]);
      expect(new Set(judgments.map((judgment) => judgment.categoryId)).size).toBe(1);
    });
  });

  test("removing a region and undoing restores it with its judgments", async () => {
    const { repository, regionId, firstVariantId } = await renderInspectWithRegion();
    await openPopover();
    rate("Typography", 4);
    await waitFor(async () => expect(await judgmentsOn(repository, regionId)).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "Remove region M-01" }));
    const undo = await screen.findByRole("button", { name: /UNDO/ });
    expect(unwrap(await repository.listRegions({ variantId: firstVariantId }))).toEqual([]);
    fireEvent.click(undo);
    await waitFor(async () => {
      expect(unwrap(await repository.listRegions({ variantId: firstVariantId }))).toHaveLength(1);
      expect(await judgmentsOn(repository, regionId)).toHaveLength(1);
    });
    expect(await screen.findByText("1 JUDGMENT")).toBeTruthy();
  });

  test("next and previous follow variant numbers", async () => {
    const { navigate, variantIds, firstVariantId } = await renderInspect(1);
    fireEvent.click(await screen.findByRole("button", { name: "Next ›" }));
    expect(navigate).toHaveBeenLastCalledWith(expect.objectContaining({ variantId: variantIds[2] }));
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(navigate).toHaveBeenLastCalledWith(expect.objectContaining({ variantId: firstVariantId }));
  });

  test("marking and zoom stay on when stepping to the next design", async () => {
    const { showVariant } = await renderInspect(0);
    fireEvent.click(await screen.findByRole("button", { name: "◆ Marking" }));
    fireEvent.click(screen.getByRole("button", { name: "100%" }));
    showVariant(1);
    expect(await screen.findByRole("heading", { level: 1, name: "V-02" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "◆ Marking" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "100%" }).getAttribute("aria-pressed")).toBe("true");
  });
});

// === HELPERS ===

/** Renders inspect on the variant at `index` of a three-variant round; variantIds are in number order. */
async function renderInspect(index = 0) {
  const repository = await newRepository();
  unwrap(await repository.ensureWorkspace({ id: workspaceId, name: "Poster", brief }));
  const created = unwrap(
    await repository.createRound({
      id: round,
      workspaceId,
      parent: { kind: "root" },
      inputs: roundInputs(3),
    }),
  );
  const variantIds: VariantId[] = [...created.data.variants]
    .sort((a, b) => a.number - b.number)
    .map((variant) => variant.id);
  const navigate = vi.fn();
  const route: Extract<Route, { name: "inspect" }> = {
    name: "inspect",
    workspaceId,
    roundId: round,
    variantId: variantIds[index] ?? "",
  };
  const services = createStudioServices(repository);
  const screenFor = (shownRoute: typeof route) => (
    <StudioServicesTestProvider services={services}>
      <ThemeProvider>
        <InspectScreen route={shownRoute} navigate={navigate} />
      </ThemeProvider>
    </StudioServicesTestProvider>
  );
  const { rerender } = render(screenFor(route));
  /** Moves to another variant the way the router does: same screen, new route. */
  const showVariant = (shownIndex: number) =>
    rerender(screenFor({ ...route, variantId: variantIds[shownIndex] ?? "" }));
  return {
    repository,
    variantIds,
    firstVariantId: variantIds[0] ?? asId<VariantId>("missing"),
    navigate,
    showVariant,
  };
}

async function renderInspectWithRegion() {
  const regionId = asId<RegionId>("region-1");
  const repository = await newRepository();
  unwrap(await repository.ensureWorkspace({ id: workspaceId, name: "Poster", brief }));
  const created = unwrap(
    await repository.createRound({
      id: round,
      workspaceId,
      parent: { kind: "root" },
      inputs: roundInputs(1),
    }),
  );
  const variantId = created.data.variants[0]?.id ?? asId<VariantId>("missing");
  unwrap(
    await repository.saveRegion({
      id: regionId,
      variantId,
      rect: { xPx: 40, yPx: 40, widthPx: 300, heightPx: 120 },
      elementLabel: null,
    }),
  );
  render(
    <StudioServicesTestProvider services={createStudioServices(repository)}>
      <ThemeProvider>
        <InspectScreen
          route={{ name: "inspect", workspaceId, roundId: round, variantId }}
          navigate={vi.fn()}
        />
      </ThemeProvider>
    </StudioServicesTestProvider>,
  );
  return { repository, regionId, firstVariantId: variantId };
}

async function openPopover() {
  fireEvent.click(await screen.findByRole("button", { name: "M-01" }));
  await screen.findByRole("dialog");
}

function rate(categoryName: string, stars: number) {
  const dialog = screen.getByRole("dialog");
  const group = within(dialog).getByRole("group", { name: new RegExp(`^${categoryName}:`) });
  fireEvent.click(within(group).getByRole("radio", { name: new RegExp(`^${stars} of 5`) }));
}

async function judgmentsOn(repository: StudioRepository, regionId: RegionId) {
  return unwrap(await repository.listJudgments({ regionId }));
}
