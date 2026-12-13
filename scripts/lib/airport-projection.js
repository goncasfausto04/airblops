/**
 * The airport map's projection, shared by its bakers: round the middle of Terminal 1's west face, turned so that
 * runway 02/20 is the game's X axis (+X the real south). Bearings stay true; distances are x SCALE up to 1,200 m,
 * then shrink logarithmically (8 km is about 2,050 m).
 *
 * API: O, M_LAT, M_LON, real(lat, lon) -> [x, z] in real metres, project(lat, lon) -> [x, z] in the game,
 *      unproject(x, z) -> [lat, lon, real metres per game metre]
 */
import { SCALE } from '../../client/src/maps/aeroporto/site.js';

// (metres per degree of latitude here, as in the survey; the bridge's bake uses the round-Earth 111320)
export const O = { lat: 38.7721, lon: -9.1312 }, M_LAT = 111132, M_LON = 111320 * Math.cos(O.lat * Math.PI / 180);
const C = 0.922796, S = 0.385288;                  // the runway's direction: 157.3 degrees true is +X
const NEAR = 1200, K = 1300, D1 = NEAR * SCALE;     // true scale to here, logarithmic beyond

/** Real metres in the game's axes. */
export const real = (lat, lon) => { const e = (lon - O.lon) * M_LON, s = (O.lat - lat) * M_LAT; return [-S * e + C * s, -C * e - S * s]; };
export function project(lat, lon) {
  const [x, z] = real(lat, lon), r = Math.hypot(x, z);
  const k = r <= NEAR ? SCALE : (D1 + K * Math.log(1 + SCALE * (r - NEAR) / K)) / r;
  return [x * k, z * k];
}
export function unproject(x, z) {
  const d = Math.hypot(x, z), k = d <= D1 ? 1 / SCALE : (NEAR + K / SCALE * (Math.exp((d - D1) / K) - 1)) / d;
  const rx = x * k, rz = z * k, e = -S * rx - C * rz, s = C * rx - S * rz;
  return [O.lat - s / M_LAT, O.lon + e / M_LON, k];
}
