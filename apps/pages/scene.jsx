import React from "react";
import { createRoot } from "react-dom/client";
import Graph from "react-force-graph-3d";

import { Mesh, MeshBasicMaterial, OctahedronGeometry, SphereGeometry, TorusGeometry } from "three";
import { discipline } from "./disciplines.js";

export function mount(container, data) {
  const root = createRoot(container);
  const links = data.links.map(link => ({ ...link }));
  const graphData = { nodes: data.nodes, links };
  let selection;
  const geometry = {
    tool: new SphereGeometry(1, 16, 12),
    technique: new OctahedronGeometry(1.2),
    pillar: new TorusGeometry(1, 0.26, 8, 24),
  };
  const neutral = "#ece6db";
  const objects = new Map(data.nodes.map(node => {
    const color = node.kind === "tool" ? discipline(node.category)?.color ?? neutral : neutral;
    const mesh = new Mesh(geometry[node.kind], new MeshBasicMaterial({ color }));
    mesh.scale.setScalar(2.2 + 0.82 * Math.log2(1 + node.degree));
    return [node.id, { mesh, color }];
  }));
  const nodeObject = node => objects.get(node.id).mesh;
  const idOf = end => typeof end === "string" ? end : end.id;
  function render() {
    const local = link => idOf(link.source) === selection || idOf(link.target) === selection;
    const neighbours = new Set([selection]);
    for (const link of links.filter(local)) {
      neighbours.add(idOf(link.source)); neighbours.add(idOf(link.target));
    }
    for (const [id, { mesh, color }] of objects) {
      mesh.material.color.set(!selection || neighbours.has(id) ? color : "#414345");
    }
    root.render(<Graph graphData={graphData} width={container.clientWidth} height={container.clientHeight}
      cooldownTicks={0} enableNodeDrag={false} showNavInfo={false} backgroundColor="#151618"
      nodeThreeObject={nodeObject} nodeLabel={n => n.name}
      linkColor={() => selection ? "#eae4d7" : "#b9c3cf"}
      linkVisibility={link => !selection || local(link)} linkOpacity={selection ? .85 : .17}
      onBackgroundClick={() => { if (selection) location.hash = ""; }} onNodeClick={n => { location.hash = n.id; }} />);
  }
  const observer = new ResizeObserver(render);
  observer.observe(container);
  render();
  return { select(id) { selection = data.nodes.some(n => n.id === id) ? id : null; render(); } };
}
