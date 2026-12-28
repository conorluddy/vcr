// Shared by scene.html and probe.html: view angles, and a cobe globe that is only handed over once its land is loaded.
import createGlobe from "./node_modules/cobe/dist/index.esm.js";

const RADIANS = Math.PI / 180;

/** cobe's phi and theta that put a longitude and latitude at the centre of the globe. */
export function viewCentredOn(longitude, latitude) {
  return { phi: 1.5 * Math.PI - longitude * RADIANS, theta: latitude * RADIANS };
}

/** cobe draws once without land, then again when its embedded map image loads, and exposes no signal: catch the image it makes. */
export async function createLoadedGlobe(canvas, options) {
  const NativeImage = window.Image;
  let mapImage;
  window.Image = function (...size) { return (mapImage = new NativeImage(...size)); };
  let globe;
  try { globe = createGlobe(canvas, options); } finally { window.Image = NativeImage; }
  if (!mapImage) throw new Error("cobe made no map image: WebGL is unavailable or cobe changed");
  // cobe set its own onload first, so by the time this listener runs the land is drawn.
  await new Promise((resolve, reject) => {
    mapImage.addEventListener("load", resolve, { once: true });
    mapImage.addEventListener("error", () => reject(new Error("cobe map image failed to load")), { once: true });
  });
  return globe;
}

export { createGlobe };
