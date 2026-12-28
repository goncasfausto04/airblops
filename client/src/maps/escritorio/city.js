/**
 * Outside the windows, five storeys down: the street with its tram and trees, an avenue going down to a square, an
 * arch and the river, the old town's roofs on a grid, the castle on its hill on the left and a church on the one to
 * the right. Scenery only: no shadows, no colliders. It costs little because its light is painted in (soup.js), the
 * detail is in the pictures (facades.js), and houses further away are simpler. What moves is in traffic.js, the sky
 * and the far bank in skyline.js.
 *
 * API: city(B), land(x, z) -> height of the ground
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { ARCADE, cell, cityPaint, DARK, DORMER, FLAT, FRONTS, LEAF, PLAIN, TILES } from './facades.js';
import { HX, HZ, STREET } from './layout.js';
import { soup, still } from './soup.js';

/** The grid: blocks of BW x BL metres, STREETS between them, the first column beside the avenue. */
const BW = 17, BL = 36, STREETS = 10, PX = BW + STREETS, PZ = BL + STREETS, COL0 = 23.5, ROW0 = 62;
export const AVENUE = 15;              // half the avenue's width
const SQUARE = [184, 250];             // the square by the river: where it starts and ends
export const QUAY = 256;
const H = Assets.hash, WHITE = [1, 1, 1];

const bump = (x, z, cx, cz, rx, rz, h) => h * Math.exp(-(((x - cx) / rx) ** 2) - ((z - cz) / rz) ** 2);
/** The ground: flat round our building, down to the river, up to the castle (east) and the church (west). */
export function land(x, z) {
  const t = Math.min(1, Math.max(0, (z - 44) / (QUAY - 44)));
  const hills = z > QUAY - 2 ? 0 : bump(x, z, 215, 100, 78, 62, 44) + bump(x, z, -250, 118, 100, 70, 26);
  return STREET - t * 18 + hills;
}

export function* city(B) {
  const paint = cityPaint(), S = soup();
  ground(B, paint);
  const own = cell(12);                                // our own building, for who looks down along it
  for (let k = 0; k < 4; k++) {
    const a = -HX - 0.4 + k * (HX + 0.4) / 2, b = a + (HX + 0.4) / 2;
    S.box(a, STREET, -HZ - 0.4, b, -0.35, HZ + 0.4, own, WHITE, { keep: true });
  }
  for (let c = 0; c < 30; c++) for (const s of [-1, 1]) for (let r = -7; r <= 3; r++) {
    if (r === -7) yield;
    const x = s * (COL0 + c * PX), z = ROW0 + r * PZ, X = Math.abs(x);
    if (r < 0 && X < 45) continue;                                        // our own block
    if (z < -10 && X < 34 - z * 0.55) continue;                           // behind the wall without windows
    if (r === 3 && c < 2) continue;                                       // the square
    if (Math.hypot(x - 215, (z - 100) * 1.2) < 34) continue;              // the castle's hilltop
    const d = Math.hypot(Math.max(0, X - HX), Math.max(0, z - BL / 2 - HZ, -HZ - z - BL / 2));
    if (d < 330) block(S, x, z, d, c * s * 37 + r); else farBlock(S, x, z, c * s * 37 + r);
  }
  yield;
  square(S); castle(S); church(S); trees(S); terraces(S); yield;
  S.meshes(paint.atlas).forEach(B.mesh);
}

// ---- The ground ----
/** A patch of ground over a list of x and z lines, following the land; uvAt(x, z) -> [u, v]. */
function sheet(xs, zs, lift, uvAt, mat) {
  const pos = [], uv = [], col = [], idx = [];
  zs.forEach((z) => xs.forEach((x) => { pos.push(x, land(x, z) + lift, z); uv.push(...uvAt(x, z)); col.push(1.02, 1.0, 0.97); }));
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) { const a = j * xs.length + i, b = a + 1, c = a + xs.length, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return still(new THREE.Mesh(g, mat));
}
const steps = (a, b, d) => Array.from({ length: Math.round((b - a) / d) + 1 }, (_, i) => a + i * d);

