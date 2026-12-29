// The judge: its own Web Mercator, camera and country shapes (world-atlas). It never calls mapcast.
import { readFileSync } from "node:fs";

type Position = [longitude: number, latitude: number];
type Geometry = { type: "Polygon"; arcs: number[][]; properties: { name: string }; id?: string }
  | { type: "MultiPolygon"; arcs: number[][][]; properties: { name: string }; id?: string };
interface Topology {
  transform: { scale: Position; translate: Position };
  arcs: Position[][];
  objects: { countries: { geometries: Geometry[] } };
}

export interface View { centre: Position; pixelsPerDegree: number; width: number; height: number }
export type Projection = (latitude: number) => number;

const RAD = Math.PI / 180;
/** Web Mercator northing in degrees of longitude, and its inverse. */
export const mercator: Projection = (latitude) => Math.log(Math.tan(Math.PI / 4 + (latitude * RAD) / 2)) / RAD;
const unmercator: Projection = (y) => (2 * Math.atan(Math.exp(y * RAD)) - Math.PI / 2) / RAD;
/** The wrong projection used as a control: latitude drawn linearly. */
const linear: Projection = (latitude) => latitude;

export class Country {
  /** Border segments by the whole degrees of longitude they touch. */
  private readonly columns: Array<Array<[Position, Position]>> = Array.from({ length: 360 }, () => []);
  constructor(readonly name: string, readonly id: string, readonly polygons: Position[][][]) {
    for (const ring of polygons.flat()) ring.slice(1).forEach((end, i) => this.addSegment(ring[i]!, end));
  }

  /** Counts border crossings on the meridian north of the place. */
  contains(longitude: number, latitude: number): boolean {
    let crossings = 0;
    for (const [[x1, y1], [x2, y2]] of this.columns[column(longitude)]!) {
      const x = x1 + wrap(longitude - x1);
      if (x1 > x === x2 > x) continue;
      if (y1 + ((x - x1) / (x2 - x1)) * (y2 - y1) > latitude) crossings += 1;
    }
    return crossings % 2 === 1;
  }

  /** West, south, east, north of the largest polygon. */
  mainlandBox(): [number, number, number, number] {
    const boxes = this.polygons.map((polygon) => {
      const [xs, ys] = [polygon[0]!.map((p) => p[0]), polygon[0]!.map((p) => p[1])];
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as [number, number, number, number];
    });
    return boxes.reduce((a, b) => ((b[2] - b[0]) * (b[3] - b[1]) > (a[2] - a[0]) * (a[3] - a[1]) ? b : a));
  }

  private addSegment(start: Position, end: Position): void {
    const span = wrap(end[0] - start[0]);
    const unwrapped: Position = [start[0] + span, end[1]];
    const low = Math.floor(Math.min(start[0], unwrapped[0]));
    const high = Math.floor(Math.max(start[0], unwrapped[0]));
    for (let degree = low; degree <= high; degree += 1) this.columns[column(degree)]!.push([start, unwrapped]);
  }
}

export function loadAtlas(file: string): Country[] {
  const topology = JSON.parse(readFileSync(file, "utf8")) as Topology;
  const { scale, translate } = topology.transform;
  const arcs = topology.arcs.map((arc) => {
    let [x, y] = [0, 0];
    return arc.map(([dx, dy]): Position => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]);
  });
  const ringOf = (indexes: number[]): Position[] =>
    indexes.flatMap((index, i) => (index < 0 ? [...arcs[~index]!].reverse() : arcs[index]!).slice(i === 0 ? 0 : 1));
  return topology.objects.countries.geometries.map((geometry) => {
    const polygons = geometry.type === "Polygon" ? [geometry.arcs] : geometry.arcs;
    return new Country(geometry.properties.name, geometry.id ?? "", polygons.map((polygon) => polygon.map(ringOf)));
  });
}

/** The documented framing: the box of all boxes fills `fill` of the frame on its tighter side. */
export function frameBoxes(boxes: Array<[number, number, number, number]>, width: number, height: number, fill = 0.72): View {
  const west = Math.min(...boxes.map((b) => b[0]));
  const east = Math.max(...boxes.map((b) => b[2]));
  const south = mercator(Math.min(...boxes.map((b) => b[1])));
  const north = mercator(Math.max(...boxes.map((b) => b[3])));
  return {
    centre: [(west + east) / 2, (south + north) / 2], width, height,
    pixelsPerDegree: Math.min((width * fill) / (east - west), (height * fill) / (north - south)),
  };
}

/** For each pixel, 0 or 1 + the index of the country its centre lies in. */
export function expectedMask(countries: Country[], view: View, wrong = false): Uint8Array {
  const mask = new Uint8Array(view.width * view.height);
  // The control keeps the same top and bottom of frame, so only the spacing of latitudes is wrong.
  const top = unmercator(view.centre[1] + view.height / 2 / view.pixelsPerDegree);
  const bottom = unmercator(view.centre[1] - view.height / 2 / view.pixelsPerDegree);
  for (let y = 0; y < view.height; y += 1) {
    const latitude = wrong
      ? linear(top + ((bottom - top) * (y + 0.5)) / view.height)
      : unmercator(view.centre[1] + (view.height / 2 - y - 0.5) / view.pixelsPerDegree);
    for (let x = 0; x < view.width; x += 1) {
      const longitude = view.centre[0] + (x + 0.5 - view.width / 2) / view.pixelsPerDegree;
      mask[y * view.width + x] = 1 + countries.findIndex((country) => country.contains(longitude, latitude));
    }
  }
  return mask;
}

/** True where every pixel within `radius` has the same value, so borders are left out. */
export function awayFromEdges(mask: Uint8Array, width: number, height: number, radius: number): Uint8Array {
  const pass = (source: Uint8Array, keep: Uint8Array, step: number, along: (i: number) => number, length: number): Uint8Array =>
    keep.map((ok, i) => {
      if (ok === 0) return 0;
      for (let d = -radius; d <= radius; d += 1) {
        const place = along(i) + d;
        if (place >= 0 && place < length && source[i + d * step] !== source[i]) return 0;
      }
      return 1;
    });
  const rows = pass(mask, new Uint8Array(mask.length).fill(1), 1, (i) => i % width, width);
  // Marking a row's edge pixels as a value of their own carries them into the second pass.
  const marked = mask.map((value, i) => (rows[i] === 1 ? value : 255));
  return pass(marked, rows, width, (i) => Math.floor(i / width), height);
}

/** To -180..180, so a segment over the 180th meridian stays short. */
function wrap(degrees: number): number { return degrees - 360 * Math.round(degrees / 360); }
function column(longitude: number): number { return ((Math.floor(longitude) % 360) + 360) % 360; }
