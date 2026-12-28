// The package ships no types and there is no @types package. Only the parts this fixture uses.
declare module 'd3-geo-voronoi' {
  export type LonLat = [number, number];
  export interface Cell<T> {
    type: 'Feature';
    geometry: { type: 'Polygon'; coordinates: LonLat[][] } | { type: 'Sphere' } | null;
    properties: { site: T; sitecoordinates: LonLat; neighbours: number[] };
  }
  export interface GeoVoronoi<T> {
    (data: readonly T[]): GeoVoronoi<T>;
    x(accessor: (d: T) => unknown): GeoVoronoi<T>;
    y(accessor: (d: T) => unknown): GeoVoronoi<T>;
    valid: T[];
    delaunay: { triangles: [number, number, number][]; centers: LonLat[]; edges: [number, number][] };
    polygons(): { type: 'FeatureCollection'; features: Cell<T>[] };
    find(lon: number, lat: number, radius?: number): number | undefined;
  }
  export function geoVoronoi<T = LonLat>(data?: readonly T[]): GeoVoronoi<T>;
  export interface Contour { type: 'MultiPolygon'; coordinates: LonLat[][][]; value: number }
  export interface GeoContour { contour(data: readonly [number, number, number][], threshold: number): Contour }
  export function geoContour(): GeoContour;
}
