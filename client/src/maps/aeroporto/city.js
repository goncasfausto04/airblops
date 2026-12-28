/**
 * Lisbon round the airport (backdrop), grown from the real land use, building density, storeys and heights in
 * geo-data.js (scripts/bake-airport.js): the land rising and falling round the flat airfield (site.js FIELDS),
 * the main roads, trees in the parks, and buildings in terraces along streets:
 * every district has its own street grid, turned its own way. Pastel houses with tiled roofs where the real
 * buildings are low, flat-roofed blocks where they are tall, sheds in the industrial areas. Sizes grow a little
 * with distance so the far city still reads. Nothing casts shadows or has a collider.
 *
 * What nobody sees from gate 21 isn't built: everything behind the terminal, and what the land hides (shown()).
 *
 * API: airportCity(B, M) -> groundAt(x, z), the land's height
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { houseRoof, storeyHeight, townMaterials } from '../ponte/city.js';
import { CLS } from '../ponte/geo.js';
import { GEO, GRID_C, GRID_H, GRID_L } from './geo-data.js';
import { FIELDS } from './site.js';

const PASTELS = [0xf1ede4, 0xe9cf9a, 0xe6bcae, 0xe0b98c, 0xf3e2c0, 0xd8dcc4, 0xf4f1ea, 0xe7d08c];
const MODERN = [0xf2efe8, 0xe6e1d6, 0xd9d4ca, 0xeadbc8, 0xe8cfc0, 0xcfd6da];
const ROOFS = [0xc0603a, 0xb3532f, 0xcc7448, 0xa8492c];
const SHEDS = [0xa7a49c, 0x8e9aa6, 0xb9ad94, 0x9c9c98, 0x7d8d9a];
// Darker than the bridge map's: the daylight here blows out light ground (bare land matches the lawn)
const GROUND = {
  [CLS.water]: 0x4c4a3c, [CLS.bare]: 0x66713a, [CLS.park]: 0x566f35, [CLS.forest]: 0x3c5a2c,
  [CLS.sand]: 0x9a8f70, [CLS.urban]: 0x7b766a, [CLS.industrial]: 0x787670
};
const c = { cast: false };
/** Where the city stops (the haze hides what's past it), and the district grid's spacing. */
const REACH = 1800, DISTRICT = 330;
/** The lawn's height (scenery.js), which the land meets along the fields' edges. */
const LAWN = -0.03;

const decode = (s) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
const inField = (x, z, m = 0) => FIELDS.some((f) => x > f[0] - m && x < f[1] + m && z > f[2] - m && z < f[3] + m);