function ground(B, paint) {
  const T = PZ / 3, zs = steps(ROW0 - PZ / 2 - T * 24, ROW0 - PZ / 2 + T * 14, T).concat(QUAY);
  const half = (s) => (s > 0 ? [0, ...steps(COL0 - PX / 2, COL0 - PX / 2 + PX * 16, PX / 2), 900, 1300] : [-1300, -900, ...steps(-COL0 + PX / 2 - PX * 16, -COL0 + PX / 2, PX / 2), 0]);
  // (two halves, so the pattern is the same either side of the avenue)
  [1, -1].forEach((s) => B.mesh(sheet(half(s), zs, 0, (x, z) => [(Math.abs(x) - COL0) / PX + 0.5, (z - ROW0) / PZ + 0.5], paint.grid)));
  const down = zs.filter((z) => z > 38 && z < SQUARE[0] + 8);
  B.mesh(sheet([-AVENUE, AVENUE], down, 0.22, (x, z) => [(x + AVENUE) / (AVENUE * 2), -z / PZ], paint.avenue));
  B.mesh(sheet(steps(-460, 460, 92), [HZ + 0.4, HZ + 26], 0.36, (x, z) => [x / PZ, 1 - (z - HZ - 0.4) / 25.6], paint.front));
}

// ---- Houses ----
const CLAY = [[0.88, 0.86, 0.86], [0.70, 0.74, 0.78], [0.98, 1.06, 1.06], [0.78, 0.70, 0.68]];
/** A block: two rows of houses back to back, their fronts on the two long streets. d: how far it is from us. */
function block(S, x, z, d, seed) {
  const r = (k) => H(seed, k, 211);
  if (d > 60 && r(0) < 0.05) return garden(S, x, z, seed);
  if (r(1) < 0.1 && d > 50) return flats(S, x - BW / 2, z - BL / 2, x + BW / 2, z + BL / 2, land(x, z), 12 + (r(2) < 0.5 ? 1 : 0), d, seed);
  const n = 4, L = BL / n;
  for (const s of [-1, 1]) {
    let last = -1;
    for (let i = 0; i < n; i++) {
      let f = Math.floor(H(seed, i * 2 + s, 212) * 12); if (f === last) f = (f + 5) % 12; last = f;
      const z0 = z - BL / 2 + i * L, x0 = s < 0 ? x - BW / 2 : x;
      house(S, x0, z0, x0 + BW / 2, z0 + L, land(x + s * BW / 4, z0 + L / 2), s, f, i === 0, i === n - 1, d, seed * 13 + i * 2 + s);
    }
  }
}

