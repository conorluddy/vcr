// One element tree and one style sheet, given unchanged to Takumi and to Chromium.
import { createElement as h, type ReactElement } from "react";

export const CARD = { width: 1280, height: 720 };

const spans = (block: string, text: string) =>
  text.split(" ").flatMap((word, index) => [index ? " " : "", h("span", { key: index, id: `${block}-${index}` }, word)]);

/** Block id to its text, tag and direction. The words are measured one by one. */
export const BLOCKS: Record<string, { tag: string; text: string; dir?: "rtl"; line: number }> = {
  title: { tag: "h1", line: 64, text: "Seven cards rendered overnight, and not one browser was opened" },
  lede: { tag: "p", line: 40, text: "Layout, shaping and line breaking happen in one Rust library, so the same markup can feed a still, a lower third or a frame of an animation." },
  arabic: { tag: "p", line: 44, dir: "rtl", text: "تصل النشرة كل صباح في الساعة 9 مع VCR 2026 وتبقى سهلة القراءة على كل شاشة" },
  mixed: { tag: "p", line: 34, text: "The greeting مرحبا بالعالم sits inside an English sentence and keeps its own direction." },
  note: { tag: "p", line: 30, text: "Notes wrap in a narrow column where one word too many shows at once." },
};
export const BOXES = ["card", "main", "side", "stat", "foot", ...Object.keys(BLOCKS)];

const block = (id: string) => {
  const { tag, text, dir } = BLOCKS[id]!;
  return h(tag, { key: id, id, ...(dir ? { dir } : {}) }, ...spans(id, text));
};

export const card = (): ReactElement =>
  h("div", { id: "card" },
    h("div", { id: "main" }, block("title"), block("lede")),
    h("div", { id: "side" }, block("arabic")),
    h("div", { id: "stat" }, block("mixed")),
    h("div", { id: "foot" }, block("note")));

// box-sizing is explicit because Takumi's default is border-box and a browser's is content-box.
export const CARD_CSS = `
#card { box-sizing: border-box; width: 1280px; height: 720px; padding: 48px; background: #14161c; color: #f3f1ea;
  font: 400 24px/34px "Fixture Inter", "Fixture Arabic"; display: grid; gap: 22px;
  grid-template-columns: 1.7fr 1fr 0.8fr; grid-template-rows: 1fr auto; }
#main, #side, #stat, #foot { box-sizing: border-box; padding: 28px 7%; border-radius: 18px; }
#main { grid-column: 1 / 3; background: #23407a; }
#side { grid-row: 1 / 3; grid-column: 3; background: #7a3b23; display: flex; flex-direction: column; justify-content: center; }
#stat { background: #1f6b4f; }
#foot { background: #5a4a86; }
h1, p { margin: 0; }
#title { font: 700 54px/64px "Fixture Inter"; margin-bottom: 26px; }
#lede { font-size: 28px; line-height: 40px; max-width: 88%; }
#arabic { font-size: 28px; line-height: 44px; }
#note { font-size: 20px; line-height: 30px; }`;

export const MOTION = { width: 640, height: 240, duration: 2, fps: 15 };
export const motion = (): ReactElement =>
  h("div", { id: "stage" }, h("div", { id: "linear" }), h("div", { id: "eased" }, "Aa"));
export const MOTION_CSS = `
#stage { position: relative; width: 640px; height: 240px; background: #14161c; }
#linear, #eased { position: absolute; left: 0; width: 60px; height: 60px; }
#linear { top: 40px; background: #ff5a36; animation: linear-move 2s linear both; }
#eased { top: 140px; background: #36c2ff; font: 700 32px/60px "Fixture Inter"; text-align: center; animation: eased-move 1.4s cubic-bezier(.2, .8, .2, 1) .3s both; }
@keyframes linear-move { from { transform: translateX(50px); } to { transform: translateX(550px); } }
@keyframes eased-move { from { transform: translateX(40px); } to { transform: translateX(540px); } }`;

/** Small scenes for CSS that Takumi treats differently. All 320x160. */
const words = "The quick brown fox jumps over the lazy dog and keeps running";
const probe = (css: string, inner = `<p class="x">${words}</p>`) => ({ html: `<div class="root">${inner}</div>`, css: `.root{width:320px;height:160px;background:#fff;color:#000;font:400 20px/28px "Fixture Inter"}.x{margin:0;width:300px}${css}` });
export const PROBES: Record<string, { html: string; css: string }> = {
  "control: plain paragraph": probe(""),
  "::first-line colour": probe(".x::first-line{color:#e00}"),
  "::first-letter size": probe(".x::first-letter{font-size:60px}"),
  "body rule on a fragment": probe("body{padding:20px}"),
  "default box-sizing": probe(".b{width:200px;height:60px;padding:20px;background:#e00}", '<div class="b"></div>'),
  "explicit box-sizing": probe(".b{box-sizing:content-box;width:200px;height:60px;padding:20px;background:#e00}", '<div class="b"></div>'),
  "perspective and rotateY": probe(".p{perspective:300px}.b{width:200px;height:100px;background:#e00;transform:rotateY(45deg)}", '<div class="p"><div class="b"></div></div>'),
};
