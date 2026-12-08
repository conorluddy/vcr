import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { forceSimulation, forceLink, forceManyBody, forceCollide } from "d3";
import { build } from "esbuild";
import { compileTokensCss } from "../../DesignSystem/scripts/tokens/compileTokensCss.ts";
import { readTokenFile } from "../../DesignSystem/scripts/tokens/readTokenFile.ts";

const output = process.argv[2];
const assets = join(output, "assets");
const write = (file, content) => writeFileSync(join(assets, file), content);
write("tokens.css", compileTokensCss(readTokenFile()));
const model = JSON.parse(readFileSync(join(output, "data.json"), "utf8"));
const nodes = [];
const edges = new Map();
function node(kind, id, name, summary, url, category) {
  nodes.push({ id: kind + "-" + id, kind, name, summary, url, category });
}
function edge(source, target, relation) {
  edges.set(JSON.stringify([source, target, relation]), { source, target, relation });
}
for (const [id, name] of Object.entries(model.pillarNames)) {
  node("pillar", id, name, "Craft guidance", "library.html#pillar-" + id);
}
for (const technique of model.techniques) {
  const id = "technique-" + technique.id;
  node("technique", technique.id, technique.name, technique.oneLine, "techniques/" + technique.id + ".html");
  for (const craft of technique.craft) edge(id, "pillar-" + craft.pillar, "Draws on");
  for (const route of technique.routes) for (const step of route.steps) {
    for (const tool of step.tools) edge(id, "tool-" + tool, "Uses in a route");
  }
  for (const other of technique.related) edge(id, "technique-" + other.id, other.relation === "combines" ? "Combines with" : "Contrasts with");
}
for (const tool of model.tools) {
  node("tool", tool.id, tool.name, tool.role, "tools/" + tool.id + ".html", tool.category);
  for (const other of tool.pairsWith) edge("tool-" + tool.id, "tool-" + other, "Lists as a pairing");
}
const ids = new Set(nodes.map(n => n.id));
const links = [];
const neighbours = new Map(nodes.map(n => [n.id, new Set()]));
for (const link of edges.values()) {
  const { source, target, relation } = link;
  if (!ids.has(source) || !ids.has(target) || source === target) continue;
  neighbours.get(source).add(target);
  neighbours.get(target).add(source);
  const mutual = relation === "Lists as a pairing" && edges.has(JSON.stringify([target, source, relation]));
  if (mutual && source > target) continue;
  links.push(mutual ? { source, target, relation: "Mutually pairs with" } : link);
}
const simulation = forceSimulation(nodes).stop()
  .force("links", forceLink(links.map(e => ({ ...e }))).id(n => n.id).distance(21))
  .force("repel", forceManyBody().strength(-38)).force("spacing", forceCollide(4));
simulation.tick(300);
write("graph.json", JSON.stringify({ nodes: nodes.map(({ id, name, kind, summary, url, category, x, y }, i) => ({
  id, name, kind, summary, url, category, degree: neighbours.get(id).size, fx: Math.round(x), fy: Math.round(y), fz: Math.round(32 * Math.sin(i * 2.4)),
})), links }));
await build({ entryPoints: ["apps/pages/explorer.js", "apps/pages/scene.jsx"], outdir: assets,
  chunkNames: "chunks/[name]-[hash]", format: "esm", splitting: true, minify: true, bundle: true,
  jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' }, legalComments: "eof" });

const fixture = "packages/studio-session/fixtures/demo-session";
const record = path => JSON.parse(readFileSync(join(fixture, path), "utf8"));
const words = record("brief.json").required_copy[0].split(" ").map(w => w.replaceAll("&", "&amp;").replaceAll("<", "&lt;"));
for (const round of ["01", "02"]) {
  const count = record("rounds/" + round + "/round.json").variant_count;
  for (let i = 1; i <= count; i++) {
    const id = "v" + String(i).padStart(2, "0");
    const { layout, headline_weight: weight = 500 } = record(`rounds/${round}/variants/${id}.json`).settings;
    const split = layout === "split";
    const centered = layout === "centred";
    const ink = "#211b27", paper = "#ff946c";
    const cx = split ? 522 : centered ? 320 : 520;
    const cy = split ? 200 : centered ? 95 : 252;
    const ribbons = Array.from({ length: 19 }, (_, j) =>
      `<ellipse cx="0" cy="0" rx="72" ry="123" transform="rotate(${j * 6})" />`).join("");
    const revised = round === "02";
    const lines = centered || (split && !revised)
      ? [words.slice(0, 2).join(" "), words.slice(2).join(" ")]
      : words;
    const size = revised ? 101 : split ? 55 : centered ? 70 : 83;
    const baseline = revised ? 118 : split ? 180 : centered ? 273 : 115;
    const text = lines.map((line, j) => `<text x="${centered ? 320 : 38}" y="${baseline + j * size}" text-anchor="${centered ? "middle" : "start"}">${line}</text>`).join("");
    write(`poster-${round}-${id}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><rect width="640" height="400" fill="${paper}"/>${split ? `<rect x="398" width="242" height="400" fill="${ink}"/>` : ""}<g transform="translate(${cx} ${cy}) scale(${centered ? .65 : 1})" stroke="${split ? paper : ink}" stroke-width="2.6" fill="none">${ribbons}</g><g font-family="Helvetica Neue,Arial,sans-serif" font-size="${size}" font-weight="${weight}" letter-spacing="-4" fill="${ink}" stroke="${ink}" stroke-width="${weight === 900 ? 2.1 : weight === 800 ? .65 : 0}">${text}</g></svg>`);
  }
}
