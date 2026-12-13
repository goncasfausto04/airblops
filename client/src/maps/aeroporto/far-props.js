/**
 * Cheap vehicles and equipment for the apron beyond the barriers, seen from 15 m and more: a side outline run
 * through the width, dark glass a little proud of it, plain wheels. About 100 to 400 triangles each (the ones you
 * fight round, in trucks.js and gse.js, cost up to 6,600). Looks only: no shadow (a soft dark patch on the ground
 * instead), no collider. All in the vehicle kit's paint, so they join the batches already there.
 *
 * Each takes (B, x, z, ry) and stands on y = 0; a vehicle's front faces -Z before turning.
 *
 * API: patch(B, x, z, w, d, ry), armyLorry, jeep, fuelLorry, coach, van, tug, cartTrain(B, x, z, ry, n, kind),
 *      loader, gpu, pallet(B, x, z, ry, i), container(B, x, y, z, ry, i), shelter(B, x, z, ry, len, tint), mast, cone
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { bar, kitMats, slab } from '../../world/vehicle-kit.js';
import { label } from './labels.js';

const c = { cast: false };
const OLIVE = 0x565d45, COVER = 0x6a6f52, WHITE = 0xd2d5d9, YELLOW = 0xd9a520, BLACK = 0x17191c, GREY = 0x3b4046, BLUE = 0x2b5d9b;

let dark = null;
/** A soft dark patch under something standing on the apron: it casts no real shadow. w along its local X. */
export function patch(B, x, z, w, d, ry = 0) {
  dark = dark || new THREE.MeshBasicMaterial({
    color: 0x0c0d10, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    alphaMap: Assets.canvasTex(64, (ctx, n) => {
      const px = ctx.createImageData(n, n), edge = (v) => Math.min(1, Math.min(v, n - 1 - v) / (n * 0.24));
      for (let i = 0; i < n * n; i++) { const a = edge(i % n) * edge(Math.floor(i / n)), v = 215 * a * a * (3 - 2 * a); px.data.set([v, v, v, 255], i * 4); }
      ctx.putImageData(px, 0, 0);
    }, { clamp: true, srgb: false })
  });
  B.vis(B.plane(1, 1), dark, x, 0.022, z, { ...c, keepUV: true, sx: w, sz: d, ry });
}

/** A frame that puts a painted box or a side outline in place. */
function kit(B, x, z, ry) {
  const f = B.frame(x, z, ry), { paint, glass } = kitMats();
  return {
    f,
    box: (lx, y, lz, w, h, d, tint, o = {}) => f.vis(Assets.boxGeo(w, h, d), paint, lx, y, lz, { ...c, tint, ...o }),
    side: (key, w, pts, tint) => slab(f, `far_${key}`, pts, w, paint, { tint }),
    glass: (key, w, pts) => slab(f, `far_${key}`, pts, w, glass),
    /** Axles at each z: wheels of radius r, their outer faces at x. */
    wheels: (zs, lx, r, w = 0.3, rim = 0x8d939a) => zs.forEach((lz) => [-1, 1].forEach((s) => {
      f.vis(Assets.cylGeo(r, r, w, 10), paint, s * (lx - w / 2), r, lz, { ...c, rz: Math.PI / 2, tint: BLACK });
      f.vis(Assets.cylGeo(+(r * 0.5).toFixed(3), +(r * 0.5).toFixed(3), 0.03, 6), paint, s * (lx + 0.005), r, lz, { ...c, rz: Math.PI / 2, tint: rim });
    }))
  };
}
const pane = (z0, z1, y0, y1, rake = 0) => [[z0, y0], [z0 + rake, y1], [z1, y1], [z1, y0]];

