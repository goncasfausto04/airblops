/**
 * The shell: floor, ceiling with its lights, the walls, the windows (which don't break: nobody falls out of the
 * fifth floor), the lifts' block, the meeting room (whose panes do break, and whose roof can be stood on), the
 * stepped seats, and the upper level: galleries, bridge, stairs, parapets.
 *
 * API: building(B, M)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { BRIDGE, C, CEILING, CORE, GALLERY, HX, HZ, LOFT, ROOM, SEATS, SLAB, STAIRS } from './layout.js';
import { letters, officeMats, sign } from './materials.js';
import { placed } from './placed.js';

const c = { cast: false };

export function building(B, M) {
  const O = officeMats();
  floors(B, M, O);
  ceiling(B, M, O);
  walls(B, O);
  windows(B, O);
  core(B, M, O);
  meetingRoom(B, M, O);
  seats(B, O);
  [false, true].forEach((turn) => gallery(placed(B, { turn }), M, O));
  bridge(B, M, O);
}

/** Carpet, a blue path through it, boards in the kitchen. The physics' own ground is the floor. */
function floors(B, M, O) {
  const flat = (x0, z0, x1, z1, mat, tint, y) => B.vis(B.plane(x1 - x0, z1 - z0), mat, (x0 + x1) / 2, y, (z0 + z1) / 2, { ...c, tint });
  flat(-HX - 0.3, -HZ - 0.3, HX + 0.3, HZ + 0.3, O.carpet, 0x6f7c8a, 0);
  flat(-HX, -HZ, GALLERY.x, -9.6, M.wood, 0xd9b98c, 0.006);
  flat(GALLERY.x, 8.9, HX + 0, 9.9, O.carpet, 0x2f6ea8, 0.006);      // round the south of the hall
  flat(-HX, -9.2, -GALLERY.x, -8.2, O.carpet, 0x2f6ea8, 0.006);      // past the lifts
}

function lamp(B, M, O, x, y, z, along = 'x') {
  const size = (a, h, b) => (along === 'x' ? Assets.boxGeo(a, h, b) : Assets.boxGeo(b, h, a));
  B.vis(size(2.4, 0.03, 0.18), M.lightPanel, x, y - 0.015, z, { ...c, tint: 0xfff6ea, ao: false });
  B.vis(size(2.5, 0.02, 0.28), O.plain, x, y - 0.01, z, { ...c, tint: 0xc9ced3, ao: false });
}

function ceiling(B, M, O) {
  B.box(0, CEILING + 0.15, 0, HX * 2 + 0.8, 0.3, HZ * 2 + 0.8, O.ceiling, { tint: 0xffffff, ao: false });
  for (let x = -21; x <= 21.1; x += 6) [-13.4, -8, -2.6, 2.6, 8, 13.4].forEach((z) => {
    if (z < CORE.z && Math.abs(x) < CORE.x + 1.3) return;
    lamp(B, M, O, x, CEILING, z);
  });
  // Two air ducts down the length of the hall, with their joints
  [-5.3, 5.3].forEach((z) => {
    for (let x = -22.5; x < 23; x += 3) B.vis(Assets.cylGeo(0.275, 0.275, 0.06, 16), O.plain, x, CEILING - 0.45, z, { ...c, rz: Math.PI / 2, tint: 0xb4bbc2, ao: false });
    B.vis(Assets.cylGeo(0.26, 0.26, HX * 2, 16, true), O.plain, 0, CEILING - 0.45, z, { ...c, rz: Math.PI / 2, tint: 0xe6eaee, ao: false });
  });
}

/** Where the ends stop being solid and the windows start. */
const GLASS_FROM = -9.5;

function walls(B, O) {
  const T = 0.4;
  // North: solid. A navy band runs round the solid walls at sitting height
  B.boxMM(-HX - T, 0, -HZ - T, HX + T, CEILING, -HZ, O.plain, { tint: C.white });
  [[-HX, -CORE.x], [CORE.x, HX]].forEach(([a, b]) => B.vis(Assets.boxGeo(b - a, 0.1, 0.02), O.plain, (a + b) / 2, 5.9, -HZ + 0.01, { cast: false, tint: C.navy }));
  // The ends: solid beside the kitchen and the print corner, glazed along the desks (windows())
  [-1, 1].forEach((s) => {
    const x0 = s * HX, x1 = s * (HX + T);
    B.boxMM(Math.min(x0, x1), 0, -HZ, Math.max(x0, x1), CEILING, GLASS_FROM, O.plain, { tint: s < 0 ? C.navy : C.white });
    // the company's name in plain letters (no logo), on both ends
    const name = letters([{ text: 'AIRBUS', y: 0.4, size: 0.5, weight: 800, color: s < 0 ? '#ffffff' : '#00205b' }, { text: 'Lisboa', y: 0.82, size: 0.2, weight: 400, color: s < 0 ? '#8fc7e8' : '#1f6fb5' }], 1024, 400);
    B.vis(new THREE.PlaneGeometry(4.8, 1.875), name, s * (HX - 0.006), 4.9, -12.8, { cast: false, keepUV: true, ry: -s * Math.PI / 2 });
  });
}

