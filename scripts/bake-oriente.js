/**
 * Bakes what stands round Oriente station into client/src/maps/oriente/city-data.js: the real buildings (outline, height,
 * kind), the streets, grass and trees by the station, the river's bank and the land rising to the west. city.js draws it
 * (landmarks.js draws what has a shape of its own).
 *
 * Sources: OpenStreetMap via the Overpass API (© OpenStreetMap contributors, ODbL) and SRTM heights via Open Topo Data,
 * fetched once into a cache folder. Everything is at its real size and place (x along the tracks, +X the real south).
 * Kept: buildings whose roof shows, over the ones before them, to somebody on the platforms, on the footbridge or behind
 * the results camera. The office and AURA hide things too, but aren't written: office.js draws them.
 *
 * Usage:  node scripts/bake-oriente.js <cache-folder>
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AIRBUS, AURA } from '../client/src/maps/oriente/layout.js';
import { demAt, downloads, M_LAT, rings } from './lib/geo-fetch.js';

const CACHE = process.argv[2];
if (!CACHE) { console.error('usage: node scripts/bake-oriente.js <cache-folder>'); process.exit(2); }
const OUT = join(dirname(fileURLToPath(import.meta.url)), '../client/src/maps/oriente/city-data.js');
const fail = (why) => { throw new Error('bake: ' + why); };

// ---- The map's axes: turned so the tracks run along x, moved so the middle of the platforms is (0, 0) ----
const LAT = 38.7675, LON = -9.0988, M_LON = M_LAT * Math.cos(LAT * Math.PI / 180), TURN = -1.6434176259004012, AT = [33.681468828, -17.728412576];
const COS = Math.cos(TURN), SIN = Math.sin(TURN);
const project = ({ lat, lon }) => { const e = (lon - LON) * M_LON, s = (LAT - lat) * M_LAT; return [COS * e - SIN * s + AT[0], SIN * e + COS * s + AT[1]]; };
const unproject = (x, z) => { const a = x - AT[0], b = z - AT[1]; return [LAT - (COS * b - SIN * a) / M_LAT, LON + (COS * a + SIN * b) / M_LON]; };

const STREET = -9, STOREY = 3.4, REACH = 1400, PAINT = 320;   // PAINT: how far out the streets are painted (city-kit.js PAINT)
const VIADUCT = [-34, 46], NEAR_TRACKS = (x, z) => Math.abs(x) < 720 && z > -34 && z < 50;
const { overpass, dem } = downloads(CACHE);
const box = '(38.7538,-9.1130,38.7830,-9.0900)', ask = async (file, body) => JSON.parse(await overpass(file, `[timeout:120];(${body});out body geom;`)).elements;
const outer = (el) => rings(el).map((r) => r.filter(Boolean).map(project)).sort((a, b) => area(b) - area(a))[0];
const area = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const middle = (p) => [0, 1].map((k) => (Math.min(...p.map((q) => q[k])) + Math.max(...p.map((q) => q[k]))) / 2);
const inside = (p, [x, z]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return (a[1] > z) !== (b[1] > z) && x < a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) ? !s : s; }, false);
/** Fewer points: those within `off` metres of a straight line go (Douglas-Peucker). */
function simple(p, off) {
  if (p.length < 3) return p;
  const [a, b] = [p[0], p[p.length - 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let far = 0, k = 0;
  p.forEach((q, i) => { const d = L ? Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / L : Math.hypot(q[0] - a[0], q[1] - a[1]); if (d > far) { far = d; k = i; } });
  return far <= off ? [a, b] : [...simple(p.slice(0, k + 1), off).slice(0, -1), ...simple(p.slice(k), off)];
}
const whole = (p) => p.flat().map(Math.round);

// ---- The land: flat round the station and to the river, rising to Olivais in the west (its heights over the street) ----
const heights = await dem('dem.json', 38.746, 38.792, 0.0015, -9.128, -9.088, 0.002), STEP = 250, COLS = 17, ROWS = 9;
const LAND = [];
for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
  const x = (i - (COLS - 1) / 2) * STEP, z = (j + 1) * STEP, around = [];
  // (the survey counts roofs as land: the lower ones round each point are nearer the ground)
  for (let a = -120; a <= 120; a += 60) for (let b = -120; b <= 120; b += 60) { const e = demAt(heights, ...unproject(x + a, z + b)); if (e != null) around.push(e); }
  around.sort((p, q) => p - q);
  LAND.push(j === 0 && Math.abs(x) <= STEP ? 0 : Math.max(0, Math.round((around[Math.floor(around.length * 0.35)] ?? 80) - 10)));
}
const landAt = (x, z) => {
  const at = (i, j) => j < 0 ? 0 : LAND[Math.min(ROWS - 1, j) * COLS + Math.max(0, Math.min(COLS - 1, i))];
  const u = x / STEP + (COLS - 1) / 2, v = z / STEP - 1, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j;
  return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t;
};

// ---- The buildings ----
/** Heights in metres that the map data lacks, by OpenStreetMap id: rough, from the buildings' storeys. */
const TALL = { 1257356537: 52, 1257356538: 8, 817654090: 42, 215498387: 30, 215498384: 28, 174645301: 26, 174645304: 26, 241509475: 14, 39735035: 26, 821643074: 15, 821643075: 15, 821643076: 15, 821643077: 15, 821784762: 32, 1015870544: 22, 240816973: 14 };
const KIND = { flats: 0, office: 1, glass: 2, plain: 3, tower: 4, vault: 5, arena: 6, mast: 7, mall: 8, tivoli: 9, vodafone: 10, ktower: 11, podium: 12, moxy: 13, mythos: 14, expo: 15, hotel: 16 };
const BLOCK = 3;   // (kinds up to this are ordinary buildings, city.js; the rest are in landmarks.js)
const SHAPED = { 1015870543: 'tower', 240817325: 'tower', 1015870544: 'vault', 821784762: 'arena', 868218312: 'glass', 1387098203: 'mast', 240816973: 'mall',
  824043643: 'tivoli', 3257104: 'vodafone', 1257356537: 'ktower', 1257356538: 'podium', 817654090: 'moxy', 215498387: 'mythos', 215498386: 'expo', 826047814: 'hotel' };
const OFFICE = new Set([868218315, 11855423]);
const all = [];
for (const el of await ask('buildings.json', `way["building"]${box};relation["building"]${box};way["building:part"]${box};`)) {
  const p = outer(el), t = el.tags;
  if (!p || p.length < 4 || OFFICE.has(el.id) || /^(bridge|roof|train_station|construction)$/.test(t.building) || t['building:part'] === 'roof') continue;
  const [x, z] = middle(p), size = area(p);
  if (size < 60 || (Math.abs(x) < 70 && z > -70 && z < 260) || p.some((q) => NEAR_TRACKS(...q))) continue;   // (the station itself, and what is under or over the tracks)
  const storeys = parseFloat(t['building:levels']) || (z > 0 ? 4 : size < 250 ? 2 : 7);
  const work = /office|commercial|public|hospital|school|university/.test(t.building) || /Edif|Hotel|Torre/.test(t.name || ''), shed = /industrial|warehouse|retail|stadium|garage/.test(t.building);
  const kind = SHAPED[el.id] || (shed ? 'plain' : work ? (el.id % 3 ? 'office' : 'glass') : 'flats');
  all.push({ id: el.id, p: p.slice(0, -1), x, z, d: Math.hypot(x, z), size, foot: 0, top: TALL[el.id] || parseFloat(t.height) || storeys * STOREY + 1, kind: KIND[kind] });
}
// A tower on a podium starts on its roof, and a part no taller than what it stands in isn't needed
all.sort((a, b) => a.top - b.top);
for (const b of all) for (const a of all) if (a !== b && a.size > b.size && !(b.kind > BLOCK && b.kind <= KIND.mall) && inside(a.p, [b.x, b.z])) { if (a.top >= b.top) b.gone = true; else b.foot = Math.max(b.foot, a.top); }
const town = all.filter((b) => !b.gone && b.d < REACH);
[[AIRBUS.outline, 28], [AURA.outline, AURA.main]].forEach(([p, top]) => { const [x, z] = middle(p); town.push({ hides: true, p, x, z, d: Math.hypot(x, z), top }); });
town.sort((a, b) => a.d - b.d);

const EYES = [], BINS = 2880, seen = new Set();
for (const x of [-33, 0, 33]) for (const z of [-24, 0, 24]) EYES.push([x, 6, z]);
EYES.push([0, 14, 0]);
for (const [ex, ey, ez] of EYES) {
  // The highest slope so far in each direction, to begin with the viaduct's edge
  const over = Float64Array.from({ length: BINS }, (_, b) => { const s = Math.sin((b / BINS - 0.5) * 2 * Math.PI + 1e-6); return -ey / Math.min(900, Math.abs((VIADUCT[s > 0 ? 1 : 0] - ez) / s)); });
  for (const b of town) {
    const near = new Map(), y = STREET + landAt(b.x, b.z) + b.top - ey;
    b.p.forEach((q, i) => {
      const r = b.p[(i + 1) % b.p.length], L = Math.hypot(r[0] - q[0], r[1] - q[1]), n = Math.ceil(L / Math.max(0.3, b.d * 0.001));
      for (let k = 0; k < n; k++) {
        const dx = q[0] + (r[0] - q[0]) * k / n - ex, dz = q[1] + (r[1] - q[1]) * k / n - ez, d = Math.hypot(dx, dz), bin = Math.floor((Math.atan2(dz, dx) / (2 * Math.PI) + 0.5) * BINS) % BINS, was = near.get(bin);
        if (was) { was[0] = Math.min(was[0], d); was[1] = Math.max(was[1], d); } else near.set(bin, [d, d]);
      }
    });
    let shows = 0;
    near.forEach(([a, c], bin) => { if (y / (y > 0 ? a : c) > over[bin] + 0.003) shows++; over[bin] = Math.max(over[bin], y / (y > 0 ? c : a)); });
    if (shows > 2 && !b.hides) seen.add(b);
  }
}
const BLOCKS = [...seen].map((b) => { const p = simple([...b.p, b.p[0]], b.kind > BLOCK ? 0.6 : b.d < 350 ? 1.2 : 3).slice(0, -1); return p.length < 3 ? [] : [b.kind, Math.round(b.foot), Math.round(b.top), p.length, ...whole(p)]; });

// ---- Streets, grass and trees by the station ----
const near = (p) => p.some(([x, z]) => Math.abs(x) < PAINT && Math.abs(z) < PAINT), under = (t) => +t.layer < 0 || t.tunnel === 'yes';
const ROADS = (await ask('roads.json', `way["highway"~"^(primary|secondary|tertiary|residential|trunk|service)(_link)?$"]${box};`)).filter((e) => !under(e.tags)).map((e) => ({ t: e.tags, p: e.geometry.map(project) })).filter((r) => near(r.p))
  .map(({ t, p }) => [Math.round(parseFloat(t.width) || (parseFloat(t.lanes) || (t.highway === 'service' ? 1.4 : 2)) * 3.4), simple(p, 1)]).map(([w, p]) => [w, p.length, ...whole(p)]);
const green = await ask('green.json', `way["landuse"="grass"]${box};way["leisure"~"^(garden|park)$"]${box};node["natural"="tree"]${box};way["natural"="coastline"](38.74,-9.12,38.80,-9.08);`);
const GRASS = green.filter((e) => e.tags.landuse || e.tags.leisure).map((e) => e.geometry.map(project)).filter((p) => near(p) && area(p) > 80).map((p) => simple(p, 1.5)).filter((p) => p.length > 3).map((p) => [p.length - 1, ...whole(p.slice(0, -1))]);
const TREES = [];
green.filter((e) => e.type === 'node').map(project).filter(([x, z]) => Math.abs(x) < 300 && Math.abs(z) < 300 && !NEAR_TRACKS(x, z)).forEach((q) => { if (!TREES.some((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) < 9)) TREES.push(q); });
const coast = green.filter((e) => e.tags.natural === 'coastline').flatMap((e) => e.geometry.map(project)).filter(([x, z]) => Math.abs(x) < 2300 && z < -300).sort((a, b) => a[0] - b[0]);
const SHORE = coast.filter((q, i) => !i || Math.floor(q[0] / 300) !== Math.floor(coast[i - 1][0] / 300));

// ---- Checks, then the file ----
const [cx, cz] = project({ lat: 38.76781332214606, lon: -9.098975560368006 });
if (Math.hypot(cx, cz) > 0.5) fail(`the platforms' middle lands at ${cx.toFixed(1)}, ${cz.toFixed(1)}`);
if (['tower', 'vault', 'mall', 'tivoli', 'vodafone', 'ktower'].some((k) => !BLOCKS.some((b) => b[0] === KIND[k])) || BLOCKS.length < 60) fail('the towers, the mall or most of the town is missing');
if (SHORE.length < 6 || ROADS.length < 20) fail('no river bank or no streets');
const out = Object.entries({ BLOCKS, ROADS, GRASS }).map(([k, v]) => [k, v.flat()]).concat([['TREES', whole(TREES)], ['SHORE', whole(SHORE)], ['LAND', LAND]]);
const text = `/**
 * GENERATED by scripts/bake-oriente.js: do not edit by hand. Whole metres, in the map's axes.
 * BLOCKS: kind (${Object.entries(KIND).map(([k, v]) => `${v} ${k}`).join(', ')}), foot and top over the land, points, x, z ...
 * ROADS: width, points, x, z ...; GRASS: points, x, z ...; TREES, SHORE: x, z ...
 * LAND: heights over the street every ${STEP} m, ${COLS} along x from ${-STEP * (COLS - 1) / 2}, rows from z = ${STEP}.
 * Map data © OpenStreetMap contributors (ODbL); heights from SRTM.
 */
${out.map(([k, v]) => `export const ${k} = ${JSON.stringify(v)};`).join('\n')}
`;
if (text.length > 60000) fail('the file is over 60 kB');
writeFileSync(OUT, text);
console.log('buildings', all.length, 'shown', BLOCKS.length, 'walls', BLOCKS.reduce((s, b) => s + b[3], 0), '| roads', ROADS.length, 'grass', GRASS.length, 'trees', TREES.length, 'shore', SHORE.length);
console.log('wrote', OUT, (text.length / 1024).toFixed(1), 'kB');