function house(S, x0, z0, x1, z1, g, s, f, first, end, d, seed) {
  const q = (k) => H(seed, k, 213), F = FRONTS[f], R = cell(f), v = 0.92 + q(1) * 0.16, tint = [v, v, v], plain = [0.9 * v, 0.86 * v, 0.78 * v];
  const y = g + (F.floors + 1.1) * 3.2 + (q(2) - 0.5) * 1.2, xm = (x0 + x1) / 2, e = 0.45, rh = 2.3 + q(3) * 0.8, foot = { foot: 0.3 };
  const uneven = d > 40 && Math.abs(land(x0, z0) - land(x1, z1)) > 0.6;
  if (uneven) S.box(x0, g - 9, z0, x1, g, z1, PLAIN, plain);
  // the front on its street, and the row's ends
  if (s > 0) S.quad([x1, g, z1], [x1, g, z0], [x1, y, z0], [x1, y, z1], R, tint, foot); else S.quad([x0, g, z0], [x0, g, z1], [x0, y, z1], [x0, y, z0], R, tint, foot);
  if (s > 0) S.quad([x0, y - 7, z0], [x0, y - 7, z1], [x0, y, z1], [x0, y, z0], PLAIN, plain); else S.quad([x1, y - 7, z1], [x1, y - 7, z0], [x1, y, z0], [x1, y, z1], PLAIN, plain);
  S.quad([x1, first ? g : y - 6, z0], [x0, first ? g : y - 6, z0], [x0, y, z0], [x1, y, z0], first ? R : PLAIN, first ? tint : plain, first ? foot : {});
  if (z1 < 0) S.quad([x0, end ? g : y - 6, z1], [x1, end ? g : y - 6, z1], [x1, y, z1], [x0, y, z1], end ? R : PLAIN, end ? tint : plain, end ? foot : {});
  // the roof: two slopes along the street, sloped in at the row's ends
  const c = CLAY[Math.floor(q(4) * 4)], a0 = z0 - (first ? e : 0), a1 = z1 + (end ? e : 0), r0 = z0 + (first ? 3.4 : 0), r1 = z1 - (end ? 3.4 : 0), X0 = x0 - e, X1 = x1 + e, top = y + rh;
  S.quad([X0, y, a0], [X0, y, a1], [xm, top, r1], [xm, top, r0], TILES, c);
  S.quad([X1, y, a1], [X1, y, a0], [xm, top, r0], [xm, top, r1], TILES, c);
  const tri = [[TILES[0], TILES[1]], [TILES[2], TILES[1]], [(TILES[0] + TILES[2]) / 2, TILES[3]]], flat = [[PLAIN[0], PLAIN[1]], [PLAIN[2], PLAIN[1]], [PLAIN[2], PLAIN[3]]];
  S.tri([X1, y, a0], [X0, y, a0], [xm, top, r0], first ? tri : flat, first ? c : plain);
  S.tri([X0, y, a1], [X1, y, a1], [xm, top, r1], end ? tri : flat, end ? c : plain);
  if (d > 170) return;
  // up close: dormers on the side we see, a chimney, a skylight
  const side = Math.abs(xm) < 40 ? s : xm > 0 ? -1 : 1, edge = side > 0 ? x1 : x0;
  if (q(5) < 0.72) (q(6) < 0.5 ? [0.28, 0.72] : [0.5]).forEach((t) => {
    const zc = z0 + (z1 - z0) * t, xa = edge - side * 0.9, xb = edge - side * 2.9, ya = y + rh * 0.2, yb = ya + 1.5;
    S.box(Math.min(xa, xb), ya, zc - 0.75, Math.max(xa, xb), yb, zc + 0.75, PLAIN, [0.96, 0.93, 0.86], { topRect: TILES, top: c });
    const xf = xa + side * 0.04;
    if (side > 0) S.quad([xf, ya, zc + 0.75], [xf, ya, zc - 0.75], [xf, yb, zc - 0.75], [xf, yb, zc + 0.75], DORMER, WHITE); else S.quad([xf, ya, zc - 0.75], [xf, ya, zc + 0.75], [xf, yb, zc + 0.75], [xf, yb, zc - 0.75], DORMER, WHITE);
  });
  const zc = z0 + 1.2 + q(7) * 1.5, xc = xm + (q(8) - 0.5) * 2.4;
  S.box(xc - 0.35, y + rh * 0.4, zc - 0.6, xc + 0.35, top + 0.9, zc + 0.6, PLAIN, [0.95, 0.9, 0.82], { topRect: DARK });
  if (q(9) < 0.4) S.box(xc - 0.5, top + 0.9, zc - 0.75, xc + 0.5, top + 1.02, zc + 0.75, PLAIN, [0.8, 0.5, 0.38]);
}

