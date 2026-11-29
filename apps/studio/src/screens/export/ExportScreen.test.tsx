import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { asId, type RoundId, type VariantId, type WorkspaceId } from "../../domain/ids";
import { fail, succeed } from "../../domain/result";
import type { Artwork } from "../../domain/studio.types";
import * as exportPng from "../../generation/exportPng";
import { createStudioServices, StudioServicesTestProvider } from "../../services/StudioServices";
import { brief, newRepository, roundInputs, unwrap } from "../../storage/testing";
import { ThemeProvider } from "../../theme/ThemeContext";
import { ExportScreen } from "./ExportScreen";

const workspaceId = asId<WorkspaceId>("ws-export");
const roundId = asId<RoundId>("round-export");
const artwork: Artwork = { kind: "procedural", engineVersion: 1, seed: 3, recipe: null };

async function setUp(variantStatus: "done" | "pending" | "failed") {
  const repository = await newRepository();
  const services = createStudioServices(repository);
  unwrap(await repository.ensureWorkspace({ id: workspaceId, name: "Context Poster", brief }));
  const created = unwrap(
    await repository.createRound({
      id: roundId,
      workspaceId,
      parent: { kind: "root" },
      inputs: roundInputs(2),
    }),
  ).data;
  const variant = created.variants[1];
  if (!variant) {
    throw new Error("expected two variants");
  }
  if (variantStatus === "done") {
    unwrap(
      await repository.updateVariantGeneration(variant.id, {
        status: "done",
        artwork,
        completedAt: "2026-01-01T00:00:00Z",
      }),
    );
  } else if (variantStatus === "failed") {
    unwrap(
      await repository.updateVariantGeneration(variant.id, { status: "failed", attempt: 1, error: "x" }),
    );
  }
  const fakeServices = {
    ...services,
    createRenderer: async () => succeed({ render: async () => succeed(undefined) }),
  };
  const navigate = vi.fn();
  render(
    <ThemeProvider>
      <StudioServicesTestProvider services={fakeServices}>
        <ExportScreen
          route={{ name: "export", workspaceId, roundId, variantId: variant.id as VariantId }}
          navigate={navigate}
        />
      </StudioServicesTestProvider>
    </ThemeProvider>,
  );
  return { navigate };
}

describe("ExportScreen", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubGlobal(
      "OffscreenCanvas",
      class {
        width = 0;
        height = 0;
        getContext = () => ({ drawImage: () => undefined });
      },
    );
    URL.createObjectURL = vi.fn(() => "blob:test");
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  });

  test("the file name identifies the workspace, round and variant", async () => {
    await setUp("done");
    expect(await screen.findByText("Context-Poster-R1-V-02.png")).toBeTruthy();
    expect(screen.getByText("800 × 1000 PX")).toBeTruthy();
  });

  test("downloading renders at the brief's size and hands the browser a PNG blob", async () => {
    const png = new Blob(["png"], { type: "image/png" });
    const exportSpy = vi.spyOn(exportPng, "exportArtworkPng").mockResolvedValue(succeed(png));
    await setUp("done");
    fireEvent.click(await screen.findByRole("button", { name: /Download PNG/ }));
    await screen.findByText("◆ DOWNLOADED");
    expect(exportSpy).toHaveBeenCalledWith(expect.anything(), artwork, brief);
    expect(URL.createObjectURL).toHaveBeenCalledWith(png);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test");
  });

  test("a failed export shows the error and retry succeeds", async () => {
    const exportSpy = vi
      .spyOn(exportPng, "exportArtworkPng")
      .mockResolvedValueOnce(fail("generation-failed", "The canvas could not be encoded as PNG.", true))
      .mockResolvedValueOnce(succeed(new Blob(["png"], { type: "image/png" })));
    await setUp("done");
    fireEvent.click(await screen.findByRole("button", { name: /Download PNG/ }));
    expect(await screen.findByText("The canvas could not be encoded as PNG.")).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /Retry export/ })));
    await waitFor(() => expect(screen.getByText("◆ DOWNLOADED")).toBeTruthy());
    expect(exportSpy).toHaveBeenCalledTimes(2);
  });

  test("a pending variant offers no download and links back to the sheet", async () => {
    await setUp("pending");
    expect(await screen.findByText(/still being generated/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Download PNG/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Back to the sheet" }).getAttribute("href")).toBe(
      "/w/ws-export/r/round-export",
    );
  });

  test("a failed variant offers no download", async () => {
    await setUp("failed");
    expect(await screen.findByText(/failed to generate/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Download PNG/ })).toBeNull();
  });

  test("escape goes back to inspect for the same variant", async () => {
    const { navigate } = await setUp("done");
    await screen.findByText("Context-Poster-R1-V-02.png");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ name: "inspect", roundId }));
  });
});
