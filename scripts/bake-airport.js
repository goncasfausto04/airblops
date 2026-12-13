/**
 * Bakes Lisbon round the airport into client/src/maps/aeroporto/geo-data.js: land use, buildings per hectare,
 * storeys and heights on a grid, and the main roads. The airfield itself is drawn by hand (site.js).
 *
 * Sources (fetched once into a cache folder, see lib/geo-fetch.js):
 *   - OpenStreetMap via the Overpass API: coastline, land use, building centres, main roads, the aerodrome.
 *     © OpenStreetMap contributors, ODbL.
 *   - SRTM 30 m elevations via the OpenTopoData API (public domain).
 *
 * Projection: round the middle of Terminal 1's west face, turned so that runway 02/20 is the game's X axis
 * (+X the real south). Bearings stay true; distances are x SCALE up to 1,200 m, then shrink logarithmically
 * (8 km is about 2,050 m). Heights are x 0.5 about the airfield, which is y = 0.
 *
 * The bake stops with an error if the projection misses the surveyed runway, Terminal 2 or tower, if a built
 * point lies on paving, in the play area or in the river, or if the file is over 60 kB.
 *
 * Usage:  node scripts/bake-airport.js <cache-folder>   (not the bridge's folder: file names repeat)
 * The cache folder keeps the raw downloads (not committed); delete it to refetch.
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIELDS, SCALE, paved } from '../client/src/maps/aeroporto/site.js';
import { CLS, demAt, downloads, raster, rings, waterTest } from './lib/geo-fetch.js';

const CACHE = process.argv[2];
if (!CACHE) { console.error('usage: node scripts/bake-airport.js <cache-folder>'); process.exit(2); }
const OUT = join(dirname(fileURLToPath(import.meta.url)), '../client/src/maps/aeroporto/geo-data.js');
const { overpass, dem } = downloads(CACHE);
const fail = (msg) => { throw new Error('bake: ' + msg); };

// ---------------------------------------------------------------------------
// Projection
// ---------------------------------------------------------------------------
// (metres per degree of latitude here, as in the survey; the bridge's bake uses the round-Earth 111320)
const O = { lat: 38.7721, lon: -9.1312 }, M_LAT = 111132, M_LON = 111320 * Math.cos(O.lat * Math.PI / 180);
const C = 0.922796, S = 0.385288;                  // the runway's direction: 157.3 degrees true is +X
const NEAR = 1200, K = 1300, D1 = NEAR * SCALE;     // true scale to here, logarithmic beyond
const VS = 0.5;
const BBOX = { s: 38.70, w: -9.235, n: 38.85, e: -9.03 };     // detail: land use, buildings, roads, elevations
const WIDE = { s: 38.52, w: -9.40, n: 38.86, e: -8.92 };      // coastline and coarse elevations
const GRID = { a: 24, b: 0.03, extent: 2400 }, ROADS_TO = 1500;

/** Real metres in the game's axes. */
const real = (lat, lon) => { const e = (lon - O.lon) * M_LON, s = (O.lat - lat) * M_LAT; return [-S * e + C * s, -C * e - S * s]; };
function project(lat, lon) {
  const [x, z] = real(lat, lon), r = Math.hypot(x, z);
  const k = r <= NEAR ? SCALE : (D1 + K * Math.log(1 + SCALE * (r - NEAR) / K)) / r;
  return [x * k, z * k];
}
function unproject(x, z) {
  const d = Math.hypot(x, z), k = d <= D1 ? 1 / SCALE : (NEAR + K / SCALE * (Math.exp((d - D1) / K) - 1)) / d;
  const rx = x * k, rz = z * k, e = -S * rx - C * rz, s = C * rx - S * rz;
  return [O.lat - s / M_LAT, O.lon + e / M_LON, k];
}

