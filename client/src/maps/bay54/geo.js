/**
 * Real geography around the map (backdrop), decoded from geo-data.js, which
 * scripts/bake-lisbon.js generates from OpenStreetMap and SRTM data.
 *
 * The scene is the view from a point in the Tagus off the Almada bank, below
 * Cristo Rei and about a kilometre east of the bridge: real positions are
 * projected around it with a log-radial compression (bearings are true but
 * turned by GEO.rot, so that the bridge lies beyond the map's north fence;
 * distances shrink, and the map sits in a clear disc of radius proj.D0), and
 * heights are scaled by GEO.vs.
 *
 * API: GEO (marks, bridge, aqueduct, cranes, platform, ...), CLS (terrain classes),
 *      grid() -> { coords, n, h, c, l }   (vertex k = iz * n + ix; see geo-data.js)
 *      vertexHeight(k), groundAt(x, z), cellAt(x, z) -> { cls, dens, levels } of the nearest vertex
 *      lisbonSide(x, z): true on the Lisbon (north) bank, false on the Almada (south) bank
 *      WATER_Y (river level), SEABED
 */
import { GEO, GRID_C, GRID_H, GRID_L } from './geo-data.js';

export { GEO };
export const CLS = { water: 0, bare: 1, park: 2, forest: 3, sand: 4, urban: 5, industrial: 6, platform: 7 };
export const WATER_Y = -1.6, SEABED = -7;

/** Which bank a point is on: seen from the vantage point, the river runs from real bearing 255° (west,
 *  past the bridge) to 75° (the narrows at Cacilhas), with Lisbon on the north side of that line. */
export function lisbonSide(x, z) {
  const real = ((Math.atan2(x, -z) - GEO.rot) * 180 / Math.PI + 720) % 360;
  return real > 255 || real < 75;
}

function decode(s) {
  const bin = atob(s), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

let cache = null;
export function grid() {
  if (cache) return cache;
  const coords = GEO.coords;
  cache = { coords, n: coords.length, h: decode(GRID_H), c: decode(GRID_C), l: decode(GRID_L) };
  return cache;
}

export function vertexHeight(k) {
  const v = grid().h[k];
  return v === 255 ? SEABED : v / 2;
}

/** Index of the grid line at or below v (clamped). */
function lineBelow(coords, v) {
  let lo = 0, hi = coords.length - 2;
  if (v <= coords[0]) return 0;
  if (v >= coords[hi + 1]) return hi;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (coords[m] <= v) lo = m; else hi = m - 1; }
  return lo;
}

/** Terrain height at (x, z), bilinear between grid vertices (seabed under the river). */
export function groundAt(x, z) {
  const { coords, n } = grid();
  const ix = lineBelow(coords, x), iz = lineBelow(coords, z);
  const u = Math.min(1, Math.max(0, (x - coords[ix]) / (coords[ix + 1] - coords[ix])));
  const v = Math.min(1, Math.max(0, (z - coords[iz]) / (coords[iz + 1] - coords[iz])));
  const h = (i, j) => vertexHeight(j * n + i);
  return (h(ix, iz) * (1 - u) + h(ix + 1, iz) * u) * (1 - v) + (h(ix, iz + 1) * (1 - u) + h(ix + 1, iz + 1) * u) * v;
}

/** Class, buildings per hectare and mean storeys at the vertex nearest to (x, z). */
export function cellAt(x, z) {
  const { coords, n, c, l } = grid();
  let ix = lineBelow(coords, x), iz = lineBelow(coords, z);
  if (x - coords[ix] > coords[ix + 1] - x) ix++;
  if (z - coords[iz] > coords[iz + 1] - z) iz++;
  const k = iz * n + ix;
  return { cls: c[k] >> 5, dens: c[k] & 31, levels: l[k] };
}
