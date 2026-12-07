import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { ThemeProvider } from "../../theme/ThemeContext";
import { HomeScreen } from "./HomeScreen";

function renderHome() {
  const navigate = vi.fn();
  render(
    <ThemeProvider>
      <HomeScreen route={{ name: "home" }} navigate={navigate} />
    </ThemeProvider>,
  );
  return navigate;
}

function submitName(name: string) {
  fireEvent.change(screen.getByLabelText("Session name"), { target: { value: name } });
  fireEvent.click(screen.getByRole("button", { name: /OPEN/ }));
}

describe("HomeScreen", () => {
  test("explains how an agent starts a session", () => {
    renderHome();
    expect(screen.getByText(/vcr studio --session/)).toBeTruthy();
  });

  test("opening a valid session name navigates to it", () => {
    const navigate = renderHome();
    submitName("poster-study");
    expect(navigate).toHaveBeenCalledWith({ name: "session", workspaceId: "poster-study" });
  });

  test("an invalid name shows an accessible error and does not navigate", () => {
    const navigate = renderHome();
    submitName("Poster Study");
    const input = screen.getByLabelText("Session name");
    expect(screen.getByRole("alert").textContent).toContain("lowercase");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe(screen.getByRole("alert").id);
    expect(navigate).not.toHaveBeenCalled();
  });
});
