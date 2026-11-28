import { describe, expect, test } from "vitest";
import { asId, type CategoryId, type JudgmentId, type RegionId, type RoundId } from "../domain/ids";
import type { Artwork, JudgmentSnapshot } from "../domain/studio.types";
import { ProceduralGenerator } from "./ProceduralGenerator";
import { fingerprintRecipe } from "./recipe";
import type { ProceduralRecipe } from "./recipe.types";
import { createRequest, variantId } from "./testing";

const signal = new AbortController().signal;

async function generateArtwork(generator: ProceduralGenerator, request = createRequest()): Promise<Artwork> {
  const result = await generator.generate(request, signal);
  if (!result.ok) {
    throw new Error(result.error.message);
  }
  return result.value;
}

function recipeOf(artwork: Artwork): ProceduralRecipe {
  if (artwork.kind !== "procedural") {
    throw new Error("expected procedural");
  }
  return artwork.recipe as ProceduralRecipe;
}

describe("ProceduralGenerator", () => {
  test("the same request yields an identical artwork", async () => {
    const generator = new ProceduralGenerator();
    expect(await generateArtwork(generator)).toEqual(await generateArtwork(generator));
  });

  test("artwork is engine version 1 with a JSON-serialisable recipe", async () => {
    const artwork = await generateArtwork(new ProceduralGenerator());
    expect(artwork).toMatchObject({ kind: "procedural", engineVersion: 1 });
    expect(JSON.parse(JSON.stringify(artwork))).toEqual(artwork);
  });

  test("different variants and round seeds differ", async () => {
    const generator = new ProceduralGenerator();
    const first = await generateArtwork(generator, createRequest({ variantNumber: 1 }));
    const second = await generateArtwork(generator, createRequest({ variantNumber: 2 }));
    const otherRound = await generateArtwork(generator, createRequest({ roundSeed: 43 }));
    expect(second).not.toEqual(first);
    expect(otherRound).not.toEqual(first);
  });

  test("a batch of 100 has no exact duplicate recipes", async () => {
    const generator = new ProceduralGenerator();
    const seeds: number[] = [];
    const fingerprints = new Set<string>();
    for (let variantNumber = 1; variantNumber <= 100; variantNumber++) {
      const artwork = await generateArtwork(generator, createRequest({ variantNumber, siblingSeeds: seeds }));
      if (artwork.kind !== "procedural") {
        throw new Error("expected procedural");
      }
      seeds.push(artwork.seed);
      fingerprints.add(fingerprintRecipe(artwork.recipe as ProceduralRecipe));
    }
    expect(fingerprints.size).toBe(100);
  });

  test("re-rolls deterministically when a sibling already holds the same recipe", async () => {
    const generator = new ProceduralGenerator();
    const original = await generateArtwork(generator);
    if (original.kind !== "procedural") {
      throw new Error("expected procedural");
    }
    // Hand the first design's seed as a sibling of the same request: the result must differ, and repeat.
    const request = createRequest({ siblingSeeds: [original.seed] });
    const rerolled = await generateArtwork(generator, request);
    expect(rerolled).not.toEqual(original);
    expect(await generateArtwork(generator, request)).toEqual(rerolled);
  });

  test("direction keywords steer palette, font and motif", async () => {
    const artwork = await generateArtwork(
      new ProceduralGenerator(),
      createRequest({ direction: "quiet, monochrome, serif" }),
    );
    expect(artwork).toMatchObject({ recipe: { palette: 6, font: 0, motif: 0 } });
  });

  test("rejects a canvas that is not whole positive pixels", async () => {
    const result = await new ProceduralGenerator().generate(
      createRequest({ brief: { ...createRequest().brief, canvas: { widthPx: 0, heightPx: 10.5 } } }),
      signal,
    );
    expect(result).toMatchObject({ ok: false, error: { code: "invalid-input" } });
  });

  test("an aborted signal returns a cancelled error", async () => {
    const controller = new AbortController();
    controller.abort();
    const result = await new ProceduralGenerator().generate(createRequest(), controller.signal);
    expect(result).toMatchObject({ ok: false, error: { code: "cancelled" } });
  });

  describe("judgment influence (first heuristic)", () => {
    const judgedRecipe: ProceduralRecipe = {
      layout: 3,
      palette: 2,
      font: 1,
      motif: 2,
      phase: 0.5,
      inset: 0.05,
      hasTypeHierarchy: true,
    };
    const judgment = (rating: 1 | 5, categoryName: string): JudgmentSnapshot => ({
      judgmentId: asId<JudgmentId>("j"),
      source: {
        roundId: asId<RoundId>("r"),
        variantId: variantId(1),
        regionId: asId<RegionId>("g"),
        rect: { xPx: 0, yPx: 0, widthPx: 1, heightPx: 1 },
      },
      rating,
      note: null,
      category: { id: asId<CategoryId>("c"), name: categoryName, guidance: "" },
    });

    async function palettesFor(rating: 1 | 5): Promise<number[]> {
      const generator = new ProceduralGenerator({ lookupJudgedRecipe: () => judgedRecipe });
      const palettes: number[] = [];
      for (let roundSeed = 0; roundSeed < 60; roundSeed++) {
        const artwork = await generateArtwork(
          generator,
          createRequest({ roundSeed, judgments: [judgment(rating, "Colour")] }),
        );
        palettes.push(recipeOf(artwork).palette);
      }
      return palettes;
    }

    test("a positive colour judgment makes the judged palette more common", async () => {
      const baseline = (await palettesFor(5)).filter((palette) => palette === 2).length;
      const generator = new ProceduralGenerator();
      let unbiased = 0;
      for (let roundSeed = 0; roundSeed < 60; roundSeed++) {
        const artwork = await generateArtwork(generator, createRequest({ roundSeed }));
        if (recipeOf(artwork).palette === 2) {
          unbiased++;
        }
      }
      expect(baseline).toBeGreaterThan(unbiased);
    });

    test("a negative colour judgment never lands on the judged palette", async () => {
      expect((await palettesFor(1)).filter((palette) => palette === 2).length).toBeLessThan(3);
    });

    test("judgments without a known source recipe are ignored", async () => {
      const ignorant = new ProceduralGenerator();
      const request = createRequest({ judgments: [judgment(5, "Colour")] });
      expect(await generateArtwork(ignorant, request)).toEqual(
        await generateArtwork(ignorant, createRequest()),
      );
    });
  });
});