// ---------------------------------------------------------------------------
// The army's
// ---------------------------------------------------------------------------
/** A six-wheeled army lorry, its load bed under a canvas cover (or open, with crates). */
export function armyLorry(B, x, z, ry, open = false) {
  const k = kit(B, x, z, ry);
  patch(B, x, z, 3.4, 8.8, ry);
  k.box(0, 0.85, 0, 1.0, 0.3, 7.4, GREY);
  k.side('lorryCab', 2.4, [[-3.75, 0.75], [-3.75, 1.75], [-2.75, 1.9], [-2.55, 2.75], [-1.35, 2.75], [-1.35, 0.75]], OLIVE);
  k.glass('lorryWin', 2.44, pane(-2.5, -1.6, 1.95, 2.55, 0.12));
  k.box(0, 2.28, -2.68, 2.1, 0.6, 0.05, BLACK, { rx: 0.23 });
  k.box(0, 1.28, -3.77, 1.5, 0.6, 0.05, BLACK); k.box(0, 0.75, -3.85, 2.44, 0.26, 0.2, GREY);
  [-1, 1].forEach((s) => k.box(s * 0.98, 1.35, -3.78, 0.24, 0.24, 0.06, 0xd9dbd6));
  k.box(0, 1.35, 1.25, 2.44, 0.6, 4.9, OLIVE);
  if (open) [[-0.5, 0.3, 1.0], [0.5, 0.2, 0.8], [0, 1.9, 1.2], [-0.2, 3.1, 0.8]].forEach(([lx, lz, h], i) => k.box(lx, 1.65 + h / 2, lz, 1, h, 1, [0x8a7248, COVER, 0x9c8a5c, OLIVE][i]));
  else {
    k.side('lorryCover', 2.4, [[-1.15, 1.65], [-1.15, 2.95], [-1.0, 3.12], [3.5, 3.12], [3.66, 2.95], [3.66, 1.65]], COVER);
    // Hoops under the canvas, its lashings, the window at the back
    for (let i = 0; i < 5; i++) k.box(0, 2.39, -0.95 + i * 1.1, 2.43, 1.5, 0.07, 0x5b6046);
    [-1, 1].forEach((s) => k.box(s * 1.215, 1.72, 1.25, 0.02, 0.05, 4.7, 0xb9b294));
    k.box(0, 2.5, 3.68, 1.0, 0.5, 0.03, BLACK);
  }
  // Wings over the wheels, the doors' seams, mirrors, exhaust, fuel tanks, number plates, rear lamps
  [-1, 1].forEach((s) => {
    k.box(s * 1.1, 1.16, -2.75, 0.34, 0.1, 1.4, OLIVE); k.box(s * 1.1, 1.18, 2.02, 0.34, 0.06, 2.6, GREY);
    [-2.5, -1.45].forEach((lz) => k.box(s * 1.21, 1.75, lz, 0.015, 1.6, 0.025, 0x343a2a)); k.box(s * 1.215, 1.72, -1.66, 0.03, 0.04, 0.16, BLACK);
    k.box(s * 1.42, 2.2, -2.5, 0.16, 0.42, 0.06, BLACK); k.box(s * 1.0, 0.78, -0.35, 0.4, 0.5, 1.0, 0x4a503c);
    k.box(s * 1.0, 1.0, 3.72, 0.3, 0.14, 0.05, 0xb0201a);
  });
  k.box(1.1, 2.6, -1.2, 0.12, 1.5, 0.12, GREY); k.box(0, 0.8, -3.96, 0.6, 0.14, 0.02, 0xd9dbd6);
  k.wheels([-2.75, 1.35, 2.7], 1.24, 0.55, 0.34, OLIVE);
}

/** A light 4x4 with a canvas top. */
export function jeep(B, x, z, ry, tint = OLIVE) {
  const k = kit(B, x, z, ry);
  patch(B, x, z, 2.7, 5.2, ry);
  k.side('jeep', 1.86, [[-2.15, 0.45], [-2.15, 1.05], [-0.95, 1.15], [-0.65, 1.8], [1.95, 1.82], [2.1, 1.05], [2.1, 0.45]], tint);
  k.glass('jeepWin', 1.9, [[-0.72, 1.18], [-0.5, 1.68], [0.5, 1.7], [0.5, 1.18]]);
  k.glass('jeepWin2', 1.9, [[0.64, 1.18], [0.64, 1.7], [1.7, 1.7], [1.8, 1.18]]);
  k.box(0, 1.45, -0.83, 1.6, 0.58, 0.04, BLACK, { rx: 0.43 });
  [-1, 1].forEach((s) => {
    k.box(s * 0.94, 1.1, 0.57, 0.015, 1.1, 0.025, 0x343a2a); k.box(s * 0.94, 0.95, -0.72, 0.015, 0.9, 0.025, 0x343a2a); k.box(s * 1.05, 1.3, -0.7, 0.18, 0.2, 0.06, BLACK);
    k.box(s * 0.75, 0.85, -2.18, 0.2, 0.2, 0.05, 0xe4e6e4); k.box(s * 0.8, 0.9, 2.11, 0.14, 0.2, 0.04, 0xb0201a);
    [-1.4, 1.35].forEach((lz) => k.box(s * 0.92, 0.62, lz, 0.1, 0.46, 1.0, BLACK));
  });
  k.box(0, 0.95, 2.2, 0.6, 0.6, 0.2, BLACK);
  k.box(0, 0.8, -2.17, 1.1, 0.34, 0.04, BLACK); k.box(0, 0.5, -2.2, 1.84, 0.18, 0.14, GREY);
  k.wheels([-1.4, 1.35], 0.96, 0.4, 0.26, 0x6b7066);
}

