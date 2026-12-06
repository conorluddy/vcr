import { describe, expect, test, vi } from "vitest";
import { fail, succeed } from "../domain/result";
import type { VariantGeneration } from "../domain/studio.types";
import { GenerationQueue, type PendingVariant, type QueueProgress } from "./GenerationQueue";
import type { Generator } from "./generator.types";
import { ProceduralGenerator } from "./ProceduralGenerator";
import { createRequest, variantId } from "./testing";

function pendingVariants(count: number): PendingVariant[] {
  return Array.from({ length: count }, (_, index) => ({
    variantId: variantId(index + 1),
    number: index + 1,
    attempt: 0,
  }));
}

function createHarness(
  generator: Generator = new ProceduralGenerator(),
  overrides: Partial<ConstructorParameters<typeof GenerationQueue>[0]> = {},
) {
  const settled = new Map<string, VariantGeneration[]>();
  const progress: QueueProgress[] = [];
  const queue = new GenerationQueue({
    generator,
    createRequest: (variant, siblingSeeds) => createRequest({ variantNumber: variant.number, siblingSeeds }),
    onVariantSettled: (id, generation) => settled.set(id, [...(settled.get(id) ?? []), generation]),
    onProgress: (value) => progress.push(value),
    ...overrides,
  });
  return { queue, settled, progress };
}

describe("GenerationQueue", () => {
  test("settles every variant once and reports done/pending counts", async () => {
    const { queue, settled, progress } = createHarness();
    await queue.run(pendingVariants(10));
    expect(settled.size).toBe(10);
    expect([...settled.values()].every((generations) => generations.length === 1)).toBe(true);
    expect(progress[0]).toEqual({ total: 10, done: 0, failed: 0, pending: 10 });
    expect(queue.getProgress()).toEqual({ total: 10, done: 10, failed: 0, pending: 0 });
  });

  test("honours the concurrency limit", async () => {
    let running = 0;
    let peak = 0;
    const generator: Generator = {
      id: "slow",
      generate: async () => {
        running++;
        peak = Math.max(peak, running);
        await new Promise((resolve) => setTimeout(resolve, 5));
        running--;
        return succeed({ kind: "procedural", engineVersion: 1, seed: peak, recipe: {} });
      },
    };
    await createHarness(generator, { concurrency: 3 }).queue.run(pendingVariants(12));
    expect(peak).toBe(3);
  });

  test("a failed variant is reported and retried alone as a new attempt", async () => {
    let failNumber: number | null = 3;
    const inner = new ProceduralGenerator();
    const generator: Generator = {
      id: "flaky",
      generate: (request, signal) =>
        request.variantNumber === failNumber
          ? Promise.resolve(fail("generation-failed", "boom", true))
          : inner.generate(request, signal),
    };
    const { queue, settled } = createHarness(generator);
    await queue.run(pendingVariants(5));
    expect(queue.getProgress()).toEqual({ total: 5, done: 4, failed: 1, pending: 0 });
    expect(settled.get(variantId(3))?.[0]).toMatchObject({ status: "failed", attempt: 1, error: "boom" });

    failNumber = null;
    const retried = await queue.retry(variantId(3));
    expect(retried.ok).toBe(true);
    expect(settled.get(variantId(3))?.[1]).toMatchObject({ status: "done" });
    expect(settled.get(variantId(1))).toHaveLength(1);
    expect(queue.getProgress()).toEqual({ total: 5, done: 5, failed: 0, pending: 0 });
  });

  test("a throwing generator becomes a failed variant, not a crash", async () => {
    const generator: Generator = { id: "throws", generate: () => Promise.reject(new Error("kaput")) };
    const { queue, settled } = createHarness(generator);
    await queue.run(pendingVariants(2));
    expect(settled.get(variantId(1))?.[0]).toMatchObject({ status: "failed", error: "kaput" });
  });

  test("retry refuses variants that are not failed", async () => {
    const { queue } = createHarness();
    await queue.run(pendingVariants(2));
    expect(await queue.retry(variantId(1))).toMatchObject({ ok: false, error: { code: "invalid-input" } });
    expect(await queue.retry(variantId(99))).toMatchObject({ ok: false });
  });

  test("running the same variants twice never produces one twice", async () => {
    const generate = vi.fn(new ProceduralGenerator().generate.bind(new ProceduralGenerator()));
    const { queue, settled } = createHarness({ id: "counting", generate });
    await queue.run(pendingVariants(4));
    await queue.run(pendingVariants(6));
    expect(generate).toHaveBeenCalledTimes(6);
    expect([...settled.values()].every((generations) => generations.length === 1)).toBe(true);
  });

  test("cancellation stops waiting work and leaves it pending", async () => {
    const controller = new AbortController();
    const generator: Generator = {
      id: "abortable",
      generate: (request, signal) =>
        new Promise((resolve) => {
          signal.addEventListener("abort", () => resolve(fail("cancelled", "stopped", true)));
          if (request.variantNumber === 2) {
            controller.abort();
          }
          if (request.variantNumber === 1) {
            resolve(succeed({ kind: "procedural", engineVersion: 1, seed: 1, recipe: {} }));
          }
        }),
    };
    const { queue, settled } = createHarness(generator, { concurrency: 1, signal: controller.signal });
    await queue.run(pendingVariants(6));
    expect([...settled.keys()]).toEqual([variantId(1)]);
    expect(queue.getProgress()).toEqual({ total: 6, done: 1, failed: 0, pending: 5 });
  });

  test("resume after interruption finishes the remainder without duplicates", async () => {
    const controller = new AbortController();
    const firstRun = createHarness(new ProceduralGenerator(), {
      concurrency: 1,
      signal: controller.signal,
      onVariantSettled: () => undefined,
    });
    const stored = new Map<string, VariantGeneration>();
    const interrupted = createHarness(new ProceduralGenerator(), {
      concurrency: 1,
      signal: controller.signal,
      onVariantSettled: (id, generation) => {
        stored.set(id, generation);
        if (stored.size === 4) {
          controller.abort();
        }
      },
    });
    void firstRun;
    await interrupted.queue.run(pendingVariants(10));
    expect(stored.size).toBe(4);

    const seeds = [...stored.values()].flatMap((generation) =>
      generation.status === "done" && generation.artwork.kind === "procedural"
        ? [generation.artwork.seed]
        : [],
    );
    const stillPending = pendingVariants(10).filter((variant) => !stored.has(variant.variantId));
    const resumed = createHarness(new ProceduralGenerator(), {
      settledSiblingSeeds: seeds,
      alreadySettled: { done: stored.size, failed: 0 },
      onVariantSettled: (id, generation) => {
        expect(stored.has(id)).toBe(false);
        stored.set(id, generation);
      },
    });
    await resumed.queue.run(stillPending);
    expect(stored.size).toBe(10);
    expect(resumed.queue.getProgress()).toEqual({ total: 10, done: 10, failed: 0, pending: 0 });
    const allSeeds = [...stored.values()].map((generation) =>
      generation.status === "done" && generation.artwork.kind === "procedural" ? generation.artwork.seed : -1,
    );
    expect(new Set(allSeeds).size).toBe(10);
  });

  test("an error thrown by onVariantSettled rejects the run instead of vanishing", async () => {
    const { queue } = createHarness(new ProceduralGenerator(), {
      onVariantSettled: () => {
        throw new Error("storage down");
      },
    });
    await expect(queue.run(pendingVariants(2))).rejects.toThrow("storage down");
  });
});
