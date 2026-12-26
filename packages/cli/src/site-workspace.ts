import { readFileSync } from "node:fs";
import { join } from "node:path";
import { escapeHtml as esc } from "./site-graphs.js";
import { loadPillars, loadPillarRules } from "./references.js";
import type { SiteModel } from "./site-model.js";
import { layout } from "./site-pages.js";

/** The landing page: what the catalogue holds and where to look next. */
export function renderHome(model: SiteModel) {
  const proven = model.tools.filter((tool) => tool.tier !== "candidate").length;
  return layout("VCR · Tools and craft for code-first motion", "", "map", `
    <section><h1>Tools and craft for code-first motion graphics and video</h1>
    <p class="lede">VCR helps a coding agent choose the right tool, use it properly and check the result.</p>
    <a class="button" href="tools/index.html">Browse the tools</a></section>
    <section><h2>What is inside</h2><ul>
      <li><a href="tools/index.html">${proven} catalogued tools</a> to choose from, and ${model.tools.length - proven} candidates still being assessed</li>
      <li><a href="library.html#techniques">${model.techniques.length} visual techniques</a>, each linked to the tools that make it</li>
      <li><a href="library.html">${Object.keys(model.pillarNames).length} craft pillars</a>, from typography to delivery</li>
    </ul></section>
    <section><h2>See how it connects</h2><p>Follow a craft pillar into a technique, then see the tools used to make it.</p>
    <a class="button button-secondary" href="network.html">Explore the connections</a></section>
    <section><h2>Start with your agent</h2><p>In a VCR-enabled Claude Code or Codex workspace, ask:</p><blockquote>${esc(prompts.brief)}</blockquote></section>`);
}

const prompts = {
  brief: "Help me turn my idea into a design brief.",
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