// ---------------------------------------------------------------------------
// Downloads
// ---------------------------------------------------------------------------
const B = `${BBOX.s},${BBOX.w},${BBOX.n},${BBOX.e}`, BW = `${WIDE.s},${WIDE.w},${WIDE.n},${WIDE.e}`;
const json = async (file, q) => JSON.parse(await overpass(file, q)).elements;
const coast = await json('coast-wide.json', `[timeout:180];way["natural"="coastline"](${BW});out geom;`);
const airport = await json('airport.json', '[timeout:60];(wr["aeroway"="aerodrome"](38.75,-9.16,38.81,-9.11);way["aeroway"="runway"](38.75,-9.16,38.81,-9.11);wr["aeroway"="terminal"](38.75,-9.16,38.81,-9.11);way["building"="control_tower"](38.75,-9.16,38.81,-9.11););out geom;');
const landuse = await json('landuse.json', `[timeout:180];(way["landuse"~"^(residential|industrial|commercial|retail|railway|port|cemetery|military|forest|grass|meadow|recreation_ground|construction|brownfield|farmland|allotments)$"](${B});relation["landuse"~"^(residential|industrial|commercial|retail|port|forest|military|cemetery)$"](${B});way["leisure"~"^(park|garden|golf_course|pitch|stadium)$"](${B});relation["leisure"~"^(park|garden)$"](${B});way["natural"~"^(wood|scrub|grassland|beach|sand|water)$"](${B});relation["natural"~"^(wood|scrub|water)$"](${B}););out geom;`);
const roadWays = await json('roads.json', `[timeout:120];way["highway"~"^(motorway|trunk|primary)$"]["tunnel"!="yes"](${B});out geom;`);
const buildingsCsv = await overpass('buildings.csv', `[out:csv(::lat,::lon,"building:levels","height","building";false)][timeout:300][maxsize:536870912];way["building"](${B});out center;`, true);
const demFine = await dem('dem-airport.json', BBOX.s, BBOX.n, 0.003, BBOX.w, BBOX.e, 0.0035);
const demWide = await dem('dem-wide.json', WIDE.s, WIDE.n, 0.005, WIDE.w, WIDE.e, 0.006);

// ---------------------------------------------------------------------------
// The projection against the survey (docs/superpowers/specs/2026-12-12-airport-site-design.md), in real metres
// ---------------------------------------------------------------------------
const pts = (el) => (el.type === 'node' ? [el] : rings(el).flat()).map((p) => real(p.lat, p.lon));
const box = (ps) => { const x = ps.map((p) => p[0]), z = ps.map((p) => p[1]); return [Math.min(...x), Math.max(...x), Math.min(...z), Math.max(...z)]; };
const near = (what, got, want) => { console.log(what.padEnd(10), got.map(Math.round).join(' ')); if (got.some((v, i) => Math.abs(v - want[i]) > 5)) fail(`${what} is at ${got.map(Math.round)}, surveyed ${want}`); };
const rwy = box(airport.filter((e) => e.tags?.aeroway === 'runway' && /^0?2\/20$/.test(e.tags.ref || '')).flatMap(pts));
near('runway', [rwy[0], rwy[1], (rwy[2] + rwy[3]) / 2], [-2110, 1009, 771]);
near('terminal 2', box(pts(airport.find((e) => e.tags?.name === 'Terminal 2') || fail('no Terminal 2'))), [946, 1098, -19, 197]);
const cab = box(pts(airport.find((e) => e.tags?.building === 'control_tower') || fail('no control tower')));
near('tower', [(cab[0] + cab[1]) / 2, (cab[2] + cab[3]) / 2], [-872, 444]);
for (const [lat, lon] of [[38.72, -9.15], [38.80, -9.20], [38.79, -9.09], [38.7625, -9.1312]]) {
  const [x, z] = project(lat, lon), [rx, rz] = real(lat, lon), [la, lo] = unproject(x, z);
  const off = Math.abs(Math.atan2(x * rz - z * rx, x * rx + z * rz)) * 180 / Math.PI;
  if (off > 0.5 || Math.hypot((la - lat) * M_LAT, (lo - lon) * M_LON) > 1) fail(`projection off at ${lat}, ${lon}`);
}

// ---------------------------------------------------------------------------
// The grid: its lines include the flat fields' edges, so the lawn and the terrain meet on a line
// ---------------------------------------------------------------------------
const isWater = waterTest(coast, WIDE);
const R = raster(BBOX, landuse, buildingsCsv), CELL_HA = R.dLat * M_LAT * R.dLon * M_LON / 10000;
const aero = airport.filter((e) => e.tags?.aeroway === 'aerodrome').flatMap(rings);
const inAero = (lat, lon) => aero.reduce((n, r) => { for (let k = 1; k < r.length; k++) { const a = r[k - 1], b = r[k]; if ((a.lat > lat) !== (b.lat > lat) && a.lon + (lat - a.lat) / (b.lat - a.lat) * (b.lon - a.lon) > lon) n++; } return n; }, 0) % 2 === 1;
const elevation = (lat, lon) => { const la = Math.min(WIDE.n - 1e-4, Math.max(WIDE.s + 1e-4, lat)), lo = Math.min(WIDE.e - 1e-4, Math.max(WIDE.w + 1e-4, lon)); return demAt(demFine, la, lo) ?? demAt(demWide, la, lo) ?? 0; };
const field = elevation(O.lat, O.lon);
const RIVER = -Math.round(field * VS);
console.log('airfield', field.toFixed(0), 'm, river at', RIVER);

