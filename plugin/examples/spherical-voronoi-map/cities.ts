// Typed by hand to about 0.1 degree, [longitude, latitude]. Several sit near the antimeridian or a pole.
import type { LonLat } from 'd3-geo-voronoi';

export interface Site { name: string; at: LonLat }
const list = (rows: [string, number, number][]): Site[] => rows.map(([name, lon, lat]) => ({ name, at: [lon, lat] }));

export const CITIES = list([
  ['Dublin', -6.3, 53.3], ['Reykjavik', -21.9, 64.1], ['Madrid', -3.7, 40.4], ['Rome', 12.5, 41.9],
  ['Stockholm', 18.1, 59.3], ['Istanbul', 29.0, 41.0], ['Moscow', 37.6, 55.8], ['Longyearbyen', 15.6, 78.2],
  ['Cairo', 31.2, 30.0], ['Lagos', 3.4, 6.5], ['Dakar', -17.5, 14.7], ['Nairobi', 36.8, -1.3],
  ['Kinshasa', 15.3, -4.3], ['Cape Town', 18.4, -33.9], ['Antananarivo', 47.5, -18.9], ['Dubai', 55.3, 25.2],
  ['Mumbai', 72.9, 19.1], ['Colombo', 79.9, 6.9], ['Tashkent', 69.2, 41.3], ['Novosibirsk', 82.9, 55.0],
  ['Beijing', 116.4, 39.9], ['Tokyo', 139.7, 35.7], ['Bangkok', 100.5, 13.8], ['Singapore', 103.8, 1.4],
  ['Manila', 121.0, 14.6], ['Yakutsk', 129.7, 62.0], ['Anadyr', 177.5, 64.7], ['Perth', 115.9, -32.0],
  ['Darwin', 130.8, -12.5], ['Sydney', 151.2, -33.9], ['Auckland', 174.8, -36.8], ['Suva', 178.4, -18.1],
  ['Apia', -171.8, -13.8], ['Honolulu', -157.9, 21.3], ['Papeete', -149.6, -17.5], ['Anchorage', -149.9, 61.2],
  ['Vancouver', -123.1, 49.3], ['Los Angeles', -118.2, 34.1], ['Mexico City', -99.1, 19.4], ['Chicago', -87.6, 41.9],
  ['New York', -74.0, 40.7], ['Nuuk', -51.7, 64.2], ['Havana', -82.4, 23.1], ['Bogota', -74.1, 4.7],
  ['Lima', -77.0, -12.0], ['Sao Paulo', -46.6, -23.6], ['Buenos Aires', -58.4, -34.6], ['Ushuaia', -68.3, -54.8],
  ['McMurdo Station', 166.7, -77.8], ['South Pole Station', 0, -90],
]);

export const EUROPE = list([
  ['Dublin', -6.3, 53.3], ['London', -0.1, 51.5], ['Paris', 2.4, 48.9], ['Madrid', -3.7, 40.4], ['Lisbon', -9.1, 38.7],
  ['Rome', 12.5, 41.9], ['Berlin', 13.4, 52.5], ['Vienna', 16.4, 48.2], ['Warsaw', 21.0, 52.2], ['Oslo', 10.8, 59.9],
  ['Stockholm', 18.1, 59.3], ['Helsinki', 24.9, 60.2], ['Athens', 23.7, 38.0], ['Kyiv', 30.5, 50.5],
]);

export const IRELAND = list([
  ['Dublin', -6.26, 53.35], ['Cork', -8.47, 51.9], ['Limerick', -8.63, 52.66], ['Galway', -9.05, 53.27],
  ['Waterford', -7.11, 52.26], ['Sligo', -8.47, 54.27], ['Belfast', -5.93, 54.6], ['Derry', -7.31, 55.0], ['Athlone', -7.94, 53.42],
]);
