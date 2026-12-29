// @thi.ng/geom under this repository's compiler settings. Its shape types pass `strict` but not
// `exactOptionalPropertyTypes` (attribs may be undefined), so the functions used are re-typed loosely here.
import * as geom from "@thi.ng/geom";

export interface Shape {
  type: string;
  attribs?: Record<string, unknown> | undefined;
  points: number[][];
  pos: number[];
  size: number[];
  r: number;
  withAttribs(attribs: Record<string, unknown>): Shape;
}

type Make = (...args: unknown[]) => Shape;
type Measure = (shape: Shape, ...args: unknown[]) => number;

interface Used {
  arc: Make; circle: Make; complexPolygon: Make; ellipse: Make; group: Make; polygon: Make; polyline: Make; rect: Make; starWithCentroid: Make; svgDoc: Make; text: Make;
  asPath: Make; bounds: Make; offset: Make; resample: Make; rotate: Make; scale: Make; transform: Make; translate: Make;
  area: Measure; arcLength: Measure;
  asPolygon(shape: Shape): Shape[];
  asSvg(...shapes: Shape[]): string;
  centroid(shape: Shape): number[];
  clipConvex(shape: Shape, clip: Shape | readonly (readonly number[])[]): Shape[] | undefined;
  pointAt(shape: Shape, t: number): number[];
  vertices(shape: Shape, options?: unknown): number[][];
}

export const g = geom as unknown as Used;
