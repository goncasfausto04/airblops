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
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CACHE = process.argv[2] || join(process.cwd(), '.geo-cache');
const OUT = join(dirname(fileURLToPath(import.meta.url)), '../client/src/maps/ponte/geo-data.js');
mkdirSync(CACHE, { recursive: true });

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
const M_LAT = 111320;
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = 'map-backdrop-builder/1.0';
// The main Overpass instance first, then public mirrors (tried in turn when one is busy)
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
async function overpass(file, body, csv = false) {
  const path = join(CACHE, file);
  if (existsSync(path)) return readFileSync(path, 'utf8');
  for (let attempt = 0; attempt < 6; attempt++) {
    const r = await fetch(OVERPASS[attempt % OVERPASS.length], {
      method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'data=' + encodeURIComponent((csv ? '' : '[out:json]') + body)
    });
    const t = await r.text();
    if (r.ok) { writeFileSync(path, t); return t; }
    console.log(file, 'HTTP', r.status, '- retrying'); await sleep(5000 * (attempt + 1));
  }
  throw new Error('overpass ' + file);
}
async function dem(file, lat0, lat1, dLat, lon0, lon1, dLon) {
  const path = join(CACHE, file);
  if (existsSync(path)) return JSON.parse(readFileSync(path, 'utf8'));
  const rows = Math.round((lat1 - lat0) / dLat) + 1, cols = Math.round((lon1 - lon0) / dLon) + 1, pts = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) pts.push(`${(lat0 + i * dLat).toFixed(5)},${(lon0 + j * dLon).toFixed(5)}`);
  const elev = [];
  for (let k = 0; k < pts.length; k += 100) {
    for (let attempt = 0; ; attempt++) {
      const r = await fetch('https://api.opentopodata.org/v1/srtm30m?locations=' + pts.slice(k, k + 100).join('|'), { headers: { 'User-Agent': UA } });
      if (r.ok) { (await r.json()).results.forEach((res) => elev.push(res.elevation ?? 0)); break; }
      if (attempt > 5) throw new Error('dem'); await sleep(3000);
    }
    await sleep(1100);
  }
  const g = { lat0, dLat, rows, lon0, dLon, cols, elev };
  writeFileSync(path, JSON.stringify(g));
  return g;
}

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
function demAt(g, lat, lon) {
  const fi = (lat - g.lat0) / g.dLat, fj = (lon - g.lon0) / g.dLon;
  if (fi < 0 || fj < 0 || fi > g.rows - 1 || fj > g.cols - 1) return null;
  const i = Math.min(g.rows - 2, Math.floor(fi)), j = Math.min(g.cols - 2, Math.floor(fj)), u = fi - i, v = fj - j;
  const e = (a, b) => g.elev[a * g.cols + b];
  return (e(i, j) * (1 - v) + e(i, j + 1) * v) * (1 - u) + (e(i + 1, j) * (1 - v) + e(i + 1, j + 1) * v) * u;
}
const clampLat = (lat) => Math.min(WIDE.n - 1e-4, Math.max(WIDE.s + 1e-4, lat));
const clampLon = (lon) => Math.min(WIDE.e - 1e-4, Math.max(WIDE.w + 1e-4, lon));
function elevation(lat, lon) {
  lat = clampLat(lat); lon = clampLon(lon);
  return demAt(demFine, lat, lon) ?? demAt(demCoarse, lat, lon) ?? demAt(demWide, lat, lon) ?? 0;
}

// Coastline segments, bucketed by longitude; land lies on the left of each way.
const segs = [];
coast.forEach((w) => { for (let k = 1; k < w.geometry.length; k++) segs.push([w.geometry[k - 1].lat, w.geometry[k - 1].lon, w.geometry[k].lat, w.geometry[k].lon]); });
// Where the river leaves the box through its top edge, close the water along that edge (just inside it), so a
// ray from the water still crosses an odd number of lines. Land is left of each way: a way crossing the top
// edge northward has water east of the crossing, until the next crossing.
const TOP = WIDE.n - 0.002, ups = [];
segs.forEach(([la0, lo0, la1, lo1]) => { if ((la0 > TOP) !== (la1 > TOP)) ups.push({ lon: lo0 + (TOP - la0) / (la1 - la0) * (lo1 - lo0), north: la1 > la0 }); });
ups.sort((a, b) => a.lon - b.lon);
ups.forEach((c, i) => { if (c.north) segs.push([TOP - 1e-4, c.lon, TOP - 1e-4, i + 1 < ups.length ? ups[i + 1].lon : WIDE.e + 0.1]); });
console.log('top-edge crossings', ups.map((c) => c.lon.toFixed(3) + (c.north ? 'N' : 'S')).join(' '));
const NB = 600, bucket = Array.from({ length: NB }, () => []);
const bIdx = (lon) => Math.max(0, Math.min(NB - 1, Math.floor((lon - (WIDE.w - 0.1)) / ((WIDE.e - WIDE.w + 0.2) / NB))));
segs.forEach((s) => { const a = bIdx(Math.min(s[1], s[3])), b = bIdx(Math.max(s[1], s[3])); for (let k = a; k <= b; k++) bucket[k].push(s); });
/** Water if a ray going north crosses the coastline an odd number of times (the box's top edge is land). */
function isWater(lat, lon) {
  lat = clampLat(lat); lon = clampLon(lon);
  let n = 0;
  for (const [la0, lo0, la1, lo1] of bucket[bIdx(lon)]) {
    if ((lo0 > lon) === (lo1 > lon)) continue;
    const t = (lon - lo0) / (lo1 - lo0), la = la0 + t * (la1 - la0);
    if (la > lat && la < TOP + 1e-3) n++;
  }
  return n % 2 === 1;
}