/** An air cargo pallet under its net: boxes and shrouded loads (i picks which). */
export function pallet(B, x, z, ry, i = 0) {
  const k = kit(B, x, z, ry), tint = [0x9c8a5c, COVER, 0x8b9096, 0x7a6a44][i % 4], h = 1.3 + (i * 7 % 5) * 0.16;
  patch(B, x, z, 3.2, 3.6, ry);
  k.box(0, 0.08, 0, 2.2, 0.1, 2.7, 0xa9adb1);
  if (i % 3 === 1) {
    [[-0.52, -0.7, 1.1], [0.52, -0.6, 0.8], [-0.5, 0.6, 0.9], [0.5, 0.65, 1.25]].forEach(([lx, lz, t], j) => k.box(lx, 0.13 + t / 2, lz, 1, t, 1.2, [0x8a7248, OLIVE, 0x9c8a5c, GREY][j]));
    return;
  }
  k.box(0, 0.13 + h / 2, 0, 2.0, h, 2.5, tint);
  [-0.8, 0, 0.8].forEach((d) => k.box(0, 0.14 + h / 2, d, 2.05, h + 0.04, 0.07, 0x2f3236));
  k.box(0, 0.14 + h / 2, 0, 0.07, h + 0.045, 2.55, 0x2f3236);
}

/** A shipping container, its foot at y. */
export function container(B, x, y, z, ry, i = 0) {
  const k = kit(B, x, z, ry), tint = [0x7c3a2c, 0x35566e, 0x5f6b3c, 0x8b8f93][i % 4], edge = new THREE.Color(tint).multiplyScalar(0.7);
  if (!y) patch(B, x, z, 3.2, 6.9, ry);
  k.f.vis(Assets.boxGeo(2.44, 2.59, 6.06), B.mats.corr, 0, y + 1.295, 0, { ...c, tint });
  [-1, 1].forEach((s) => [-1, 1].forEach((e) => k.box(s * 1.17, y + 1.3, e * 2.98, 0.16, 2.6, 0.16, edge)));
  [-0.75, -0.3, 0.3, 0.75].forEach((lx) => k.box(lx, y + 1.3, 3.06, 0.05, 2.3, 0.06, 0x8d939a));
}

/** An arched shelter, len long along its local X (a hospital, a mess, beds for those waiting). */
export function shelter(B, x, z, ry, len = 12, tint = 0x8d8364) {
  const k = kit(B, x, z, ry), arc = (r, y) => Array.from({ length: 11 }, (_, i) => { const a = Math.PI * (1 - i / 10); return [+(Math.cos(a) * r).toFixed(3), +(Math.sin(a) * y).toFixed(3)]; });
  patch(B, x, z, len + 1.6, 8, ry);
  slab(k.f, `far_shelter${len}`, arc(3.1, 3.3), len, B.mats.fabric, { tint });
  const rib = new THREE.Color(tint).multiplyScalar(0.78);
  for (let lx = -len / 2 + 0.2; lx <= len / 2; lx += (len - 0.4) / 4) {
    const g = B.frame(...k.f.pt(lx, 0), ry);
    slab(g, 'far_shelterRib', arc(3.16, 3.36), 0.18, B.mats.fabric, { tint: rib });
  }
  [-1, 1].forEach((s) => k.box(s * (len / 2 + 0.02), 1.05, 0, 0.05, 2.1, 1.7, BLACK));
}

