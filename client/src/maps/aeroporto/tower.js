/**
 * The control tower and the fire station beside it, simplified from photographs of the real ones: an octagonal
 * white shaft that flares into a wide floor with dark blue cladding, a white balcony corner, the cab's
 * outward-leaning glass under a sloping white roof crowded with aerials; a sand-coloured station with six red doors.
 *
 * API: tower(B, M) (at site.js TOWER), fireStation(B, M, box) (a site.js BUILDINGS entry)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { buildingMats, roofGear } from './building-parts.js';
import { TOWER } from './site.js';

const c = { cast: false };
/** An eight-sided drum with flat faces: radius at the top and the foot, height, its foot at y = 0. */
const drum = (rt, rb, h) => Assets.getGeo(`oct_${rt}_${rb}_${h}`, () => {
  const g = new THREE.CylinderGeometry(rt, rb, h, 8, 1).toNonIndexed();
  g.rotateY(Math.PI / 8); g.translate(0, h / 2, 0); g.computeVertexNormals();
  return g;
});

export function tower(B, M) {
  const m = buildingMats(), { x, z, h } = TOWER, f = B.frame(x, z, 0.3), white = { ...c, tint: 0xdcdedb }, blue = { ...c, tint: 0x27374f };
  const y0 = h - 11.6;                                     // the wide floor's underside
  f.vis(drum(3.0, 3.2, y0 - 1), m.smooth, 0, 0, 0, white);
  f.vis(drum(7.4, 3.0, 1.6), m.smooth, 0, y0 - 1.2, 0, white);
  f.vis(drum(7.8, 7.8, 0.4), m.smooth, 0, y0 + 0.4, 0, white);
  f.vis(drum(6.9, 6.9, 3.7), m.clad, 0, y0 + 0.8, 0, { ...blue, uv: 1.2 });
  f.vis(Assets.boxGeo(6.4, 3.5, 5.2), m.smooth, 3.6, y0 + 2.6, 3.6, { ...white, ry: Math.PI / 4 });   // the white corner room
  f.vis(Assets.boxGeo(1.6, 1.2, 0.1), m.glass, 4.6, y0 + 2.9, 6.1, { ...c, ry: Math.PI / 4, tint: 0x2b3944 });
  f.vis(drum(7.1, 7.1, 0.25), m.smooth, 0, y0 + 4.5, 0, white);
  // The cab: glass leaning out, posts on its corners, the sloping roof
  f.vis(drum(5.0, 4.6, 0.9), m.smooth, 0, y0 + 4.75, 0, blue);
  f.vis(drum(6.0, 5.0, 3.1), m.glass, 0, y0 + 5.65, 0, { ...c, tint: 0x2c3a3c });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8, r = 5.52;
    f.vis(Assets.boxGeo(0.16, 3.25, 0.16), m.smooth, Math.sin(a) * r, y0 + 7.2, Math.cos(a) * r, { ...c, ry: a, rx: 0.31, tint: 0x20262b });
  }
  f.vis(drum(6.3, 6.1, 0.3), m.smooth, 0, y0 + 8.75, 0, { ...c, tint: 0x9c2f2a });
  f.vis(drum(4.4, 6.35, 1.6), m.smooth, 0, y0 + 9.05, 0, white);
  f.vis(drum(4.2, 4.2, 0.35), m.smooth, 0, y0 + 10.65, 0, { ...c, tint: 0x8d9296 });
  rail(f, m, 7.6, y0 + 0.8, 1.2, 0x1f2c40); rail(f, m, 6.9, y0 + 4.75, 1.1, 0x8d969d); rail(f, m, 4.1, y0 + 11, 0.6, 0x8d969d);
  [[-3, 1, 5], [-1.4, -2.6, 6.5], [1.2, 2.8, 5.5], [3.1, -0.8, 4.4], [2.4, -2.4, 3.2], [0, 0, 2.4]].forEach(([dx, dz, len]) => f.vis(Assets.cylGeo(0.05, 0.08, len, 5), m.smooth, dx, y0 + 11 + len / 2, dz, { ...c, tint: 0xd5d8da }));
  f.vis(Assets.cylGeo(0.9, 0.5, 0.35, 12), m.smooth, 3.4, y0 + 12.4, 1.2, { ...c, rz: -1.2, tint: 0xd5d8da });
  f.vis(Assets.sphGeo(0.28, 8, 6), m.red, -1.4, y0 + 17.6, -2.6, { ...c, tint: 0xff5040 });
  // Its low base
  f.vis(Assets.boxGeo(13, 4.2, 10), m.smooth, -1, 2.1, -1, { ...c, tint: 0xc8bda6 });
  f.vis(Assets.boxGeo(13.4, 0.35, 10.4), m.smooth, -1, 4.35, -1, white);
  f.vis(Assets.boxGeo(11, 1.2, 10.06), m.glass, -1, 2.5, -1, { ...c, tint: 0x2b3944 });
}

/** A rail round an eight-sided deck: two bars a side and corner posts. */
function rail(f, m, r, y, h, tint) {
  const side = 2 * r * Math.sin(Math.PI / 8), d = r * Math.cos(Math.PI / 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, p = a + Math.PI / 8;
    [h, h * 0.5].forEach((dy) => f.vis(Assets.boxGeo(side, 0.07, 0.07), m.smooth, Math.sin(a) * d, y + dy, Math.cos(a) * d, { ...c, ry: a, tint }));
    f.vis(Assets.boxGeo(0.08, h, 0.08), m.smooth, Math.sin(p) * r, y + h / 2, Math.cos(p) * r, { ...c, tint });
  }
}

export function fireStation(B, M, { x0, x1, z0, z1, h }) {
  const m = buildingMats(), w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sand = { ...c, tint: 0xb59f7c }, n = 6, bay = (w - 4) / n;
  B.vis(Assets.boxGeo(w, h, d), m.smooth, cx, h / 2, cz, sand);
  B.vis(Assets.boxGeo(w + 0.4, 0.4, d + 0.4), m.smooth, cx, h + 0.2, cz, { ...c, tint: 0x9d8a6a });
  for (let i = 0; i < n; i++) {
    const x = x0 + 2 + (i + 0.5) * bay;
    B.vis(Assets.boxGeo(bay - 0.8, 4, 0.1), m.clad, x, 2, z1 + 0.04, { ...c, tint: 0x9a2c25, uv: 1.6 });
    B.vis(Assets.boxGeo(bay - 1.4, 0.8, 0.06), m.glass, x, 2.7, z1 + 0.08, { ...c, tint: 0x2b3944 });
    B.vis(Assets.boxGeo(bay - 0.6, 0.8, 0.12), m.smooth, x, 4.45, z1 + 0.05, { ...c, tint: 0xd8d7cf });
    B.vis(Assets.boxGeo(0.5, h - 0.2, 0.4), m.smooth, x - bay / 2, h / 2 - 0.1, z1 + 0.15, sand);
    [-0.9, 0.9].forEach((dx) => B.vis(Assets.boxGeo(1.1, 1.7, 0.08), m.glass, x + dx, 6.9, z1 + 0.03, { ...c, tint: 0x2b3944 }));
  }
  roofGear(B, M, x0 + 2, x1 - 2, z0 + 1, z1 - 1, h + 0.4, 9);
}
