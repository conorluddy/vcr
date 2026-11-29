import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { asId, type CategoryId, type JudgmentId, type RegionId, type RoundId } from "../../domain/ids";
import type { StudioRepository } from "../../storage/storage.types";
import { unwrap } from "../../storage/testing";
import { addRound, renderWithServices, repositoryWithWorkspace, testWorkspaceId } from "../history/testing";
import { NewRoundScreen } from "./NewRoundScreen";

const route = { name: "newRound", workspaceId: testWorkspaceId, roundId: "r1" } as const;
const rectOf = (xPx: number) => ({ xPx, yPx: 0, widthPx: 100, heightPx: 50 });
const SELECTION_KEY = `vcr-studio-selection:${testWorkspaceId}`;

interface SeedInput {
  id: string;
  rating: 1 | 2 | 4 | 5;
  note: string;
  xPx: number;
  categoryId: CategoryId;
}

async function seedJudgment(repository: StudioRepository, input: SeedInput): Promise<JudgmentId> {
  const [variant] = unwrap(await repository.listVariants(asId<RoundId>("r1")));
  if (!variant) {
    throw new Error("round 1 has no variants");
  }
  const region = unwrap(
    await repository.saveRegion({
      id: asId<RegionId>(`region-${input.id}`),
      variantId: variant.id,
      rect: rectOf(input.xPx),
      elementLabel: null,
    }),
  ).data;
  const judgmentId = asId<JudgmentId>(input.id);
  unwrap(
    await repository.saveJudgment({
      id: judgmentId,
      regionId: region.id,
      categoryId: input.categoryId,
      rating: input.rating,
      note: input.note,
    }),
  );
  return judgmentId;
}

async function openNewRound(judgments: Omit<SeedInput, "categoryId">[] = []) {
  const repository = await repositoryWithWorkspace();
  await addRound(repository, "r1", { kind: "root" });
  const categories = unwrap(await repository.listCategories(testWorkspaceId));
  const category = categories[0];
  if (!category) {
    throw new Error("no default category");
  }
  const ids: JudgmentId[] = [];
  for (const judgment of judgments) {
    ids.push(await seedJudgment(repository, { ...judgment, categoryId: category.id }));
  }
  window.localStorage.setItem(SELECTION_KEY, JSON.stringify(ids));
  const navigate = vi.fn();
  renderWithServices(repository, <NewRoundScreen route={route} navigate={navigate} />);
  await screen.findByRole("button", { name: /^Generate/ });
  return { repository, navigate, category };
}

const generateButton = () => screen.getByRole("button", { name: /^Generate/ });

describe("NewRoundScreen", () => {
  beforeEach(() => window.localStorage.clear());

  test("starting from a parent alone is valid", async () => {
    const { repository, navigate } = await openNewRound();
    fireEvent.click(generateButton());
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    const rounds = unwrap(await repository.listRounds(testWorkspaceId));
    expect(rounds.map((round) => round.parent)).toEqual([{ kind: "root" }, { kind: "round", roundId: "r1" }]);
  });

  test("a double click on Generate creates one round", async () => {
    const { repository, navigate } = await openNewRound();
    fireEvent.click(generateButton());
    fireEvent.click(generateButton());
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(unwrap(await repository.listRounds(testWorkspaceId))).toHaveLength(2);
  });

  test("generating records the category wording as it was, so a later rename leaves the round unchanged", async () => {
    const { repository, navigate, category } = await openNewRound([
      { id: "j-1", rating: 5, note: "Tight stacked setting", xPx: 0 },
    ]);
    fireEvent.click(generateButton());
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    unwrap(await repository.saveCategory({ ...category, name: "Renamed", guidance: "New wording" }));
    const [, created] = unwrap(await repository.listRounds(testWorkspaceId));
    expect(created?.inputs.selectedJudgments[0]?.category).toEqual({
      id: category.id,
      name: category.name,
      guidance: category.guidance,
    });
    expect(created?.inputs.selectedJudgments[0]?.source.rect).toEqual(rectOf(0));
  });

  test("deselecting leaves the judgment out of the round but keeps it in storage", async () => {
    const { repository, navigate } = await openNewRound([
      { id: "j-1", rating: 5, note: "Keep", xPx: 0 },
      { id: "j-2", rating: 4, note: "Drop", xPx: 200 },
    ]);
    fireEvent.click(screen.getAllByRole("checkbox")[1] as HTMLElement);
    fireEvent.click(generateButton());
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    const [, created] = unwrap(await repository.listRounds(testWorkspaceId));
    expect(created?.inputs.selectedJudgments.map((snapshot) => snapshot.note)).toEqual(["Keep"]);
    expect(unwrap(await repository.listJudgments({ workspaceId: testWorkspaceId }))).toHaveLength(2);
  });

  test("opposite ratings on one category are shown together as a conflict", async () => {
    await openNewRound([
      { id: "j-1", rating: 5, note: "Loved it", xPx: 0 },
      { id: "j-2", rating: 2, note: "Hated it", xPx: 200 },
    ]);
    const group = screen.getByRole("region", { name: /^Conflict on/ });
    expect(group.textContent).toContain("Loved it");
    expect(group.textContent).toContain("Hated it");
  });

  test("a successful generate makes the new round current, clears the selection and opens its sheet", async () => {
    const { repository, navigate } = await openNewRound([{ id: "j-1", rating: 5, note: "Keep", xPx: 0 }]);
    fireEvent.click(generateButton());
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    const created = unwrap(await repository.listRounds(testWorkspaceId)).at(-1);
    expect(navigate).toHaveBeenCalledWith({
      name: "sheet",
      workspaceId: testWorkspaceId,
      roundId: created?.id,
    });
    expect(unwrap(await repository.getWorkspace(testWorkspaceId)).lastVisitedRoundId).toBe(created?.id);
    expect(window.localStorage.getItem(SELECTION_KEY)).toBe("[]");
  });

  test("a failed generate keeps the inputs, shows the error and retries with the same round ID", async () => {
    const { repository, navigate } = await openNewRound();
    const realCreateRound = repository.createRound.bind(repository);
    const createdIds: string[] = [];
    let shouldFail = true;
    repository.createRound = async (input) => {
      createdIds.push(input.id);
      return shouldFail
        ? { ok: false, error: { code: "storage-failed", message: "Disk full.", retryable: true } }
        : realCreateRound(input);
    };
    fireEvent.change(screen.getByLabelText("Direction"), { target: { value: "Push the image larger" } });
    fireEvent.click(generateButton());
    expect((await screen.findByRole("alert")).textContent).toContain("Disk full.");
    expect((screen.getByLabelText("Direction") as HTMLTextAreaElement).value).toBe("Push the image larger");
    shouldFail = false;
    fireEvent.click(screen.getByRole("button", { name: /^Retry/ }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(new Set(createdIds).size).toBe(1);
  });
});
