/**
 * Bakes the real geography around the map into client/src/maps/ponte/geo-data.js.
 *
 * Sources (fetched once into a cache folder, see fetch()):
 *   - OpenStreetMap via the Overpass API: coastline, landuse/parks/woods, building
 *     centres (with levels/height where tagged), the bridge, the aqueduct.
 *     © OpenStreetMap contributors, ODbL.
 *   - SRTM 30 m elevations via the OpenTopoData API (public domain).
 *
 * The map is a stretch of the 25 de Abril bridge's deck: the vantage point is the
 * middle of the main span, and the compass is turned so that the bridge runs along
 * the game's X axis (Lisbon toward -X, Almada toward +X). Real positions are projected
 * around it with a log-radial compression: bearings stay true (turned by ROT), distances
 * shrink (the deck itself sits in a clear disc of radius D0, all river). Heights are
 * scaled by VS; the game's y = 0 is the road deck, GEO.drop above the river.
 *
 * Usage:  node scripts/bake-lisbon.js <cache-folder>
 * Each crane in the output is [x, z, x, z]: its foot on the quay, then a point out over the water.
 * The cache folder keeps the raw downloads (not committed); delete it to refetch.
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLS, demAt, downloads, M_LAT, raster, waterTest } from './lib/geo-fetch.js';

const CACHE = process.argv[2] || join(process.cwd(), '.geo-cache');
const OUT = join(dirname(fileURLToPath(import.meta.url)), '../client/src/maps/ponte/geo-data.js');
const { overpass, dem } = downloads(CACHE);

// ---------------------------------------------------------------------------
// Projection (keep in sync with maps/ponte/geo.js, which reads these from the output)
// ---------------------------------------------------------------------------
// The vantage point V (the map's origin) is the middle of the bridge's main span, and ROT turns the compass
// so that the bridge's axis is the game's X axis, Lisbon at -X: over the map's north railing (-Z) you look
// up the river (downtown Lisbon, Cacilhas, Cristo Rei), over the south railing down it (Belém, the sea).
// Both are set from the OSM bridge way once it is loaded (see setProjection()).
let V = null, ROT = 0, M_LON = 0, cosR = 1, sinR = 0;
const PROJ = { D0: 80, K: 560, R0: 1600 };                 // d = D0 + K ln(1 + r / R0)
const VS = 0.5;                                            // vertical scale
const DECK_REAL = 70;                                      // the road deck's height above the river (metres)
const GRID = { a: 8, b: 0.035, extent: 1500 };             // terrain grid spacing a + b|u| (game metres)
const BBOX = { s: 38.645, w: -9.27, n: 38.785, e: -9.07 };   // detail: landuse, buildings, fine elevations
const WIDE = { s: 38.52, w: -9.40, n: 38.86, e: -8.92 };      // coastline and coarse elevations (the grid's whole reach)

function setProjection(v, axisBearing) {
  V = v; M_LON = 111320 * Math.cos(V.lat * Math.PI / 180);
  ROT = 1.5 * Math.PI - axisBearing;                      // the bridge's north end (real bearing axisBearing) -> game west (-X)
  cosR = Math.cos(ROT); sinR = Math.sin(ROT);
}
export function project(lat, lon) {
  const e = (lon - V.lon) * M_LON, n = (lat - V.lat) * M_LAT, r = Math.hypot(e, n);
  if (r < 1e-6) return [0, 0];
  const d = PROJ.D0 + PROJ.K * Math.log(1 + r / PROJ.R0);
  const gx = (e * cosR + n * sinR) / r, gn = (n * cosR - e * sinR) / r;   // unit vector, game east and north
  return [gx * d, -gn * d];
}
function unproject(x, z) {
  const d = Math.hypot(x, z);
  if (d <= PROJ.D0) return [V.lat, V.lon];
  const r = PROJ.R0 * (Math.exp((d - PROJ.D0) / PROJ.K) - 1);
  const gx = x / d, gn = -z / d, e = gx * cosR - gn * sinR, n = gx * sinR + gn * cosR;
  return [V.lat + n * r / M_LAT, V.lon + e * r / M_LON];
}

// ---------------------------------------------------------------------------
// Downloads
// ---------------------------------------------------------------------------
const B = `${BBOX.s},${BBOX.w},${BBOX.n},${BBOX.e}`;
const BW = `${WIDE.s},${WIDE.w},${WIDE.n},${WIDE.e}`;
const coast = JSON.parse(await overpass('coast-wide.json', `[timeout:180];way["natural"="coastline"](${BW});out geom;`)).elements;
const landuse = JSON.parse(await overpass('landuse.json', `[timeout:180];(way["landuse"~"^(residential|industrial|commercial|retail|railway|port|cemetery|military|forest|grass|meadow|recreation_ground|construction|brownfield|farmland|allotments)$"](${B});relation["landuse"~"^(residential|industrial|commercial|retail|port|forest|military|cemetery)$"](${B});way["leisure"~"^(park|garden|golf_course|pitch|stadium)$"](${B});relation["leisure"~"^(park|garden)$"](${B});way["natural"~"^(wood|scrub|grassland|beach|sand|water)$"](${B});relation["natural"~"^(wood|scrub|water)$"](${B}););out geom;`)).elements;
const buildingsCsv = await overpass('buildings.csv', `[out:csv(::lat,::lon,"building:levels","height","building";false)][timeout:300][maxsize:536870912];way["building"](${B});out center;`, true);
const bridgeWays = JSON.parse(await overpass('bridge.json', `[timeout:60];(way["name"="Ponte 25 de Abril"](${B});way["bridge:name"="Ponte 25 de Abril"](${B});way["man_made"="bridge"]["name"~"25 de Abril"](${B}););out geom;`)).elements;
const aqueductWays = JSON.parse(await overpass('aqueduct.json', `[timeout:60];(way["name"~"Aqueduto das .guas Livres"](${B});way["man_made"="aqueduct"](38.70,-9.20,38.75,-9.14););out geom;`)).elements;
const demCoarse = await dem('dem-coarse.json', 38.645, 38.785, 0.0025, -9.27, -9.07, 0.003);
const demFine = await dem('dem-fine.json', 38.670, 38.702, 0.001, -9.19, -9.13, 0.0012);
const demWide = await dem('dem-wide.json', WIDE.s, WIDE.n, 0.005, WIDE.w, WIDE.e, 0.006);

// Bridge: the deck's axis from the OSM viaduct way (north end at Alcântara, south end at Pragal).
// The main span (1013 m) is centred at 0.664 of the way from the north end; side spans are 483 m.
const deck = bridgeWays.find((w) => w.id === 10073105) || bridgeWays.find((w) => w.tags?.['bridge:structure'] === 'suspension' && w.geometry?.length > 10);
const nEnd = deck.geometry[0], sEnd = deck.geometry[deck.geometry.length - 1];
const mLon0 = 111320 * Math.cos(sEnd.lat * Math.PI / 180);
const len = Math.hypot((nEnd.lat - sEnd.lat) * M_LAT, (nEnd.lon - sEnd.lon) * mLon0);
const along = (s) => { const t = s / len; return [sEnd.lat + (nEnd.lat - sEnd.lat) * t, sEnd.lon + (nEnd.lon - sEnd.lon) * t]; };
const mid = (1 - 0.664) * len;
const [vLat, vLon] = along(mid);
setProjection({ lat: +vLat.toFixed(6), lon: +vLon.toFixed(6) }, Math.atan2((nEnd.lon - sEnd.lon) * mLon0, (nEnd.lat - sEnd.lat) * M_LAT));
console.log('vantage', V, 'rot', (ROT * 180 / Math.PI).toFixed(2));

// ---------------------------------------------------------------------------
// Elevation and water
// ---------------------------------------------------------------------------
const clampLat = (lat) => Math.min(WIDE.n - 1e-4, Math.max(WIDE.s + 1e-4, lat));
const clampLon = (lon) => Math.min(WIDE.e - 1e-4, Math.max(WIDE.w + 1e-4, lon));
function elevation(lat, lon) {
  lat = clampLat(lat); lon = clampLon(lon);
  return demAt(demFine, lat, lon) ?? demAt(demCoarse, lat, lon) ?? demAt(demWide, lat, lon) ?? 0;
}

const isWater = waterTest(coast, WIDE, (ups) => console.log('top-edge crossings', ups));

// ---------------------------------------------------------------------------
// Landuse and building rasters (about 55 x 52 m cells)
// ---------------------------------------------------------------------------
const R = raster(BBOX, landuse, buildingsCsv), { bCount, lvSum, lvN, rasterAvg, luAt } = R;

// ---------------------------------------------------------------------------
// Terrain grid in game space
// ---------------------------------------------------------------------------
const axis = [0];
while (axis[axis.length - 1] < GRID.extent) { const u = axis[axis.length - 1]; axis.push(Math.round((u + GRID.a + GRID.b * u) * 10) / 10); }
const coords = [...axis.slice(1).reverse().map((u) => -u), ...axis];
const N = coords.length;
const hOut = new Uint8Array(N * N), cOut = new Uint8Array(N * N), lOut = new Uint8Array(N * N);
for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
  const x = coords[ix], z = coords[iz], k = iz * N + ix;
  const [lat, lon] = unproject(x, z);
  const water = isWater(lat, lon);
  // real metres per game metre here (radial), to size the sampling footprint
  const d = Math.hypot(x, z), r = PROJ.R0 * (Math.exp((d - PROJ.D0) / PROJ.K) - 1);
  const rad = Math.max(0, Math.min(6, Math.round((r / Math.max(d, 1)) * 0.6)));
  const h = water ? -1 : Math.max(0.7, elevation(lat, lon) * VS);
  let cls = water ? CLS.water : (luAt(lat, lon) || CLS.bare);
  const bph = rasterAvg(bCount, lat, lon, rad) / (R.dLat * M_LAT * R.dLon * M_LON / 10000);   // buildings per hectare
  if (!water && cls === CLS.bare && bph > 6) cls = CLS.urban;
  hOut[k] = h < 0 ? 255 : Math.min(254, Math.round(h * 2));
  const dens = Math.min(31, Math.round(bph));
  cOut[k] = (cls << 5) | (water ? 0 : dens);
  const lv = rasterAvg(lvSum, lat, lon, rad + 2) / Math.max(1e-6, rasterAvg(lvN, lat, lon, rad + 2));
  lOut[k] = water ? 0 : Math.min(31, Math.round(lv || 0));
}

// ---------------------------------------------------------------------------
// Landmarks (real coordinates from OSM; projected here)
// ---------------------------------------------------------------------------
const LANDMARKS = {
  castle: [38.71393, -9.13349], se: [38.70982, -9.13259], panteao: [38.71498, -9.12468], saoVicente: [38.71473, -9.12748],
  graca: [38.71639, -9.13095], estrela: [38.71317, -9.16055], saoBento: [38.71266, -9.15390], praca: [38.70761, -9.13655],
  arco: [38.70838, -9.13674], santaJusta: [38.71212, -9.13938], amoreiras: [38.72215, -9.16094], monsantoMast: [38.72721, -9.18908],
  jeronimos: [38.69724, -9.20507], padrao: [38.69360, -9.20570], belem: [38.69160, -9.21592], maat: [38.69594, -9.19362],
  ajuda: [38.70747, -9.19776], vascoDaGama: [38.77474, -9.09129], cruise: [38.71150, -9.12350], caisSodre: [38.70568, -9.14355],
  cacilhas: [38.68807, -9.14636], cristoRei: [38.67860, -9.17134], lisnave: [38.68072, -9.14833], marques: [38.72530, -9.15002]
};
// Each mark: [x, z, north x, north z, game metres per real metre north, ... east] (the projection skews directions)
const marks = {};
Object.entries(LANDMARKS).forEach(([k, [lat, lon]]) => {
  const [x, z] = project(lat, lon), [xn, zn] = project(lat + 50 / M_LAT, lon), [xe, ze] = project(lat, lon + 50 / M_LON);
  const ln = Math.hypot(xn - x, zn - z), le = Math.hypot(xe - x, ze - z);
  marks[k] = [x, z, (xn - x) / ln, (zn - z) / ln, ln / 50, le / 50].map((v, i) => +v.toFixed(i < 2 ? 1 : 3));
});

// Bridge points along the axis (they project onto the game's X axis)
const bridgePts = { sEnd: 0, sAnchor: mid - 506.5 - 483, sTower: mid - 506.5, nTower: mid + 506.5, nAnchor: mid + 506.5 + 483, nEnd: len };
const bridge = {};
Object.entries(bridgePts).forEach(([k, s]) => { const [x, z] = project(...along(s)); bridge[k] = [+x.toFixed(1), +z.toFixed(1)]; });

// Aqueduct arches over the Alcântara valley: the ends of the arcade (from the OSM ways of the aqueduct)
const aqEnds = [aqueductWays.find((w) => w.id === 383804548)?.geometry.at(-1) ?? { lat: 38.73367, lon: -9.17241 }, { lat: 38.72679, lon: -9.16666 }];
const aqueduct = aqEnds.map((p) => project(p.lat, p.lon).map((v) => +v.toFixed(1)));

// Alcântara container terminal: ship-to-shore cranes on the quay east of the bridge (not in OSM), snapped to the shore
const shoreLat = (lon) => { let lat = 38.690; while (lat < 38.72 && isWater(lat, lon)) lat += 0.00005; return lat; };
const cranes = [-9.1712, -9.1698, -9.1684, -9.1670].map((lon) => { const lat = shoreLat(lon) + 12 / M_LAT; return [...project(lat, lon), ...project(lat - 60 / M_LAT, lon)].map((v) => +v.toFixed(1)); });

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------
const b64 = (a) => Buffer.from(a).toString('base64');
const out = `/**
 * GENERATED by scripts/bake-lisbon.js: do not edit by hand.
 * Real geography around the map, projected into game space (see maps/ponte/geo.js).
 * Map data © OpenStreetMap contributors (ODbL); elevations from SRTM (via OpenTopoData).
 *
 * Grid: vertex coordinates GEO.coords (the same for x and z); per vertex (row-major, z then x):
 *   h  height in half metres (255 = water)
 *   c  class << 5 | buildings per hectare (0..31); classes: ${Object.entries(CLS).map(([k, v]) => `${v} ${k}`).join(', ')}
 *   l  mean storeys of tagged buildings nearby (0 = unknown)
 */
export const GEO = ${JSON.stringify({ vantage: V, proj: PROJ, rot: ROT, vs: VS, drop: DECK_REAL * VS, coords, marks, bridge, aqueduct, cranes }, null, 0)};
export const GRID_H = '${b64(hOut)}';
export const GRID_C = '${b64(cOut)}';
export const GRID_L = '${b64(lOut)}';
`;
writeFileSync(OUT, out);
console.log('wrote', OUT, (out.length / 1024).toFixed(1), 'kB; grid', N, 'x', N);
console.log('bridge', bridge, 'length', len.toFixed(0));
console.log('marks', marks);
