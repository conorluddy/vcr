// Whether a place is on land, by counting coast crossings on its meridian up to the North Pole, which is sea.
import { readFileSync } from "node:fs";
import type { Place } from "./geodesy.js";

type Position = [longitude: number, latitude: number];
interface Topology {
  transform: { scale: Position; translate: Position };
  arcs: Position[][];
  objects: { land: { geometries: Array<{ type: "Polygon"; arcs: number[][] } | { type: "MultiPolygon"; arcs: number[][][] }> } };
}

export class LandMask {
  /** Coast segments by the whole degrees of longitude they touch. */
  private readonly columns: Array<Array<[Position, Position]>> = Array.from({ length: 360 }, () => []);

  constructor(file: string) {
    const topology = JSON.parse(readFileSync(file, "utf8")) as Topology;
    const { scale, translate } = topology.transform;
    const arcs = topology.arcs.map((arc) => {
      let [x, y] = [0, 0];
      return arc.map(([dx, dy]): Position => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]);
    });
    for (const geometry of topology.objects.land.geometries) {
      const polygons = geometry.type === "Polygon" ? [geometry.arcs] : geometry.arcs;
      for (const index of polygons.flat(2)) this.addArc(arcs[index < 0 ? ~index : index]!);
    }
  }

  contains({ longitude, latitude }: Place): boolean {
    let crossings = 0;
    for (const [[x1, y1], [x2, y2]] of this.columns[column(longitude)]!) {
      const x = x1 + wrap(longitude - x1);
      if (x1 > x === x2 > x) continue;
      if (y1 + ((x - x1) / (x2 - x1)) * (y2 - y1) > latitude) crossings += 1;
    }
    return crossings % 2 === 1;
  }

  private addArc(arc: Position[]): void {
    arc.slice(1).forEach((end, i) => {
      const start = arc[i]!;
      const span = wrap(end[0] - start[0]);
      const unwrapped: Position = [start[0] + span, end[1]];
      const low = Math.floor(Math.min(start[0], unwrapped[0]));
      const high = Math.floor(Math.max(start[0], unwrapped[0]));
      for (let degree = low; degree <= high; degree += 1) this.columns[column(degree)]!.push([start, unwrapped]);
    });
  }
}

/** To -180..180, so a segment over the 180th meridian stays short. */
function wrap(degrees: number): number { return degrees - 360 * Math.round(degrees / 360); }
function column(longitude: number): number { return ((Math.floor(longitude) % 360) + 360) % 360; }
