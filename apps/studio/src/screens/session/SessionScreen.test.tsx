import { screen, waitFor } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { DEMO_SESSION_ID, openDemoServices, renderWithServices } from "../../session/testing";
import { SessionScreen } from "./SessionScreen";

describe("SessionScreen", () => {
  test("a session with rounds opens its latest sheet", async () => {
    const { services } = await openDemoServices();
    const navigate = vi.fn();
    renderWithServices(
      services,
      <SessionScreen route={{ name: "session", workspaceId: DEMO_SESSION_ID }} navigate={navigate} />,
    );
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(
        { name: "sheet", workspaceId: DEMO_SESSION_ID, roundId: "02" },
        { replace: true },
      ),
    );
  });

  test("a session without rounds shows the brief while the agent prepares round 1", async () => {
    const { services } = await openDemoServices((session) => {
      session.rounds = [];
    });
    renderWithServices(
      services,
      <SessionScreen route={{ name: "session", workspaceId: DEMO_SESSION_ID }} navigate={vi.fn()} />,
    );
    expect(await screen.findByText(/preparing the first round/)).toBeTruthy();
    expect(screen.getByText("Open studio night")).toBeTruthy();
  });
});
