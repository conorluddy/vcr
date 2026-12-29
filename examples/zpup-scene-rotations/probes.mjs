// Records what @zpup/core does with odd input. Observations, not pass limits.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { compareDepth } from "./check.mjs";
import { checkScene, checkSceneWarnings, renderSvg } from "./output/pkg/node_modules/@zpup/core/dist/index.js";

const box = (extra = {}) => ({ type: "box", width: 40, height: 40, depth: 40, color: "#3377cc", ...extra });
const scene = (extra = {}, children = [box()]) => ({ width: 100, height: 100, children, ...extra });
const base = renderSvg(scene());

function observe(input, options) {
  try {
    const svg = renderSvg(input, options);
    return {
      outcome: "rendered",
      shapes: (svg.match(/<(path|circle)\b/g) ?? []).length,
      sameAsUnrotatedBox: svg === base,
      warnings: checkSceneWarnings(input).length,
    };
  } catch (error) {
    return { outcome: "threw", name: error.name, issues: error.issues?.length ?? 0 };
  }
}

const span = (svg) => {
  const d = svg.match(/<path d="([^"]+)"/)[1].match(/-?\d+(\.\d+)?/g).map(Number);
  const xs = d.filter((_, i) => i % 2 === 0);
  return Math.max(...xs) - Math.min(...xs);
};

/** Trimmed size in pixels of what resvg draws. */
function rasterSize(stem, svg) {
  writeFileSync(`${stem}.svg`, svg);
  execFileSync("resvg", [`${stem}.svg`, `${stem}.png`]);
  return execFileSync("magick", [`${stem}.png`, "-trim", "-format", "%wx%h", "info:"]).toString();
}

/** Wrong pixels, by ray cast, for two flat-colour boxes in one scene. */
function depthError(stem, second, rotate) {
  const flat = { stroke: 0, shade: false };
  const pair = scene({}, [box(flat), box({ ...flat, ...second })]);
  writeFileSync(`${stem}.svg`, renderSvg({ ...pair, rotate }));
  const { wrong, overlapped } = compareDepth(stem, pair, rotate);
  return { wrong, overlapped, warnings: checkSceneWarnings({ ...pair, rotate }).length };
}

/** Alpha (0 to 255) resvg paints at the edge two faces share, row 40 of a box pitched -25 degrees. */
function sharedEdgeAlpha(stem, stroke) {
  writeFileSync(`${stem}.svg`, renderSvg(scene({ rotate: { x: -25 } }, [box({ stroke, shade: false })])));
  execFileSync("resvg", [`${stem}.svg`, `${stem}.png`]);
  return execFileSync("magick", [`${stem}.png`, "-depth", "8", "rgba:-"])[(40 * 100 + 50) * 4 + 3];
}

export function runProbes() {
  return {
    emptyObject: observe({}),
    jsonStringInsteadOfObject: observe(JSON.stringify(scene())),
    noChildren: observe(scene({}, [])),
    misspeltSceneKey: observe(scene({ rotation: { y: 30 } })),
    misspeltRotateAxis: observe(scene({ rotate: { yaw: 30 } })),
    misspeltNodeKey: observe(scene({}, [box({ colour: "#f00" })])),
    rotateAsArray: observe(scene({ rotate: [0, 30, 0] })),
    radiansForThirtyDegrees: observe(scene({ rotate: { y: Math.PI / 6 } })),
    fullTurnsAccepted: observe(scene({ rotate: { y: 3600 } })),
    infiniteAngle: observe(scene({ rotate: { y: Infinity } })),
    zeroWidthBox: observe(scene({}, [box({ width: 0 })])),
    negativeWidthBox: observe(scene({}, [box({ width: -40 })])),
    zeroZoom: observe(scene({ zoom: 0 })),
    boxFarOffImage: observe(scene({}, [box({ translate: { x: -5000 } })])),
    negativeScaleMirrors: observe(scene({}, [box({ scale: -1 })])),
    visibleAsString: observe(scene({}, [box({ visible: "false" })])),
    intersectingBoxes: observe(scene({ rotate: { x: -20, y: 30 } }, [box(), box({ color: "#cc3322", translate: { x: 15, y: 10, z: 12 } })])),
    misspeltOption: observe(scene(), { precison: 0 }),
    defaultStroke: {
      faceWidthPx: span(base),
      strokeAttribute: base.match(/stroke-width="([^"]+)"/)?.[1] ?? null,
    },
    fillsForOneDeclaredColour: [...renderSvg(scene({ rotate: { x: -25, y: 35 } })).matchAll(/<path [^>]*fill="([^"]+)"/g)].map((m) => m[1]),
    rasterSizeOf40pxBox: rasterSize("output/stroke-default", base),
    rasterSizeOfZeroWidthBox: rasterSize("output/zero-width", renderSvg(scene({}, [box({ width: 0 })]))),
    sharedEdgeAlpha: { stroke0: sharedEdgeAlpha("output/seam-0", 0), stroke1: sharedEdgeAlpha("output/seam-1", 1) },
    intersectingBoxesByRayCast: depthError(
      "output/intersecting", { color: "#cc3322", translate: { x: 15, y: 10, z: 12 } }, { x: -20, y: 30 }),
    checkSceneOnEmptyObjectDoesNotThrow: checkScene({}).length > 0,
  };
}
