// The judge: WGS84 and camera maths written from the formulae, without Cesium.
export interface Place { longitude: number; latitude: number; height?: number }
export interface View { longitude: number; latitude: number; height: number; heading: number; pitch: number; roll: number }
export type Vector = [number, number, number];
export type Point = [x: number, y: number];

const A = 6378137;
const F = 1 / 298.257223563;
const B = A * (1 - F);
const E2 = F * (2 - F);
const RAD = Math.PI / 180;

const dot = (a: Vector, b: Vector): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a: Vector, b: Vector, scale = 1): Vector => [a[0] + b[0] * scale, a[1] + b[1] * scale, a[2] + b[2] * scale];
const combine = (a: Vector, s: number, b: Vector, t: number): Vector => [a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t];

export function surfaceNormal({ longitude, latitude }: Place): Vector {
  return [Math.cos(latitude * RAD) * Math.cos(longitude * RAD), Math.cos(latitude * RAD) * Math.sin(longitude * RAD), Math.sin(latitude * RAD)];
}

export function toEarthCentred(place: Place): Vector {
  const height = place.height ?? 0;
  const normal = surfaceNormal(place);
  const radius = A / Math.sqrt(1 - E2 * normal[2] ** 2);
  return [(radius + height) * normal[0], (radius + height) * normal[1], (radius * (1 - E2) + height) * normal[2]];
}

/** Pinhole camera at a geodetic position; heading clockwise from north, pitch up from level, roll clockwise. Field of view spans the longer side. */
export class Camera {
  readonly position: Vector;
  private readonly forward: Vector;
  private readonly right: Vector;
  private readonly up: Vector;
  private readonly focal: number;

  constructor(view: View, private readonly width: number, private readonly height: number, fovDegrees: number) {
    const longitude = view.longitude * RAD;
    const latitude = view.latitude * RAD;
    const east: Vector = [-Math.sin(longitude), Math.cos(longitude), 0];
    const north: Vector = [-Math.sin(latitude) * Math.cos(longitude), -Math.sin(latitude) * Math.sin(longitude), Math.cos(latitude)];
    const zenith = surfaceNormal(view);
    const [heading, pitch, roll] = [view.heading * RAD, view.pitch * RAD, view.roll * RAD];
    const level = combine(north, Math.cos(heading), east, Math.sin(heading));
    const side = combine(east, Math.cos(heading), north, -Math.sin(heading));
    this.position = toEarthCentred(view);
    this.forward = combine(level, Math.cos(pitch), zenith, Math.sin(pitch));
    const top = combine(zenith, Math.cos(pitch), level, -Math.sin(pitch));
    this.right = combine(side, Math.cos(roll), top, -Math.sin(roll));
    this.up = combine(top, Math.cos(roll), side, Math.sin(roll));
    this.focal = Math.max(width, height) / 2 / Math.tan((fovDegrees * RAD) / 2);
  }

  /** Pixel position, or null behind the camera. */
  project(point: Vector): Point | null {
    const ray = add(point, this.position, -1);
    const depth = dot(ray, this.forward);
    if (depth <= 0) return null;
    return [this.width / 2 + (this.focal * dot(ray, this.right)) / depth, this.height / 2 - (this.focal * dot(ray, this.up)) / depth];
  }

  /** Whether the line from the camera to the point misses the solid ellipsoid. */
  sees(point: Vector): boolean {
    const ray = add(point, this.position, -1);
    const hit = nearestHit(this.position, ray);
    return hit === null || hit > 1 - 1e-7;
  }

  /** Degrees by which a surface place is inside (+) or beyond (-) the horizon. */
  degreesInsideHorizon(place: Place): number {
    const normal = surfaceNormal(place);
    const ray = add(this.position, toEarthCentred(place), -1);
    return Math.asin(dot(normal, ray) / Math.hypot(...ray)) / RAD;
  }

  /** Geodetic place on the ellipsoid under a pixel position, or null in the sky. */
  unproject([x, y]: Point): Place | null {
    const ray = add(combine(this.right, (x - this.width / 2) / this.focal, this.up, (this.height / 2 - y) / this.focal), this.forward);
    const hit = nearestHit(this.position, ray);
    if (hit === null || hit < 0) return null;
    const [px, py, pz] = add(this.position, ray, hit);
    return { longitude: Math.atan2(py, px) / RAD, latitude: Math.atan2(pz, Math.hypot(px, py) * (1 - E2)) / RAD };
  }
}

function nearestHit(origin: Vector, ray: Vector): number | null {
  const o: Vector = [origin[0] / A, origin[1] / A, origin[2] / B];
  const d: Vector = [ray[0] / A, ray[1] / A, ray[2] / B];
  const a = dot(d, d);
  const b = dot(o, d);
  const root = b * b - a * (dot(o, o) - 1);
  return root < 0 ? null : (-b - Math.sqrt(root)) / a;
}

