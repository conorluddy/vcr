import { render } from "@testing-library/react";
import { expect, test } from "vitest";
import { MetaLine } from "./MetaLine";

test("joins the facts with a middle dot and skips empty ones", () => {
  const { container } = render(<MetaLine items={["M-01", "", "V-07", undefined, "R1"]} />);
  expect(container.textContent).toBe("M-01 · V-07 · R1");
});

test("ends a link with an arrow", () => {
  const { container } = render(<MetaLine items={["R2", "Parent round"]} isLink />);
  expect(container.textContent).toBe("R2 · Parent round ↗");
});