// ---------------------------------------------------------------------------
// The airport's
// ---------------------------------------------------------------------------
/** An aircraft refueller: a cab and a long oval tank. */
export function fuelLorry(B, x, z, ry) {
  const k = kit(B, x, z, ry);
  patch(B, x, z, 3.6, 11, ry);
  k.box(0, 0.8, 0.2, 1.1, 0.3, 9.4, GREY);
  k.side('fuelCab', 2.46, [[-4.9, 0.5], [-4.95, 1.5], [-4.7, 2.75], [-4.5, 2.85], [-3.2, 2.85], [-3.1, 0.5]], WHITE);
  k.glass('fuelWin', 2.5, pane(-4.65, -3.65, 1.6, 2.5, 0.16));
  k.box(0, 2.1, -4.86, 2.2, 0.95, 0.05, BLACK, { rx: 0.18 }); k.box(0, 1.15, -4.97, 1.5, 0.5, 0.05, GREY);
  [-1, 1].forEach((s) => { k.box(s * 0.98, 1.0, -4.98, 0.34, 0.2, 0.06, 0xeef0f1); k.box(s * 1.42, 2.1, -4.7, 0.16, 0.5, 0.08, BLACK); [-4.55, -3.45].forEach((lz) => k.box(s * 1.235, 1.55, lz, 0.02, 1.9, 0.03, GREY)); k.box(s * 1.1, 0.95, 4.72, 0.3, 0.2, 0.06, 0xb0201a); }); k.box(0, 0.6, -4.98, 2.5, 0.3, 0.14, GREY);
  k.f.vis(Assets.cylGeo(1, 1, 7.4, 16), kitMats().paint, 0, 2.02, 1.0, { ...c, rx: Math.PI / 2, sx: 1.22, sz: 0.98, tint: WHITE });
  [-1, 1].forEach((s) => {
    k.box(s * 1.2, 2.02, 1.0, 0.07, 0.2, 7.2, 0xc4241c);
    label(B, k.f, 'JET A-1', s * 1.25, 2.4, 1.2, 4, { ry: s * Math.PI / 2 });
    k.box(s * 1.05, 0.75, 0.3, 0.3, 0.5, 2.0, 0x9ba1a8);
  });
  [-2.72, 4.72].forEach((lz) => k.f.vis(Assets.cylGeo(0.9, 0.9, 0.06, 16), kitMats().paint, 0, 2.02, lz, { ...c, rx: Math.PI / 2, sx: 1.22, sz: 0.98, tint: 0xb7bcc1 }));
  k.box(0, 3.04, 1.0, 0.5, 0.08, 6.2, GREY); k.box(0, 0.8, 3.05, 2.46, 0.12, 2.7, GREY);
  k.wheels([-4.0, 2.4, 3.7], 1.22, 0.5, 0.32);
}

/** An apron coach, here to take people out to the transports. */
export function coach(B, x, z, ry, tint = WHITE, band = BLUE) {
  const k = kit(B, x, z, ry);
  patch(B, x, z, 3.9, 13.4, ry);
  k.side('coach', 2.9, [[-6, 0.35], [-6.1, 1.2], [-5.85, 2.85], [-5.6, 3.05], [5.75, 3.05], [6, 2.85], [6, 0.35]], tint);
  for (let i = 0; i < 6; i++) k.glass(`coachWin${i}`, 2.94, pane(-5.4 + i * 1.88, -5.4 + i * 1.88 + 1.76, i % 3 === 1 ? 0.55 : 1.35, 2.6));
  k.box(0, 2.0, -6.0, 2.6, 1.4, 0.06, BLACK, { rx: 0.15 }); k.box(0, 2.1, 6.01, 2.4, 0.9, 0.05, BLACK);
  [-1, 1].forEach((s) => { k.box(s * 1.45, 2.84, 0, 0.05, 0.16, 11, band); k.box(s * 1.1, 0.8, -6.08, 0.4, 0.2, 0.06, 0xeef0f1); k.box(s * 1.1, 0.9, 6.01, 0.3, 0.2, 0.05, 0xb0201a); });
  k.box(0, 0.5, 0, 2.94, 0.2, 11.4, GREY);
  // Destination board, mirrors, wipers, arches, the doors' split and the panels' joints
  k.box(0, 2.82, -5.88, 1.7, 0.24, 0.05, BLACK, { rx: 0.15 }); k.box(0, 2.82, -5.91, 1.3, 0.12, 0.05, 0xe8a03a, { rx: 0.15 });
  [-1, 1].forEach((s) => {
    k.box(s * 1.62, 2.3, -6.1, 0.14, 0.46, 0.1, BLACK); k.box(s * 1.52, 2.56, -6.05, 0.26, 0.04, 0.04, BLACK);
    k.box(s * 0.6, 1.5, -6.12, 0.7, 0.03, 0.03, GREY, { rz: s * 0.2 });
    [-4.1, 3.9].forEach((lz) => k.box(s * 1.44, 0.72, lz, 0.06, 0.62, 1.24, BLACK));
    [1, 4].forEach((i) => k.box(s * 1.478, 1.57, -5.4 + i * 1.88 + 0.88, 0.02, 2.05, 0.05, 0x9aa0a4));
    [-2.2, 0.3, 2.2].forEach((lz) => k.box(s * 1.455, 0.95, lz, 0.015, 0.7, 0.02, 0x6b7178));
  });
  [-3, 2.4].forEach((lz) => k.box(0, 3.15, lz, 1.8, 0.22, 2.2, 0xbfc4c9));
  k.wheels([-4.1, 3.9], 1.48, 0.46, 0.3);
}

