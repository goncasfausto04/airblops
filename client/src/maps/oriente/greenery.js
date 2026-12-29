/**
 * The trees of the city outside: the real ones by the station (city-data.js TREES), rows along the avenue and before the
 * mall, and loose ones between the houses on the hills of Olivais. Four kinds: a round street tree, a jacaranda in
 * flower, an umbrella pine and a palm. All of the walls' picture (its `leaves`), so they add no draw call; no colliders,
 * no shadows (those are painted on the streets).
 *
 * API: greenery(B)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { box, each, far, landAt, materials, plain, ROW, shape, SIDE, V, WALKWAYS } from './city-kit.js';
import { BLOCKS, ROADS, TREES } from './city-data.js';
import { STREET } from './layout.js';

const H = Assets.hash, BARK = 0x6b5a48;

/** A crown of leaves about 1 in radius: `n` clumps round a middle one, darker underneath. What is inside another clump is left out. */
function crown(n, seed) {
  const clumps = [[0, 0.12, 0, n ? 0.78 : 1]], pos = [], nor = [], uv = [], shade = [], ball = new THREE.IcosahedronGeometry(1, 0).attributes.position;
  for (let i = 0; i < n; i++) { const a = (i + H(i, 1, seed) * 0.6) / n * Math.PI * 2, r = 0.5 + H(i, 2, seed) * 0.14; clumps.push([Math.cos(a) * r, (H(i, 3, seed) - 0.6) * 0.5, Math.sin(a) * r, 0.44 + H(i, 4, seed) * 0.16]); }
  clumps.forEach(([cx, cy, cz, r], c) => {
    const turn = H(c, 5, seed) * 6, [ct, st] = [Math.cos(turn), Math.sin(turn)];
    for (let i = 0; i < ball.count; i += 3) {
      const face = [0, 1, 2].map((k) => { const [x, y, z] = [ball.getX(i + k), ball.getY(i + k), ball.getZ(i + k)]; return [x * ct - z * st, y, x * st + z * ct]; });
      const at = face.map(([x, y, z]) => [cx + x * r, cy + y * r, cz + z * r]);
      if (clumps.some(([x, y, z, q], k) => k !== c && at.every((p) => Math.hypot(p[0] - x, p[1] - y, p[2] - z) < q * 0.86))) continue;
      at.forEach(([x, y, z], k) => {
        const m = [0, 1, 2].map((j) => face[k][j] * 0.6 + [x, y, z][j] * 0.4), l = Math.hypot(...m);
        pos.push(x, y, z); nor.push(...m.map((v) => v / l)); uv.push(((x * 0.8 + z * 0.6) * 4 + seed * 9) / SIDE, V('leaves', ROW / 2 + y * 5));
        shade.push(Math.min(1, 0.42 + 0.3 * (y + 0.8) + 0.16 * face[k][1] + H(c, 6, seed) * 0.12));
      });
    }
  });
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['bakedShade', shade, 1]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  g.setIndex([...Array(pos.length / 3).keys()]);
  return g;
}
/** A palm's leaves, from its top: narrow, bent down, seen from both sides. */
function fronds(seed) {
  const s = shape();
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2 + H(i, 1, seed), c = Math.cos(a), d = Math.sin(a), lift = 0.5 + H(i, 2, seed) * 0.7, at = (r, y, w) => [c * r - d * w, y, d * r + c * w];
    const p = [at(0, 0, 0), at(1.5, lift, 0.42), at(1.5, lift, -0.42), at(3.1, lift - 1.5, 0)];
    s.quad([p[0], p[1], p[2]]); s.quad([p[0], p[2], p[1]]); s.quad([p[1], p[3], p[2]]); s.quad([p[1], p[2], p[3]]);
  }
  return s;
}

let shapes = null;
function kit() {
  return shapes ||= { round: [1, 2, 3].map((k) => crown(6, k)), small: [4, 5].map((k) => crown(0, k)), trunk: plain(new THREE.CylinderGeometry(0.7, 1, 1, 5, 1, true)), stick: plain(new THREE.CylinderGeometry(0.8, 1, 1, 3, 1, true)) };
}
const GREENS = [0x7f9a48, 0x6b8f45, 0x8aa050, 0x5f8648], PINES = [0x55783c, 0x4b6d3a], VIOLET = [0xb7a2dc, 0xa892d4, 0xc3aee2];