/** One storey of glazed facade from y = base: sill, head, posts every couple of metres, clear glass that stops everything. */
function glazed(B, O, base, axis, at, from, to, out) {
  const T = 0.4, o = at + out * T, lo = Math.min(at, o), hi = Math.max(at, o), mid = (from + to) / 2, len = to - from;
  const y0 = base + 0.5, y1 = base + 2.75, top = base + CEILING / 2;
  const slab = (a, b, v0, v1, p0, p1, mat, opt) => (axis === 'x' ? B.boxMM(a, v0, p0, b, v1, p1, mat, opt) : B.boxMM(p0, v0, a, p1, v1, b, mat, opt));
  slab(from, to, base, y0, lo, hi, O.plain, { tint: C.white });
  slab(from, to, y1, top, lo, hi, O.plain, { tint: C.white });
  const c0 = at + out * 0.14, c1 = at + out * 0.26, p0 = Math.min(c0, c1), p1 = Math.max(c0, c1), n = Math.round(len / 2.5);
  for (let i = 0; i <= n; i++) {
    const a = from + (len * i) / n;
    slab(Math.max(from, a - 0.04), Math.min(to, a + 0.04), y0, y1, p0, p1, O.plain, { noCol: true, tint: C.dark });
  }
  const g = at + out * 0.2, h = y1 - y0, y = (y0 + y1) / 2;
  // (one box the whole length; fainter than the inside glass, or the city would go blue)
  if (axis === 'x') B.vis(Assets.boxGeo(len, h, 0.02), facadeGlass(), mid, y, g, { ...c, keepUV: true });
  else B.vis(Assets.boxGeo(0.02, h, len), facadeGlass(), g, y, mid, { ...c, keepUV: true });
  const f = at + out * 0.1;   // the collider starts just behind the sill's edge, so nobody stands in the window
  if (axis === 'x') B.collider(mid, y, f + out * 0.1, len, h, 0.2, 0, { surface: 'glass' });
  else B.collider(f + out * 0.1, y, mid, 0.2, h, len, 0, { surface: 'glass' });
}

let glass = null;
const facadeGlass = () => (glass ||= new THREE.MeshStandardMaterial({ color: 0x9cc4d8, roughness: 0.04, metalness: 0.4, transparent: true, opacity: 0.12, depthWrite: false, envMapIntensity: 0.7 }));

function windows(B, O) {
  [0, CEILING / 2].forEach((base) => {
    glazed(B, O, base, 'x', HZ, -HX, HX, 1);
    glazed(B, O, base, 'z', -HX, GLASS_FROM, HZ, -1);
    glazed(B, O, base, 'z', HX, GLASS_FROM, HZ, 1);
  });
}

/** The lifts: a navy block with three doors, the floor number and the company's name. */
function core(B, M, O) {
  const z = CORE.z;
  B.boxMM(-CORE.x, 0, -HZ, CORE.x, CEILING, z, O.plain, { tint: C.navy });
  [-3.3, -1.4].forEach((x) => {
    B.vis(Assets.boxGeo(1.36, 2.3, 0.05), O.plain, x, 1.15, z + 0.012, { cast: false, tint: 0x39424c });
    [-1, 1].forEach((s) => B.vis(Assets.boxGeo(0.58, 2.2, 0.05), O.gloss, x + s * 0.295, 1.1, z + 0.025, { cast: false, tint: 0xb9c1c9 }));
    B.vis(Assets.boxGeo(0.3, 0.12, 0.03), M.lightPanel, x, 2.46, z + 0.01, { cast: false, tint: 0xfff0d8 });
  });
  B.vis(Assets.boxGeo(0.12, 0.24, 0.03), O.gloss, -2.35, 1.15, z + 0.01, { cast: false, tint: 0xd0d5da });
  const write = (lines, w, h, x, y, W) => B.vis(new THREE.PlaneGeometry(W, (W * h) / w), letters(lines, w, h), x, y, z + 0.006, { cast: false, keepUV: true });
  write([{ text: '5', y: 0.54, size: 1.05, weight: 800 }], 512, 512, 1.5, 1.6, 2.1);
  write([{ text: '5.º PISO', y: 0.34, size: 0.4 }, { text: 'Elevadores · Lifts', y: 0.74, size: 0.22, weight: 400, color: '#8fc7e8' }], 512, 256, 3.5, 1.8, 1.6);
  write([{ text: 'AIRBUS', y: 0.42, size: 0.62, weight: 800 }, { text: 'Lisboa', y: 0.86, size: 0.2, weight: 400, color: '#8fc7e8' }], 1024, 400, 0, 4.7, 5.2);
  // the way out, over the lifts (Europe's green sign)
  const exit = sign([{ text: 'SAÍDA  →', y: 0.52, size: 0.6 }], { w: 512, h: 170, bg: '#0b7a3e', lit: true });
  B.vis(new THREE.PlaneGeometry(0.75, 0.25), exit, 3.5, 2.6, z + 0.014, { cast: false, keepUV: true });
}

