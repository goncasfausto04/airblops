/**
 * Prop library shared by maps: a generic wheeled vehicle, pallets, crates,
 * tool chests, cones and post-war dressing (sandbags, rubble, signs,
 * concertina wire, scorch marks).
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { vis } from './batching.js';
import { box, collider, frame } from './builders.js';
import { mats } from './materials.js';

export const props = {
  /** Generic wheeled ground-support vehicle; returns its local frame. */
  vehicle(x, z, ry, len, wid, h, tint, o = {}) {
    const f = frame(x, z, ry);
    f.box(0, 0.35 + h / 2, 0, wid, h, len, mats.paint, { tint, surface: 'metal', bevel: 0.08 });
    const wr = o.wheel || 0.38;
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([sx, sz]) => f.vis(Assets.cylGeo(wr, wr, 0.26, 14), mats.rubber, sx * (wid / 2 + 0.02), wr, sz * (len / 2 - wr - 0.15), { rz: Math.PI / 2 }));
    if (o.cab) {
      f.box(0, 0.35 + h + 0.55, -len / 2 + o.cab / 2 + 0.1, wid - 0.1, 1.1, o.cab, mats.paint, { tint, surface: 'metal', bevel: 0.06 });
      f.vis(Assets.boxGeo(wid - 0.2, 0.55, 0.04), mats.glass, 0, 0.35 + h + 0.65, -len / 2 + 0.08, { cast: false });
    }
    return f;
  },
  /** Flat cargo pallet with a netted load. */
  pallet(x, z, ry, h) {
    const f = frame(x, z, ry);
    f.box(0, 0.06, 0, 3.0, 0.12, 2.4, mats.alu, { surface: 'metal', noCol: true });
    f.box(0, 0.12 + h / 2, 0, 2.8, h, 2.2, mats.fabric, { tint: 0x8d7b5e, surface: 'fabric', bevel: 0.1 });
    f.vis(Assets.boxGeo(2.86, h + 0.04, 2.26), mats.net, 0, 0.12 + h / 2, 0, { cast: false, uv: 0.6 });
  },
  crate(x, z, size = 1.2, y = 0, ry = 0) {
    box(x, y + size / 2, z, size, size, size, mats.crate, { surface: 'wood', keepUV: true, rotY: ry });
  },
  toolChest(x, z, ry = 0, tint = 0xc62828) {
    const f = frame(x, z, ry);
    f.box(0, 0.58, 0, 1.3, 1.0, 0.62, mats.paint, { tint, surface: 'metal', bevel: 0.03 });
    for (let i = 0; i < 4; i++) f.vis(Assets.boxGeo(1.2, 0.02, 0.02), mats.chrome, 0, 0.3 + i * 0.22, -0.32);
    [-0.5, 0.5].forEach((lx) => f.vis(Assets.cylGeo(0.06, 0.06, 0.05, 8), mats.rubber, lx, 0.06, 0, { rz: Math.PI / 2 }));
  },
  cone(x, z) {
    vis(Assets.getGeo('cone', () => new THREE.ConeGeometry(0.2, 0.7, 12)), mats.paint, x, 0.35, z, { tint: 0xf97316 });
    vis(Assets.boxGeo(0.36, 0.04, 0.36), mats.paint, x, 0.02, z, { tint: 0xf97316 });
  },
  /** Sandbag wall along local X: staggered rows of puffy bags, about 0.95 m high (crouch cover). */
  sandbags(x, z, ry, len, rows = 6) {
    // (a bag is a squashed 8 x 4 sphere, 48 triangles: walls of them were 80k triangles on the airport at 10 x 6)
    const f = frame(x, z, ry), n = Math.max(2, Math.round(len / 0.54)), bag = Assets.sphGeo(1, 8, 4);
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * 0.27, y = 0.1 + r * 0.155;
      for (let i = 0; i < n - (r % 2); i++) {
        [-0.16, 0.16].forEach((lz, k) => {
          const h = Assets.hash(i * 2 + k, r, 17), tint = [0x6f6548, 0x625a40, 0x7a6f50][(i + r + k) % 3];
          f.vis(bag, mats.fabric, -len / 2 + 0.27 + off + i * 0.54, y, lz, { sx: 0.3, sy: 0.105, sz: 0.18, ry: (h - 0.5) * 0.3, rz: (h - 0.5) * 0.12, tint });
        });
      }
    }
    f.col(0, rows * 0.155 / 2 + 0.03, 0, len, rows * 0.155 + 0.06, 0.68, { surface: 'fabric' });
  },
  /**
   * Heap of broken concrete around (x, z): a dusty mound with chunks and bent rebar.
   * r: radius, h: height. With o.col the heap blocks movement (low heaps can be walked over).
   */
  rubble(x, z, r, h, seed = 1, o = {}) {
    vis(Assets.sphGeo(1, 12, 6), mats.concrete, x, 0, z, { sx: r, sy: h, sz: r * 0.85, tint: 0x8c8378 });
    const n = Math.round(6 + r * 6);
    for (let i = 0; i < n; i++) {
      const a = Assets.hash(i, 1, seed) * Math.PI * 2, d = Math.sqrt(Assets.hash(i, 2, seed)) * r * 0.85;
      const s = 0.18 + Assets.hash(i, 3, seed) * 0.4 * Math.min(1.5, r);
      const top = h * Math.sqrt(Math.max(0, 1 - (d / r) * (d / r)));
      vis(Assets.chamferBox(s, s * 0.6, s * 0.8, 0.03), mats.concPlain, x + Math.cos(a) * d, top - s * 0.12, z + Math.sin(a) * d * 0.85,
        { rx: Assets.hash(i, 4, seed) * 1.2 - 0.6, ry: a, rz: Assets.hash(i, 5, seed) * 1.2 - 0.6, tint: [0xb8b0a4, 0x9d958a, 0x7f776d][i % 3] });
    }
    for (let i = 0; i < 3; i++) {
      const a = Assets.hash(i, 6, seed) * Math.PI * 2;
      vis(Assets.cylGeo(0.012, 0.012, 1.1, 4), mats.steel, x + Math.cos(a) * r * 0.3, h * 0.8, z + Math.sin(a) * r * 0.3, { rx: 0.5 + i * 0.3, ry: a, tint: 0x6b3d24 });
    }
    if (o.col) collider(x, h * 0.45, z, r * 1.6, h * 0.9, r * 1.35, 0, { surface: 'concrete' });
  },
  /** Flat sign board (the material carries the artwork). On a post when o.post, else flat on a wall. */
  sign(x, z, ry, mat, o = {}) {
    const w = o.w || 1.0, h = o.h || 1.2, y = o.y ?? 2.0;
    const f = frame(x, z, ry);
    f.vis(Assets.boxGeo(w, h, 0.03), mat, 0, y, 0, { keepUV: true, cast: false, rz: o.tilt || 0 });
    if (o.post) { f.vis(Assets.boxGeo(0.07, y, 0.07), mats.steel, 0, y / 2, -0.05, { tint: 0x5b5f63 }); f.col(0, y / 2, -0.05, 0.1, y, 0.1, { surface: 'metal' }); }
  },
  /** Coiled concertina wire from (x0, z0) to (x1, z1) with its axis at height y. */
  wire(x0, z0, x1, z1, y, r = 0.32) {
    const len = Math.hypot(x1 - x0, z1 - z0), turns = Math.round(len / 0.32);
    const curve = new THREE.Curve();
    curve.getPoint = (t, out = new THREE.Vector3()) => {
      const a = t * turns * Math.PI * 2, along = t * len + Math.sin(a) * 0.08;
      return out.set(Math.cos(a) * r, y + Math.sin(a) * r, along);
    };
    const geo = new THREE.TubeGeometry(curve, turns * 8, 0.012, 3, false);
    vis(geo, mats.steel, x0, 0, z0, { ry: Math.atan2(x1 - x0, z1 - z0), tint: 0x55575a, cast: false });
  },
  /** Blast scorch on the ground. */
  scorch(x, z, size, rot = 0) {
    if (!scorchMat) scorchMat = scorchMaterial();
    vis(Assets.getGeo('scorchPlane', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), scorchMat, x, 0.016, z, { sx: size, sz: size, ry: rot, cast: false, keepUV: true });
  }
};

let scorchMat = null;
/** Irregular burn mark with a soot halo, shared by every scorch decal. */
function scorchMaterial() {
  const tex = Assets.canvasTex(256, (ctx, w) => {
    const img = ctx.createImageData(w, w);
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
      const dx = x / w - 0.5, dy = y / w - 0.5, r = Math.sqrt(dx * dx + dy * dy) * 2;
      const n = Assets.fbm(x / w * 5, y / w * 5, 5, 23, 5), streak = Assets.fbm(Math.atan2(dy, dx) * 3 + 10, r * 2, 6, 29, 3);
      const a = Math.max(0, 1 - r * (0.75 + n * 0.6) - (streak - 0.5) * 0.5 * r);
      const i = (y * w + x) * 4, g = 14 + n * 22;
      img.data[i] = g; img.data[i + 1] = g * 0.92; img.data[i + 2] = g * 0.85; img.data[i + 3] = Math.min(255, Math.pow(a, 0.7) * 235);
    }
    ctx.putImageData(img, 0, 0);
  }, { clamp: true });
  return new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}
