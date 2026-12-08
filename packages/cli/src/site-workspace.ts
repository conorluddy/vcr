import { readFileSync } from "node:fs";
import { join } from "node:path";
import { escapeHtml as esc } from "./site-graphs.js";
import { loadPillars, loadPillarRules } from "./references.js";
import type { SiteModel } from "./site-model.js";
import { layout } from "./site-pages.js";

export function renderSession(root: string) {
  const fixture = join(root, "packages/studio-session/fixtures/demo-session");
  const read = (file: string) => JSON.parse(readFileSync(join(fixture, file), "utf8"));
  const brief = read("brief.json");
  const headline = esc(brief.required_copy.join(" "));
  const feedback = "Keep the split layout. Make the event name readable from across the room.";
  function poster(asset: string, caption: string, note = false) {
    return `<figure class="print"><div class="poster-image"><img src="assets/poster-${asset}.svg" alt="${headline}. ${caption}.">${note ? '<span class="poster-pin" aria-hidden="true">1</span>' : ""}</div><figcaption>${caption}</figcaption></figure>`;
  }
  return layout("VCR · Design workspace", "", "map", `
    <section class="cover"><div><h1>An experimental workspace for AI-augmented design</h1>
    <p class="lede">Give your agent a brief. Review its design directions in Studio. Choose what changes next.</p>
    <a class="button" href="#brief">Explore the Studio demo ↓</a></div>
    <div><p class="label">Studio demo / Poster study</p>${poster("01-v02", "First-round proposal")}</div></section>
    <section id="brief"><p class="label">Illustrative Studio replay</p><h2>The brief</h2>
    <blockquote>Design a poster for an open studio night. The event name should be readable across the room.</blockquote>
    <a href="library.html#skill-studio">How the Studio skill runs a round</a></section>
    <section><h2>Round 1 · Three proposals</h2><div class="prints proposals">${poster("01-v01", "Stacked")}${poster("01-v02", "Split")}${poster("01-v03", "Centred")}</div>
    <details class="studio-step"><summary>See what the designer chose</summary>
      <div class="studio-feedback">${poster("01-v02", "Selected layout · Split", true)}
        <div><p class="label">1 · Headline feedback</p><blockquote>${feedback}</blockquote>
        <a href="library.html#pillar-typography">Explore the typography guidance</a></div>
      </div>
      <details class="studio-step"><summary>Reveal the next round</summary>
        <h3>Round 2 · A headline you can read from farther away</h3>
        <p>The revision keeps the split and palette. The event name now fills the left panel, with one word per line.</p>
        <div class="prints comparison">${poster("01-v02", "Before · Small, two-line headline")}${poster("02-v01", "After · Large, three-line headline")}</div>
        <fieldset class="poster-toggle"><legend>Compare in place</legend>
          <label><input type="radio" name="poster-view" checked> Before</label>
          <label><input type="radio" name="poster-view"> After</label>
          <div class="toggle-before">${poster("01-v02", "Before")}</div>
          <div class="toggle-after">${poster("02-v01", "After")}</div>
        </fieldset>
        <p><a href="tools/svg.html">SVG tool record</a> · <a href="network.html#tool-svg">See SVG’s connections</a></p>
      </details>
    </details></section>
    <section><h2>Start your own session</h2><p>In a VCR-enabled Claude Code or Codex workspace, ask your agent:</p><blockquote>Start a Studio session. Show me three poster directions and wait for my feedback.</blockquote></section>`);
}

const prompts = {
  brief: "Help me turn my idea into a design brief.",
  studio: "Show me three visual directions and iterate on my favourite.",
  inspiration: "Review these references before proposing a direction.",
  review: "Review my latest render against the brief.",
};

export function renderLibrary(root: string, model: SiteModel) {
  const skills = Object.entries(prompts).map(([skill, prompt]) => {
    const source = readFileSync(join(root, "skills", skill, "SKILL.md"), "utf8");
    const description = source.match(/^description: (.+)$/m)?.[1] ?? "";
    return `<details id="skill-${skill}"><summary>${esc(skill)}</summary><p>${esc(description)}</p><blockquote>${esc(prompt)}</blockquote></details>`;
  });
  const loaded = loadPillars(root);
  if (!loaded.ok) throw new Error(loaded.error.message);
  const rules = loadPillarRules(root, loaded.value);
  const pillars = loaded.value.map(({slug, name, title}) => {
    const rule = rules.find(r => r.pillar === slug && r.check);
    return `<details id="pillar-${esc(slug)}"><summary>${esc(name)}</summary><p>${esc(title)}</p>${rule ? `<p><code>${esc(rule.id)}</code> · ${esc(rule.check)}</p>` : ""}<a href="network.html#pillar-${esc(slug)}">Explore connections</a></details>`;
  });
  return layout("Library · VCR", "", "tools", `<section><h1>Library</h1><h2>What can I ask my agent to do?</h2>${skills.join("")}</section>
  <section><h2>What guides its decisions?</h2>${pillars.join("")}</section><section id="techniques"><h2>What can it make this with?</h2>
  <a class="button" href="tools/index.html">Search the tool catalogue</a><label class="technique-search">Find a technique<input type="search" id="technique-search"></label><ul class="directory">${model.techniques.map(t => `<li><a href="techniques/${t.id}.html">${esc(t.name)}</a></li>`).join("")}</ul></section>`);
}

export function renderExplorer(model: SiteModel) {
  const entries = [
    ...Object.entries(model.pillarNames).map(([id, name]) => ["pillar-" + id, name]),
    ...model.techniques.map(t => ["technique-" + t.id, t.name]),
    ...model.tools.map(t => ["tool-" + t.id, t.name]),
  ];
  return layout("Explore · VCR", "", "network", `<section><h1>Explore the workspace</h1><p class="lede">Follow a craft pillar into a technique, then see the tools used to make it.</p></section>
  <section class="explorer"><div class="graph-view"><div id="graph-stage" aria-label="Interactive 3D catalogue graph"></div>
  <div id="graph-legend" hidden><p>● Tool &nbsp; ◆ Technique &nbsp; ○ Craft pillar</p><p>Larger nodes have more distinct neighbours.</p><ul aria-label="Tool disciplines"></ul></div></div><aside><label>Find a connection<input type="search" id="node-search" placeholder="Search pillars, techniques, tools"></label>
  <div id="selection" aria-live="polite"></div><ul id="node-list">${entries.map(([key, name]) => `<li><a href="#${esc(key!)}">${esc(name!)} <small>${key!.split("-")[0]}</small></a></li>`).join("")}</ul></aside></section>
  <noscript><a href="library.html">Browse the library</a></noscript><script type="module" src="assets/explorer.js"></script>`);
}