function axis(fixed) {
  const line = [0];
  while (line.at(-1) < GRID.extent) line.push(line.at(-1) + GRID.a + GRID.b * line.at(-1));
  const all = [...line.slice(1).map((u) => -u), ...line].map(Math.round);
  // A field's edge replaces the lines closest to it
  return [...all.filter((v) => !fixed.some((f) => Math.abs(f - v) < 0.5 * (GRID.a + GRID.b * Math.abs(v)))), ...fixed].sort((a, b) => a - b);
}
const uniq = (a) => [...new Set(a)];
const xs = axis(uniq(FIELDS.flatMap((f) => [f[0], f[1]]))), zs = axis(uniq(FIELDS.flatMap((f) => [f[2], f[3]])));
const toField = (x, z) => Math.min(...FIELDS.map(([x0, x1, z0, z1]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))));
const ease = (d) => { const t = Math.min(1, d / 160); return t * t * (3 - 2 * t); };
// Mudflats and the far bank's edge are too small for the grid (loose specks): only land joined to the airfield counts
const dry = zs.map((z) => xs.map((x) => { const [lat, lon] = unproject(x, z); return toField(x, z) === 0 || !isWater(lat, lon); }));
const land = zs.map(() => xs.map(() => false)), queue = [[zs.findIndex((z) => z >= 0), xs.findIndex((x) => x >= 0)]];
while (queue.length) { const [j, i] = queue.pop(); if (dry[j]?.[i] && !land[j][i]) { land[j][i] = true; queue.push([j + 1, i], [j - 1, i], [j, i + 1], [j, i - 1]); } }
const n = xs.length * zs.length, hOut = new Uint8Array(n), cOut = new Uint8Array(n), lOut = new Uint8Array(n);
let built = 0;
zs.forEach((z, iz) => xs.forEach((x, ix) => {
  const k = iz * xs.length + ix, [lat, lon, perM] = unproject(x, z), d = toField(x, z);
  const water = !land[iz][ix];
  const rad = Math.max(0, Math.min(6, Math.round(perM * (GRID.a + GRID.b * Math.hypot(x, z)) / 55 / 2)));
  let cls = water ? CLS.water : (R.luAt(lat, lon) || CLS.bare), dens = water ? 0 : R.rasterAvg(R.bCount, lat, lon, rad) / CELL_HA;
  if (!water && (d === 0 || inAero(lat, lon))) { cls = CLS.bare; dens = 0; }
  else if (cls === CLS.bare && dens > 4) cls = CLS.urban;
  const y = water ? RIVER - 4 : Math.max(RIVER + 1, (elevation(lat, lon) - field) * VS) * ease(d);
  hOut[k] = Math.max(0, Math.min(255, Math.round((y + 60) * 2)));
  cOut[k] = (cls << 5) | Math.min(31, Math.round(dens));
  const lv = R.rasterAvg(R.lvSum, lat, lon, rad + 2) / Math.max(1e-6, R.rasterAvg(R.lvN, lat, lon, rad + 2));
  lOut[k] = water ? 0 : Math.min(31, Math.round(lv || 0));
  if (cls === CLS.urban || cls === CLS.industrial) {
    built++;
    if (paved().some((r) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3])) fail(`built point on paving at ${x}, ${z}`);
    if (Math.abs(x) < 60 && Math.abs(z) < 60) fail(`built point in the play area at ${x}, ${z}`);
    if (isWater(lat, lon)) fail(`built point in the river at ${x}, ${z}`);
  }
}));