/** Flats: a taller, newer block with a flat roof, its plant and a few terraces. */
function flats(S, x0, z0, x1, z1, g, f, d, seed) {
  const R = cell(f), y = g + 21 + H(seed, 5, 214) * 5, w = (z1 - z0) / 3, o = { foot: 0.3 };
  for (let k = 0; k < 3; k++) {
    const a = z0 + k * w, b = a + w;
    S.quad([x1, g - 4, b], [x1, g - 4, a], [x1, y, a], [x1, y, b], R, WHITE, o); S.quad([x0, g - 4, a], [x0, g - 4, b], [x0, y, b], [x0, y, a], R, WHITE, o);
  }
  S.quad([x1, g - 4, z0], [x0, g - 4, z0], [x0, y, z0], [x1, y, z0], R, WHITE, o); S.quad([x0, g - 4, z1], [x1, g - 4, z1], [x1, y, z1], [x0, y, z1], R, WHITE, o);
  S.quad([x0, y - 0.7, z1], [x1, y - 0.7, z1], [x1, y - 0.7, z0], [x0, y - 0.7, z0], FLAT, [0.86, 0.84, 0.82]);
  // the parapet: a little out over the walls, which end behind it (in one plane they flicker)
  const X0 = x0 - 0.12, X1 = x1 + 0.12, Z0 = z0 - 0.12, Z1 = z1 + 0.12;
  [[X0, x0 + 0.3, Z0, Z1], [x1 - 0.3, X1, Z0, Z1], [X0, X1, Z0, z0 + 0.3], [X0, X1, z1 - 0.3, Z1]].forEach(([a, b, p, q]) => S.box(a, y - 0.7, p, b, y + 0.35, q, PLAIN, [0.92, 0.9, 0.86]));
  if (d > 200) return;
  S.box(x0 + 5, y - 0.7, z0 + 12, x0 + 11, y + 2.4, z0 + 19, PLAIN, [0.88, 0.86, 0.82], { topRect: FLAT });
  for (let k = 0; k < 4; k++) S.box(x0 + 3 + k * 2.8, y - 0.7, z0 + 4, x0 + 5 + k * 2.8, y + 0.5, z0 + 6, PLAIN, [0.72, 0.75, 0.78], { topRect: DARK });
}

/** Further than anyone can make out windows' shapes: each half of a block in one piece. */
function farBlock(S, x, z, seed) {
  for (const s of [-1, 1]) {
    const q = (k) => H(seed, k * 2 + s, 215), f = Math.floor(q(1) * 12), g = land(x, z), y = g + 12 + q(2) * 6, z0 = z + (s < 0 ? -BL / 2 : 0), z1 = z0 + BL / 2, x0 = x - BW / 2, x1 = x + BW / 2, xm = x, R = cell(f), c = CLAY[Math.floor(q(3) * 4)];
    const face = x > 0 ? x0 : x1;
    if (x > 0) S.quad([face, g - 6, z0], [face, g - 6, z1], [face, y, z1], [face, y, z0], R, WHITE); else S.quad([face, g - 6, z1], [face, g - 6, z0], [face, y, z0], [face, y, z1], R, WHITE);
    S.quad([x1, g - 6, z0], [x0, g - 6, z0], [x0, y, z0], [x1, y, z0], R, WHITE);
    S.quad([x0, y, z0], [x0, y, z1], [xm, y + 4, z1 - 4], [xm, y + 4, z0 + 4], TILES, c); S.quad([x1, y, z1], [x1, y, z0], [xm, y + 4, z0 + 4], [xm, y + 4, z1 - 4], TILES, c);
    S.tri([x1, y, z0], [x0, y, z0], [xm, y + 4, z0 + 4], [[TILES[0], TILES[1]], [TILES[2], TILES[1]], [TILES[2], TILES[3]]], c);
  }
}

