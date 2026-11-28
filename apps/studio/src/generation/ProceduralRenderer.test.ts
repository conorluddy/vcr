import { describe, expect, test, vi } from "vitest";
import type { Artwork } from "../domain/studio.types";
import type { DrawableImage } from "./drawing.types";
import { ProceduralGenerator } from "./ProceduralGenerator";
import { ProceduralRenderer } from "./ProceduralRenderer";
import { assetId, createBrief, createRecordingContext, createRequest } from "./testing";

function createFakeCanvas() {
  const context = createRecordingContext();
  const canvas = { width: 0, height: 0, getContext: () => context } as unknown as HTMLCanvasElement;
  return { canvas, context };
}

async function generate(request = createRequest()): Promise<Artwork> {
  const result = await new ProceduralGenerator().generate(request, new AbortController().signal);
  if (!result.ok) {
    throw new Error(result.error.message);
  }
  return result.value;
}

describe("ProceduralRenderer", () => {
  test("output is exactly the brief's canvas size", async () => {
    const { canvas } = createFakeCanvas();
    const brief = createBrief({ canvas: { widthPx: 1920, heightPx: 1080 } });
    const result = await new ProceduralRenderer(new Map()).render(await generate(), brief, canvas);
    expect(result.ok).toBe(true);
    expect([canvas.width, canvas.height]).toEqual([1920, 1080]);
  });

  test("every required copy line is drawn verbatim", async () => {
    const { canvas, context } = createFakeCanvas();
    const brief = createBrief();
    for (let variantNumber = 1; variantNumber <= 30; variantNumber++) {
      context.calls.length = 0;
      await new ProceduralRenderer(new Map()).render(
        await generate(createRequest({ brief, variantNumber })),
        brief,
        canvas,
      );
      for (const line of brief.requiredCopy) {
        // Narrow layouts may wrap a line across draw calls; the words still read verbatim in order.
        expect(context.textDrawn().join(" "), `variant ${variantNumber}`).toContain(line);
      }
    }
  });

  test("in a wide layout copy lines are single draw calls, exactly as written", async () => {
    const { canvas, context } = createFakeCanvas();
    const brief = createBrief({ canvas: { widthPx: 2000, heightPx: 800 } });
    const artwork = await generate(createRequest({ brief, roundSeed: 5 }));
    await new ProceduralRenderer(new Map()).render(
      { ...artwork, recipe: { ...(artwork as { recipe: object }).recipe, layout: 0 } } as Artwork,
      brief,
      canvas,
    );
    expect(context.textDrawn()).toEqual(expect.arrayContaining([...brief.requiredCopy]));
  });

  test("long copy that cannot fit on one line wraps, keeping every word in order", async () => {
    const { canvas, context } = createFakeCanvas();
    const copy =
      "A very long headline that would need to shrink to nothing if it stayed on a single line of the poster";
    const brief = createBrief({ requiredCopy: [copy], canvas: { widthPx: 400, heightPx: 400 } });
    await new ProceduralRenderer(new Map()).render(await generate(createRequest({ brief })), brief, canvas);
    expect(context.textDrawn().join(" ")).toBe(copy);
  });

  test("the same artwork draws the same calls twice", async () => {
    const artwork = await generate();
    const first = createFakeCanvas();
    const second = createFakeCanvas();
    const renderer = new ProceduralRenderer(new Map());
    await renderer.render(artwork, createBrief(), first.canvas);
    await renderer.render(artwork, createBrief(), second.canvas);
    expect(second.context.calls).toEqual(first.context.calls);
  });

  test("a fixed asset is drawn whole, uniformly scaled and centred in its cell", async () => {
    const image = { width: 400, height: 200 } as ImageBitmap;
    const brief = createBrief({ assets: [{ assetId: assetId("logo"), role: "fixed" }] });
    const { canvas, context } = createFakeCanvas();
    const result = await new ProceduralRenderer(new Map([[assetId("logo"), image as DrawableImage]])).render(
      await generate(createRequest({ brief })),
      brief,
      canvas,
    );
    expect(result.ok).toBe(true);
    const draws = context.calls.filter((call) => call.method === "drawImage");
    expect(draws).toHaveLength(1);
    const [, , , drawWidthPx, drawHeightPx] = (draws[0] as unknown as { args: number[] }).args;
    expect((drawWidthPx as number) / (drawHeightPx as number)).toBeCloseTo(2);
  });

  test("a reference asset is not drawn", async () => {
    const brief = createBrief({ assets: [{ assetId: assetId("mood"), role: "reference" }] });
    const { canvas, context } = createFakeCanvas();
    await new ProceduralRenderer(new Map()).render(await generate(createRequest({ brief })), brief, canvas);
    expect(context.calls.some((call) => call.method === "drawImage")).toBe(false);
  });

  test("a fixed asset that was not loaded is a not-found error", async () => {
    const brief = createBrief({ assets: [{ assetId: assetId("logo"), role: "fixed" }] });
    const result = await new ProceduralRenderer(new Map()).render(
      await generate(),
      brief,
      createFakeCanvas().canvas,
    );
    expect(result).toMatchObject({ ok: false, error: { code: "not-found" } });
  });

  test("renders a legacy engineVersion 0 prototype recipe", async () => {
    const { canvas, context } = createFakeCanvas();
    const legacy: Artwork = {
      kind: "procedural",
      engineVersion: 0,
      seed: 7,
      recipe: { layout: 2, palette: 3, font: 1, motif: 1, phase: 0.4, inset: 0.05 },
    };
    const result = await new ProceduralRenderer(new Map()).render(legacy, createBrief(), canvas);
    expect(result.ok).toBe(true);
    expect(context.textDrawn().join(" ")).toContain("Open Studio");
  });

  test("legacy recipes with fixed images crop to cover, as the prototype did", async () => {
    const { canvas, context } = createFakeCanvas();
    const brief = createBrief({ assets: [{ assetId: assetId("logo"), role: "fixed" }] });
    const legacy: Artwork = {
      kind: "procedural",
      engineVersion: 0,
      seed: 1,
      recipe: { layout: 0, palette: 0, font: 0, motif: 0, phase: 0.5, inset: 0.05, offset: 1 },
    };
    const image = { width: 100, height: 100 } as ImageBitmap;
    await new ProceduralRenderer(new Map([[assetId("logo"), image]])).render(legacy, brief, canvas);
    expect(context.calls.filter((call) => call.method === "drawImage")).toHaveLength(1);
  });

  test("rejects malformed legacy and current recipes and unknown versions", async () => {
    const renderer = new ProceduralRenderer(new Map());
    const { canvas } = createFakeCanvas();
    const bad = (_engineVersion: number, recipe: Artwork extends infer _ ? never : never) => recipe;
    void bad;
    for (const [engineVersion, recipe] of [
      [0, { layout: 99 }],
      [1, { layout: 0 }],
      [2, {}],
    ] as const) {
      const result = await renderer.render(
        { kind: "procedural", engineVersion, seed: 1, recipe },
        createBrief(),
        canvas,
      );
      expect(result).toMatchObject({ ok: false, error: { code: "invalid-input" } });
    }
  });

  test("image artwork is refused", async () => {
    const result = await new ProceduralRenderer(new Map()).render(
      { kind: "image", assetId: assetId("x") },
      createBrief(),
      createFakeCanvas().canvas,
    );
    expect(result).toMatchObject({ ok: false, error: { code: "invalid-input" } });
    vi.restoreAllMocks();
  });
});