// ---------------------------------------------------------------------------
// Main roads: ways joined end to end, one line for a road's two carriageways, simplified
// ---------------------------------------------------------------------------
const key = (p) => p.lat.toFixed(6) + ',' + p.lon.toFixed(6);
const chains = [];
for (const big of [true, false]) {
  const left = roadWays.filter((w) => (w.tags.highway !== 'primary') === big).map((w) => w.geometry.slice());
  while (left.length) {
    let line = left.pop();
    for (;;) {
      const k = left.findIndex((w) => key(w[0]) === key(line.at(-1)) || key(w.at(-1)) === key(line[0]));
      if (k < 0) break;
      const w = left.splice(k, 1)[0];
      line = key(w[0]) === key(line.at(-1)) ? [...line, ...w.slice(1)] : [...w, ...line.slice(1)];
    }
    chains.push({ big, line });
  }
}
/** Points every `step` game metres along a line of [lat, lon]. */
function walk(line, step) {
  const out = [];
  for (let k = 1; k < line.length; k++) {
    const a = line[k - 1], b = line[k], [ax, az] = project(a.lat, a.lon), [bx, bz] = project(b.lat, b.lon), m = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let i = k === 1 ? 0 : 1; i <= m; i++) out.push([ax + (bx - ax) * i / m, az + (bz - az) * i / m, a.lat + (b.lat - a.lat) * i / m, a.lon + (b.lon - a.lon) * i / m]);
  }
  return out;
}
function simplify(p, tol) {
  if (p.length < 3) return p;
  const [a, b] = [p[0], p.at(-1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
  let best = 0, at = 0;
  p.forEach((q, i) => { const e = Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) / L; if (e > best) { best = e; at = i; } });
  return best <= tol ? [a, b] : [...simplify(p.slice(0, at + 1), tol).slice(0, -1), ...simplify(p.slice(at), tol)];
}
const roads = [], taken = new Map(), slot = (x, z) => Math.floor(x / 14) + ',' + Math.floor(z / 14);
const isTaken = (x, z) => { const a = Math.floor(x / 14), b = Math.floor(z / 14); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if ((taken.get((a + i) + ',' + (b + j)) || []).some((p) => Math.hypot(p[0] - x, p[1] - z) < 12)) return true; return false; };
chains.map((c) => ({ ...c, p: walk(c.line, 6) })).sort((a, b) => b.big - a.big || b.p.length - a.p.length).forEach(({ big, p }) => {
  let run = [];
  const end = () => {
    if (run.length > 8) {
      run.forEach((q) => { const s = slot(q[0], q[1]); if (!taken.has(s)) taken.set(s, []); taken.get(s).push(q); });
      roads.push([big ? 1 : 0, ...simplify(run, 2.5).flatMap((q) => [Math.round(q[0]), Math.round(q[1])])]);
    }
    run = [];
  };
  p.forEach((q) => { if (Math.hypot(q[0], q[1]) < ROADS_TO && toField(q[0], q[1]) > 8 && !isWater(q[2], q[3]) && !isTaken(q[0], q[1])) run.push(q); else end(); });
  end();
});

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------
const b64 = (a) => Buffer.from(a).toString('base64');
const out = `/**
 * GENERATED by scripts/bake-airport.js: do not edit by hand.
 * Lisbon round the airport, projected into game space (see maps/aeroporto/city.js).
 * Map data © OpenStreetMap contributors (ODbL); elevations from SRTM (via OpenTopoData).
 *
 * Grid: vertex k = iz * xs.length + ix at (xs[ix], zs[iz]); per vertex:
 *   h  (height + 60) * 2, the airfield being 0
 *   c  class << 5 | buildings per hectare (0..31); classes: ${Object.entries(CLS).map(([k, v]) => `${v} ${k}`).join(', ')}
 *   l  mean storeys of tagged buildings nearby (0 = unknown)
 * river: the Tagus's level. roads: [1 motorway or trunk, 0 primary; x, z, x, z, ...]
 */
export const GEO = ${JSON.stringify({ river: RIVER, xs, zs, roads })};
export const GRID_H = '${b64(hOut)}';
export const GRID_C = '${b64(cOut)}';
export const GRID_L = '${b64(lOut)}';
`;
console.log('grid', xs.length, 'x', zs.length, 'built points', built, 'roads', roads.length, 'kB', (out.length / 1024).toFixed(1));
if (out.length > 60 * 1024) fail('the file is over 60 kB');
writeFileSync(OUT, out);
console.log('wrote', OUT);