// ---- Trees ----
const GREENS = [[0.36, 0.58, 0.2], [0.28, 0.5, 0.2], [0.44, 0.62, 0.22]], JACARANDA = [0.62, 0.46, 0.95];
/** near: a lump with four more round it and a trunk; otherwise one of 20. */
function tree(S, x, z, r, near, tint, seed) {
  const g = land(x, z), q = (k) => H(seed, k, 216) - 0.5;
  if (!near) { S.blob(x, g + 2.2 + r * 0.9, z, r, LEAF, tint, seed, 0); return; }
  S.box(x - 0.2, g, z - 0.2, x + 0.2, g + 4, z + 0.2, PLAIN, [0.3, 0.22, 0.16]);
  S.blob(x, g + 3.4 + r * 0.85, z, r * 0.82, LEAF, tint, seed);
  for (let k = 0; k < 3; k++) { const a = k * 2.1 + q(1) * 3, l = 0.5 + q(k + 2) * 0.16; S.blob(x + Math.cos(a) * r * 0.72, g + 3.1 + r * (0.62 + q(k + 6) * 0.5), z + Math.sin(a) * r * 0.72, r * l, LEAF, tint.map((c) => c * (0.9 + (k % 3) * 0.1)), seed + k + 1, k < 2 ? 1 : 0); }
}
function garden(S, x, z, seed) {
  const g = land(x, z) + 0.15;
  S.quad([x - BW / 2, g, z + BL / 2], [x + BW / 2, g, z + BL / 2], [x + BW / 2, g, z - BL / 2], [x - BW / 2, g, z - BL / 2], LEAF, [0.34, 0.48, 0.2]);
  for (let k = 0; k < 9; k++) tree(S, x + (H(seed, k, 217) - 0.5) * 14, z + (H(seed, k, 218) - 0.5) * 32, 2.4 + H(seed, k, 219) * 1.6, false, GREENS[k % 3], seed + k);
}
function trees(S) {
  for (let k = -7; k <= 7; k++) if (k) tree(S, k * 11.5 + (k > 0 ? 5 : -5), HZ + 23.6, 2.5 + H(k, 1, 220) * 0.7, Math.abs(k) < 6, k % 3 ? GREENS[(k + 9) % 3] : JACARANDA, k + 50);
  for (let z = 52, i = 0; z < 174; z += PZ / 3, i++) [-11.7, 0, 11.7].forEach((x, j) => tree(S, x, z, (j === 1 ? 2.1 : 2.4) + H(i, j, 221) * 0.6, z < 115, j === 1 ? GREENS[i % 3] : (i + j) % 4 === 0 ? JACARANDA : GREENS[(i + j) % 3], i * 3 + j + 80));
  [-1, 1].forEach((s) => { for (let k = 0; k < 7; k++) tree(S, s * 30.4, -26 + k * 8, 1.7, k > 2, GREENS[k % 3], s * 9 + k + 130); });
  for (let x = -440; x <= 440; x += 15) if (Math.abs(x) > 66) tree(S, x, QUAY - 9, 3, false, GREENS[Math.abs(x) % 3], x + 900);
}

/** Café umbrellas on the pavement across the street. */
function terraces(S) {
  const tints = [[1.1, 1.08, 1.0], [0.82, 0.16, 0.12], [1.05, 0.62, 0.12]];
  for (let k = 0; k < 16; k++) {
    const x = (k < 8 ? -62 : 22) + (k % 8) * 5.4, z = HZ + 21.2 + (k % 2) * 1.6, y = STREET + 2.9, t = tints[Math.floor((k % 8) / 3 + (k > 7 ? 1 : 0)) % 3], n = 8, r = 1.5;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; S.tri([x + Math.cos(b) * r, y - 0.55, z + Math.sin(b) * r], [x + Math.cos(a) * r, y - 0.55, z + Math.sin(a) * r], [x, y, z], [[PLAIN[0], PLAIN[1]], [PLAIN[2], PLAIN[1]], [PLAIN[2], PLAIN[3]]], t, { k: [0.9, 0.9, 1.05] }); }
  }
}

