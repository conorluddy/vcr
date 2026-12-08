// The A-number is the stable category prefix in the public catalogue.
export const disciplines = [
  { label: "Creative coding & animation", color: "#77b7ff", categories: ["A1", "A2"] },
  { label: "3D & simulation", color: "#be9aff", categories: ["A3", "A8", "A10"] },
  { label: "Graphics & imaging", color: "#77dcb6", categories: ["A4", "A6"] },
  { label: "Production & delivery", color: "#ff9394", categories: ["A5", "A7", "A12"] },
  { label: "Audio & speech", color: "#f8bd68", categories: ["A9"] },
  { label: "Maps & reference data", color: "#91dce7", categories: ["A11", "A13"] },
];

export function discipline(category) {
  const prefix = category.split(".")[0];
  return disciplines.find(group => group.categories.includes(prefix));
}