// ---------------------------------------------------------------------------
// Landuse and building rasters (about 55 x 52 m cells)
// ---------------------------------------------------------------------------
const R = { dLat: 0.0005, dLon: 0.0006 };
R.rows = Math.ceil((BBOX.n - BBOX.s) / R.dLat); R.cols = Math.ceil((BBOX.e - BBOX.w) / R.dLon);
const CLS = { water: 0, bare: 1, park: 2, forest: 3, sand: 4, urban: 5, industrial: 6 };
const PRIORITY = { forest: 5, park: 4, sand: 3, industrial: 2, urban: 1 };
const lu = new Uint8Array(R.rows * R.cols), luP = new Uint8Array(R.rows * R.cols);
function classOf(t) {
  const v = t.landuse, l = t.leisure, n = t.natural;
  if (v === 'forest' || n === 'wood' || n === 'scrub') return 'forest';
  if (['grass', 'meadow', 'recreation_ground', 'cemetery', 'allotments', 'farmland'].includes(v) || ['park', 'garden', 'golf_course', 'pitch', 'stadium'].includes(l) || n === 'grassland') return 'park';
  if (n === 'beach' || n === 'sand') return 'sand';
  if (['industrial', 'railway', 'port', 'military', 'construction', 'brownfield'].includes(v)) return 'industrial';
  if (['residential', 'commercial', 'retail'].includes(v)) return 'urban';
  return null;
}
/** Join a relation's member ways into closed rings (endpoint matching). */
function rings(el) {
  if (el.type === 'way') return el.geometry ? [el.geometry] : [];
  const parts = (el.members || []).filter((m) => m.type === 'way' && m.geometry && m.geometry.length > 1).map((m) => m.geometry.slice());
  const out = [];
  while (parts.length) {
    let ring = parts.shift();
    for (let guard = 0; guard < 500; guard++) {
      const a = ring[0], b = ring[ring.length - 1];
      if (a.lat === b.lat && a.lon === b.lon) break;
      const k = parts.findIndex((p) => (p[0].lat === b.lat && p[0].lon === b.lon) || (p[p.length - 1].lat === b.lat && p[p.length - 1].lon === b.lon));
      if (k < 0) break;
      let p = parts.splice(k, 1)[0];
      if (!(p[0].lat === b.lat && p[0].lon === b.lon)) p = p.reverse();
      ring = ring.concat(p.slice(1));
    }
    out.push(ring);
  }
  return out;
}
/** Even-odd scanline fill of a set of rings into the raster. */
function fill(rs, cls) {
  const pr = PRIORITY[cls], id = CLS[cls];
  let s = 90, n = -90;
  rs.forEach((r) => r.forEach((p) => { s = Math.min(s, p.lat); n = Math.max(n, p.lat); }));
  const i0 = Math.max(0, Math.floor((s - BBOX.s) / R.dLat)), i1 = Math.min(R.rows - 1, Math.ceil((n - BBOX.s) / R.dLat));
  for (let i = i0; i <= i1; i++) {
    const lat = BBOX.s + (i + 0.5) * R.dLat, xs = [];
    rs.forEach((r) => { for (let k = 1; k < r.length; k++) { const a = r[k - 1], b = r[k]; if ((a.lat > lat) !== (b.lat > lat)) xs.push(a.lon + (lat - a.lat) / (b.lat - a.lat) * (b.lon - a.lon)); } });
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const j0 = Math.max(0, Math.ceil((xs[k] - BBOX.w) / R.dLon - 0.5)), j1 = Math.min(R.cols - 1, Math.floor((xs[k + 1] - BBOX.w) / R.dLon - 0.5));
      for (let j = j0; j <= j1; j++) { const c = i * R.cols + j; if (pr > luP[c]) { luP[c] = pr; lu[c] = id; } }
    }
  }
}
landuse.forEach((el) => { const c = classOf(el.tags || {}); if (c) fill(rings(el), c); });

const bCount = new Float32Array(R.rows * R.cols), lvSum = new Float32Array(R.rows * R.cols), lvN = new Float32Array(R.rows * R.cols);
buildingsCsv.trim().split('\n').forEach((line) => {
  const [la, lo, levels, height] = line.split('\t');
  const i = Math.floor((+la - BBOX.s) / R.dLat), j = Math.floor((+lo - BBOX.w) / R.dLon);
  if (i < 0 || j < 0 || i >= R.rows || j >= R.cols) return;
  const c = i * R.cols + j;
  bCount[c]++;
  const lv = parseFloat(levels) || (parseFloat(height) ? parseFloat(height) / 3.2 : 0);
  if (lv > 0 && lv < 40) { lvSum[c] += lv; lvN[c]++; }
});
/** Box-averaged raster value around (lat, lon), radius in cells. */
function rasterAvg(arr, lat, lon, rad, weights) {
  const ci = Math.floor((lat - BBOX.s) / R.dLat), cj = Math.floor((lon - BBOX.w) / R.dLon);
  let sum = 0, n = 0;
  for (let i = ci - rad; i <= ci + rad; i++) for (let j = cj - rad; j <= cj + rad; j++) {
    if (i < 0 || j < 0 || i >= R.rows || j >= R.cols) continue;
    sum += arr[i * R.cols + j]; n += weights ? weights[i * R.cols + j] : 1;
  }
  return n ? sum / n : 0;
}
function luAt(lat, lon) {
  const i = Math.floor((lat - BBOX.s) / R.dLat), j = Math.floor((lon - BBOX.w) / R.dLon);
  if (i < 0 || j < 0 || i >= R.rows || j >= R.cols) return 0;
  return lu[i * R.cols + j];
}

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
