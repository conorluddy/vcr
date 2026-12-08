import { disciplines } from "./disciplines.js";
const stage = document.querySelector("#graph-stage");
const detail = document.querySelector("#selection");
const list = document.querySelector("#node-list");
const search = document.querySelector("#node-search");
const rows = [...list.children];
search.addEventListener("input", () => {
  const query = search.value.trim().toLowerCase();
  for (const row of rows) row.hidden = !row.textContent.toLowerCase().includes(query);
});
function element(tag, text) {
  const item = document.createElement(tag);
  item.textContent = text;
  return item;
}
async function start() {
  const response = await fetch(new URL("graph.json", import.meta.url));
  if (!response.ok) throw Error();
  const data = await response.json();
  const byId = new Map(data.nodes.map(node => [node.id, node]));
  let scene;
  function select() {
    const id = location.hash.slice(1);
    const node = byId.get(id);
    detail.replaceChildren();
    scene?.select(id);
    if (!node) return;
    const record = element("a", "Read library entry →");
    record.href = node.url;
    detail.append(element("p", [node.kind, node.category?.replace(/^A\d+\. /, ""), node.degree + " distinct neighbours"].filter(Boolean).join(" · ")), element("h2", node.name), element("p", node.summary), record);
    const connections = document.createElement("details");
    const links = data.links.filter(e => e.source === id || e.target === id);
    connections.append(element("summary", links.length + " recorded connections"));
    for (const e of links) {
      const other = byId.get(e.source === id ? e.target : e.source);
      const a = element("a", other.name);
      a.href = "#" + other.id;
      const p = document.createElement("p");
      const source = byId.get(e.source);
      p.append(source.id === id ? node.name : a, " " + e.relation.toLowerCase() + " ", source.id === id ? a : node.name);
      connections.append(p);
    }
    detail.append(connections);
  }
  window.addEventListener("hashchange", select);
  select();
  if (matchMedia("(min-width: 720px)").matches && document.createElement("canvas").getContext("webgl2")) {
    try {
      const { mount } = await import("./scene.jsx");
      scene = mount(stage, data);
      const legend = document.querySelector("#graph-legend");
      for (const { label, color } of disciplines) {
        const item = element("li", label);
        item.style.setProperty("--swatch", color);
        legend.querySelector("ul").append(item);
      }
      legend.hidden = false;
      select();
    } catch { stage.hidden = true; }
  } else stage.hidden = true;
}
start().catch(() => { detail.append(element("p", "Could not load connections. Browse the Library or reload the page.")); stage.hidden = true; });
