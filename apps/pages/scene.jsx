import React from "react";
import { createRoot } from "react-dom/client";
import Graph from "react-force-graph-3d";

export function mount(container, data) {
  const root = createRoot(container);
  const links = data.links.map(link => ({ ...link }));
  const graphData = { nodes: data.nodes, links };
  let selection;
  const colors = { tool: "#bab7b0", pillar: "#fcb775", technique: "#b7d88e" };
  const idOf = end => typeof end === "string" ? end : end.id;
  function render() {
    const local = link => idOf(link.source) === selection || idOf(link.target) === selection;
    const neighbours = new Set([selection]);
    for (const link of links.filter(local)) {
      neighbours.add(idOf(link.source)); neighbours.add(idOf(link.target));
    }
    root.render(<Graph graphData={graphData} width={container.clientWidth} height={container.clientHeight}
      cooldownTicks={0} enableNodeDrag={false} showNavInfo={false} backgroundColor="#151618"
      nodeRelSize={2} nodeLabel={n => n.name} nodeVal={n => n.kind === "pillar" ? 9 : n.kind === "technique" ? 4 : 1}
      nodeColor={n => !selection || neighbours.has(n.id) ? colors[n.kind] : "#414345"}
      linkVisibility={link => selection ? local(link) : link.relation === "Draws on" || link.relation === "Uses in a route"}
      linkOpacity={selection ? .85 : .15} onNodeClick={n => { location.hash = n.id; }} />);
  }
  const observer = new ResizeObserver(render);
  observer.observe(container);
  render();
  return { select(id) { selection = data.nodes.some(n => n.id === id) ? id : null; render(); } };
}