/** Vincenty inverse: distance in metres and starting azimuth in degrees. */
export function inverse(from: Place, to: Place): { distance: number; azimuth: number } {
  const L = (to.longitude - from.longitude) * RAD;
  const U1 = Math.atan((1 - F) * Math.tan(from.latitude * RAD));
  const U2 = Math.atan((1 - F) * Math.tan(to.latitude * RAD));
  let lambda = L;
  for (let i = 0; i < 200; i += 1) {
    const x = Math.cos(U2) * Math.sin(lambda);
    const y = Math.cos(U1) * Math.sin(U2) - Math.sin(U1) * Math.cos(U2) * Math.cos(lambda);
    const sinSigma = Math.hypot(x, y);
    const cosSigma = Math.sin(U1) * Math.sin(U2) + Math.cos(U1) * Math.cos(U2) * Math.cos(lambda);
    const sigma = Math.atan2(sinSigma, cosSigma);
    const sinAlpha = (Math.cos(U1) * Math.cos(U2) * Math.sin(lambda)) / sinSigma;
    const cos2Alpha = 1 - sinAlpha ** 2;
    const cos2m = cos2Alpha === 0 ? 0 : cosSigma - (2 * Math.sin(U1) * Math.sin(U2)) / cos2Alpha;
    const next = L + longitudeCorrection(sinAlpha, cos2Alpha, sigma, cos2m);
    if (Math.abs(next - lambda) < 1e-13) {
      const [scale, series] = seriesFor(cos2Alpha);
      return { distance: B * scale * (sigma - sigmaCorrection(series, sigma, cos2m)), azimuth: Math.atan2(x, y) / RAD };
    }
    lambda = next;
  }
  throw new Error("Vincenty inverse did not converge");
}

/** Vincenty direct: the place a distance along a geodesic. */
export function direct(from: Place, azimuthDegrees: number, distance: number): Place {
  const azimuth = azimuthDegrees * RAD;
  const U1 = Math.atan((1 - F) * Math.tan(from.latitude * RAD));
  const sigma1 = Math.atan2(Math.tan(U1), Math.cos(azimuth));
  const sinAlpha = Math.cos(U1) * Math.sin(azimuth);
  const cos2Alpha = 1 - sinAlpha ** 2;
  const [scale, series] = seriesFor(cos2Alpha);
  let sigma = distance / (B * scale);
  for (let i = 0; i < 100; i += 1) sigma = distance / (B * scale) + sigmaCorrection(series, sigma, Math.cos(2 * sigma1 + sigma));
  const cos2m = Math.cos(2 * sigma1 + sigma);
  const x = Math.sin(U1) * Math.sin(sigma) - Math.cos(U1) * Math.cos(sigma) * Math.cos(azimuth);
  const latitude = Math.atan2(Math.sin(U1) * Math.cos(sigma) + Math.cos(U1) * Math.sin(sigma) * Math.cos(azimuth), (1 - F) * Math.hypot(sinAlpha, x));
  const lambda = Math.atan2(Math.sin(sigma) * Math.sin(azimuth), Math.cos(U1) * Math.cos(sigma) - Math.sin(U1) * Math.sin(sigma) * Math.cos(azimuth));
  return { latitude: latitude / RAD, longitude: from.longitude + (lambda - longitudeCorrection(sinAlpha, cos2Alpha, sigma, cos2m)) / RAD };
}

/** Points along the line of constant bearing, from the ellipsoid's isometric latitude. */
export function rhumbLine(from: Place, to: Place, count: number): Place[] {
  const e = Math.sqrt(E2);
  const isometric = (latitude: number): number => Math.atanh(Math.sin(latitude * RAD)) - e * Math.atanh(e * Math.sin(latitude * RAD));
  const start = isometric(from.latitude);
  const slope = (to.longitude - from.longitude) / (isometric(to.latitude) - start);
  return Array.from({ length: count + 1 }, (_, i) => {
    const latitude = from.latitude + ((to.latitude - from.latitude) * i) / count;
    return { latitude, longitude: from.longitude + slope * (isometric(latitude) - start) };
  });
}

function seriesFor(cos2Alpha: number): [scale: number, series: number] {
  const u2 = (cos2Alpha * (A * A - B * B)) / (B * B);
  return [1 + (u2 / 16384) * (4096 + u2 * (-768 + u2 * (320 - 175 * u2))), (u2 / 1024) * (256 + u2 * (-128 + u2 * (74 - 47 * u2)))];
}

function sigmaCorrection(series: number, sigma: number, cos2m: number): number {
  const sin = Math.sin(sigma);
  return series * sin * (cos2m + (series / 4) * (Math.cos(sigma) * (-1 + 2 * cos2m ** 2) - (series / 6) * cos2m * (-3 + 4 * sin ** 2) * (-3 + 4 * cos2m ** 2)));
}

function longitudeCorrection(sinAlpha: number, cos2Alpha: number, sigma: number, cos2m: number): number {
  const c = (F / 16) * cos2Alpha * (4 + F * (4 - 3 * cos2Alpha));
  return (1 - c) * F * sinAlpha * (sigma + c * Math.sin(sigma) * (cos2m + c * Math.cos(sigma) * (-1 + 2 * cos2m ** 2)));
}
