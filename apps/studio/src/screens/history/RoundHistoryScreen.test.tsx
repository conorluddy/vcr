import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { asId, type JudgmentId, type RegionId, type RoundId } from "../../domain/ids";
import type { JudgmentSnapshot } from "../../domain/studio.types";
import { unwrap } from "../../storage/testing";
import { RoundHistoryScreen } from "./RoundHistoryScreen";
import { addRound, renderWithServices, repositoryWithWorkspace, testWorkspaceId } from "./testing";

const route = { name: "history", workspaceId: testWorkspaceId } as const;
const rootParent = { kind: "root" } as const;
const fromRound = (id: string) => ({ kind: "round", roundId: asId<RoundId>(id) }) as const;

async function openHistory(
  setUp: (repository: Awaited<ReturnType<typeof repositoryWithWorkspace>>) => Promise<void>,
) {
  const repository = await repositoryWithWorkspace();
  await setUp(repository);
  const navigate = vi.fn();
  renderWithServices(repository, <RoundHistoryScreen route={route} navigate={navigate} />);
  await screen.findByRole("list", { name: /Rounds, indented/ });
  return { repository, navigate };
}

function rowOf(roundLabel: string): HTMLElement {
  const row = screen
    .getAllByRole("button")
    .find((button) => new RegExp(`^[■└]${roundLabel}(?!\\d)`).test(button.textContent ?? ""));
  if (!row) {
    throw new Error(`No row for ${roundLabel}`);
  }
  return row;
}

const indentOf = (row: HTMLElement) => Number.parseInt(row.style.paddingLeft, 10);

describe("RoundHistoryScreen", () => {
  test("a child is indented under its parent and a sibling sits at the same depth", async () => {
    await openHistory(async (repository) => {
      await addRound(repository, "r1", rootParent);
      await addRound(repository, "r2", fromRound("r1"));
      await addRound(repository, "r3", fromRound("r1"));
    });
    expect(indentOf(rowOf("R2"))).toBeGreaterThan(indentOf(rowOf("R1")));
    expect(indentOf(rowOf("R3"))).toBe(indentOf(rowOf("R2")));
    expect(rowOf("R3").textContent).toContain("SIBLING OF R2");
  });

  test("a round whose parent was never recorded says so", async () => {
    await openHistory(async (repository) => {
      await addRound(repository, "r1", { kind: "unknown" });
    });
    expect(rowOf("R1").textContent).toContain("PARENT NOT RECORDED");
  });

  test("the workspace's last visited round is marked current", async () => {
    await openHistory(async (repository) => {
      await addRound(repository, "r1", rootParent);
      await addRound(repository, "r2", fromRound("r1"));
      unwrap(await repository.updateWorkspace(testWorkspaceId, { lastVisitedRoundId: asId<RoundId>("r1") }));
    });
    expect(within(rowOf("R1")).getByText("CURRENT")).toBeTruthy();
    expect(within(rowOf("R2")).queryByText("CURRENT")).toBeNull();
  });

  test("the input summary links a crop from another branch and says it is a reference", async () => {
    const { navigate } = await openHistory(async (repository) => {
      await addRound(repository, "r1", rootParent);
      await addRound(repository, "r2", fromRound("r1"));
      await addRound(repository, "r3", fromRound("r1"));
      const [sourceVariant] = unwrap(await repository.listVariants(asId<RoundId>("r3")));
      if (!sourceVariant) {
        throw new Error("round 3 has no variants");
      }
      const snapshot: JudgmentSnapshot = {
        judgmentId: asId<JudgmentId>("j-1"),
        source: {
          roundId: asId<RoundId>("r3"),
          variantId: sourceVariant.id,
          regionId: asId<RegionId>("region-1"),
          rect: { xPx: 0, yPx: 0, widthPx: 100, heightPx: 50 },
        },
        rating: 5,
        note: "Crop bleeds off the right",
        category: { id: "c-1" as never, name: "Imagery", guidance: "Look at the image" },
      };
      await addRound(repository, "r4", fromRound("r2"), { selectedJudgments: [snapshot] });
    });
    fireEvent.click(rowOf("R4"));
    const link = await screen.findByRole("link", { name: /Inspect V-01 in R3/ });
    expect(link.textContent).toContain("REFERENCE FROM ANOTHER BRANCH");
    fireEvent.click(link);
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ name: "inspect", roundId: "r3" }));
  });

  test("◆ counts each round's marks, as on the sheet, and sent judgments are named", async () => {
    await openHistory(async (repository) => {
      await addRound(repository, "r1", rootParent);
      const [variant] = unwrap(await repository.listVariants(asId<RoundId>("r1")));
      if (!variant) {
        throw new Error("round 1 has no variants");
      }
      const rect = { xPx: 0, yPx: 0, widthPx: 10, heightPx: 10 };
      for (const id of ["m-1", "m-2"]) {
        unwrap(
          await repository.saveRegion({
            id: asId<RegionId>(id),
            variantId: variant.id,
            rect,
            elementLabel: null,
          }),
        );
      }
      const snapshot: JudgmentSnapshot = {
        judgmentId: asId<JudgmentId>("j-1"),
        source: {
          roundId: asId<RoundId>("r1"),
          variantId: variant.id,
          regionId: asId<RegionId>("m-1"),
          rect,
        },
        rating: 4,
        note: null,
        category: null,
      };
      await addRound(repository, "r2", fromRound("r1"), { selectedJudgments: [snapshot] });
    });
    expect(rowOf("R1").textContent).toContain("◆ 02");
    expect(rowOf("R1").textContent).not.toContain("SENT");
    expect(rowOf("R2").textContent).toContain("◆ 00");
    expect(rowOf("R2").textContent).toContain("01 SENT");
  });

  test("new round from here proposes the selected round as the parent", async () => {
    const { navigate } = await openHistory(async (repository) => {
      await addRound(repository, "r1", rootParent);
      await addRound(repository, "r2", fromRound("r1"));
    });
    fireEvent.click(rowOf("R1"));
    fireEvent.click(screen.getByRole("button", { name: "New round from R1" }));
    expect(navigate).toHaveBeenCalledWith({ name: "newRound", workspaceId: testWorkspaceId, roundId: "r1" });
  });
});
