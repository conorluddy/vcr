import type { DrawableImage, DrawingContext } from "./drawing.types";
import { computeRegions, type UnitBox } from "./layout";
import { drawLettering } from "./lettering";
import { PALETTES } from "./palettes";
import type { ProceduralRecipe } from "./recipe.types";

export interface CompositionInput {
  recipe: ProceduralRecipe;
  widthPx: number;
  heightPx: number;
  /** Required copy, one entry per line, drawn verbatim. */
  copyLines: readonly string[];
  /** Fixed assets, in brief order. */
  fixedImages: readonly DrawableImage[];
  /** current: fixed images drawn whole (contain). legacy: prototype behaviour, cropped to cover, always wrapped. */
  mode: "current" | "legacy";
  /** Legacy recipes may carry a margin offset. */
  insetOffset?: number;
}

// === PUBLIC API ===

/** Pure function of its input: the same input makes the same draw calls. Composition only, no overlays. */
export function drawComposition(context: DrawingContext, input: CompositionInput): void {
  const { recipe, widthPx, heightPx } = input;
  const [paper, ink, accent] = PALETTES[recipe.palette] ??
    PALETTES[PALETTES.length - 1] ?? ["#fff", "#000", "#888"];
  const regions = computeRegions(recipe.layout, recipe.inset, input.insetOffset);

  context.fillStyle = paper;
  context.fillRect(0, 0, widthPx, heightPx);

  context.save();
  const artWidthPx = regions.art.widthFraction * widthPx;
  const artHeightPx = regions.art.heightFraction * heightPx;
  context.translate(regions.art.xFraction * widthPx, regions.art.yFraction * heightPx);
  context.beginPath();
  context.rect(0, 0, artWidthPx, artHeightPx);
  context.clip();
  context.fillStyle = accent;
  context.fillRect(0, 0, artWidthPx, artHeightPx);
  if (input.fixedImages.length > 0) {
    drawFixedImages(context, input, artWidthPx, artHeightPx);
  } else {
    drawMotif(context, recipe, ink, artWidthPx, artHeightPx);
  }
  context.restore();

  context.save();
  context.fillStyle = ink;
  drawCopy(context, input, regions.title);
  context.restore();
}

// === HELPERS ===

function drawFixedImages(
  context: DrawingContext,
  input: CompositionInput,
  areaWidthPx: number,
  areaHeightPx: number,
): void {
  const { fixedImages, mode, recipe } = input;
  if (mode === "legacy") {
    const image = fixedImages[0] as DrawableImage;
    const { widthPx, heightPx } = imageSize(image);
    const zoom = Math.max(areaWidthPx / widthPx, areaHeightPx / heightPx) * (1 + recipe.phase * 0.5);
    context.drawImage(
      image,
      (areaWidthPx - widthPx * zoom) * recipe.phase,
      (areaHeightPx - heightPx * zoom) * 0.5,
      widthPx * zoom,
      heightPx * zoom,
    );
    return;
  }
  // A fixed asset appears unaltered: whole, uniformly scaled, never cropped or recoloured.
  const cellWidthPx = areaWidthPx / fixedImages.length;
  fixedImages.forEach((image, index) => {
    const { widthPx, heightPx } = imageSize(image);
    const scale = Math.min(cellWidthPx / widthPx, areaHeightPx / heightPx);
    const drawWidthPx = widthPx * scale;
    const drawHeightPx = heightPx * scale;
    context.drawImage(
      image,
      index * cellWidthPx + (cellWidthPx - drawWidthPx) / 2,
      (areaHeightPx - drawHeightPx) / 2,
      drawWidthPx,
      drawHeightPx,
    );
  });
}

function drawMotif(
  context: DrawingContext,
  recipe: ProceduralRecipe,
  ink: string,
  widthPx: number,
  heightPx: number,
): void {
  context.scale(widthPx, heightPx);
  context.fillStyle = ink;
  context.strokeStyle = ink;
  const { phase } = recipe;
  if (recipe.motif === 0) {
    context.beginPath();
    context.ellipse(phase, 0.55, 0.42, 0.7, -0.4, 0, 2 * Math.PI);
    context.fill();
  } else if (recipe.motif === 1) {
    for (let ring = 1; ring < 30; ring++) {
      context.lineWidth = 0.009;
      context.beginPath();
      context.ellipse(0.15 + phase * 0.7, 0.6, ring * 0.043, ring * 0.026, -0.75, 0, Math.PI * 2);
      context.stroke();
    }
  } else if (recipe.motif === 2) {
    for (let bar = 0; bar < 16; bar++) {
      context.save();
      context.translate(bar / 14, 0.5);
      context.rotate(0.3 + phase);
      context.fillRect(-0.025, -1, 0.033, 2);
      context.restore();
    }
  } else {
    for (let column = 0; column < 13; column++) {
      for (let row = 0; row < 13; row++) {
        context.beginPath();
        context.arc(
          column / 12,
          row / 12,
          0.01 + 0.039 * Math.abs(Math.sin(column * 0.31 + row * 0.43 + phase * 5)),
          0,
          Math.PI * 2,
        );
        context.fill();
      }
    }
  }
}

function drawCopy(context: DrawingContext, input: CompositionInput, title: UnitBox): void {
  const { copyLines, recipe, widthPx, heightPx } = input;
  if (copyLines.length === 0) {
    return;
  }
  context.translate(title.xFraction * widthPx, title.yFraction * heightPx);
  const boxWidthPx = title.widthFraction * widthPx;
  const boxHeightPx = title.heightFraction * heightPx;
  const preferUnwrapped = input.mode === "current";
  const [headline, ...rest] = copyLines as readonly [string, ...string[]];
  if (recipe.hasTypeHierarchy && rest.length > 0) {
    const headlineHeightPx = drawLettering(context, [headline], boxWidthPx, boxHeightPx * 0.62, {
      fontIndex: recipe.font,
      preferUnwrapped,
    });
    const gapPx = Math.min(boxWidthPx * 0.055, boxHeightPx * 0.075);
    context.translate(0, headlineHeightPx + gapPx);
    drawLettering(context, rest, boxWidthPx, boxHeightPx - headlineHeightPx - gapPx, {
      fontIndex: 0,
      maxSizePx: Math.min(boxHeightPx * 0.14, boxWidthPx * 0.095),
      preferUnwrapped,
    });
    return;
  }
  drawLettering(context, copyLines, boxWidthPx, boxHeightPx, { fontIndex: recipe.font, preferUnwrapped });
}

export function imageSize(image: DrawableImage): { widthPx: number; heightPx: number } {
  if ("naturalWidth" in image) {
    return { widthPx: image.naturalWidth, heightPx: image.naturalHeight };
  }
  return { widthPx: image.width, heightPx: image.height };
}
