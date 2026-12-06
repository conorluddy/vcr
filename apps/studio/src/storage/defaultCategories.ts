// PRD-0001 §6: the four categories every workspace starts with.
export const DEFAULT_CATEGORIES: readonly { name: string; guidance: string }[] = [
  { name: "Typography", guidance: "Look at typeface, scale, weight, line breaks and hierarchy." },
  { name: "Colour", guidance: "Look at palette, contrast, balance and how colour directs attention." },
  { name: "Spacing", guidance: "Look at margins, alignment, rhythm, density and breathing room." },
  { name: "Imagery", guidance: "Look at subject, crop, treatment, texture and how it supports the message." },
];
