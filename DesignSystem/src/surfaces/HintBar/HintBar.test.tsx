import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { Kbd } from "../../display/Kbd/Kbd";
import { HintBar } from "./HintBar";

test("is a note pinned to its corner", () => {
  render(
    <HintBar placement="bottom-end">
      Drag a rectangle. <Kbd>ESC</Kbd> cancel
    </HintBar>,
  );
  const note = screen.getByRole("note");
  expect(note.dataset.placement).toBe("bottom-end");
  expect(note.textContent).toBe("Drag a rectangle. ESC cancel");
});