/**
 * The meeting room: glass on all four sides in a dark frame, a door gap at each end, and one solid panel on each
 * long side (opposite corners), so the room is both a window across the floor and a place to hide.
 */
function meetingRoom(B, M, O) {
  const { x: X, z: Z } = ROOM, H = ROOM.h - 0.1, t = 0.1, post = (x, z) => B.box(x, H / 2, z, t, H, t, O.plain, { tint: C.dark, surface: 'metal' });
  const rail = (x0, z0, x1, z1, y0, y1) => B.boxMM(Math.min(x0, x1) - t / 2, y0, Math.min(z0, z1) - t / 2, Math.max(x0, x1) + t / 2, y1, Math.max(z0, z1) + t / 2, O.plain, { noCol: true, tint: C.dark });
  const pane = (x, z, len, axis) => (axis === 'x' ? B.pane(x, 1.2, z, len, 2.24, 0.03) : B.pane(x, 1.2, z, 0.03, 2.24, len));
  [-1, 1].forEach((s) => {
    // long side: the solid panel at one end, three panes
    const z = s * Z, edge = s * X, inner = s * 1.7;
    B.boxMM(Math.min(edge, inner), 0, z - t / 2, Math.max(edge, inner), H, z + t / 2, O.plain, { tint: s > 0 ? C.blue : C.white });
    const a = -s * X, n = 3, len = (X + 1.7) / n;
    for (let i = 0; i < n; i++) pane(a + s * len * (i + 0.5), z, len - t, 'x');
    for (let i = 0; i < n; i++) post(a + s * len * i, z);
    rail(a, z, inner, z, 0, 0.08); rail(-X, z, X, z, H, H + 0.1);
    // short side: a pane, then the door gap (1.4 m)
    const x = s * X, gap0 = -s * 0.6, gap1 = -s * 2.0;
    rail(x, -Z, x, Z, H, H + 0.1);
    [[s * Z, gap0], [gap1, -s * Z]].forEach(([p, q]) => {
      const L = Math.abs(p - q) - t;
      if (L > 0.5) pane(x, (p + q) / 2, L, 'z'); else B.boxMM(x - t / 2, 0, Math.min(p, q), x + t / 2, H, Math.max(p, q), O.plain, { tint: C.dark });
      rail(x, p, x, q, 0, 0.08);
    });
    post(x, gap0); post(x, gap1); post(s * X, s * Z);
  });
  // The roof: somewhere to stand, down from the bridge or up from a planter beside it
  B.box(0, H + 0.1 + 0.06, 0, X * 2 + 0.3, 0.12, Z * 2 + 0.3, O.plain, { tint: C.white });
  [-2.6, 2.6].forEach((x) => [-2.6, 2.6].forEach((z) => lamp(B, M, O, x, H + 0.1, z)));
  B.vis(B.plane(X * 2 - 0.2, Z * 2 - 0.2), O.carpet, 0, 0.004, 0, { cast: false, tint: 0x33547c });
}

/** Four deep steps of seats facing the hall, with the windows behind. */
function seats(B, O) {
  for (let i = 0; i < SEATS.n; i++) {
    const z0 = SEATS.z0 + i * SEATS.depth, h = (i + 1) * SEATS.rise;
    B.boxMM(-SEATS.x, 0, z0, SEATS.x, h, i === SEATS.n - 1 ? HZ : z0 + SEATS.depth, O.plain, { tint: C.oak, surface: 'wood' });
    for (let k = -3; k <= 3; k++) if ((k * 5 + i * 3) % 4) B.vis(Assets.chamferBox(0.9, 0.07, 0.6, 0.02), O.plain, k * 1.2, h + 0.035, z0 + 0.62, { ...c, tint: [C.blue, C.sky, C.navy][(k + i + 9) % 3] });
  }
}