// ---- Landmarks (our own shapes, only of the kind Lisbon has) ----
/** The square: arcaded yellow wings on three sides, the arch over the avenue's end, a statue. */
function square(S) {
  const [z0, z1] = SQUARE, gold = [1.02, 1, 0.96];
  for (let x = -46; x < 46; x += 11.5) for (let z = z0; z < z1 - 1; z += 11) {
    const y = (a, b) => land(a, b) + 0.5; S.quad([x, y(0, z + 11), z + 11], [x + 11.5, y(0, z + 11), z + 11], [x + 11.5, y(0, z), z], [x, y(0, z), z], FLAT, [1.12, 1.1, 1.06]);
  }
  const wing = (x0, a, x1, b, along) => {
    const g = land(0, (a + b) / 2), y = g + 12, n = Math.round((along === 'z' ? b - a : x1 - x0) / 22) || 1, xm = (x0 + x1) / 2, zm = (a + b) / 2;
    for (let k = 0; k < n; k++) {
      if (along === 'z') { const p = a + (b - a) * k / n, q = a + (b - a) * (k + 1) / n; S.quad([x1, g, q], [x1, g, p], [x1, y, p], [x1, y, q], ARCADE, gold); S.quad([x0, g, p], [x0, g, q], [x0, y, q], [x0, y, p], ARCADE, gold); }
      else { const p = x0 + (x1 - x0) * k / n, q = x0 + (x1 - x0) * (k + 1) / n; S.quad([q, g, a], [p, g, a], [p, y, a], [q, y, a], ARCADE, gold); }
    }
    if (along === 'z') { S.quad([x1, g, a], [x0, g, a], [x0, y, a], [x1, y, a], ARCADE, gold); S.quad([x0, y, a], [x0, y, b], [xm, y + 3.4, b - 5], [xm, y + 3.4, a + 5], TILES, CLAY[0]); S.quad([x1, y, b], [x1, y, a], [xm, y + 3.4, a + 5], [xm, y + 3.4, b - 5], TILES, CLAY[0]); S.tri([x1, y, a], [x0, y, a], [xm, y + 3.4, a + 5], [[TILES[0], TILES[1]], [TILES[2], TILES[1]], [TILES[2], TILES[3]]], CLAY[0]); }
    else { S.quad([x1, y, a], [x0, y, a], [x0, y + 3, zm], [x1, y + 3, zm], TILES, CLAY[0]); S.quad([x0, y, b], [x1, y, b], [x1, y + 3, zm], [x0, y + 3, zm], TILES, CLAY[0]); }
  };
  [-1, 1].forEach((s) => { wing(s > 0 ? 46 : -59, z0 - 8, s > 0 ? 59 : -46, z1 - 4, 'z'); wing(s > 0 ? 9 : -46, z0 - 9, s > 0 ? 46 : -9, z0 + 1, 'x'); });
  // the arch: two piers, the span cut in steps, an attic with figures
  const g = land(0, z0 - 5), za = z0 - 11, zb = z0 + 1.5, st = [0.92, 0.88, 0.79], B = (a, b, c, d, e, f) => S.box(a, g + b, c, d, g + e, f, PLAIN, st);
  [-1, 1].forEach((s) => { B(Math.min(s * 4.6, s * 10), 0, za, Math.max(s * 4.6, s * 10), 15, zb); [5.6, 9].forEach((x) => B(s * x - 0.5, 0, za - 0.9, s * x + 0.5, 13.6, za)); for (let k = 0; k < 5; k++) { const w = 4.6 * Math.cos((k / 5) * Math.PI / 2), w1 = 4.6 * Math.cos(((k + 1) / 5) * Math.PI / 2), y = 10.2 + 4.6 * Math.sin((k / 5) * Math.PI / 2); B(Math.min(s * w1, s * w), y, za, Math.max(s * w1, s * w), 15.2, zb); } });
  B(-10.8, 15, za - 1.2, 10.8, 16, zb); B(-7.4, 16, za + 0.6, 7.4, 20, zb - 0.6); B(-8, 20, za, 8, 20.7, zb);
  [[0, 5], [-2.6, 3.2], [2.6, 3.2]].forEach(([x, h]) => { B(x - 0.8, 20.7, za + 4, x + 0.8, 20.7 + h * 0.75, za + 6); S.blob(x, g + 20.7 + h * 0.88, za + 5, 0.7, PLAIN, st, 3, 0, 1); });
  const m = land(0, 222) + 0.5; S.box(-3, m, 219, 3, m + 6, 225, PLAIN, st); S.box(-1.1, m + 6, 220, 1.1, m + 9.5, 224.5, PLAIN, [0.3, 0.42, 0.36]); S.box(-0.6, m + 9.5, 221.6, 0.6, m + 12, 222.8, PLAIN, [0.3, 0.42, 0.36]);
}

