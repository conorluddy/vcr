// Layout shared by the scene that draws and the check that measures.
export const WIDTH = 1280;
export const HEIGHT = 720;
export const MAP = { x: 20, y: 70, w: 1240, h: 620 };
export const DURATION = 8;
/** Eight seconds show one day. */
export const MS_PER_SECOND = 10_800_000;
export const toPixel = (lon: number, lat: number): [number, number] => [
  MAP.x + ((lon + 180) / 360) * MAP.w,
  MAP.y + ((90 - lat) / 180) * MAP.h,
];
