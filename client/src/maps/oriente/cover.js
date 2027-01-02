/**
 * The cover on the platforms and in the track lanes, over the 'low' and 'high' boxes of layout.js by their `look`: an
 * empty flat wagon, stacks of sleepers, big bags of ballast, sandbags, the army's crates, a trolley piled with luggage,
 * planters, a generator. Looks only, and each fills its box: what blocks a bullet is what shows. (The bridge's tower,
 * the look 'tower', is in bridge.js.)
 *
 * API: cover(B) (a generator); parts for other modules, all in a frame F: bags(put, M, u0, u1, y, rows, seed, o) (rows of
 *      sandbags from y up; put(geo, mat, u, y, out, o) as room.js wall()), ammoCrate(F, M, x, y0, z, w, h, d, i),
 *      suitcase(F, M, x, y0, z, w, h, d, i, ry), SURFACE (what each look sounds like)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { bar, genset, kitMats } from '../../world/vehicle-kit.js';
import { both } from './car.js';
import { boxes } from './layout.js';
import { sheet } from './room.js';
import { sign, signMat } from './signs.js';
import { gravelMat } from './track.js';
import { skin } from './train-kit.js';
import { frame } from './wagons.js';

const c0 = { cast: false }, c1 = { cast: false, ao: false }, { hash } = Assets, pick = (list, k) => list[Math.min(list.length - 1, Math.floor(k * list.length))];
const DRAW = { flat, sleepers, concrete, bigbags, planter, sandbags, crates, trolley, power, stack };
export const SURFACE = { flat: 'wood', sleepers: 'wood', bigbags: 'fabric', sandbags: 'fabric', crates: 'wood', trolley: 'fabric', planter: 'concrete', concrete: 'concrete', power: 'metal', stack: 'wood', tower: 'concrete' };

export function* cover(B) {
  let i = 0;
  for (const b of boxes) {
    if (!DRAW[b.look]) continue;
    const L = b.x1 - b.x0, D = b.z1 - b.z0, z = (b.z0 + b.z1) / 2, along = D > L && b.look !== 'power';       // (local x runs along it)
    const F = B.frame((b.x0 + b.x1) / 2, z, (z > 0 ? Math.PI : 0) + (along ? Math.PI / 2 : 0));
    DRAW[b.look](F, B.mats, { L: Math.max(L, D), D: Math.min(L, D), y0: b.y0, y1: b.y1 }, i++);
    yield;
  }
}

// ---- Parts ----
export function bags(put, M, u0, u1, y, rows, seed, o = {}) {
  const { lines = [-0.27, 0.27], deep = 0.18 } = o, n = Math.max(1, Math.round((u1 - u0 - 0.1) / 0.54)), step = (u1 - u0 - 0.12) / n, bag = Assets.sphGeo(1, 9, 5);
  for (let r = 0; r < rows; r++) for (const w of [...lines, ...(lines.length > 1 && r > rows - 3 ? [0] : [])]) for (let k = 0; k < n + (r % 2); k++) {
    const h = (j) => hash(k + r * 13, Math.round(w * 50) + seed * 7, j), end = r % 2 && (k === 0 || k === n), at = r % 2 ? k + (end ? (k ? -0.26 : 0.26) : 0) : k + 0.5;      // (laid like bricks, a half one at each end)
    put(bag, M.fabric, u0 + 0.06 + at * step, y + 0.1 + r * 0.15, w, {
      cast: true, ao: true, sx: step * (end ? 0.31 : 0.56), sy: 0.105, sz: deep, ry: (h(1) - 0.5) * 0.16, rz: (h(2) - 0.5) * 0.09, tint: pick([0x8a7e5c, 0x7a704f, 0x968a66, 0x827755], h(3)),
    });
  }
}

export function ammoCrate(F, M, x, y0, z, w, h, d, i) {
  const tint = pick([0x646c49, 0x59613f, 0x6e7551], hash(i, 1, 111)), y = y0 + h / 2, dim = (v) => +v.toFixed(3);
  F.vis(Assets.chamferBox(dim(w - 0.03), dim(h - 0.012), dim(d - 0.04), 0.008), M.wood, x, y, z, { tint });
  F.vis(Assets.boxGeo(dim(w - 0.024), 0.014, dim(d - 0.034)), M.dark, x, y0 + h * 0.78, z, c1);
  for (const s of [-1, 1]) {
    const at = z + s * (d / 2 - 0.012);
    for (const e of [-1, 1]) {
      F.vis(Assets.boxGeo(0.09, dim(h - 0.02), 0.022), M.wood, x + e * w * 0.34, y, at, { ...c0, tint });
      F.vis(Assets.boxGeo(0.04, 0.1, 0.014), M.steel, x + e * w * 0.18, y0 + h * 0.76, at, { ...c1, tint: 0x9a9c90 });
      if (s > 0) {     // the ends: a batten and a rope handle
        F.vis(Assets.boxGeo(0.02, 0.07, dim(d - 0.08)), M.wood, x + e * (w / 2 - 0.01), y0 + h * 0.62, z, { ...c0, tint });
        bar(F, [x + e * w / 2, y0 + h * 0.56, z - 0.12], [x + e * (w / 2 + 0.03), y0 + h * 0.44, z], 0.022, M.fabric, { ...c1, tint: 0xb7a67c });
        bar(F, [x + e * w / 2, y0 + h * 0.56, z + 0.12], [x + e * (w / 2 + 0.03), y0 + h * 0.44, z], 0.022, M.fabric, { ...c1, tint: 0xb7a67c });
      }
    }
    // what is in it: a pale label with two lines of print
    const u = x + (hash(i, 2, 111) - 0.5) * w * 0.1, v = y0 + h * 0.36;
    F.vis(Assets.boxGeo(0.22, 0.11, 0.004), kitMats().paint, u, v, at - s * 0.006, { ...c1, tint: 0xd6cf9f });
    for (const [dy, l] of [[0.025, 0.17], [-0.02, 0.12]]) F.vis(Assets.boxGeo(l, 0.018, 0.004), kitMats().paint, u, v + dy, at - s * 0.0035, { ...c1, tint: 0x2d3022 });
  }
}

export function suitcase(F, M, x, y0, z, w, h, d, i, ry = 0) {
  const { paint } = kitMats(), tint = pick([0x2f4a63, 0x7c2f2c, 0x3b3f43, 0xa88a4e, 0x57704f, 0x8f9498, 0x5b3d55], hash(i, 3, 112)), dim = (v) => +v.toFixed(3), y = y0 + h / 2;
  const [c, s] = [Math.cos(ry), Math.sin(ry)], put = (g, m, lx, ly, lz, o) => F.vis(g, m, x + lx * c + lz * s, ly, z - lx * s + lz * c, { ...c1, ry, ...o });
  put(Assets.chamferBox(dim(w), dim(h - 0.01), dim(d), 0.035), paint, 0, y, 0, { cast: true, ao: true, tint });
  const lying = h < Math.min(w, d);
  // its ribs, the zip round the middle, a handle; wheels if it stands
  for (const k of [-0.32, -0.12, 0.12, 0.32]) put(lying ? Assets.boxGeo(0.03, dim(h - 0.001), dim(d - 0.08)) : Assets.boxGeo(0.03, dim(h - 0.09), dim(d + 0.01)), paint, k * w, y, 0, { tint });
  if (lying) { put(Assets.boxGeo(dim(w + 0.004), 0.014, dim(d + 0.004)), M.dark, 0, y, 0); put(Assets.boxGeo(0.2, 0.03, 0.03), M.dark, 0, y + 0.03, d / 2 + 0.015); return; }
  put(Assets.boxGeo(dim(w + 0.004), dim(h - 0.07), 0.014), M.dark, 0, y, 0); put(Assets.boxGeo(0.2, 0.03, 0.03), M.dark, 0, y0 + h + 0.012, 0);
}

// ---- The track lanes ----
function flat(F, M, { L, D, y1 }, i) {
  frame(F, M, L, D / 2);
  const n = 38, w = (L - 0.12) / n;
  for (let k = 0; k < n; k++) F.vis(Assets.boxGeo(+(w - 0.012).toFixed(3), 0.1, D - 0.16), M.wood, (k - (n - 1) / 2) * w, y1 - 0.053 + hash(k, i, 113) * 0.006, 0, { tint: pick([0x8a7a66, 0x7a6a57, 0x978873, 0x6c5e4d], hash(k, i, 114)) });
  both((s) => {
    for (let k = 0; k < 8; k++) {      // the pockets for its posts, and the posts let down along the side
      const u = (k - 3.5) * 1.25; F.vis(Assets.boxGeo(0.13, 0.17, 0.09), M.steel, u, 0.97, s * (D / 2 - 0.05), { ...c0, tint: 0x5c6063 });
    }
    for (const u of [-2.9, 2.1]) bar(F, [u, 1.03, s * (D / 2 + 0.02)], [u + 1.15, 1.03, s * (D / 2 + 0.02)], 0.05, M.steel, { ...c0, tint: 0x6b5444 });
    // the lashings left on the floor
    bar(F, [s * 2.6, y1 + 0.004, -s * 0.9], [s * 3.4, y1 + 0.004, s * 0.4], 0.05, M.fabric, { ...c1, h: 0.006, tint: 0xc77f22 }); bar(F, [s * 3.4, y1 + 0.004, s * 0.4], [s * 3.1, y1 + 0.004, s * 1.1], 0.05, M.fabric, { ...c1, h: 0.006, tint: 0xc77f22 });
    F.vis(Assets.boxGeo(0.12, 0.1, 0.3), M.wood, s * 1.2, y1 + 0.045, s * 0.7, { ...c0, ry: 0.3, tint: 0xb48d5c });
  });
}

function sleepers(F, M, { L, D, y1 }, i) {
  const across = Math.max(3, Math.floor(D / 0.255)), w = (D - 0.02) / across, rows = 6, h = y1 / rows;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < across; k++) {
      if (r < rows - 1 && k && k < across - 1 && r % 2) continue;      // (inside the pile, seen only at its ends)
      const j = hash(k + r * 7, i, 115); if (r === rows - 1 && j > 0.86) continue;
      F.vis(Assets.chamferBox(+(L - 0.1).toFixed(2), 0.152, +(w - 0.025).toFixed(3), 0.014), M.wood, (j - 0.5) * 0.09, (r + 1) * h - 0.078, (k - (across - 1) / 2) * w, { ry: (hash(k, r, 116) - 0.5) * 0.012, tint: pick([0x5b4636, 0x6b5645, 0x4b3b30, 0x75614f], j) });
    }
    for (const u of [-0.32, 0.32]) F.vis(Assets.boxGeo(0.07, 0.034, D - 0.04), M.wood, u * L, r * h + 0.015, 0, { ...c0, tint: 0x9a8260 });
  }
  // the plates the rails were screwed to, on the top ones
  for (let k = 0; k < across; k++) for (const s of [-1, 1]) F.vis(Assets.boxGeo(0.3, 0.02, 0.15), M.steel, s * L * 0.31, y1 + 0.004 - (hash(k + 35, i, 115) > 0.86 ? h : 0), (k - (across - 1) / 2) * w, { ...c0, tint: 0x6e4a34 });
}

function concrete(F, M, { L, D, y1 }) {
  const rows = 4, h = y1 / rows, n = 3, w = D / n;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < n; k++) {
      const y = (r + 1) * h, z = (k - 1) * w, tint = pick([0xb7b2a6, 0xaaa599, 0xc0bbb0], hash(k, r, 117)), o = { tint };
      F.vis(Assets.chamferBox(0.95, 0.17, +(w - 0.05).toFixed(3), 0.03), M.concPlain, 0, y - 0.135, z, o);
      for (const s of [-1, 1]) {
        F.vis(Assets.chamferBox(0.98, 0.22, +(w - 0.03).toFixed(3), 0.035), M.concPlain, s * (L / 2 - 0.52), y - 0.11, z, o);
        if (r === rows - 1) for (const e of [-1, 1]) F.vis(Assets.boxGeo(0.05, 0.04, 0.14), M.steel, s * (L / 2 - 0.55 + e * 0.1), y + 0.008, z, { ...c0, tint: 0x4a4744 });
      }
    }
    if (r) for (const s of [-1, 1]) F.vis(Assets.boxGeo(0.08, 0.062, D - 0.04), M.wood, s * 0.95, r * h + 0.026, 0, { ...c0, tint: 0x9a8260 });
  }
}

function bigbags(F, M, { L, D, y1 }, seed) {
  const n = Math.round(L), w = L / n, cols = 25, half = Math.min(w, D) / 2 - 0.015;
  for (let i = 0; i < n; i++) {
    const h = (a, b) => hash(a + i * 40, b, 118 + seed), top = y1 - 0.09 - h(1, 1) * 0.07, x = (i - (n - 1) / 2) * w;
    // [height, how wide, how square]: slumped at its foot, tied in at its mouth
    const rings = [[0, 0.9, 6], [0.05, 0.97, 5], [0.28, 1, 4.4], [0.62, 0.98, 4.6], [0.9, 0.95, 5.2], [1, 0.9, 6]], round = (k, r) => {
      const a = (k / (cols - 1)) * 2 * Math.PI, [, q, p] = rings[r], c = Math.cos(a), s = Math.sin(a), m = (Math.abs(c) ** p + Math.abs(s) ** p) ** (-1 / p);
      return [c * m * half * q, s * m * half * q];
    };
    F.vis(skin(`bigbag${seed}-${i}`, cols, rings.length, (k, r) => {
      const [u, v] = round(k, r), f = 1 - (r && r < 5 ? h(k % (cols - 1), r) * 0.05 : 0); return [u * f, rings[r][0] * top, v * f];
    }, null, 75), M.fabric, x, 0, 0, { ry: (h(2, 2) - 0.5) * 0.09, tint: pick([0xe4e1d6, 0xd8d4c6, 0xeceae2], h(3, 3)) });
    F.vis(skin(`bigbag-load${seed}-${i}`, cols, 4, (k, r) => { const [u, v] = round(k, 5), f = [0.985, 0.7, 0.36, 0][r]; return [u * f, top - 0.05 + [0, 0.07, 0.11, 0.125][r] + h(k % (cols - 1), r + 9) * (r % 3 ? 0.03 : 0), v * f]; }, null, 60), gravelMat(), x, 0, 0, { ...c0, tint: 0xe2dccf });
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {      // the loops it is lifted by, and their seams down the corners
      const q = half * 0.8, p = [x + a * q, top - 0.01, b * q], t = [x + a * (q - 0.1), top + 0.1 - h(a + 3, b + 3) * 0.12, b * (q + 0.02)], e = [x + a * (q - 0.24), top, b * (q + 0.03)];
      for (const [f, g] of [[p, t], [t, e]]) bar(F, f, g, 0.055, M.fabric, { ...c1, h: 0.012, tint: 0x2f5f8c });
      F.vis(Assets.boxGeo(0.06, 0.3, 0.012), M.fabric, x + a * (q - 0.24), top - 0.16, b * (half * 0.953), { ...c1, tint: 0x2f5f8c });
    }
  }
}

function power(F, M, { L, D, y1 }) {
  // (its long side runs along z)
  const w = D, len = L;
  F.vis(Assets.boxGeo(w - 0.16, 0.3, len - 0.2), M.dark, 0, 0.16, 0, c0);
  for (const s of [-1, 1]) F.vis(Assets.boxGeo(0.12, 0.3, len), M.steel, s * (w / 2 - 0.08), 0.15, 0, { tint: 0x4a4e52 });
  genset(F, M, { key: 'oriente', w, len: len - 0.02, y0: 0.3, y1: y1 - 0.05, tint: 0xb98f2c, band: 0x2b2e30 });
  for (const s of [-1, 1]) F.vis(sign('TENSAO', 0.36), signMat(), s * (w / 2 - 0.004), 0.98, len * 0.4, { ...c1, keepUV: true, ry: s * Math.PI / 2 });
  // its cables, away over the ballast
  for (const d of [0, 0.09]) { const y = 0.03; bar(F, [w / 2 - 0.02, 0.5, 0.5 + d], [w / 2 + 0.12, y, 0.62 + d], 0.035, M.rubber, c0); bar(F, [w / 2 + 0.12, y, 0.62 + d], [w / 2 + 0.9, y, 1.5 + d * 2], 0.035, M.rubber, c0); bar(F, [w / 2 + 0.9, y, 1.5 + d * 2], [w / 2 + 2.6, y, 1.7 + d * 3], 0.035, M.rubber, c0); }
}

function stack(F, M, { L, D, y1 }, i) {
  const rows = 3, h = (y1 - 0.12) / rows, w = L / 2;
  F.vis(Assets.boxGeo(L - 0.04, 0.03, D - 0.04), M.wood, 0, 0.105, 0, { tint: 0xb08d5e }); for (const z of [-1, 0, 1]) F.vis(Assets.boxGeo(L - 0.06, 0.09, 0.1), M.wood, 0, 0.045, z * (D / 2 - 0.09), { tint: 0x9a7a50 });
  for (let r = 0; r < rows; r++) for (const s of [-1, 1]) ammoCrate(F, M, s * w / 2, 0.12 + r * h, 0, w, h, D, i * 9 + r * 2 + s);
  for (const u of [-0.72, -0.3, 0.3, 0.72]) {      // the straps that hold them down
    const x = u * L / 2, o = { ...c1, tint: 0xc77f22 }; F.vis(Assets.boxGeo(0.05, 0.008, D + 0.03), M.fabric, x, y1 + 0.002, 0, o);
    for (const s of [-1, 1]) F.vis(Assets.boxGeo(0.05, y1 - 0.12, 0.008), M.fabric, x, y1 / 2 + 0.06, s * (D / 2 + 0.011), o);
  }
}

// ---- The platforms ----
function sandbags(F, M, { L, D, y0 }, i) {
  bags((g, m, u, y, w, o) => F.vis(g, m, u, y, w, o), M, -L / 2, L / 2, y0, 7, i, { lines: [0.18 - D / 2, D / 2 - 0.18] });
}
function crates(F, M, { L, D, y0, y1 }, i) {
  const h = (y1 - y0) / 2;
  for (const s of [-1, 1]) for (const r of [0, 1]) ammoCrate(F, M, s * L / 4, y0 + r * h, 0, L / 2, h, D, i * 5 + r * 2 + s);
}

function trolley(F, M, { L, D, y0 }, i) {
  const { paint } = kitMats(), top = y0 + 0.3, o = { tint: 0x35516b };
  F.vis(Assets.boxGeo(L - 0.1, 0.07, D), paint, 0, top - 0.035, 0, o); F.vis(Assets.boxGeo(L - 0.5, 0.17, D - 0.24), M.dark, 0, y0 + 0.16, 0, c0);
  for (const u of [-1, 1]) for (const s of [-1, 1]) { F.vis(Assets.cylGeo(0.12, 0.12, 0.05, 16), M.rubber, u * (L / 2 - 0.34), y0 + 0.12, s * (D / 2 - 0.06), { ...c0, rx: Math.PI / 2 }); F.vis(Assets.cylGeo(0.06, 0.06, 0.056, 12), M.steel, u * (L / 2 - 0.34), y0 + 0.12, s * (D / 2 - 0.06), { ...c0, rx: Math.PI / 2 }); }
  for (const e of [-1, 1]) {
    const u = e * (L / 2 - 0.05); for (const s of [-1, 1]) F.vis(Assets.cylGeo(0.022, 0.022, 0.74, 8), M.chrome, u, top + 0.34, s * (D / 2 - 0.08), c0);
    for (const y of [0.26, 0.7]) F.vis(Assets.cylGeo(0.02, 0.02, D - 0.16, 8), M.chrome, u, top + y, 0, { ...c0, rx: Math.PI / 2 });
  }
  // the luggage: three columns of cases, lying down and standing up
  const cols = [[-0.8, [[0.78, 0.27, 0.8], [0.72, 0.24, 0.62], [0.6, 0.2, 0.46]]], [0.02, [[0.8, 0.3, 0.84], [0.7, 0.26, 0.7], [0.62, 0.2, 0.56]]], [0.82, [[0.76, 0.25, 0.82], [0.74, 0.25, 0.74]]]];
  cols.forEach(([u, cases], c) => { let y = top; cases.forEach(([w, h, d], k) => { suitcase(F, M, u + (hash(k, c, 119) - 0.5) * 0.05, y, 0, w, h, d, i * 11 + c * 3 + k, k ? (hash(c, k, 120) - 0.5) * 0.3 : 0); y += h; }); });
  F.vis(Assets.sphGeo(1, 12, 7), M.fabric, 0.84, top + 0.6, 0.05, { sx: 0.33, sy: 0.12, sz: 0.25, ry: 0.4, tint: 0x6a5a86 }); bar(F, [0.62, top + 0.7, 0.05], [1.04, top + 0.7, 0.1], 0.03, M.fabric, { ...c1, tint: 0x2b2530 });
}

let leaves = null;
/** Small box leaves packed close: what a clipped hedge looks like from a step away. */
function leafMat() {
  if (leaves) return leaves;
  const map = Assets.canvasTex(512, (ctx, w, h) => {
    ctx.fillStyle = '#1c2614'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2100; i++) {
      const r = (k) => hash(i, k, 121), x = r(1) * w, y = r(2) * h, a = r(3) * 6.3, l = 9 + r(4) * 8, late = i / 2100;
      ctx.fillStyle = `hsl(${84 + r(5) * 26} ${26 + r(6) * 16}% ${15 + late * 17 + r(7) * 9}%)`;
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
        if (x + ox < -20 || x + ox > w + 20 || y + oy < -20 || y + oy > h + 20) continue;
        ctx.beginPath(); ctx.ellipse(x + ox, y + oy, l, l * 0.52, a, 0, 7); ctx.fill();
      }
    }
  });
  leaves = new THREE.MeshStandardMaterial({ vertexColors: true, map, ...Assets.relief(map, 2.4), roughness: 0.75, envMapIntensity: 0.3 });
  leaves.userData.uv = 0.9;
  return leaves;
}
function planter(F, M, { L, D, y0, y1 }, seed) {
  const foot = y0 + 0.52, stone = { tint: 0xbdb7aa };
  F.vis(Assets.chamferBox(L - 0.06, 0.44, D - 0.06, 0.03), M.concPlain, 0, y0 + 0.24, 0, stone); F.vis(Assets.chamferBox(L, 0.1, D, 0.025), M.concPlain, 0, foot - 0.05, 0, stone);
  F.vis(Assets.boxGeo(L - 0.16, 0.06, D - 0.16), M.dark, 0, y0 + 0.03, 0, c0);
  const H = y1 - foot + 0.03, w = D / 2 - 0.1, l = L / 2 - 0.12, cut = [[1, 0], [1.03, 0.3], [1.02, 0.66], [0.96, 0.88], [0.78, 0.985], [0.36, 1], [-0.36, 1], [-0.78, 0.985], [-0.96, 0.88], [-1.02, 0.66], [-1.03, 0.3], [-1, 0]];
  const rows = [[-1, 0], [-1, 0.72], [-0.985, 0.94], ...Array.from({ length: 15 }, (_, i) => [-0.95 + (i / 14) * 1.9, 1]), [0.985, 0.94], [1, 0.72], [1, 0]];
  const at = (i, j) => { const [t, k] = rows[j], [a, b] = cut[i % cut.length], n = (q) => (hash(i % cut.length, j + seed * 30, q) - 0.5) * 0.05 * (k ? 1 : 0), m = 0.5; return [t * l + (k === 0 ? 0 : n(1)), foot + (m + (b - m) * k) * H + (b ? n(2) * 0.8 : 0), a * w * k + n(3)]; };
  // (one column more than the outline has points, back to the first one: without it the ends were open at the bottom)
  F.vis(skin(`hedge${seed}`, cut.length + 1, rows.length, at, null, 80), leafMat(), 0, 0, 0);
  // loose leaves on it, so that its outline isn't a straight line
  for (let i = 0; i < 420; i++) {
    const r = (k) => hash(i, k + seed * 9, 122), t = r(1) * 2 - 1, c = 0.4 + r(2) * (cut.length - 1.8), k = Math.floor(c), f = c - k, [a0, b0] = cut[k], [a1, b1] = cut[k + 1];
    F.vis(sheet(0.06, 0.036), leafMat(), t * l * 0.99, foot + (b0 + (b1 - b0) * f) * H + 0.012, (a0 + (a1 - a0) * f) * (w + 0.018), { ...c1, rx: r(3) * 6.3, ry: r(4) * 6.3, rz: r(5) * 6.3, tint: pick([0xffffff, 0xe6f2c8, 0xcfe6b0], r(6)) });
  }
}