export function* airportCity(B, M) {
  const { xs, zs } = GEO, nx = xs.length, nz = zs.length, kind = decode(GRID_C), storeys = decode(GRID_L);
  const height = Float32Array.from(decode(GRID_H), (v, k) => {
    const x = xs[k % nx], z = zs[Math.floor(k / nx)];
    return FIELDS.some((f) => x >= f[0] && x <= f[1] && z >= f[2] && z <= f[3]) ? LAWN : v / 2 - 60;
  });
  const below = (a, v) => { let lo = 0, hi = a.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m] <= v) lo = m; else hi = m - 1; } return lo; };
  /** Height of the land's mesh at (x, z) (the same two triangles per cell). */
  const groundAt = (x, z) => {
    const i = below(xs, x), j = below(zs, z), k = j * nx + i, u = (x - xs[i]) / (xs[i + 1] - xs[i]), v = (z - zs[j]) / (zs[j + 1] - zs[j]);
    const h00 = height[k], h10 = height[k + 1], h01 = height[k + nx], h11 = height[k + nx + 1];
    return u + v <= 1 ? h00 + (h10 - h00) * u + (h01 - h00) * v : h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
  };
  // The slope the land reaches up to at each distance, in SPOKES directions, from over the middle of the map at the
  // highest the camera goes: what stays under it is hidden
  const SPOKES = 360, STEP = 20, EYE = 24, rise = new Float32Array(SPOKES * Math.ceil(REACH * 1.5 / STEP)), steps = rise.length / SPOKES;
  for (let a = 0; a < SPOKES; a++) for (let i = 1, top = -9; i < steps; i++) {
    rise[a * steps + i] = top;
    const t = (a / SPOKES) * Math.PI * 2, x = Math.sin(t) * i * STEP, z = Math.cos(t) * i * STEP;
    if (x > xs[0] && x < xs[nx - 1] && z > zs[0] && z < zs[nz - 1]) top = Math.max(top, (groundAt(x, z) - EYE) / (i * STEP));
  }
  /** Whether something at (x, z) reaching up to y can be seen: not behind the terminal and its pier, nor under the land's edge. */
  const shown = (x, z, y) => {
    if (z < Math.min(-104, 14 - 0.316 * (x - 45))) return false;
    const d = Math.hypot(x, z), a = Math.round(((Math.atan2(x, z) / (Math.PI * 2)) + 1) * SPOKES) % SPOKES, i = Math.min(steps - 1, Math.floor(d / STEP));
    return i < 8 || (y - EYE) / d > rise[a * steps + i] - 0.002;
  };
  /** The grid point nearest to (x, z). */
  const cellAt = (x, z) => {
    let i = below(xs, x), j = below(zs, z);
    if (x - xs[i] > xs[i + 1] - x) i++;
    if (z - zs[j] > zs[j + 1] - z) j++;
    const k = j * nx + i;
    return { cls: kind[k] >> 5, dens: kind[k] & 31, levels: storeys[k] };
  };
  /** How built-up the land is at (x, z): 0..1, blended between the grid points like the ground's colour. */
  const urban = (x, z) => {
    const i = below(xs, x), j = below(zs, z), k = j * nx + i, u = (x - xs[i]) / (xs[i + 1] - xs[i]), v = (z - zs[j]) / (zs[j + 1] - zs[j]);
    const t = (q) => (kind[q] >> 5 >= CLS.urban ? 1 : 0);
    return (t(k) * (1 - u) + t(k + 1) * u) * (1 - v) + (t(k + nx) * (1 - u) + t(k + nx + 1) * u) * v;
  };
  yield;
  land(B, M, { xs, zs, nx, nz, kind, height, shown });
  const onRoad = roads(B, groundAt, shown);
  const free = (x, z, m) => !inField(x, z, m) && !onRoad(x, z, m);
  yield;
  yield* districts(B, { groundAt, cellAt, urban, free, shown });
  yield;
  trees(B, M, { xs, zs, nx, nz, kind, groundAt, free, shown });
  return groundAt;
}

// ---------------------------------------------------------------------------
// The land
// ---------------------------------------------------------------------------
function land(B, M, { xs, zs, nx, nz, kind, height, shown }) {
  const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2), tint = new THREE.Color();
  const dry = new THREE.Color(0x77743f), green = new THREE.Color(GROUND[CLS.bare]), wet = (k) => kind[k] >> 5 === CLS.water;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, cls = kind[k] >> 5;
    pos.set([xs[i], height[k], zs[j]], k * 3);
    uv.set([xs[i] / 9, zs[j] / 9], k * 2);
    tint.setHex(GROUND[cls]);
    if (cls === CLS.bare) tint.lerp(dry, Assets.hash(i, j, 11) * 0.6);
    if (cls === CLS.urban) tint.lerp(green, 1 - Math.min(1, (kind[k] & 31) / 12));   // few houses: mostly gardens
    tint.multiplyScalar(0.93 + Assets.hash(i, j, 17) * 0.14);
    col.set([tint.r, tint.g, tint.b], k * 3);
  }
  const index = [];
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, d = a + nx, e = d + 1;
    if (wet(a) && wet(b) && wet(d) && wet(e)) continue;
    if (inField((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2)) continue;   // (the lawn: scenery.js)
    if (![[i, j, a], [i + 1, j, b], [i, j + 1, d], [i + 1, j + 1, e]].some(([p, q, k]) => shown(xs[p], zs[q], height[k] + 1))) continue;
    index.push(a, d, b, b, d, e);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ map: speckle(), vertexColors: true, roughness: 0.95 });
  mat.envMapIntensity = 0.35;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.matrixAutoUpdate = false; mesh.updateMatrix();
  B.mesh(mesh);
}