/** A parapet along an edge: solid panels and glass ones in turn, a rail on top (solid: a broken pane is no way out but a jump). */
function parapet(P, O, axis, at, from, to) {
  const n = Math.max(1, Math.round((to - from) / 2.2)), len = (to - from) / n, t = 0.08;
  const bar = (a, b, y0, y1, w, o) => (axis === 'z' ? P.boxMM(at - w / 2, LOFT + y0, a, at + w / 2, LOFT + y1, b, O.plain, o) : P.boxMM(a, LOFT + y0, at - w / 2, b, LOFT + y1, at + w / 2, O.plain, o));
  for (let i = 0; i < n; i++) {
    const a = from + i * len, b = a + len, mid = (a + b) / 2;
    if (i % 2) {
      if (axis === 'z') P.pane(at, LOFT + 0.5, mid, 0.03, 0.9, len - 0.1); else P.pane(mid, LOFT + 0.5, at, len - 0.1, 0.9, 0.03);
      bar(a, b, 0, 0.05, t, { noCol: true, tint: C.dark, map: false });
    } else bar(a + 0.02, b - 0.02, 0, 0.98, t, { tint: i % 4 ? C.blue : C.white, map: false });
    bar(a - 0.03, a + 0.03, 0, 0.98, 0.1, { noCol: true, tint: C.dark, map: false });
  }
  bar(from, to, 0.98, 1.04, t + 0.02, { tint: C.dark, surface: 'metal', map: false });
}

/** A floor up there: carpet on top, ceiling tiles and lamps underneath. */
function slab(P, M, O, x0, z0, x1, z1) {
  P.boxMM(x0, LOFT - SLAB, z0, x1, LOFT, z1, O.plain, { tint: C.white, map: false });
  const x = (x0 + x1) / 2, z = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
  P.vis(P.plane(w, d), O.carpet, x, LOFT + 0.005, z, { ...c, tint: 0x5f7186, groundY: LOFT });
  P.vis(Assets.boxGeo(w - 0.04, 0.01, d - 0.04), O.ceiling, x, LOFT - SLAB - 0.008, z, { ...c, tint: 0xffffff, ao: false });
}

/** The west gallery with its two stairs (P: turned, the east one). */
function gallery(P, M, O) {
  const { x: X, z: Z } = GALLERY, { width, steps, run, side, end } = STAIRS, under = LOFT - SLAB - 0.013, e = 0.05;
  slab(P, M, O, -HX, -HZ, X, Z);
  for (let z = -13.6; z < Z; z += 3.6) [-21, -16.4].forEach((x) => lamp(P, M, O, x, under, z));
  P.stairs(side.x, side.z, -1, 0, width, LOFT, steps, run, C.navy);
  P.stairs(end.x, end.z, 0, -1, width, LOFT, steps, run, C.navy);
  const g = width / 2 + 0.1;
  [[-HZ, side.z - g], [side.z + g, -BRIDGE], [BRIDGE, Z]].forEach(([a, b]) => parapet(P, O, 'z', X - e, a, b));
  [[-HX, end.x - g], [end.x + g, X]].forEach(([a, b]) => parapet(P, O, 'x', Z - e, a, b));
  // posts under the edge, and one of the hall's columns up to the ceiling
  [[X - 0.35, -10.8], [X - 0.35, Z - 0.35]].forEach(([x, z]) => P.box(x, (LOFT - SLAB) / 2, z, 0.4, LOFT - SLAB, 0.4, O.plain, { tint: C.white }));
  P.box(-7.6, CEILING / 2, 5.6, 0.55, CEILING, 0.55, O.plain, { tint: C.white });
  P.vis(Assets.boxGeo(0.57, 0.14, 0.57), O.plain, -7.6, 1.5, 5.6, { ...c, tint: C.blue });
}

/** The bridge between the galleries, over the meeting room. */
function bridge(B, M, O) {
  slab(B, M, O, GALLERY.x, -BRIDGE, -GALLERY.x, BRIDGE);
  [-11, -7.5, 7.5, 11].forEach((x) => lamp(B, M, O, x, LOFT - SLAB - 0.013, 0, 'z'));
  [-1, 1].forEach((s) => parapet(B, O, 'x', s * (BRIDGE - 0.05), GALLERY.x, -GALLERY.x));
}
