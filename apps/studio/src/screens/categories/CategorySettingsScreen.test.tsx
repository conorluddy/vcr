import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { asId, type JudgmentId, type RegionId, type RoundId, type VariantId } from "../../domain/ids";
import { fail } from "../../domain/result";
import { createStudioServices, StudioServicesTestProvider } from "../../services/StudioServices";
import type { StudioRepository } from "../../storage/storage.types";
import { brief, newRepository, roundInputs, unwrap, workspaceId } from "../../storage/testing";
import { ThemeProvider } from "../../theme/ThemeContext";
import { CategorySettingsScreen } from "./CategorySettingsScreen";

async function openScreen(repository?: StudioRepository) {
  const studioRepository = repository ?? (await newRepository());
  unwrap(await studioRepository.ensureWorkspace({ id: workspaceId, name: "Context poster", brief }));
  render(
    <ThemeProvider>
      <StudioServicesTestProvider services={createStudioServices(studioRepository)}>
        <CategorySettingsScreen route={{ name: "categories", workspaceId }} navigate={() => undefined} />
      </StudioServicesTestProvider>
    </ThemeProvider>,
  );
  await screen.findByRole("list", { name: "Active categories" });
  return studioRepository;
}

function activeNames(): string[] {
  const list = screen.getByRole("list", { name: "Active categories" });
  return within(list)
    .getAllByRole("listitem")
    .map((item) => item.querySelector("span:nth-of-type(2)")?.textContent ?? "");
}

async function createCategory(name: string, guidance: string) {
  fireEvent.click(screen.getByRole("button", { name: "+ New category" }));
  fireEvent.change(screen.getByLabelText("Display name"), { target: { value: name } });
  fireEvent.change(screen.getByLabelText("What to look for"), { target: { value: guidance } });
  fireEvent.click(screen.getByRole("button", { name: /^Save/ }));
}

describe("category settings", () => {
  test("a new category joins the end of the list", async () => {
    await openScreen();
    await createCategory("Make it pop", "One strong focal point.");
    await waitFor(() =>
      expect(activeNames()).toEqual(["Typography", "Colour", "Spacing", "Imagery", "Make it pop"]),
    );
  });

  test("a duplicate name is refused with a message", async () => {
    await openScreen();
    await createCategory("colour", "x");
    expect((await screen.findByRole("alert")).textContent).toContain("already a category");
    expect(activeNames()).toHaveLength(4);
  });

  test("archiving moves a category to the archived list and restoring brings it back", async () => {
    await openScreen();
    fireEvent.click(screen.getByRole("button", { name: "Edit Spacing" }));
    fireEvent.click(screen.getByRole("button", { name: "Archive" }));
    const archived = await screen.findByRole("list", { name: "Archived categories" });
    expect(within(archived).getByText("Spacing")).toBeTruthy();
    expect(activeNames()).not.toContain("Spacing");

    fireEvent.click(screen.getByRole("button", { name: "Restore Spacing" }));
    await waitFor(() => expect(activeNames()).toContain("Spacing"));
  });

  test("keyboard reorder persists the order", async () => {
    const repository = await openScreen();
    fireEvent.keyDown(screen.getByRole("button", { name: "Reorder Colour" }), {
      key: "ArrowUp",
      altKey: true,
    });
    await waitFor(() => expect(activeNames().slice(0, 2)).toEqual(["Colour", "Typography"]));
    const stored = unwrap(await repository.listCategories(workspaceId)).map((category) => category.name);
    expect(stored.slice(0, 2)).toEqual(["Colour", "Typography"]);
  });

  test("renaming keeps the existing judgments attached", async () => {
    const repository = await newRepository();
    unwrap(await repository.ensureWorkspace({ id: workspaceId, name: "Context poster", brief }));
    const typography = unwrap(await repository.listCategories(workspaceId))[0];
    await seedJudgment(repository, typography?.id ?? null);
    await openScreen(repository);
    fireEvent.click(screen.getByRole("button", { name: "Edit Typography" }));
    expect(screen.getByText("Renaming keeps its 1 existing judgment attached.")).toBeTruthy();
    const name = screen.getByLabelText("Display name");
    fireEvent.change(name, { target: { value: "Type" } });
    fireEvent.click(screen.getByRole("button", { name: /^Save/ }));
    const row = (await screen.findByRole("button", { name: "Edit Type" })).closest("li");
    expect(row?.textContent).toContain("01");
  });

  test("a failed save keeps the edit and offers a retry", async () => {
    const real = await newRepository();
    let shouldFail = true;
    const repository: StudioRepository = {
      ...real,
      saveCategory: (category) =>
        shouldFail
          ? Promise.resolve(fail("storage-failed", "Disk is full.", true))
          : real.saveCategory(category),
    };
    await openScreen(repository);
    await createCategory("Make it pop", "Loud.");
    expect((await screen.findByRole("alert")).textContent).toContain("Disk is full.");
    expect((screen.getByLabelText("Display name") as HTMLInputElement).value).toBe("Make it pop");
    shouldFail = false;
    fireEvent.click(screen.getByRole("button", { name: /Retry save/ }));
    await waitFor(() => expect(activeNames()).toContain("Make it pop"));
  });

  test("guidance history lists the wording a past round was sent", async () => {
    const repository = await newRepository();
    unwrap(await repository.ensureWorkspace({ id: workspaceId, name: "Context poster", brief }));
    const typography = unwrap(await repository.listCategories(workspaceId))[0];
    if (!typography) {
      throw new Error("missing default category");
    }
    await seedJudgment(repository, typography.id);
    unwrap(
      await repository.createRound({
        id: asId<RoundId>("r-old"),
        workspaceId,
        parent: { kind: "root" },
        inputs: {
          ...roundInputs(10),
          selectedJudgments: [
            {
              judgmentId: asId<JudgmentId>("j-1"),
              source: {
                roundId: asId<RoundId>("r-src"),
                variantId: asId<VariantId>("v"),
                regionId: asId<RegionId>("reg"),
                rect: { xPx: 0, yPx: 0, widthPx: 1, heightPx: 1 },
              },
              rating: 2,
              note: null,
              category: { id: typography.id, name: "Typography", guidance: "Make one thing loud." },
            },
          ],
        },
      }),
    );
    await openScreen(repository);
    fireEvent.click(screen.getByRole("button", { name: "Edit Typography" }));
    const history = screen.getByRole("region", { name: "Guidance history" });
    expect(within(history).getByText(/Uses the wording above/)).toBeTruthy();
    expect(within(history).getByText(/Make one thing loud\./).textContent).toContain("Kept as supplied");
  });
});

async function seedJudgment(
  repository: StudioRepository,
  categoryId: import("../../domain/ids").CategoryId | null,
) {
  const created = unwrap(
    await repository.createRound({
      id: asId<RoundId>("r-src"),
      workspaceId,
      parent: { kind: "root" },
      inputs: roundInputs(10),
    }),
  );
  const variant = created.data.variants[0];
  if (!variant) {
    throw new Error("no variant reserved");
  }
  unwrap(
    await repository.saveRegion({
      id: asId<RegionId>("reg"),
      variantId: variant.id,
      rect: { xPx: 0, yPx: 0, widthPx: 10, heightPx: 10 },
      elementLabel: null,
    }),
  );
  unwrap(
    await repository.saveJudgment({
      id: asId<JudgmentId>("j-1"),
      regionId: asId<RegionId>("reg"),
      categoryId,
      rating: 2,
      note: "too small",
    }),
  );
}
