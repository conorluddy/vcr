// Splits Japanese caption lines into phrases, then wraps them greedily without breaking a phrase.
import { readFileSync, writeFileSync } from "node:fs";
import { loadDefaultJapaneseParser } from "budoux";
const MAX_CHARACTERS = 13; // full-width characters per caption line, a fixture input
// Marked by hand for this fixture, independently of BudouX: a line must not break inside any of these.
const unbreakable = ["今日は", "天気が", "とても", "良い", "散歩に", "行きました", "新しい", "映像を", "作る", "道具を", "選びます", "字幕は", "読みやすい", "場所で", "改行して", "ください"];
const captions = ["今日は天気がとても良いので散歩に行きました。", "新しい映像を作るための道具を選びます。", "字幕は読みやすい場所で改行してください。"];
const parser = loadDefaultJapaneseParser();
const wrap = (phrases) => phrases.reduce((lines, phrase) => {
  const last = lines.at(-1);
  if (last !== undefined && last.length + phrase.length <= MAX_CHARACTERS) lines[lines.length - 1] = last + phrase; else lines.push(phrase);
  return lines;
}, []);
const brokenBy = (text, lines) => {
  const breaks = lines.slice(0, -1).map((_, index) => lines.slice(0, index + 1).join("").length);
  return unbreakable.filter((unit) => { const start = text.indexOf(unit); return start >= 0 && breaks.some((at) => at > start && at < start + unit.length); });
};
const plainWrap = (text) => text.match(new RegExp(`.{1,${MAX_CHARACTERS}}`, "gu"));
const result = { version: JSON.parse(readFileSync("node_modules/budoux/package.json", "utf8")).version, captions: captions.map((text) => { const phrases = parser.parse(text); return { text, phrases, lines: wrap(phrases), broken: brokenBy(text, wrap(phrases)), broken_by_phrase_boundaries: brokenBy(text, phrases), broken_by_plain_wrap: brokenBy(text, plainWrap(text)) }; }) };
for (const { text, phrases, lines, broken, broken_by_phrase_boundaries } of result.captions) {
  if (phrases.join("") !== text || lines.join("") !== text) throw new Error(`text changed: ${text}`);
  if (phrases.length < 3) throw new Error(`too few phrases: ${text}`);
  if (lines.some((line) => line.length > MAX_CHARACTERS)) throw new Error(`line too long: ${lines}`);
  if (broken.length || broken_by_phrase_boundaries.length) throw new Error(`BudouX broke ${[...broken, ...broken_by_phrase_boundaries]}`);
  if (JSON.stringify(parser.parse(text)) !== JSON.stringify(phrases)) throw new Error("repeat differs");
}
if (!result.captions.some((caption) => caption.broken_by_plain_wrap.length)) throw new Error("the plain wrap broke nothing, so these captions prove nothing");
writeFileSync("output/result.json", `${JSON.stringify(result, null, 2)}\n`);
