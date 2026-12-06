import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { asId, type JudgmentId, type RegionId, type WorkspaceId } from "../../domain/ids";
import {
  createStudioServices,
  type StudioServices,
  StudioServicesTestProvider,
} from "../../services/StudioServices";
import type { StudioRepository } from "../../storage/storage.types";
import { brief, newRepository, roundInputs, unwrap } from "../../storage/testing";
import { ThemeProvider } from "../../theme/ThemeContext";
import { MarkedDetailsScreen } from "./MarkedDetailsScreen";

const workspaceId = asId<WorkspaceId>("marked-workspace");
const headlineId = asId<RegionId>("region-headline");
const captionId = asId<RegionId>("region-caption");
const typographyJudgmentId = asId<JudgmentId>("j-typography");
const colourJudgmentId = asId<JudgmentId>("j-colour");
const unratedJudgmentId = asId<JudgmentId>("j-unrated");

async function seedWorkspace(repository: StudioRepository) {
  unwrap(await repository.ensureWorkspace({ id: workspaceId, name: "Poster", brief }));
  const { round, variants } = unwrap(
    await repository.createRound({
      id: asId("round-1"),
      workspaceId,
      parent: { kind: "root" },
      inputs: roundInputs(2),
    }),
  ).data;
  const [typography, colour] = unwrap(await repository.listCategories(workspaceId));
  const variantId = variants[0]?.id;
  if (!typography || !colour || !variantId) {
    throw new Error("seed: expected default categories and a variant");
  }
  const rect = { xPx: 0, yPx: 0, widthPx: 100, heightPx: 50 };
  unwrap(await repository.saveRegion({ id: headlineId, variantId, rect, elementLabel: "Headline" }));
  unwrap(await repository.saveRegion({ id: captionId, variantId, rect, elementLabel: null }));
  unwrap(
    await repository.saveJudgment({
      id: typographyJudgmentId,
      regionId: headlineId,
      categoryId: typography.id,
      rating: 5,
      note: "The letterforms",
    }),
  );
  unwrap(
    await repository.saveJudgment({
      id: colourJudgmentId,
      regionId: headlineId,
      categoryId: colour.id,
      rating: 2,
      note: "Too muddy",
    }),
  );
  unwrap(
    await repository.saveJudgment({
      id: unratedJudgmentId,
      regionId: captionId,
      categoryId: typography.id,
      rating: 0,
      note: "Remember this scale",
    }),
  );
  return round;
}

function renderScreen(services: StudioServices, navigate = vi.fn()) {
  return render(
    <ThemeProvider>
      <StudioServicesTestProvider services={services}>
        <MarkedDetailsScreen route={{ name: "marked", workspaceId }} navigate={navigate} />
      </StudioServicesTestProvider>
    </ThemeProvider>,
  );
}

async function setUp() {
  const repository = await newRepository();
  const round = await seedWorkspace(repository);
  return { services: createStudioServices(repository), round };
}

describe("MarkedDetailsScreen", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  afterEach(cleanup);

  test("a region with typography and colour judgments appears in both groups", async () => {
    const { services } = await setUp();
    renderScreen(services);
    const typographyGroup = await screen.findByRole("region", { name: "Typography" });
    const colourGroup = screen.getByRole("region", { name: "Colour" });
    expect(within(typographyGroup).getByText(/M-01/)).toBeTruthy();
    expect(within(colourGroup).getByText(/M-01/)).toBeTruthy();
    expect(within(colourGroup).getByText(/ALSO IN TYPOGRAPHY/)).toBeTruthy();
    expect(within(colourGroup).queryByText("The letterforms")).toBeNull();
  });

  test("a judgment's stars are announced once: its category, then its rating", async () => {
    const { services } = await setUp();
    renderScreen(services);
    expect(
      await screen.findByRole("group", { name: "Typography: 5 of 5, Strongest preference" }),
    ).toBeTruthy();
  });

  test("regions are counted once while judgments are counted separately", async () => {
    const { services } = await setUp();
    renderScreen(services);
    expect(await screen.findByText(/02 REGIONS · 03 JUDGMENTS · 00 AWAITING REVIEW/)).toBeTruthy();
  });

  test("the neutral filter excludes unrated items", async () => {
    const { services } = await setUp();
    renderScreen(services);
    await screen.findByText("Remember this scale");
    fireEvent.click(screen.getByRole("button", { name: "■ NEUTRAL" }));
    expect(screen.queryByText("Remember this scale")).toBeNull();
    expect(screen.getByText("Nothing matches these filters.")).toBeTruthy();
  });

  test("a selected judgment stays in the tray, labelled hidden, when a filter hides it", async () => {
    const { services } = await setUp();
    renderScreen(services);
    fireEvent.click(await screen.findByRole("checkbox", { name: /Typography judgment on M-01/ }));
    const tray = screen.getByRole("region", { name: "Selected for the next round" });
    expect(within(tray).getByText(/TRAVELS TO NEXT ROUND · 01/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "− NEG" }));
    expect(screen.queryByText("The letterforms")).toBeNull();
    expect(within(tray).getByText(/M-01 · HIDDEN/)).toBeTruthy();
    expect(within(tray).getByText("1 hidden by the current filter")).toBeTruthy();
  });

  test("removing a judgment from the tray deselects it", async () => {
    const { services } = await setUp();
    renderScreen(services);
    const checkbox = await screen.findByRole("checkbox", { name: /Typography judgment on M-01/ });
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole("button", { name: /Remove M-01 Typography/ }));
    expect((checkbox as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText(/TRAVELS TO NEXT ROUND · 00/)).toBeTruthy();
  });

  test("starting a new round goes to the new round screen for the last visited round", async () => {
    const { services, round } = await setUp();
    const navigate = vi.fn();
    renderScreen(services, navigate);
    fireEvent.click(await screen.findByRole("checkbox", { name: /Typography judgment on M-01/ }));
    fireEvent.click(screen.getByRole("button", { name: /New round with 1/ }));
    expect(navigate).toHaveBeenCalledWith({ name: "newRound", workspaceId, roundId: round.id });
  });

  test("filters survive leaving and coming back", async () => {
    const { services } = await setUp();
    const first = renderScreen(services);
    fireEvent.click(await screen.findByRole("button", { name: "+ POS" }));
    first.unmount();

    renderScreen(services);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "+ POS" }).getAttribute("aria-pressed")).toBe("true"),
    );
    expect(screen.queryByText("Too muddy")).toBeNull();
    expect(screen.getByText("The letterforms")).toBeTruthy();
  });

  test("a workspace with no regions explains how to mark one", async () => {
    const repository = await newRepository();
    unwrap(await repository.ensureWorkspace({ id: workspaceId, name: "Empty", brief }));
    renderScreen(createStudioServices(repository));
    expect(await screen.findByText(/Nothing marked yet/)).toBeTruthy();
  });
});
