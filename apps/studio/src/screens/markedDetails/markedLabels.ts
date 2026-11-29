import { describePolarity } from "@vcr/design-system";
import { polarityOf } from "../../domain/polarity";
import type { Judgment, Polarity, Region, Round, Variant } from "../../domain/studio.types";

// === PUBLIC API ===

export function padNumber(number: number): string {
  return String(number).padStart(2, "0");
}

/** "M-01 · V-07 · R1": where a crop came from. */
export function sourceLabel(region: Region, variant: Variant | undefined, round: Round | undefined): string {
  const variantLabel = variant ? `V-${padNumber(variant.number)}` : "V-??";
  const roundLabel = round ? `R${round.number}` : "R?";
  return `M-${padNumber(region.number)} · ${variantLabel} · ${roundLabel}`;
}

export const POLARITY_WORDS: Readonly<Record<Polarity, string>> = {
  positive: "Positive",
  neutral: "Neutral",
  negative: "Negative",
  unrated: "Unrated",
};

/** "+ 5★": glyph and rating, readable without colour. */
export function ratingGlyphLabel(judgment: Judgment): string {
  const { glyph } = describePolarity(judgment.rating);
  return judgment.rating === 0 ? glyph : `${glyph} ${judgment.rating}★`;
}

/** What a screen reader hears for a judgment's rating: "5 of 5, positive". */
export function ratingSpokenLabel(judgment: Judgment): string {
  const polarity = POLARITY_WORDS[polarityOf(judgment.rating)].toLowerCase();
  return judgment.rating === 0 ? "unrated" : `${judgment.rating} of 5, ${polarity}`;
}

export function pluralise(count: number, singular: string): string {
  return `${padNumber(count)} ${singular}${count === 1 ? "" : "S"}`;
}