/** A tree of a kind, h high, on the land at x, z. `small`: fewer triangles. */
function tree(B, kind, x, z, h, small = false) {
  const K = kit(), y = STREET + landAt(x, z), k = (i) => H(x, z, 60 + i), of = (all, i) => all[Math.floor(k(i) * all.length)], mat = materials().walls, leaf = of(small ? K.small : K.round, 1);
  const stem = (tall, r) => B.vis(small ? K.stick : K.trunk, mat, x, y + tall / 2, z, { ...far, sx: r, sy: tall, sz: r, tint: BARK });
  if (kind === 'palm') { stem(h, 0.2); fronds(Math.floor(k(2) * 99)).done(B, 0x7c9a4a, x, y + h, z, { ry: k(3) * 6 }); return; }
  const pine = kind === 'pine', wide = h * (pine ? 0.42 : 0.34 + k(4) * 0.08), tall = pine ? h * 0.17 : h * 0.34, mid = pine ? h * 0.84 : h - tall;
  stem(mid, h * 0.022 + 0.05);
  B.vis(leaf, mat, x, y + mid, z, { ...far, sx: wide, sy: tall, sz: wide, ry: k(5) * 6, tint: of(pine ? PINES : kind === 'jacaranda' ? VIOLET : GREENS, 6) });
}

/** Whether a tree has room at x, z: clear of every building and street. */
function finder() {
  const boxes = [], lines = [];
  each(BLOCKS, 3, (_, p) => boxes.push(box(p)));
  each(ROADS, 1, ([w], p) => { for (let i = 0; i + 3 < p.length; i += 2) lines.push([w / 2 + 2.5, ...p.slice(i, i + 4)]); });
  return (x, z) => !boxes.some(([x0, x1, z0, z1]) => x > x0 - 3 && x < x1 + 3 && z > z0 - 3 && z < z1 + 3) && !lines.some(([r, ax, az, bx, bz]) => {
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(ax + dx * t - x, az + dz * t - z) < r;
  });
}

/** Whether x is under one of the walkways to the mall. */
const under = (x) => WALKWAYS.some((w) => Math.abs(x - w) < 5);

export function* greenery(B) {
  for (let i = 0; i < TREES.length; i += 2) { const [x, z] = [TREES[i], TREES[i + 1]], r = H(x, z, 7); if (z > 0 || z < -116 || !under(x)) tree(B, z > 60 && r > 0.8 ? 'jacaranda' : 'round', x, z, 6.5 + r * 4); }
  yield;
  // Down the avenue's green middle, before the mall and at the corners of the square
  for (let x = -290; x <= 290; x += 13) if (Math.abs(Math.abs(x) - 99) > 27 && Math.abs(x) > 14 && !under(x)) tree(B, 'jacaranda', x, -97.7, 5.4 + H(x, 1, 8) * 1.6);
  for (const x of [-70, -58, -47, -36, 33, 44, 56]) tree(B, 'palm', x, -111.6, 7 + H(x, 2, 8) * 2.5);
  for (const x of [-66, -54, 53, 65]) for (const z of [-79, -68]) tree(B, 'round', x, z, 7 + H(x, z, 8) * 2);
  yield;
  // The hills to the west: thicker near the station, and in the park behind the bus station
  const free = finder();
  let n = 0;
  for (let i = 0; i < 1500 && n < 380; i++) {
    const park = i % 5 === 0, r = 190 + H(i, 1, 9) ** 1.4 * 900, a = (H(i, 2, 9) * 0.86 + 0.07) * Math.PI, x = park ? (H(i, 5, 9) - 0.5) * 260 : Math.cos(a) * r, z = park ? 250 + H(i, 6, 9) * 420 : Math.sin(a) * r;
    if (z < 60 || (Math.abs(x) < 95 && z < 248) || !free(x, z)) continue;
    n++; tree(B, H(i, 3, 9) < 0.4 ? 'pine' : 'round', x, z, 8 + H(i, 4, 9) * 5, Math.hypot(x, z) > 330);
    if (n % 40 === 0) yield;
  }
}
