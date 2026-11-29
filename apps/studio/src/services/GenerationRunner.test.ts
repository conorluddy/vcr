import { describe, expect, test } from "vitest";
import type { Generator } from "../generation/generator.types";
import { ProceduralGenerator } from "../generation/ProceduralGenerator";
import { brief, newRepository, roundId, roundInputs, unwrap, workspaceId } from "../storage/testing";
import { GenerationRunner, type RoundProgress } from "./GenerationRunner";

describe("GenerationRunner", () => {
  test("fills a round's reserved tiles and stores each design once", async () => {
    const { repository, runner } = await setUp(new ProceduralGenerator());
    await createRound(repository, 6);
    await runToCompletion(runner);
    const variants = unwrap(await repository.listVariants(roundId("r1")));
    expect(variants.map((variant) => variant.generation.status)).toEqual(Array(6).fill("done"));
  });

  test("visiting the sheet again while it runs starts no second batch", async () => {
    let generateCalls = 0;
    const countingGenerator: Generator = {
      id: "counting",
      generate: (request, signal) => {
        generateCalls += 1;
        return new ProceduralGenerator().generate(request, signal);
      },
    };
    const { repository, runner } = await setUp(countingGenerator);
    await createRound(repository, 4);
    await Promise.all([runner.ensureRunning(roundId("r1")), runner.ensureRunning(roundId("r1"))]);
    await runToCompletion(runner);
    await runner.ensureRunning(roundId("r1"));
    expect(generateCalls).toBe(4);
  });

  test("a failed variant can be retried after its queue has finished", async () => {
    let shouldFail = true;
    const flakyGenerator: Generator = {
      id: "flaky",
      generate: async (request, signal) => {
        if (request.variantNumber === 2 && shouldFail) {
          return { ok: false, error: { code: "generation-failed", message: "flaky", retryable: true } };
        }
        return new ProceduralGenerator().generate(request, signal);
      },
    };
    const { repository, runner } = await setUp(flakyGenerator);
    await createRound(repository, 3);
    await runToCompletion(runner);
    shouldFail = false;
    const failed = unwrap(await repository.listVariants(roundId("r1"))).find(
      (variant) => variant.number === 2,
    );
    if (!failed) {
      throw new Error("variant 2 missing");
    }
    unwrap(await runner.retry(roundId("r1"), failed.id));
    await runToCompletion(runner);
    const statuses = unwrap(await repository.listVariants(roundId("r1"))).map(
      (variant) => variant.generation.status,
    );
    expect(statuses).toEqual(["done", "done", "done"]);
  });
});

// === HELPERS ===

async function setUp(generator: Generator) {
  const repository = await newRepository();
  unwrap(await repository.ensureWorkspace({ id: workspaceId, name: "Poster", brief }));
  const runner = new GenerationRunner({ repository, generator, onDataChanged: () => undefined });
  return { repository, runner };
}

async function createRound(repository: Awaited<ReturnType<typeof newRepository>>, count: number) {
  unwrap(
    await repository.createRound({
      id: roundId("r1"),
      workspaceId,
      parent: { kind: "root" },
      inputs: roundInputs(count),
    }),
  );
}

/** Starts the round if needed and waits until its queue has stopped and every save has landed. */
async function runToCompletion(runner: GenerationRunner): Promise<RoundProgress> {
  const finished = new Promise<RoundProgress>((resolve) => {
    const unsubscribe = runner.subscribe(roundId("r1"), (progress) => {
      if (!progress.isRunning) {
        unsubscribe();
        resolve(progress);
      }
    });
  });
  await runner.ensureRunning(roundId("r1"));
  const progress = await finished;
  await new Promise((resolve) => setTimeout(resolve, 20));
  return progress;
}
