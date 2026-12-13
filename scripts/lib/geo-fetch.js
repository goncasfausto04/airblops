/**
 * What the map bakers share (bake-lisbon.js, bake-airport.js): cached downloads from OpenStreetMap (Overpass)
 * and SRTM elevations (OpenTopoData), the river from the coastline, and rasters of land use and buildings.
 *
 * API: downloads(cacheFolder) -> { overpass(file, query, csv), dem(file, ...) }, demAt(grid, lat, lon),
 *      waterTest(coastWays, box, report) -> isWater(lat, lon),
 *      raster(box, landuse, buildingsCsv) -> { dLat, dLon, rows, cols, lu, bCount, lvSum, lvN, rasterAvg, luAt },
 *      CLS (land classes), rings(element), M_LAT (metres per degree of latitude)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const M_LAT = 111320;
export const CLS = { water: 0, bare: 1, park: 2, forest: 3, sand: 4, urban: 5, industrial: 6 };
const PRIORITY = { forest: 5, park: 4, sand: 3, industrial: 2, urban: 1 };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = 'map-backdrop-builder/1.0';
// The main Overpass instance first, then public mirrors (tried in turn when one is busy)
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];

export function downloads(CACHE) {
  mkdirSync(CACHE, { recursive: true });
  async function overpass(file, body, csv = false) {
    const path = join(CACHE, file);
    if (existsSync(path)) return readFileSync(path, 'utf8');
    for (let attempt = 0; attempt < 6; attempt++) {
      const r = await fetch(OVERPASS[attempt % OVERPASS.length], {
        method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent((csv ? '' : '[out:json]') + body)
      });
      const t = await r.text();
      // A busy server may answer 200 with an error page, or with half the data and a remark
      const bad = /^\s*</.test(t) || /"remark":\s*"runtime error/.test(t.slice(-2000));
      if (r.ok && !bad) { writeFileSync(path, t); return t; }
      console.log(file, 'HTTP', r.status, bad ? '(error page)' : '', '- retrying'); await sleep(5000 * (attempt + 1));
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
  return { overpass, dem };
}

/** Elevation from a dem() grid (bilinear), or null outside it. */
export function demAt(g, lat, lon) {
  const fi = (lat - g.lat0) / g.dLat, fj = (lon - g.lon0) / g.dLon;
  if (fi < 0 || fj < 0 || fi > g.rows - 1 || fj > g.cols - 1) return null;
  const i = Math.min(g.rows - 2, Math.floor(fi)), j = Math.min(g.cols - 2, Math.floor(fj)), u = fi - i, v = fj - j;
  const e = (a, b) => g.elev[a * g.cols + b];
  return (e(i, j) * (1 - v) + e(i, j + 1) * v) * (1 - u) + (e(i + 1, j) * (1 - v) + e(i + 1, j + 1) * v) * u;
}
/** The test for water at a point, from the coastline ways of a box. */
export function waterTest(coast, WIDE, report) {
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
  report?.(ups.map((c) => c.lon.toFixed(3) + (c.north ? 'N' : 'S')).join(' '));
  const NB = 600, bucket = Array.from({ length: NB }, () => []);
  const bIdx = (lon) => Math.max(0, Math.min(NB - 1, Math.floor((lon - (WIDE.w - 0.1)) / ((WIDE.e - WIDE.w + 0.2) / NB))));
  segs.forEach((s) => { const a = bIdx(Math.min(s[1], s[3])), b = bIdx(Math.max(s[1], s[3])); for (let k = a; k <= b; k++) bucket[k].push(s); });
  /** Water if a ray going north crosses the coastline an odd number of times (the box's top edge is land). */
  return (lat, lon) => {
    lat = Math.min(WIDE.n - 1e-4, Math.max(WIDE.s + 1e-4, lat)); lon = Math.min(WIDE.e - 1e-4, Math.max(WIDE.w + 1e-4, lon));
    let n = 0;
    for (const [la0, lo0, la1, lo1] of bucket[bIdx(lon)]) {
      if ((lo0 > lon) === (lo1 > lon)) continue;
      const t = (lon - lo0) / (lo1 - lo0), la = la0 + t * (la1 - la0);
      if (la > lat && la < TOP + 1e-3) n++;
    }
    return n % 2 === 1;
  };
}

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
export function rings(el) {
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
/** Land use classes and building counts of a box, in cells of about 55 x 52 m. */
export function raster(BBOX, landuse, buildingsCsv) {
  const R = { dLat: 0.0005, dLon: 0.0006 };
  R.rows = Math.ceil((BBOX.n - BBOX.s) / R.dLat); R.cols = Math.ceil((BBOX.e - BBOX.w) / R.dLon);
  const lu = new Uint8Array(R.rows * R.cols), luP = new Uint8Array(R.rows * R.cols);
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
  return { ...R, lu, bCount, lvSum, lvN, rasterAvg, luAt };
}
