// The question a production asks: which parts of this text can no font in the list set?
import * as fontkit from "fontkit";
import type { Font } from "fontkit";

export function openFont(file: string): Font {
  const font = fontkit.openSync(file);
  if (!("glyphForCodePoint" in font)) throw new Error(`${file} is a collection: pass a postscriptName`);
  return font;
}

/** Graphemes that no single font can set. Shaping one grapheme at a time keeps marks with their letters. */
export function missingGraphemes(fonts: readonly Font[], text: string, locale: string): string[] {
  const missing = new Set<string>();
  for (const { segment } of new Intl.Segmenter(locale, { granularity: "grapheme" }).segment(text)) {
    // Joiners, soft hyphens and variation selectors draw nothing; newlines are the caller's line breaks.
    const visible = segment.replace(/[\p{Default_Ignorable_Code_Point}\p{Cc}]/gu, "");
    if (visible === "") continue;
    if (!fonts.some((font) => font.layout(visible).glyphs.every((glyph) => glyph.id !== 0))) missing.add(segment);
  }
  return [...missing];
}
