import type { VariantId } from "../domain/ids";
import { fail, type Result, succeed } from "../domain/result";
import type { Artwork, VariantGeneration } from "../domain/studio.types";
import type { GenerationRequest, Generator } from "./generator.types";

// === TYPES ===

export interface PendingVariant {
  variantId: VariantId;
  /** 1-based tile position. */
  number: number;
  /** Zero before the first try; the number of tries already made. */
  attempt: number;
}

export interface QueueProgress {
  total: number;
  done: number;
  failed: number;
  /** Not yet settled: waiting, running or interrupted by cancellation. */
  pending: number;
}

export interface GenerationQueueOptions {
  generator: Generator;
  /** Builds the request for a variant. `siblingSeeds` are the seeds of designs this queue has completed so far. */
  createRequest(variant: PendingVariant, siblingSeeds: readonly number[]): GenerationRequest;
  /** Called exactly once per settled try. Persisting the result is the caller's job. */
  onVariantSettled(variantId: VariantId, generation: VariantGeneration): void;
  onProgress?(progress: QueueProgress): void;
  /** Default 4. */
  concurrency?: number;
  /** Cancels running and waiting work. Cancelled variants stay pending, so a new queue can resume them. */
  signal?: AbortSignal;
  /** On resume: seeds of designs already stored for this round, so duplicates stay avoided. */
  settledSiblingSeeds?: readonly number[];
  /** On resume: variants already settled before the reload, for correct progress totals. */
  alreadySettled?: { done: number; failed: number };
}

const DEFAULT_CONCURRENCY = 4;

type VariantState = "queued" | "running" | "interrupted" | "done" | "failed";

// === PUBLIC API ===

/**
 * Runs a round's pending variants with limited concurrency. Framework-agnostic and storage-free.
 * Never runs a variant twice: an ID is accepted once, and only a failed variant can be retried.
 * Resume after a reload by creating a new queue with the still-pending variants.
 */
export class GenerationQueue {
  private readonly variants = new Map<VariantId, { variant: PendingVariant; state: VariantState }>();
  private readonly waiting: PendingVariant[] = [];
  private readonly siblingSeeds: number[];
  private readonly concurrency: number;
  private readonly settledBefore: { done: number; failed: number };
  private runningCount = 0;
  private idleWaiters: { resolve(): void; reject(error: unknown): void }[] = [];
  private callbackError: { error: unknown } | null = null;

  constructor(private readonly options: GenerationQueueOptions) {
    this.concurrency = Math.max(1, options.concurrency ?? DEFAULT_CONCURRENCY);
    this.siblingSeeds = [...(options.settledSiblingSeeds ?? [])];
    this.settledBefore = options.alreadySettled ?? { done: 0, failed: 0 };
  }

  /** Queues variants (ignoring IDs already seen) and resolves when nothing is running or waiting. Rejects if onVariantSettled threw. */
  run(variants: readonly PendingVariant[]): Promise<void> {
    for (const variant of [...variants].sort((a, b) => a.number - b.number)) {
      if (!this.variants.has(variant.variantId)) {
        this.variants.set(variant.variantId, { variant, state: "queued" });
        this.waiting.push(variant);
      }
    }
    return this.whenIdle();
  }

  /** Re-runs one failed variant as a new attempt. Anything else is refused, so nothing is produced twice. */
  retry(variantId: VariantId): Promise<Result<void>> {
    const entry = this.variants.get(variantId);
    if (entry?.state !== "failed") {
      return Promise.resolve(
        fail(
          "invalid-input",
          `Variant ${variantId} is not a failed variant of this queue; only failed variants can be retried.`,
        ),
      );
    }
    entry.variant = { ...entry.variant, attempt: entry.variant.attempt + 1 };
    entry.state = "queued";
    this.waiting.push(entry.variant);
    return this.whenIdle().then(() => succeed(undefined));
  }

  getProgress(): QueueProgress {
    let done = this.settledBefore.done;
    let failed = this.settledBefore.failed;
    let pending = 0;
    for (const { state } of this.variants.values()) {
      if (state === "done") {
        done++;
      } else if (state === "failed") {
        failed++;
      } else {
        pending++;
      }
    }
    return { total: done + failed + pending, done, failed, pending };
  }

  // === PRIVATE ===

  private whenIdle(): Promise<void> {
    const promise = new Promise<void>((resolve, reject) => this.idleWaiters.push({ resolve, reject }));
    this.reportProgress();
    this.pump();
    return promise;
  }

  private pump(): void {
    const isCancelled = this.options.signal?.aborted ?? false;
    while (!isCancelled && this.runningCount < this.concurrency) {
      const next = this.waiting.shift();
      if (!next) {
        break;
      }
      this.runningCount++;
      void this.execute(next);
    }
    if (this.runningCount === 0 && (isCancelled || this.waiting.length === 0)) {
      this.releaseWaiters();
    }
  }

  private async execute(variant: PendingVariant): Promise<void> {
    const entry = this.variants.get(variant.variantId);
    if (entry) {
      entry.state = "running";
    }
    const signal = this.options.signal ?? new AbortController().signal;
    let generation: VariantGeneration | null;
    try {
      const request = this.options.createRequest(variant, this.siblingSeeds);
      const result = await this.options.generator.generate(request, signal);
      generation = this.toGeneration(result, variant, signal);
    } catch (error) {
      generation = signal.aborted
        ? null
        : { status: "failed", attempt: variant.attempt + 1, error: describeError(error) };
    }
    this.runningCount--;
    this.settle(variant, generation);
    this.pump();
  }

  private toGeneration(
    result: Result<Artwork>,
    variant: PendingVariant,
    signal: AbortSignal,
  ): VariantGeneration | null {
    if (signal.aborted || (!result.ok && result.error.code === "cancelled")) {
      return null;
    }
    if (!result.ok) {
      return { status: "failed", attempt: variant.attempt + 1, error: result.error.message };
    }
    if (result.value.kind === "procedural") {
      this.siblingSeeds.push(result.value.seed);
    }
    return { status: "done", artwork: result.value, completedAt: new Date().toISOString() };
  }

  private settle(variant: PendingVariant, generation: VariantGeneration | null): void {
    const entry = this.variants.get(variant.variantId);
    if (!entry) {
      return;
    }
    if (!generation) {
      entry.state = "interrupted";
    } else {
      entry.state = generation.status === "done" ? "done" : "failed";
      try {
        this.options.onVariantSettled(variant.variantId, generation);
      } catch (error) {
        this.callbackError ??= { error };
      }
    }
    this.reportProgress();
  }

  private reportProgress(): void {
    this.options.onProgress?.(this.getProgress());
  }

  private releaseWaiters(): void {
    const waiters = this.idleWaiters;
    this.idleWaiters = [];
    const failure = this.callbackError;
    this.callbackError = null;
    for (const waiter of waiters) {
      if (failure) {
        waiter.reject(failure.error);
      } else {
        waiter.resolve();
      }
    }
  }
}

// === HELPERS ===

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
