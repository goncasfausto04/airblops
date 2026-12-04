/**
 * Prop library shared by maps: ground-support vehicles, cargo containers,
 * dollies, pallets, crates, cones, barriers, fences, floodlights and the
 * low-detail backdrop (far hangars, parked jets, hills).
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { addGeo, compose, vis } from './batching.js';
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
  /** LD3 cargo container (aluminium, coloured curtain on the +X end). */
  uld(x, y, z, ry, curtain) {
    const geo = Assets.profileGeo('ld3', [[-0.78, 0], [0.78, 0], [0.78, 1.63], [-1.23, 1.63], [-1.23, 1.12], [-0.78, 0.52]], 1.53, 0.03);
    addGeo(geo, mats.alu, compose(x, y, z, 0, ry, 0), {});
    const f = frame(x, z, ry);
    f.vis(Assets.boxGeo(0.02, 1.35, 1.25), mats.fabric, 0.77, y + 0.72, 0, { tint: curtain });
    f.col(0, y + 0.815, -0.225, 1.53, 1.63, 2.01, { surface: 'metal' });
  },
  /** Baggage dolly carrying a container. */
  dolly(x, z, ry, curtain) {
    const f = frame(x, z, ry);
    f.box(0, 0.36, 0, 1.75, 0.18, 2.3, mats.paint, { tint: 0x374151, surface: 'metal', noCol: true });
    [[-0.7, 0.85], [0.7, 0.85], [-0.7, -0.85], [0.7, -0.85]].forEach(([a, b]) => f.vis(Assets.cylGeo(0.2, 0.2, 0.14, 12), mats.rubber, a, 0.2, b, { rz: Math.PI / 2 }));
    f.vis(Assets.boxGeo(0.08, 0.08, 1.2), mats.steel, 0, 0.3, 1.7, { tint: 0xf2c21b });
    const [ux, uz] = f.pt(0, 0.225);
    props.uld(ux, 0.45, uz, ry, curtain);
    f.col(0, 0.22, 0, 1.75, 0.45, 2.3, { surface: 'metal', map: false });
  },
  /** Flat cargo pallet with a netted load. */
  pallet(x, z, ry, h) {
    const f = frame(x, z, ry);
    f.box(0, 0.06, 0, 3.0, 0.12, 2.4, mats.alu, { surface: 'metal', noCol: true });
    f.box(0, 0.12 + h / 2, 0, 2.8, h, 2.2, mats.fabric, { tint: 0x8d7b5e, surface: 'fabric', bevel: 0.1 });
    f.vis(Assets.boxGeo(2.86, h + 0.04, 2.26), mats.net, 0, 0.12 + h / 2, 0, { cast: false, uv: 0.6 });
  },
  crate(x, z, size = 1.2, y = 0, ry = 0) {
    box(x, y + size / 2, z, size, size, size, mats.wood, { surface: 'wood', bevel: 0.03, rotY: ry });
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
  /** Concrete jersey barrier (length along local X). */
  jersey(x, z, ry = 0, len = 3.0) {
    const f = frame(x, z, ry);
    f.box(0, 0.42, 0, len, 0.84, 0.6, mats.concPlain, { tint: 0xd6d3cc, bevel: 0.08 });
    f.vis(Assets.boxGeo(len * 0.98, 0.12, 0.62), mats.hazard, 0, 0.7, 0, { uv: 0.8 });
  },
  /** Shoot-through chain-link fence between two points. */
  fence(x0, z0, x1, z1, h = 3.0) {
    const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0);
    vis(Assets.boxGeo(0.02, h, len), mats.chain, (x0 + x1) / 2, h / 2, (z0 + z1) / 2, { ry, cast: false, uv: 0.5 });
    collider((x0 + x1) / 2, 2.0, (z0 + z1) / 2, 0.3, 4.0, len, ry, { shot: false, surface: 'metal' });
    for (let t = 0; t <= len; t += 3) vis(Assets.cylGeo(0.05, 0.05, h + 0.2, 8), mats.steel, x0 + (x1 - x0) * t / len, h / 2 + 0.1, z0 + (z1 - z0) * t / len, { tint: 0x9ca3af });
  },
  floodlight(x, z) {
    vis(Assets.cylGeo(0.18, 0.3, 18, 10), mats.steel, x, 9, z, { tint: 0x9ca3af });
    vis(Assets.boxGeo(2.6, 1.0, 0.5), mats.steel, x, 18.2, z, { tint: 0x4b5563 });
    vis(Assets.boxGeo(2.4, 0.8, 0.05), mats.lightPanel, x, 18.2, z - Math.sign(z) * 0.28, { cast: false });
    collider(x, 9, z, 0.5, 18, 0.5, 0, { surface: 'metal', map: false });
  },
  farHangar(x, z, w, d, h, tint) {
    vis(Assets.boxGeo(w, h, d), mats.corr, x, h / 2, z, { tint, uv: 6 });
    vis(Assets.boxGeo(w + 1, 0.6, d + 1), mats.steel, x, h + 0.3, z, { tint: 0x8b95a1 });
  },
  /** Low-detail parked airliner silhouette for the backdrop. */
  farJet(x, z, ry, s = 1) {
    const f = frame(x, z, ry);
    f.vis(Assets.cylGeo(2 * s, 2 * s, 32 * s, 16), mats.white, 0, 3.9 * s, 0, { rx: Math.PI / 2 });
    f.vis(Assets.sphGeo(2 * s, 14, 10), mats.white, 0, 3.9 * s, -16 * s, { sz: 2.2 });
    f.vis(Assets.boxGeo(34 * s, 0.4, 5 * s), mats.wing, 0, 3 * s, 2 * s);
    f.vis(Assets.boxGeo(0.4, 7 * s, 5 * s), mats.fin, 0, 8 * s, 16 * s);
    f.vis(Assets.boxGeo(12 * s, 0.3, 3 * s), mats.wing, 0, 5 * s, 17 * s);
    [-1, 1].forEach((sx) => f.vis(Assets.cylGeo(1.1 * s, 1.1 * s, 4 * s, 12), mats.paint, sx * 6 * s, 1.6 * s, -0.5 * s, { rx: Math.PI / 2, tint: 0xd1d5db }));
  },
  /** Ring of fogged hills on the horizon. */
  hills() {
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, r = 380 + (i % 3) * 40, h = 22 + Assets.hash(i, 3, 9) * 40;
      vis(Assets.cylGeo(0, 90 + (i % 4) * 20, h, 7), mats.grass, Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r, { cast: false, tint: 0x6f7f62 });
    }
  }
};
