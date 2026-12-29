// Shared by scene.html and probe.html. Uses the global `Cesium` from node_modules/cesium/Build/Cesium/Cesium.js.
const C = window.Cesium;
export const SEA = "#16324f";
export const LAND = "#5b7f95";

/** A widget with nothing remote and nothing that runs on the page clock. */
export function createOfflineWidget(container, options = {}) {
  const widget = new C.CesiumWidget(container, {
    baseLayer: false, // the default is Cesium ion imagery
    skyBox: false, // also leaves out the sun and moon
    skyAtmosphere: false,
    useDefaultRenderLoop: false,
    shouldAnimate: false,
    scene3DOnly: true,
    ...options,
  });
  const { scene } = widget;
  scene.backgroundColor = C.Color.fromCssColorString("#05080f");
  scene.globe.baseColor = C.Color.fromCssColorString(SEA);
  scene.globe.showGroundAtmosphere = false;
  scene.fog.enabled = false;
  scene.screenSpaceCameraController.enableInputs = false;
  return widget;
}

const orientationOf = ({ heading, pitch, roll }) => ({ heading: C.Math.toRadians(heading), pitch: C.Math.toRadians(pitch), roll: C.Math.toRadians(roll) });

/**
 * Camera from plan numbers in degrees and metres. `setView` takes "up" at the camera from a formula that only holds
 * on the ground, so heading, pitch and roll drift with height. Taking the axes at the ground below avoids that.
 */
export function placeCamera({ camera }, view) {
  camera.setView({ destination: C.Cartesian3.fromDegrees(view.longitude, view.latitude, 0), orientation: orientationOf(view) });
  C.Cartesian3.fromDegrees(view.longitude, view.latitude, view.height, C.Ellipsoid.WGS84, camera.position);
}

/** The documented way, kept to measure its error. */
export function placeCameraWithSetView({ camera }, view) {
  camera.setView({ destination: C.Cartesian3.fromDegrees(view.longitude, view.latitude, view.height), orientation: orientationOf(view) });
}

/** Renders until nothing is pending. `tilesLoaded` still describes the previous view until a render has run. */
export async function settle(widget) {
  let quiet = 0;
  for (let renders = 1; renders <= 1000; renders += 1) {
    widget.render();
    await new Promise((resolve) => setTimeout(resolve, 0));
    quiet = widget.scene.globe.tilesLoaded && widget.dataSourceDisplay.ready ? quiet + 1 : 0;
    if (quiet === 3) return renders;
  }
  throw new Error("Cesium scene did not settle in 1000 renders");
}

/** Waits for the credit logo, which is an ordinary <img>. */
export async function creditsLoaded(widget) {
  await Promise.all([...widget.creditContainer.querySelectorAll("img")].map((image) => image.decode()));
}

/** Imagery drawn in the page from TopoJSON land: sharp at any zoom, no tile server. */
export async function landImagery(url, { rowsFromSouth = false } = {}) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const path = landPath(await response.json());
  const tilingScheme = new C.GeographicTilingScheme();
  const size = 256;
  return {
    tilingScheme, rectangle: tilingScheme.rectangle, tileWidth: size, tileHeight: size, minimumLevel: 0, maximumLevel: 7,
    hasAlphaChannel: false, errorEvent: new C.Event(), credit: new C.Credit("Natural Earth", true),
    getTileCredits: () => undefined,
    pickFeatures: () => undefined,
    /** x counts from the west, y from the north. */
    async requestImage(x, y, level) {
      const degrees = 180 / 2 ** level;
      const row = rowsFromSouth ? 2 ** level - 1 - y : y;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      context.fillStyle = SEA;
      context.fillRect(0, 0, size, size);
      const scale = size / degrees;
      context.setTransform(scale, 0, 0, -scale, (180 - x * degrees) * scale, (90 - row * degrees) * scale);
      context.fillStyle = LAND;
      context.fill(path, "evenodd");
      return canvas;
    },
  };
}

function landPath(topology) {
  const { scale, translate } = topology.transform;
  const arcs = topology.arcs.map((arc) => {
    let x = 0, y = 0;
    return arc.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]);
  });
  const path = new Path2D();
  for (const geometry of topology.objects.land.geometries) {
    for (const polygon of geometry.type === "Polygon" ? [geometry.arcs] : geometry.arcs) {
      for (const ring of polygon) addRing(path, ring.flatMap((index) => (index < 0 ? [...arcs[~index]].reverse() : arcs[index])));
    }
  }
  return path;
}

/** world-atlas rings cross the 180th meridian without being cut there, so a naive fill inverts the far north. */
function addRing(path, ring) {
  let turn = 0;
  const points = ring.map(([x, y], i) => {
    if (i && Math.abs(x - ring[i - 1][0]) > 180) turn += x < ring[i - 1][0] ? 360 : -360;
    return [x + turn, y];
  });
  // A ring that goes all the way round (Antarctica) is closed along the pole it holds.
  if (turn) points.push([points.at(-1)[0], -90], [points[0][0], -90]);
  for (const shift of [-360, 0, 360]) {
    points.forEach(([x, y], i) => (i ? path.lineTo(x + shift, y) : path.moveTo(x + shift, y)));
    path.closePath();
  }
}
