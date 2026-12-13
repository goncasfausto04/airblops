/**
 * Cheap vehicles and equipment for the apron beyond the edge walls, seen from 15 m and more: a side outline run
 * through the width, dark glass a little proud of it, plain wheels. About 100 to 400 triangles each (the ones you
 * fight round, in trucks.js and gse.js, cost up to 6,600). Looks only: no shadow (a soft dark patch on the ground
 * instead), no collider. All in the vehicle kit's paint, so they join the batches already there.
 *
 * Each takes (B, x, z, ry) and stands on y = 0; a vehicle's front faces -Z before turning.
 *
 * API: patch(B, x, z, w, d, ry), fuelLorry, uldTrain(B, x, z, ry, n), mast
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { kitMats, slab } from '../../world/vehicle-kit.js';
import { label } from './labels.js';

const c = { cast: false };
const WHITE = 0xd2d5d9, YELLOW = 0xd9a520, BLACK = 0x17191c, GREY = 0x3b4046;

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

/** A baggage tractor. */
function tug(B, x, z, ry) {
  const k = kit(B, x, z, ry);
  patch(B, x, z, 2.3, 3.9, ry);
  k.side('tug', 1.4, [[-1.45, 0.35], [-1.45, 0.95], [-0.3, 1.05], [-0.3, 0.75], [0.6, 0.75], [0.6, 1.0], [1.35, 1.0], [1.35, 0.35]], YELLOW);
  [[-0.62, -0.3], [0.62, -0.3], [-0.62, 1.1], [0.62, 1.1]].forEach(([lx, lz]) => k.box(lx, 1.4, lz, 0.06, 0.95, 0.06, GREY));
  k.box(0, 1.9, 0.4, 1.4, 0.07, 1.7, YELLOW); k.box(0, 1.05, 0.45, 1.1, 0.5, 0.12, BLACK);
  k.wheels([-0.95, 0.9], 0.74, 0.34, 0.22);
}

/** A tractor pulling n air cargo containers on dollies back along its +Z. */
export function uldTrain(B, x, z, ry, n = 3) {
  const f = B.frame(x, z, ry);
  tug(B, x, z, ry);
  for (let i = 0; i < n; i++) {
    const at = f.pt(0, 3.6 + i * 3.5), k = kit(B, ...at, ry), g = B.frame(...at, ry + Math.PI / 2);
    patch(B, ...at, 2.6, 3.8, ry);
    k.box(0, 0.45, 0, 1.6, 0.12, 2.9, GREY); k.box(0, 0.45, -1.75, 0.08, 0.06, 0.7, GREY);
    k.wheels([-0.95, 0.95], 0.76, 0.2, 0.14);
    slab(g, 'far_uld', [[-0.76, 0.52], [-1.05, 0.95], [-1.05, 2.1], [0.76, 2.1], [0.76, 0.52]], 1.95, kitMats().paint, { tint: 0xa6acb2 });
    slab(g, 'far_uldDoor', [[-0.6, 0.66], [-0.6, 1.96], [0.64, 1.96], [0.64, 0.66]], 2.0, kitMats().paint, { tint: i % 2 ? 0x8b9198 : 0x3f5f86 });
  }
}

/** A floodlight mast, 22 m high like those round gate 21. */
export function mast(B, x, z, ry = 0) {
  const k = kit(B, x, z, ry), { paint } = kitMats();
  k.box(0, 0.4, 0, 1, 0.8, 1, 0x8b887f);
  k.f.vis(Assets.cylGeo(0.18, 0.32, 22, 8), paint, 0, 11, 0, { ...c, tint: 0x8f959b });
  k.box(0, 21.8, 0, 3.4, 0.14, 0.7, 0x8f959b);
  [-1.25, -0.42, 0.42, 1.25].forEach((lx) => k.box(lx, 22.2, 0, 0.64, 0.5, 0.26, GREY, { rx: -0.4 }));
}
