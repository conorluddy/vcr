import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createStudioServices, StudioServicesTestProvider } from "../../services/StudioServices";
import { newRepository, unwrap } from "../../storage/testing";
import { ThemeProvider } from "../../theme/ThemeContext";
import { BriefScreen } from "./BriefScreen";

async function renderBrief() {
  const repository = await newRepository();
  const services = createStudioServices(repository);
  const navigate = vi.fn();
  const view = () => (
    <StudioServicesTestProvider services={services}>
      <ThemeProvider>
        <BriefScreen route={{ name: "brief" }} navigate={navigate} />
      </ThemeProvider>
    </StudioServicesTestProvider>
  );
  const rendered = render(view());
  return { repository, navigate, rendered, view };
}

function typeInto(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe("BriefScreen", () => {
  beforeEach(() => window.localStorage.clear());

  test("generate creates one workspace and one round with pending variants, even when clicked twice", async () => {
    const { repository, navigate } = await renderBrief();
    typeInto("Workspace name", "Context poster");
    const generate = screen.getByRole("button", { name: /GENERATE 20/ });
    fireEvent.click(generate);
    fireEvent.click(generate);
    await waitFor(() => expect(navigate).toHaveBeenCalled());

    const workspaces = unwrap(await repository.listWorkspaces());
    expect(workspaces).toHaveLength(1);
    const workspace = workspaces[0];
    if (!workspace) {
      throw new Error("expected a workspace");
    }
    const rounds = unwrap(await repository.listRounds(workspace.id));
    expect(rounds).toHaveLength(1);
    const round = rounds[0];
    if (!round) {
      throw new Error("expected a round");
    }
    const variants = unwrap(await repository.listVariants(round.id));
    expect(variants).toHaveLength(20);
    expect(variants.every((variant) => variant.generation.status === "pending")).toBe(true);
    expect(navigate).toHaveBeenCalledWith({ name: "sheet", workspaceId: workspace.id, roundId: round.id });
    expect(window.localStorage.getItem("vcr-studio:brief-draft")).toBeNull();
  });

  test("a bad canvas size blocks generating and says why", async () => {
    const { repository, navigate } = await renderBrief();
    typeInto("Workspace name", "Poster");
    typeInto("Canvas width", "20");
    fireEvent.click(screen.getByRole("button", { name: /GENERATE/ }));
    expect(screen.getByText("Width must be between 64 and 8000 px.")).toBeTruthy();
    typeInto("Canvas width", "12.5");
    expect(screen.getByText("Width must be a whole number of pixels.")).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
    expect(unwrap(await repository.listWorkspaces())).toHaveLength(0);
  });

  test("a missing name blocks generating", async () => {
    const { navigate } = await renderBrief();
    fireEvent.click(screen.getByRole("button", { name: /GENERATE/ }));
    expect(screen.getByText("Name the exploration before generating.")).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
  });

  test("the draft survives a remount", async () => {
    const { rendered, view } = await renderBrief();
    typeInto("Workspace name", "Context poster");
    fireEvent.click(screen.getByRole("button", { name: "+ ADD LINE" }));
    typeInto("Copy line 1", "Build context, not prompts.");
    fireEvent.click(screen.getByRole("button", { name: "50" }));
    rendered.unmount();
    render(view());
    expect((screen.getByLabelText("Workspace name") as HTMLInputElement).value).toBe("Context poster");
    expect((screen.getByLabelText("Copy line 1") as HTMLInputElement).value).toBe(
      "Build context, not prompts.",
    );
    expect(screen.getByRole("button", { name: /GENERATE 50/ })).toBeTruthy();
  });

  test("copy lines can be removed", async () => {
    await renderBrief();
    fireEvent.click(screen.getByRole("button", { name: "+ ADD LINE" }));
    typeInto("Copy line 1", "One");
    fireEvent.click(screen.getByRole("button", { name: "Remove line 1" }));
    expect(screen.queryByLabelText("Copy line 1")).toBeNull();
  });

  test("an uploaded image shows its size and a role control, and is stored with the brief", async () => {
    vi.stubGlobal("createImageBitmap", async () => ({ width: 2400, height: 1600, close: () => undefined }));
    const { repository, navigate } = await renderBrief();
    typeInto("Workspace name", "Poster");
    const file = new File([new Uint8Array(2000)], "app-screen.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText("Add image"), { target: { files: [file] } });
    await screen.findByText("app-screen.png");
    expect(screen.getByText("2400 × 1600 PX · 2 KB")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "FIXED", pressed: false }));
    fireEvent.click(screen.getByRole("button", { name: /GENERATE/ }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    const [summary] = unwrap(await repository.listWorkspaces());
    if (!summary) {
      throw new Error("expected a workspace");
    }
    const workspace = unwrap(await repository.getWorkspace(summary.id));
    expect(workspace.brief.assets).toEqual([expect.objectContaining({ role: "fixed" })]);
    vi.unstubAllGlobals();
  });

  test("a non-image file is refused with a message", async () => {
    await renderBrief();
    const file = new File(["x"], "notes.txt", { type: "text/plain" });
    fireEvent.change(screen.getByLabelText("Add image"), { target: { files: [file] } });
    expect(await screen.findByText(/notes.txt is not an image/)).toBeTruthy();
  });

  test("a failed generate keeps the input, explains, and retry completes without a second batch", async () => {
    const { repository, navigate } = await renderBrief();
    typeInto("Workspace name", "Poster");
    const createRound = vi.spyOn(repository, "createRound");
    createRound.mockResolvedValueOnce({
      ok: false,
      error: { code: "storage-failed", message: "Storage refused the write.", retryable: true },
    });
    fireEvent.click(screen.getByRole("button", { name: /GENERATE/ }));
    expect(await screen.findByText("Storage refused the write.")).toBeTruthy();
    expect((screen.getByLabelText("Workspace name") as HTMLInputElement).value).toBe("Poster");
    fireEvent.click(screen.getByRole("button", { name: /RETRY/ }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(unwrap(await repository.listWorkspaces())).toHaveLength(1);
  });
});
