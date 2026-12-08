import { isInfrastructureTool, type SiteModel, type SiteTool } from "./site-model.js";

const NEIGHBOUR_LIMIT = 20;

/**
 * One tool's pairs, one hop out. Infrastructure tools are left out (the page badges them), and past
 * {@link NEIGHBOUR_LIMIT} neighbours the rest are listed by the page rather than drawn.
 */
export function renderNeighbourhood(tool: SiteTool, model: SiteModel, base: string): { svg: string; undrawn: string[] } | null {
  const neighbours = neighbourIds(tool).filter((id) => !isInfrastructureTool(id) && id !== tool.id);
  if (neighbours.length === 0) return null;
  const drawn = neighbours.slice(0, NEIGHBOUR_LIMIT);
  const size = { width: 640, height: 400 };
  const centre = { x: size.width / 2, y: size.height / 2 };
  const radius = drawn.length <= 4 ? 110 : 150;
  const parts = drawn.map((id, index) => {
    const angle = (index / drawn.length) * Math.PI * 2 - Math.PI / 2;
    const point = { x: centre.x + radius * Math.cos(angle) * 1.25, y: centre.y + radius * Math.sin(angle) };
    const direction = tool.pairsWith.includes(id) && tool.pairedBy.includes(id) ? "mutual" : tool.pairsWith.includes(id) ? "out" : "in";
    const name = model.tools.find((candidate) => candidate.id === id)?.name ?? id;
    const isRight = Math.cos(angle) >= -0.01;
    const label = `<text x="${round(point.x + (isRight ? 10 : -10))}" y="${round(point.y + 4)}" text-anchor="${isRight ? "start" : "end"}">${escapeHtml(name)}</text>`;
    return {
      edge: `<line class="edge edge-${direction}" data-from="tool:${tool.id}" data-to="tool:${id}" x1="${centre.x}" y1="${centre.y}" x2="${round(point.x)}" y2="${round(point.y)}"/>`,
      node: `<a class="node node-tool" data-node="tool:${id}" href="${base}tools/${id}.html"><circle cx="${round(point.x)}" cy="${round(point.y)}" r="5"/>${label}</a>`,
    };
  });
  const self = `<g class="node node-self" data-node="tool:${tool.id}"><circle cx="${centre.x}" cy="${centre.y}" r="9"/><text x="${centre.x}" y="${centre.y + 26}" text-anchor="middle">${escapeHtml(tool.name)}</text></g>`;
  const svg = `<svg class="graph neighbourhood" viewBox="0 0 ${size.width} ${size.height}" role="group" aria-label="${escapeHtml(tool.name)} and ${neighbours.length} paired tools"><g class="edges">${parts.map((part) => part.edge).join("")}</g><g class="nodes">${parts.map((part) => part.node).join("")}${self}</g></svg>`;
  return { svg, undrawn: neighbours.slice(NEIGHBOUR_LIMIT) };
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// === PRIVATE HELPERS ===

/** Mutual pairs first, then the tool's own picks, then tools that pick it. */
function neighbourIds(tool: SiteTool): string[] {
  const mutual = tool.pairsWith.filter((id) => tool.pairedBy.includes(id));
  const outOnly = tool.pairsWith.filter((id) => !tool.pairedBy.includes(id));
  const inOnly = tool.pairedBy.filter((id) => !tool.pairsWith.includes(id));
  return [...new Set([...mutual, ...outOnly, ...inOnly])];
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}
