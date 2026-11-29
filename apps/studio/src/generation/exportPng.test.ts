import { describe, expect, test } from "vitest";
import { exportArtworkPng, exportFileName } from "./exportPng";
import type { ArtworkRenderer } from "./generator.types";
import { createBrief } from "./testing";

describe("exportFileName", () => {
  test("follows <workspace>-R<round>-V-<nn>.png", () => {
    expect(exportFileName({ workspaceName: "Spring Poster", roundNumber: 2, variantNumber: 7 })).toBe(
      "Spring-Poster-R2-V-07.png",
    );
  });

  test("makes awkward workspace names file-safe", () => {
    expect(exportFileName({ workspaceName: "  Café / Menu: v2! ", roundNumber: 1, variantNumber: 12 })).toBe(
      "Cafe-Menu-v2-R1-V-12.png",
    );
    expect(exportFileName({ workspaceName: "???", roundNumber: 1, variantNumber: 1 })).toBe(
      "design-R1-V-01.png",
    );
  });
});

describe("exportArtworkPng", () => {
  test("renders at the brief's exact size and returns a PNG blob", async () => {
    const sizes: number[][] = [];
    const renderer: ArtworkRenderer = {
      render: async (_artwork, _brief, target) => {
        sizes.push([target.width, target.height]);
        return { ok: true, value: undefined };
      },
    };
    const blob = new Blob(["png"], { type: "image/png" });
    const canvasPrototype = HTMLCanvasElement.prototype;
    const original = canvasPrototype.toBlob;
    canvasPrototype.toBlob = (callback) => callback(blob);
    try {
      const result = await exportArtworkPng(
        renderer,
        { kind: "procedural", engineVersion: 1, seed: 1, recipe: {} },
        createBrief({ canvas: { widthPx: 640, heightPx: 480 } }),
      );
      expect(result).toEqual({ ok: true, value: blob });
      expect(sizes).toEqual([[640, 480]]);
    } finally {
      canvasPrototype.toBlob = original;
    }
  });

  test("passes a renderer failure through", async () => {
    const renderer: ArtworkRenderer = {
      render: async () => ({ ok: false, error: { code: "not-found", message: "x", retryable: false } }),
    };
    const result = await exportArtworkPng(
      renderer,
      { kind: "procedural", engineVersion: 1, seed: 1, recipe: {} },
      createBrief(),
    );
    expect(result).toMatchObject({ ok: false, error: { code: "not-found" } });
  });
});
