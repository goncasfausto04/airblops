/**
 * What stands between the A350's cabins: the aft galley, the two lavatories either side of the flight
 * deck's door, the cabin crew's folded seats and the exit signs.
 *
 * API: monuments(B, m)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { F, liningHalf } from './hull.js';
import { AC } from './layout.js';
import { slab } from './seats.js';

const inner = { groundY: F, cast: false, ao: false };
const ROOF = F + 2.47;

export function monuments(B, m) {
  galley(B, m);
  lavatories(B, m);
  exitSigns(B, m);
}

/** The aft galley: trolley bays, a black worktop, the ovens set back over it, the units above. */
function galley(B, m) {
  const x = AC.cabin.aft, d = 1.05, w = Math.min(liningHalf(x + d, F + 0.1), 1.95), h = 2.2, set = 0.34;
  B.collider(x + d / 2, F + h / 2, 0, d, h, w * 2, 0, { surface: 'metal' });
  const body = { tint: 0xc4c5c4, ...inner };
  const block = (y0, y1, depth) => B.vis(Assets.boxGeo(depth, y1 - y0, w * 2), m.plastic, x + depth / 2, F + (y0 + y1) / 2, 0, body);
  block(0, 1.0, d); block(1.0, 1.6, d - set); block(1.6, h, d - 0.06);
  // Faces: a band of the galley's canvas each (v from the bottom)
  const face = (y0, y1, v0, v1, px) => B.vis(Assets.getGeo(`a350Galley${v0}`, () => {
    const g = new THREE.PlaneGeometry(w * 2 - 0.02, y1 - y0 - 0.01).rotateY(Math.PI / 2), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, v0 + (v1 - v0) * uv.getY(i));
    return g;
  }), m.galley, px + 0.006, F + (y0 + y1) / 2, 0, { ...inner, keepUV: true });
  face(0, 1.0, 0, 0.45, x + d); face(1.04, 1.6, 0.45, 0.75, x + d - set); face(1.6, h, 0.75, 1, x + d - 0.06);
  B.vis(slab(d + 0.05, w * 2, 0.045, 0.03, 'y', 0.01), m.dark, x + d / 2 + 0.03, F + 1.022, 0, { tint: 0x15171a, ...inner });
  B.vis(Assets.boxGeo(0.03, 0.02, w * 2 - 0.3), m.warm, x + d - 0.12, F + 1.588, 0, { cast: false });   // light over the worktop
  // Left out on it: a coffee pot, cups, a carton
  B.vis(Assets.cylGeo(0.06, 0.075, 0.2, 12), m.alu, x + d - 0.14, F + 1.145, 0.2, inner);
  [0, 1, 2].forEach((i) => B.vis(Assets.cylGeo(0.036, 0.026, 0.09, 10), m.plastic, x + d - 0.1, F + 1.09, 0.42 + i * 0.09, { tint: 0xf2f0ea, ...inner }));
  B.vis(Assets.chamferBox(0.2, 0.14, 0.28, 0.01), m.plastic, x + d - 0.16, F + 1.115, -0.95, { tint: 0x7aa7cf, ...inner });
  // A trolley left out, and one tipped over in the aisle
  trolley(B, m, x + d + 0.45, F, -0.7, {});
  B.collider(x + d + 0.45, F + 0.52, -0.7, 0.8, 1.03, 0.3, 0, { surface: 'metal' });
  trolley(B, m, x + d + 2.3, F + 0.15, 0.9, { ry: 0.4, down: true });
}

/** A service trolley: pale panels in an aluminium frame, dark top tray, castors. down: lying on its side. */
function trolley(B, m, x, y, z, { ry = 0, down = false }) {
  const f = B.frame(x, z, ry);
  const put = (w, h, d, mat, px, py, pz, o) => (down
    ? f.vis(Assets.chamferBox(w, d, h, 0.008), mat, px, y + pz, py - 0.515, { ...inner, ...o })
    : f.vis(Assets.chamferBox(w, h, d, 0.008), mat, px, y + py, pz, { ...inner, ...o }));
  put(0.8, 0.9, 0.29, m.alu, 0, 0.53, 0, {});
  [-1, 1].forEach((s) => {
    put(0.02, 0.76, 0.24, m.plastic, s * 0.401, 0.53, 0, { tint: s > 0 ? 0x27437c : 0xcfcec9 });
    put(0.02, 0.05, 0.12, m.dark, s * 0.414, 0.82, 0, { tint: 0x2c2f34 });
    [-0.1, 0.1].forEach((pz) => put(0.09, 0.08, 0.03, m.dark, s * 0.32, 0.04, pz, { tint: 0x1c1e21 }));
  });
  put(0.82, 0.03, 0.3, m.dark, 0, 0.995, 0, { tint: 0x3a3e44 });
}

function lavatories(B, m) {
  const x0 = AC.doors[0] + 1.4, x1 = AC.cabin.cockpit;
  [-1, 1].forEach((s) => {
    const z0 = 0.55, z1 = Math.min(liningHalf(x1, ROOF), liningHalf(x0, F + 0.2)) - 0.02;
    B.box((x0 + x1) / 2, F + 1.24, s * (z0 + z1) / 2, x1 - x0, 2.48, z1 - z0, m.plastic, { tint: 0xe2dfd8, ...inner, surface: 'metal' });
    B.vis(Assets.boxGeo(0.01, 1.96, 0.74), m.lav, x0 - 0.006, F + 0.99, s * 1.2, { ...inner, keepUV: true, ry: Math.PI });
    // The door's frame, a mirror-bright kick strip along the wall, the crew's seat folded beside it
    [-0.4, 0.4].forEach((dz) => B.vis(Assets.boxGeo(0.03, 2.02, 0.04), m.alu, x0 - 0.01, F + 1.01, s * 1.2 + dz, inner));
    B.vis(Assets.boxGeo(0.03, 0.04, 0.84), m.alu, x0 - 0.01, F + 2.03, s * 1.2, inner);
    const zc = s * 2.0;
    B.vis(slab(0.46, 1.05, 0.07, 0.05), m.seat, x0 - 0.04, F + 0.98, zc, { tint: 0x7d8288, ...inner });
    B.vis(slab(0.44, 0.42, 0.06, 0.05), m.seat, x0 - 0.1, F + 0.66, zc, { tint: 0x2c4a80, ...inner });
    B.vis(slab(0.3, 0.2, 0.05, 0.05), m.seat, x0 - 0.09, F + 1.36, zc, { tint: 0x2c4a80, ...inner });
    B.collider(x0 - 0.065, F + 0.95, zc, 0.13, 1.15, 0.46, 0, { surface: 'fabric', map: false });
  });
}

function exitSigns(B, m) {
  // Lit faces fore and aft on a plain box (the text squashed onto a textured box's narrow ends)
  const face = Assets.getGeo('a350Exit', () => new THREE.PlaneGeometry(0.42, 0.13));
  AC.doors.forEach((x) => [-1, 1].forEach((s) => {
    B.vis(Assets.boxGeo(0.05, 0.15, 0.44), m.plastic, x, ROOF - 0.1, s * 1.1, { tint: 0xd8d6d0, ...inner });
    [-1, 1].forEach((f) => B.vis(face, m.exit, x + f * 0.028, ROOF - 0.1, s * 1.1, { ry: f * Math.PI / 2, keepUV: true, cast: false }));
  }));
}
