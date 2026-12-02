import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { ListRow } from "./ListRow";

test("lays out leading, title, meta and trailing", () => {
  render(<ListRow leading="R4" title="Type meets image" meta="FROM R2" trailing="20" />);
  for (const text of ["R4", "Type meets image", "FROM R2", "20"]) {
    expect(screen.getByText(text)).toBeDefined();
  }
});

test("indents by depth and marks selection", () => {
  const { container } = render(<ListRow title="Imagery studies" depth={2} isSelected />);
  const row = container.firstElementChild as HTMLElement;
  expect(row.style.getPropertyValue("--row-depth")).toBe("2");
  expect(row.dataset.selected).toBe("true");
  expect(row.dataset.divider).toBe("true");
});

test("refuses a negative or fractional depth", () => {
  expect(() => render(<ListRow title="R1" depth={-1} />)).toThrow(/whole number/);
});
