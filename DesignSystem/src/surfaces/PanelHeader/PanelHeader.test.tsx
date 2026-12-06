import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { PanelHeader } from "./PanelHeader";

test("shows the heading and the trailing slot", () => {
  render(<PanelHeader title="R4 · Input summary" trailing="Snapshot · 27 Nov 14:02" />);
  expect(screen.getByText("R4 · Input summary")).toBeDefined();
  expect(screen.getByText("Snapshot · 27 Nov 14:02")).toBeDefined();
});
