import type { RoundId, VariantId } from "../domain/ids";
import { type Result, succeed } from "../domain/result";
import type { Round, Variant, VariantGeneration } from "../domain/studio.types";
import { GenerationQueue, type PendingVariant, type QueueProgress } from "../generation/GenerationQueue";
import type { Generator } from "../generation/generator.types";
import type { StudioRepository } from "../storage/storage.types";

// === TYPES ===

export interface RoundProgress extends QueueProgress {
  isRunning: boolean;
  /** The last failed save, if any; the variant stays as it was in storage and can be retried. */
  saveError: string | null;
}

export interface GenerationRunnerDependencies {
  repository: StudioRepository;
  generator: Generator;
  /** Called after each stored result, so screens refresh. */
  onDataChanged(): void;
}

// === PUBLIC API ===

/**
 * Owns the generation queues for this tab: one per round, started on demand and resumed after a reload.
 * Persists each result. Visiting a sheet calls `ensureRunning`, which never starts a second batch (PRD §2).
 */
export class GenerationRunner {
  private readonly activeRounds = new Map<RoundId, ActiveRound>();
  private readonly startingRounds = new Map<RoundId, Promise<Result<void>>>();
  private readonly progressByRound = new Map<RoundId, RoundProgress>();
  private readonly listeners = new Map<RoundId, Set<(progress: RoundProgress) => void>>();

  constructor(private readonly dependencies: GenerationRunnerDependencies) {}

  /** Starts or resumes the round's pending variants. Does nothing when they are already running or settled. */
  ensureRunning(roundId: RoundId): Promise<Result<void>> {
    if (this.activeRounds.has(roundId)) {
      return Promise.resolve(succeed(undefined));
    }
    // Two visits in quick succession share one start, so the round is loaded and queued once.
    const starting = this.startingRounds.get(roundId) ?? this.startRound(roundId);
    this.startingRounds.set(roundId, starting);
    return starting.finally(() => this.startingRounds.delete(roundId));
  }

  private async startRound(roundId: RoundId): Promise<Result<void>> {
    const loaded = await this.loadRound(roundId);
    if (!loaded.ok) {
      return loaded;
    }
    const { round, variants } = loaded.value;
    const pending = variants.flatMap(toPendingVariant);
    const settled = countSettled(variants);
    if (pending.length === 0) {
      this.publish(roundId, {
        ...settled,
        pending: 0,
        total: variants.length,
        isRunning: false,
        saveError: null,
      });
      return succeed(undefined);
    }
    this.start(round, pending, variants, settled);
    return succeed(undefined);
  }

  /** Tries one failed variant again, in the running queue if there is one, otherwise in a new one. */
  async retry(roundId: RoundId, variantId: VariantId): Promise<Result<void>> {
    const active = this.activeRounds.get(roundId);
    if (active) {
      return active.queue.retry(variantId);
    }
    const variants = await this.dependencies.repository.listVariants(roundId);
    if (!variants.ok) {
      return variants;
    }
    const variant = variants.value.find((candidate) => candidate.id === variantId);
    if (variant?.generation.status !== "failed") {
      return succeed(undefined);
    }
    const marked = await this.dependencies.repository.updateVariantGeneration(variantId, {
      status: "pending",
      attempt: variant.generation.attempt,
    });
    if (!marked.ok) {
      return marked;
    }
    return this.ensureRunning(roundId);
  }

  progressOf(roundId: RoundId): RoundProgress | null {
    return this.progressByRound.get(roundId) ?? null;
  }

  subscribe(roundId: RoundId, listener: (progress: RoundProgress) => void): () => void {
    const roundListeners = this.listeners.get(roundId) ?? new Set();
    roundListeners.add(listener);
    this.listeners.set(roundId, roundListeners);
    return () => roundListeners.delete(listener);
  }

  /** Stops every queue; unfinished variants stay pending in storage and resume next time. */
  stopAll(): void {
    for (const active of this.activeRounds.values()) {
      active.controller.abort();
    }
    this.activeRounds.clear();
  }

  // === PRIVATE ===

  private async loadRound(roundId: RoundId): Promise<Result<{ round: Round; variants: readonly Variant[] }>> {
    const round = await this.dependencies.repository.getRound(roundId);
    if (!round.ok) {
      return round;
    }
    const variants = await this.dependencies.repository.listVariants(roundId);
    if (!variants.ok) {
      return variants;
    }
    return succeed({ round: round.value, variants: variants.value });
  }

  private start(
    round: Round,
    pending: readonly PendingVariant[],
    variants: readonly Variant[],
    settled: { done: number; failed: number },
  ): void {
    const controller = new AbortController();
    let saveError: string | null = null;
    const queue = new GenerationQueue({
      generator: this.dependencies.generator,
      signal: controller.signal,
      settledSiblingSeeds: variants.flatMap(seedOf),
      alreadySettled: settled,
      createRequest: (variant, siblingSeeds) => ({
        brief: round.inputs.brief,
        direction: round.inputs.direction,
        variantNumber: variant.number,
        roundSeed: seedFromRoundId(round.id),
        siblingSeeds,
        judgments: round.inputs.selectedJudgments,
      }),
      onVariantSettled: (variantId, generation) => {
        void this.persist(variantId, generation).then((error) => {
          saveError = error ?? saveError;
        });
      },
      onProgress: (progress) => this.publish(round.id, { ...progress, isRunning: true, saveError }),
    });
    this.activeRounds.set(round.id, { queue, controller });
    void queue.run(pending).finally(() => {
      this.activeRounds.delete(round.id);
      this.publish(round.id, { ...queue.getProgress(), isRunning: false, saveError });
    });
  }

  private async persist(variantId: VariantId, generation: VariantGeneration): Promise<string | null> {
    const saved = await this.dependencies.repository.updateVariantGeneration(variantId, generation);
    this.dependencies.onDataChanged();
    return saved.ok ? null : saved.error.message;
  }

  private publish(roundId: RoundId, progress: RoundProgress): void {
    this.progressByRound.set(roundId, progress);
    for (const listener of this.listeners.get(roundId) ?? []) {
      listener(progress);
    }
  }
}

// === PRIVATE HELPERS ===

interface ActiveRound {
  queue: GenerationQueue;
  controller: AbortController;
}

function toPendingVariant(variant: Variant): PendingVariant[] {
  return variant.generation.status === "pending"
    ? [{ variantId: variant.id, number: variant.number, attempt: variant.generation.attempt }]
    : [];
}

function countSettled(variants: readonly Variant[]): { done: number; failed: number } {
  return {
    done: variants.filter((variant) => variant.generation.status === "done").length,
    failed: variants.filter((variant) => variant.generation.status === "failed").length,
  };
}

function seedOf(variant: Variant): number[] {
  const { generation } = variant;
  return generation.status === "done" && generation.artwork.kind === "procedural"
    ? [generation.artwork.seed]
    : [];
}

/** A stable 32-bit seed from the round's ID, so a resumed round continues the same sequence. */
export function seedFromRoundId(roundId: RoundId): number {
  let hash = 2166136261;
  for (const character of roundId) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  }
  return hash >>> 0;
}