/** A van or ambulance. */
export function van(B, x, z, ry, tint = WHITE, band = 0xc4241c) {
  const k = kit(B, x, z, ry);
  patch(B, x, z, 2.9, 6.4, ry);
  k.side('van', 1.98, [[-2.7, 0.4], [-2.72, 1.0], [-2.1, 1.25], [-1.35, 2.2], [-1.1, 2.35], [2.6, 2.38], [2.72, 2.2], [2.72, 0.4]], tint);
  k.glass('vanWin', 2.02, [[-1.85, 1.3], [-1.3, 2.02], [-0.6, 2.02], [-0.6, 1.3]]);
  k.box(0, 1.75, -1.8, 1.7, 1.05, 0.04, BLACK, { rx: 0.65 });
  [-1, 1].forEach((s) => k.box(s * 0.99, 0.95, 0.9, 0.04, 0.22, 3.5, band));
  [-1, 1].forEach((s) => {
    k.box(s * 0.995, 1.3, 0.1, 0.015, 1.6, 0.025, 0x8b9096); k.box(s * 0.995, 1.3, 1.5, 0.015, 1.6, 0.025, 0x8b9096); k.box(s * 0.995, 1.25, -0.55, 0.015, 1.5, 0.025, 0x8b9096);
    k.box(s * 1.12, 1.4, -1.6, 0.2, 0.28, 0.08, BLACK); k.box(s * 0.75, 0.92, -2.73, 0.34, 0.2, 0.05, 0xeef0f1); k.box(s * 0.86, 1.2, 2.72, 0.16, 0.5, 0.04, 0xb0201a);
    [-1.75, 1.7].forEach((lz) => k.box(s * 0.97, 0.5, lz, 0.05, 0.5, 0.92, BLACK));
  });
  k.box(0, 1.8, 2.72, 1.4, 0.6, 0.03, BLACK); k.box(0, 0.5, -2.74, 1.96, 0.24, 0.12, GREY); k.box(0, 2.43, -0.7, 1.1, 0.12, 0.24, 0x2f6bb8);
  k.wheels([-1.75, 1.7], 1.0, 0.36, 0.24);
}

/** A baggage tractor. */
export function tug(B, x, z, ry, tint = YELLOW) {
  const k = kit(B, x, z, ry);
  patch(B, x, z, 2.3, 3.9, ry);
  k.side('tug', 1.4, [[-1.45, 0.35], [-1.45, 0.95], [-0.3, 1.05], [-0.3, 0.75], [0.6, 0.75], [0.6, 1.0], [1.35, 1.0], [1.35, 0.35]], tint);
  [[-0.62, -0.3], [0.62, -0.3], [-0.62, 1.1], [0.62, 1.1]].forEach(([lx, lz]) => k.box(lx, 1.4, lz, 0.06, 0.95, 0.06, GREY));
  k.box(0, 1.9, 0.4, 1.4, 0.07, 1.7, tint); k.box(0, 1.05, 0.45, 1.1, 0.5, 0.12, BLACK);
  k.wheels([-0.95, 0.9], 0.74, 0.34, 0.22);
}

