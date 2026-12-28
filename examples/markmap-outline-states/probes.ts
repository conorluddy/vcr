// Inputs that might go wrong without an error. Files are written next to dot.png and vector.svg.
const LONG = "This label is one long sentence that keeps going well past the point where a reader would expect the map to wrap it on to a second line";
const options = (yaml: string) => `---\nmarkmap:\n  ${yaml}\n---\n`;

export const PROBES: Record<string, string> = {
  styled: "# Styled\n- **Bold** and *italic*\n- Run `pnpm test` first\n- ==marked== and ~~gone~~\n- [x] done task\n- [a link](https://example.com/x)\n",
  math: "# Math\n- $E=mc^2$\n- $\\notacommand$\n",
  two_prices: "# Prices\n- costs $5 and $6\n",
  two_prices_escaped: "# Prices\n- costs \\$5 and \\$6\n",
  scripts: "# 製品の発売\n- 顧客インタビュー\n- 한국어 항목\n- emoji 🎉 here\n- مرحبا بالعالم\n- हिन्दी\n",
  images: "# Images\n- ![Local dot](dot.png)\n- ![Missing file](nope.png)\n- ![Remote picture](https://example.com/p.png)\n- ![Vector picture](vector.svg)\n",
  long: `# Long\n- ${LONG}\n`,
  long_wrapped: `${options("wrapWidth: 200")}# Long\n- ${LONG}\n`,
  fold: "# Fold\n- Open\n  - Seen\n- Closed <!-- markmap: fold -->\n  - Hidden one\n  - Hidden two\n",
  fold_level: `${options("foldLevel: 1")}# Fold\n- Open\n  - Hidden\n`,
  empty: "",
  paragraph_only: "Just a paragraph.\n",
  no_heading: "- one\n- two\n  - three\n",
  two_h1: "# One\n- a\n# Two\n- b\n",
  html: "# Html\n- a <b>bold</b> word\n- <span>only span</span>\n- x &amp; y < z\n\n<div>block text</div>\n",
  notes: "# Notes\nIntro paragraph.\n\n- item\n\n  More about item.\n\n```js\nconst a = 1;\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |\n",
  heading_without_space: "# Title\n#Missing space\n- a\n",
  wrong_option: `${options("wrapwidth: 200")}# Option\n- a\n`,
  broken_yaml: `${options("wrapWidth: : 200")}# Yaml\n- a\n`,
  two_sided: `${options("layout: two-sided")}# Two\n- a\n- b\n- c\n- d\n`,
};
