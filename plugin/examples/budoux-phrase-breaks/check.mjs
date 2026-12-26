// Splits Japanese caption lines into phrases, then wraps them greedily without breaking a phrase.
import { readFileSync, writeFileSync } from "node:fs";
import { loadDefaultJapaneseParser } from "budoux";
const MAX_CHARACTERS = 13; // full-width characters per caption line, a fixture input
const captions = ["今日は天気がとても良いので散歩に行きました。", "新しい映像を作るための道具を選びます。", "字幕は読みやすい場所で改行してください。"];
const parser = loadDefaultJapaneseParser();
const wrap = (phrases) => phrases.reduce((lines, phrase) => {
  const last = lines.at(-1);
  if (last !== undefined && last.length + phrase.length <= MAX_CHARACTERS) lines[lines.length - 1] = last + phrase; else lines.push(phrase);
  return lines;
}, []);
const result = { version: JSON.parse(readFileSync("node_modules/budoux/package.json", "utf8")).version, captions: captions.map((text) => { const phrases = parser.parse(text); return { text, phrases, lines: wrap(phrases) }; }) };
for (const { text, phrases, lines } of result.captions) {
  if (phrases.join("") !== text || lines.join("") !== text) throw new Error(`text changed: ${text}`);
  if (phrases.length < 3) throw new Error(`too few phrases: ${text}`);
  if (lines.some((line) => line.length > MAX_CHARACTERS)) throw new Error(`line too long: ${lines}`);
  // A phrase must never be split across two lines.
  const phraseEnds = new Set(phrases.map((_, index) => phrases.slice(0, index + 1).join("").length));
  let end = 0;
  for (const line of lines) if (!phraseEnds.has((end += line.length))) throw new Error(`break inside a phrase: ${lines}`);
  if (JSON.stringify(parser.parse(text)) !== JSON.stringify(phrases)) throw new Error("repeat differs");
}
writeFileSync("output/result.json", `${JSON.stringify(result, null, 2)}\n`);
