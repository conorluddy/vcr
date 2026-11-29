// === TYPES ===

/** The slice of the 2D context the engine uses; satisfied by canvas, OffscreenCanvas and test fakes. */
export type DrawingContext = Pick<
  CanvasRenderingContext2D,
  | "fillStyle"
  | "strokeStyle"
  | "lineWidth"
  | "font"
  | "textBaseline"
  | "save"
  | "restore"
  | "translate"
  | "scale"
  | "rotate"
  | "beginPath"
  | "rect"
  | "clip"
  | "ellipse"
  | "arc"
  | "fill"
  | "stroke"
  | "fillRect"
  | "fillText"
  | "measureText"
  | "drawImage"
>;

/** A decoded image the engine can paint. */
export type DrawableImage = ImageBitmap | HTMLImageElement;