/** Neutral speckle: the vertex colours carry the hue. */
const speckle = () => Assets.canvasTex(256, function* (ctx, w) {
  const img = ctx.createImageData(w, w);
  for (let y = 0; y < w; y++, yield) for (let x = 0; x < w; x++) {
    const v = 205 + Assets.fbm(x / w * 8, y / w * 8, 4, 31, 8) * 40 + (Assets.hash(x, y, 5) - 0.5) * 22, i = (y * w + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.max(0, Math.min(255, v)); img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
});

// ---------------------------------------------------------------------------
// Main roads, draped over the land as ribbons
// ---------------------------------------------------------------------------
/** Draws them; returns onRoad(x, z, margin). */
function roads(B, groundAt, shown) {
  const pos = [], index = [], near = new Map(), CELL = 24, at = (x, z) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
  GEO.roads.forEach(([big, ...p]) => {
    const half = big ? 6.5 : 4, line = [];
    for (let i = 0; i + 3 < p.length; i += 2) {
      const [x0, z0, x1, z1] = p.slice(i, i + 4), m = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 12));
      for (let s = i ? 1 : 0; s <= m; s++) line.push([x0 + (x1 - x0) * s / m, z0 + (z1 - z0) * s / m]);
    }
    line.forEach(([x, z], i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const ox = -(b[1] - a[1]) / L * half, oz = (b[0] - a[0]) / L * half;
      // Well clear of the land: seen from the apron the depth buffer can't tell half a metre apart out there
      const y = Math.max(groundAt(x, z), groundAt(x + ox, z + oz), groundAt(x - ox, z - oz)) + 0.9, v = pos.length / 3;
      pos.push(x + ox, y, z + oz, x - ox, y, z - oz);
      if (i && (shown(x, z, y) || shown(a[0], a[1], y))) index.push(v - 2, v, v - 1, v - 1, v, v + 1);
      const s = at(x, z);
      if (!near.has(s)) near.set(s, []);
      near.get(s).push([x, z, half]);
    });
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0x4a4a4a, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  mat.envMapIntensity = 0.35;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.matrixAutoUpdate = false; mesh.updateMatrix();
  B.mesh(mesh);
  return (x, z, m) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      if ((near.get(at(x + i * CELL, z + j * CELL)) || []).some((p) => Math.hypot(p[0] - x, p[1] - z) < p[2] + m)) return true;
    }
    return false;
  };
}

// ---------------------------------------------------------------------------
// Districts: terraces along streets
// ---------------------------------------------------------------------------
/** The middle of district (i, j). */
const centre = (i, j) => [(i + 0.5 + (Assets.hash(i + 50, j + 50, 41) - 0.5) * 0.6) * DISTRICT, (j + 0.5 + (Assets.hash(i + 50, j + 50, 42) - 0.5) * 0.6) * DISTRICT];

function* districts(B, { groundAt, cellAt, urban, free, shown }) {
  const mats = townMaterials(), n = Math.ceil(REACH / DISTRICT) + 1;
  for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) {
    const [cx, cz] = centre(i, j), d = Math.hypot(cx, cz);
    if (d > REACH + DISTRICT) continue;
    yield;
    const around = [];
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (a || b) around.push(centre(i + a, j + b));
    // Streets `row` apart, houses `step` wide along them, a side street every fifth house
    const size = 0.75 + d / 850, row = 22 * size, step = 13 * size, depth = 11 * size;
    const ry = Assets.hash(i + 50, j + 50, 43) * Math.PI, cos = Math.cos(ry), sin = Math.sin(ry);
    const reach = DISTRICT * 1.1, seed = (i + 50) * 131 + (j + 50) * 7;
    for (let q = -Math.ceil(reach / row); q <= reach / row; q++) for (let b = -Math.ceil(reach / step / 5); b <= reach / step / 5; b++) {
      const r = (k, s = 0) => Assets.hash(seed * 64 + q, b * 8 + s, 60 + k);
      const place = (u) => [cx + cos * u + sin * q * row, cz - sin * u + cos * q * row];
      const open = (u, half) => [-half, 0, half].every((o) => {
        const [x, z] = place(u + o), own = Math.hypot(x - cx, z - cz);
        if (Math.hypot(x, z) > REACH || !free(x, z, 4 + depth / 2) || around.some((p) => Math.hypot(x - p[0], z - p[1]) < own + depth)) return false;
        return urban(x, z) > (o ? 0.1 : 0.35);
      });
      const mid = (b * 5 + 1.5) * step, [mx, mz] = place(mid), cell = cellAt(mx, mz);
      const levels = cell.levels || 4, tall = levels + (r(1) - 0.5) * 5 > 6, fill = Math.min(0.97, 0.72 + cell.dens / 40);
      const put = (u, w, fn) => { if (open(u, w / 2)) { const [x, z] = place(u), [x0, z0] = place(u - w / 2), [x1, z1] = place(u + w / 2), hs = [groundAt(x, z), groundAt(x0, z0), groundAt(x1, z1)]; if (shown(x, z, Math.max(...hs) + 26)) fn(B.frame(x, z, ry), Math.max(...hs), Math.min(...hs) - 3); } };
      if (cell.cls === CLS.industrial) {
        if (r(2) < 0.6 && !(q & 1)) put(mid, step * 3.4, (f, g, base) => shed(f, mats, g, base, step * 3.4, depth * 2.2, 6 + r(3) * 4, SHEDS[Math.floor(r(4) * SHEDS.length)]));
      } else if (tall) {
        // One slab along the block, or two shorter ones
        const two = r(5) < 0.5, w = step * (two ? 1.7 : 3.6);
        (two ? [mid - step * 1.15, mid + step * 1.15] : [mid]).forEach((u, s) => { if (r(6, s) < fill) put(u, w, (f, g, base) => block(f, mats, g, base, w, depth * 1.05, Math.max(5, Math.round(levels * (0.8 + r(7, s) * 0.7))), MODERN[Math.floor(r(8, s) * MODERN.length)])); });
      } else {
        // A terrace: never a house or two alone on the grass
        const own = [0, 1, 2, 3].filter((s) => r(9, s) < fill && open((b * 5 + s) * step, step / 2));
        if (own.length > 2) own.forEach((s) => put((b * 5 + s) * step, step, (f, g, base) => house(f, mats, g, base, step, depth, Math.max(2, Math.round(Math.min(levels, 6) * (0.75 + r(10, s) * 0.5))), PASTELS[Math.floor(r(11, s) * PASTELS.length)], ROOFS[Math.floor(r(12) * ROOFS.length)])));
      }
    }
  }
}

