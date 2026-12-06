import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { createId, type RoundId, type WorkspaceId } from "../../domain/ids";
import { createStudioServices, StudioServicesTestProvider } from "../../services/StudioServices";
import { brief, newRepository, roundInputs, unwrap } from "../../storage/testing";
import { ThemeProvider } from "../../theme/ThemeContext";
import { HomeScreen } from "./HomeScreen";

async function renderHome() {
  const repository = await newRepository();
  const navigate = vi.fn();
  render(
    <StudioServicesTestProvider services={createStudioServices(repository)}>
      <ThemeProvider>
        <HomeScreen route={{ name: "home" }} navigate={navigate} />
      </ThemeProvider>
    </StudioServicesTestProvider>,
  );
  return { repository, navigate };
}

describe("HomeScreen", () => {
  test("new exploration opens the brief", async () => {
    const { navigate } = await renderHome();
    fireEvent.click(screen.getByRole("button", { name: /NEW EXPLORATION/ }));
    expect(navigate).toHaveBeenCalledWith({ name: "brief" });
  });

  test("an empty studio says so", async () => {
    await renderHome();
    expect(await screen.findByText(/No workspaces yet/)).toBeTruthy();
  });

  test("workspaces are listed most recent first with round counts, and opening one goes to its sheet", async () => {
    const repository = await newRepository();
    const navigate = vi.fn();
    const olderId = createId<WorkspaceId>();
    const newerId = createId<WorkspaceId>();
    unwrap(await repository.ensureWorkspace({ id: olderId, name: "Older poster", brief }));
    await new Promise((resolve) => setTimeout(resolve, 5));
    unwrap(await repository.ensureWorkspace({ id: newerId, name: "Newer poster", brief }));
    const roundId = createId<RoundId>();
    unwrap(
      await repository.createRound({
        id: roundId,
        workspaceId: newerId,
        parent: { kind: "root" },
        inputs: roundInputs(10),
      }),
    );
    render(
      <StudioServicesTestProvider services={createStudioServices(repository)}>
        <ThemeProvider>
          <HomeScreen route={{ name: "home" }} navigate={navigate} />
        </ThemeProvider>
      </StudioServicesTestProvider>,
    );
    const items = await screen.findAllByRole("button", { name: /poster/ });
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining("Newer poster"),
      expect.stringContaining("Older poster"),
    ]);
    expect(items[0]?.textContent).toContain("1 ROUND");
    fireEvent.click(items[0] as HTMLElement);
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({ name: "sheet", workspaceId: newerId, roundId }),
    );
  });

  test("a workspace with no rounds explains why it cannot open", async () => {
    const repository = await newRepository();
    const emptyId = createId<WorkspaceId>();
    unwrap(await repository.ensureWorkspace({ id: emptyId, name: "Empty one", brief }));
    render(
      <StudioServicesTestProvider services={createStudioServices(repository)}>
        <ThemeProvider>
          <HomeScreen route={{ name: "home" }} navigate={vi.fn()} />
        </ThemeProvider>
      </StudioServicesTestProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: /Empty one/ }));
    expect(await screen.findByText(/no rounds yet/)).toBeTruthy();
  });
});