/** The castle: walls with battlements and square towers on the wooded hilltop. */
function castle(S) {
  const cx = 215, cz = 100, st = [0.86, 0.76, 0.6], g = land(cx, cz) - 4;
  const teeth = (x0, z0, x1, z1, y) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 2.6); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; S.box(x - 0.6, y, z - 0.6, x + 0.6, y + 1.3, z + 0.6, PLAIN, st); } };
  const wall = (x0, z0, x1, z1, h) => { S.box(Math.min(x0, x1) - 0.8, g - 8, Math.min(z0, z1) - 0.8, Math.max(x0, x1) + 0.8, g + h, Math.max(z0, z1) + 0.8, FLAT, st, { foot: 0.25 }); teeth(x0, z0, x1, z1, g + h); };
  const tower = (x, z, r, h) => { S.box(x - r, g - 8, z - r, x + r, g + h, z + r, FLAT, st.map((c) => c * 1.06), { foot: 0.25 }); [[-1, -1, 1, -1], [-1, 1, 1, 1], [-1, -1, -1, 1], [1, -1, 1, 1]].forEach(([a, b, c, d]) => teeth(x + a * (r - 0.6), z + b * (r - 0.6), x + c * (r - 0.6), z + d * (r - 0.6), g + h)); };
  const X = 24, Z = 19;
  wall(cx - X, cz - Z, cx + X, cz - Z, 10); wall(cx - X, cz + Z, cx + X, cz + Z, 10); wall(cx - X, cz - Z, cx - X, cz + Z, 10); wall(cx + X, cz - Z, cx + X, cz + Z, 10);
  [[-X, -Z], [X, -Z], [-X, Z], [X, Z], [-X, 0], [0, -Z]].forEach(([x, z], k) => tower(cx + x, cz + z, 3.4, 14 + (k % 3) * 2)); tower(cx + 5, cz + 4, 5, 22);
  S.box(cx + 4.9, g + 22, cz + 3.9, cx + 5.1, g + 31, cz + 4.1, PLAIN, WHITE); S.box(cx + 5.1, g + 28, cz + 3.95, cx + 9.1, g + 30.6, cz + 4.05, PLAIN, [0.75, 0.1, 0.1]); S.box(cx + 5.1, g + 28, cz + 3.9, cx + 6.7, g + 30.6, cz + 4.1, PLAIN, [0.05, 0.4, 0.15]);
  for (let k = 0; k < 90; k++) { const a = H(k, 1, 222) * Math.PI * 2, r = 29 + H(k, 2, 222) * 13, x = cx + Math.cos(a) * r * 1.15, z = cz + Math.sin(a) * r * 0.95; S.blob(x, land(x, z) + 2.4, z, 3 + H(k, 3, 222) * 2, LEAF, k % 4 ? [0.24, 0.42, 0.17] : [0.34, 0.5, 0.2], k + 300, 0, 1); }
}

/** A white church with two towers and a dome, on the hill to the west. */
function church(S) {
  const x = -236, z = 124, g = land(x, z) - 2, w = [1.16, 1.12, 1.04], B = (a, b, c, d, e, f, t = w) => S.box(x + a, g + b, z + c, x + d, g + e, z + f, PLAIN, t, { foot: 0.1 });
  B(-9, 0, -8, 9, 24, 16); [-1, 1].forEach((s) => { B(s * 11 - 3.4, 0, -10, s * 11 + 3.4, 32, -3); B(s * 11 - 2.2, 32, -8.7, s * 11 + 2.2, 37, -4.3); S.blob(x + s * 11, g + 37.6, z - 6.5, 2.3, PLAIN, w, 2, 0, 1.2); });
  B(-5, 24, 0, 5, 30, 10);
  const n = 14, R = 6.2, at = (i, t) => { const a = (i / n) * Math.PI * 2, r = R * Math.cos(t); return [x + Math.cos(a) * r, g + 30 + Math.sin(t) * 8, z + 5 + Math.sin(a) * r]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) S.quad(at(i + 1, j * 0.3), at(i, j * 0.3), at(i, (j + 1) * 0.3), at(i + 1, (j + 1) * 0.3), PLAIN, w);
  B(-0.9, 37.6, 4.1, 0.9, 41, 5.9);
}
