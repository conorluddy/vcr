import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { ArtworkPlaceholder, WireframeBox } from "./ArtworkPlaceholder";

test("draws the pattern and its wireframe boxes", () => {
  const { container } = render(
    <ArtworkPlaceholder pattern="hatch" aspectRatio={4 / 5}>
      <WireframeBox x={0.1} y={0.1} width={0.8} height={0.25} />
    </ArtworkPlaceholder>,
  );
  const placeholder = container.firstElementChild as HTMLElement;
  expect(placeholder.dataset.pattern).toBe("hatch");
  expect(placeholder.style.aspectRatio).not.toBe("");
  const box = placeholder.firstElementChild as HTMLElement;
  expect(box.style.inlineSize).toBe("80%");
});

test("shows the real artwork in place of the pattern once there is a src", () => {
  render(
    <ArtworkPlaceholder src="poster.png" alt="Context poster, V-07">
      <WireframeBox x={0} y={0} width={1} height={1} />
    </ArtworkPlaceholder>,
  );
  const image = screen.getByRole("img", { name: "Context poster, V-07" });
  expect(image.parentElement?.dataset.pattern).toBeUndefined();
  expect(image.parentElement?.childElementCount).toBe(1);
});

test("refuses a wireframe box placed outside the placeholder", () => {
  expect(() => render(<WireframeBox x={1.2} y={0} width={0.1} height={0.1} />)).toThrow(/outside 0 to 1/);
});
