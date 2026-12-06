import type { JudgmentId } from "../../domain/ids";
import { polarityOf } from "../../domain/polarity";
import type {
  Category,
  Judgment,
  JudgmentSnapshot,
  Polarity,
  Region,
  Round,
  Variant,
} from "../../domain/studio.types";

// === TYPES ===

/** A selected judgment with the records it points at, so a row can show its crop and wording. */
export interface CandidateJudgment {
  judgment: Judgment;
  region: Region;
  category: Category | null;
  sourceRound: Round | undefined;
  variant: Variant | undefined;
}

/** Included judgments on one category (the treatment) that pull in opposite directions. */
export interface Conflict {
  category: Category;
  members: readonly CandidateJudgment[];
}

export interface ModelRecords {
  judgments: readonly Judgment[];
  regions: readonly Region[];
  categories: readonly Category[];
  rounds: readonly Round[];
  variants: readonly Variant[];
}

// === PUBLIC API ===

/** Selected IDs in selection order. An ID whose judgment was deleted since is dropped. */
export function buildCandidates(
  selectedJudgmentIds: readonly JudgmentId[],
  records: ModelRecords,
): CandidateJudgment[] {
  const candidates: CandidateJudgment[] = [];
  for (const id of selectedJudgmentIds) {
    const judgment = records.judgments.find((candidate) => candidate.id === id);
    const region = judgment && records.regions.find((candidate) => candidate.id === judgment.regionId);
    if (!judgment || !region) {
      continue;
    }
    candidates.push({
      judgment,
      region,
      category: records.categories.find((category) => category.id === judgment.categoryId) ?? null,
      sourceRound: records.rounds.find((round) => round.id === region.roundId),
      variant: records.variants.find((variant) => variant.id === region.variantId),
    });
  }
  return candidates;
}

/** Copies wording and source now, so later renames and edits leave the stored round interpretable (PRD §9). */
export function toSnapshot(candidate: CandidateJudgment): JudgmentSnapshot {
  const { judgment, region, category } = candidate;
  return {
    judgmentId: judgment.id,
    source: { roundId: region.roundId, variantId: region.variantId, regionId: region.id, rect: region.rect },
    rating: judgment.rating,
    note: judgment.note,
    category: category ? { id: category.id, name: category.name, guidance: category.guidance } : null,
  };
}

/** One group per category whose included judgments include both a positive and a negative one. */
export function findConflicts(included: readonly CandidateJudgment[]): Conflict[] {
  const conflicts: Conflict[] = [];
  const categories = new Map<string, Category>();
  for (const candidate of included) {
    if (candidate.category) {
      categories.set(candidate.category.id, candidate.category);
    }
  }
  for (const category of categories.values()) {
    const members = included.filter((candidate) => candidate.category?.id === category.id);
    const polarities = new Set(members.map((member) => polarityOf(member.judgment.rating)));
    if (polarities.has("positive") && polarities.has("negative")) {
      conflicts.push({ category, members });
    }
  }
  return conflicts;
}

export function usageLabel(polarity: Polarity): string {
  const labels: Record<Polarity, string> = {
    positive: "+ DRAW ON",
    negative: "− AVOID",
    neutral: "○ CONTEXT",
    unrated: "○ CONTEXT",
  };
  return labels[polarity];
}