/** g: the ground's highest point under the building, base: where its walls start (under the lowest). */
function walls(f, mat, g, base, w, d, H, tint) {
  f.vis(Assets.boxGeo(w, g + H - base, d), mat, 0, (g + H + base) / 2, 0, { tint, groundY: g, ...c });
}
function house(f, mats, g, base, w, d, storeys, tint, roof) {
  const H = storeyHeight(storeys);
  walls(f, mats.facade, g, base, w - 0.1, d, H, tint);
  f.vis(houseRoof(), mats.roof, 0, g + H, 0, { sx: w + 0.3, sy: d * 0.28, sz: d + 0.8, tint: roof, ...c });
}
function block(f, mats, g, base, w, d, storeys, tint) {
  const H = storeyHeight(storeys);
  walls(f, mats.modern, g, base, w, d, H, tint);
  f.vis(Assets.boxGeo(w + 0.6, 0.6, d + 0.6), mats.flat, 0, g + H + 0.3, 0, { tint: 0x9b978f, ...c });
}
function shed(f, mats, g, base, w, d, H, tint) {
  walls(f, mats.flat, g, base, w, d, H, tint);
  f.vis(Assets.boxGeo(w + 0.5, 0.5, d + 0.5), mats.flat, 0, g + H + 0.25, 0, { tint: 0x84817b, ...c });
}

// ---------------------------------------------------------------------------
// Trees in the parks and woods
// ---------------------------------------------------------------------------
function trees(B, M, { xs, zs, nx, nz, kind, groundAt, free, shown }) {
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const k = j * nx + i, cls = [k, k + 1, k + nx, k + nx + 1].map((q) => kind[q] >> 5);
    const wood = cls.filter((v) => v === CLS.forest).length, park = cls.filter((v) => v === CLS.park).length;
    const w = xs[i + 1] - xs[i], l = zs[j + 1] - zs[j], d = Math.hypot(xs[i] + w / 2, zs[j] + l / 2);
    if (wood + park < 3 || d > REACH) continue;
    const s = 3.5 + d * 0.004, count = Math.min(9, Math.round(w * l / (s * s * (wood > 1 ? 9 : 28))));
    for (let t = 0; t < count; t++) {
      const r = (a) => Assets.hash(k, t * 4 + a, 77), x = xs[i] + r(0) * w, z = zs[j] + r(1) * l, h = s * (0.75 + r(2) * 0.6);
      if (free(x, z, s) && shown(x, z, groundAt(x, z) + h * 1.6)) B.vis(Assets.sphGeo(1, 6, 4), M.grass, x, groundAt(x, z) + h * 0.6, z, { sx: h * 1.2, sy: h, sz: h * 1.2, tint: wood > 1 ? 0x3d6334 : 0x4f7a3e, ...c });
    }
  }
}
