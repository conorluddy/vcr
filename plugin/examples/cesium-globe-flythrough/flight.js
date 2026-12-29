// The plan as plain numbers (degrees, metres, seconds). Shared by the scene and the judge; no Cesium in here.
const RAD = Math.PI / 180;
export const DURATION = 2;
export const START = "2026-06-21T06:00:00Z";
/** Simulated seconds of flight per second of film: the whole flight takes the whole film. */
export const FLIGHT_SECONDS = 43200;
export const FOV_DEGREES = 60;
export const CRUISE_HEIGHT = 11000;
export const LONDON = { name: "London", longitude: -0.4543, latitude: 51.47 };
export const TOKYO = { name: "Tokyo", longitude: 139.7798, latitude: 35.5494 };

const mix = (a, b, u) => a + (b - a) * u;
const smooth = (u) => u * u * (3 - 2 * u);

/** Share of the route flown at film time t. */
export function progressAt(t) {
  return smooth(Math.min(1, Math.max(0, t / DURATION)));
}

/** The camera looks north at a point near the aircraft, from the south: heading, pitch and roll in degrees. */
export function cameraAt(t) {
  const u = progressAt(t);
  const target = spherePoint(LONDON, TOKYO, mix(0.08, 0.92, u));
  const back = mix(24, 30, u);
  const height = mix(5.5e6, 4.2e6, Math.sin(Math.PI * u));
  const R = 6371000;
  const north = R * Math.sin(back * RAD);
  const down = R + height - R * Math.cos(back * RAD);
  return { longitude: target.longitude, latitude: target.latitude - back, height, heading: 0, pitch: -Math.atan2(down, north) / RAD, roll: 0 };
}

/** Point on a sphere, only used to aim the camera. */
function spherePoint(from, to, u) {
  const unit = ({ longitude, latitude }) => [Math.cos(latitude * RAD) * Math.cos(longitude * RAD), Math.cos(latitude * RAD) * Math.sin(longitude * RAD), Math.sin(latitude * RAD)];
  const a = unit(from), b = unit(to);
  const angle = Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
  const [x, y, z] = a.map((value, i) => (value * Math.sin((1 - u) * angle) + b[i] * Math.sin(u * angle)) / Math.sin(angle));
  return { longitude: Math.atan2(y, x) / RAD, latitude: Math.asin(z) / RAD };
}