/** A tractor pulling n carts back along its +Z: 'bags' (covered baggage carts) or 'uld' (air cargo containers on dollies). */
export function cartTrain(B, x, z, ry, n = 3, kind = 'bags') {
  const f = B.frame(x, z, ry);
  tug(B, x, z, ry, kind === 'bags' ? 0x35566e : YELLOW);
  for (let i = 0; i < n; i++) {
    const at = f.pt(0, 3.6 + i * 3.5), k = kit(B, ...at, ry);
    patch(B, ...at, 2.6, 3.8, ry);
    k.box(0, 0.45, 0, 1.6, 0.12, 2.9, GREY); k.box(0, 0.45, -1.75, 0.08, 0.06, 0.7, GREY);
    k.wheels([-0.95, 0.95], 0.76, 0.2, 0.14);
    if (kind === 'bags') {
      k.box(0, 1.15, 0, 1.46, 1.2, 2.5, i % 2 ? 0x2d4f86 : 0x35598f); k.box(0, 1.82, 0, 1.64, 0.07, 2.8, 0xb7bcc1);
      [-1, 1].forEach((s) => [-1, 0, 1].forEach((e) => k.box(s * 0.76, 1.15, e * 1.3, 0.06, 1.35, 0.06, 0xb7bcc1)));
    } else {
      const g = B.frame(...at, ry + Math.PI / 2);
      slab(g, 'far_uld', [[-0.76, 0.52], [-1.05, 0.95], [-1.05, 2.1], [0.76, 2.1], [0.76, 0.52]], 1.95, kitMats().paint, { tint: 0xa6acb2 });
      slab(g, 'far_uldDoor', [[-0.6, 0.66], [-0.6, 1.96], [0.64, 1.96], [0.64, 0.66]], 2.0, kitMats().paint, { tint: i % 2 ? 0x8b9198 : 0x3f5f86 });
    }
  }
}

/** A belt loader, its belt raised toward -Z. */
export function loader(B, x, z, ry) {
  const k = kit(B, x, z, ry), { paint } = kitMats();
  patch(B, x, z, 2.8, 7, ry);
  k.box(0, 0.62, 0.6, 1.9, 0.5, 4.4, YELLOW); k.box(-0.62, 1.2, 1.4, 0.6, 0.7, 0.8, BLACK);
  bar(k.f, [0.35, 1.0, 3.0], [0.35, 2.7, -3.4], 0.8, paint, { ...c, h: 0.2, tint: GREY });
  bar(k.f, [0.35, 1.14, 3.0], [0.35, 2.84, -3.4], 0.6, paint, { ...c, h: 0.06, tint: BLACK });
  k.box(0.35, 1.4, -1.0, 0.12, 1.2, 0.12, GREY);
  k.wheels([-0.9, 2.1], 0.96, 0.36, 0.24);
}

/** A ground power unit on its trailer. */
export function gpu(B, x, z, ry) {
  const k = kit(B, x, z, ry);
  patch(B, x, z, 2.5, 3.9, ry);
  k.side('gpu', 1.5, [[-1.4, 0.4], [-1.4, 1.35], [-1.15, 1.6], [1.15, 1.6], [1.4, 1.35], [1.4, 0.4]], WHITE);
  [-1, 1].forEach((s) => k.box(s * 0.75, 1.0, -0.5, 0.04, 0.6, 1.1, BLACK));
  k.box(0, 0.4, -1.9, 0.08, 0.06, 1.0, GREY);
  k.wheels([-0.8, 0.8], 0.82, 0.3, 0.2);
}

/** A floodlight mast, 22 m high like those round gate 21. */
export function mast(B, x, z, ry = 0) {
  const k = kit(B, x, z, ry), { paint } = kitMats();
  k.box(0, 0.4, 0, 1, 0.8, 1, 0x8b887f);
  k.f.vis(Assets.cylGeo(0.18, 0.32, 22, 8), paint, 0, 11, 0, { ...c, tint: 0x8f959b });
  k.box(0, 21.8, 0, 3.4, 0.14, 0.7, 0x8f959b);
  [-1.25, -0.42, 0.42, 1.25].forEach((lx) => k.box(lx, 22.2, 0, 0.64, 0.5, 0.26, GREY, { rx: -0.4 }));
}

export function cone(B, x, z) {
  const k = kit(B, x, z, 0), { paint } = kitMats();
  k.f.vis(Assets.cylGeo(0.04, 0.17, 0.62, 8), paint, 0, 0.35, 0, { ...c, tint: 0xe0571b });
  k.box(0, 0.03, 0, 0.42, 0.05, 0.42, 0x2a2c2e);
}
