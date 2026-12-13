/**
 * The hangars you only see from afar and Terminal 2 (site.js BUILDINGS), after photographs of TAP's real
 * maintenance hangars: grey-blue cladding on a concrete plinth, tall dark doors in sliding leaves under a blue
 * beam, a flat roof with vents. Scenery only.
 *
 * API: shed(B, M, { x0, x1, z0, z1, h, doors }) (doors face +Z; doors: how many leaves), terminal2(B, M, box)
 */
import { Assets } from '../../assets/index.js';
import { buildingMats, roofGear } from './building-parts.js';

const c = { cast: false };

export function shed(B, M, { x0, x1, z0, z1, h, doors = 8 }) {
  const m = buildingMats(), w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, dw = w * 0.88, dh = h * 0.66;
  B.vis(Assets.boxGeo(w, h, d), m.clad, cx, h / 2, cz, { ...c, tint: 0x9dacb8 });
  B.vis(Assets.boxGeo(w + 0.3, 1.4, d + 0.3), M.concPlain, cx, 0.7, cz, { ...c, tint: 0xb5b2aa });
  B.vis(Assets.boxGeo(w + 0.5, 0.7, d + 0.5), m.smooth, cx, h + 0.1, cz, { ...c, tint: 0x6b7983 });
  // Sliding leaves on two tracks under a blue beam, a window band across them, a track in the ground
  const lw = dw / doors;
  for (let i = 0; i < doors; i++) {
    const x = cx - dw / 2 + (i + 0.5) * lw, z = z1 + (i % 2 ? 0.35 : 0.75);
    B.vis(Assets.boxGeo(lw + 0.3, dh, 0.3), m.clad, x, dh / 2, z, { ...c, tint: i % 2 ? 0x434d55 : 0x4b565f, uv: 2.2 });
    B.vis(Assets.boxGeo(lw - 0.8, 1.1, 0.06), m.glass, x, dh * 0.62, z + 0.17, { ...c, tint: 0x6b8598 });
    B.vis(Assets.boxGeo(0.12, dh, 0.1), m.smooth, x + lw / 2, dh / 2, z + 0.18, { ...c, tint: 0x2f373d });
    if (i === 1) B.vis(Assets.boxGeo(1.1, 2.2, 0.06), m.smooth, x, 1.15, z + 0.17, { ...c, tint: 0xc9ccce });
  }
  B.vis(Assets.boxGeo(dw + 1.6, 1.5, 1.6), m.smooth, cx, dh + 0.7, z1 + 0.6, { ...c, tint: 0x3f6f96 });
  [-1, 1].forEach((s) => B.vis(Assets.boxGeo(1.2, dh, 1.5), m.smooth, cx + s * (dw / 2 + 0.75), dh / 2, z1 + 0.55, { ...c, tint: 0x83a5bd }));
  // Gutters down the long sides' corners, vents and plant on the roof
  [x0 + 0.6, x1 - 0.6].forEach((x) => B.vis(Assets.cylGeo(0.14, 0.14, h, 6), m.smooth, x, h / 2, z1 + 0.18, { ...c, tint: 0x66727b }));
  for (let x = x0 + 5; x < x1 - 4; x += 9) B.vis(Assets.boxGeo(2.2, 1.0, d * 0.62), m.smooth, x, h + 0.9, cz - d * 0.1, { ...c, tint: 0xa9b3ba });
  roofGear(B, M, x0 + 3, x1 - 3, z1 - 7, z1 - 1.5, h + 0.45, Math.round(w));
}

/** Terminal 2: a plain clad hall with a glazed band, a canopy and the gates' doors on its two apron sides (-X and +Z). */
export function terminal2(B, M, { x0, x1, z0, z1, h }) {
  const m = buildingMats(), w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  B.vis(Assets.boxGeo(w, h, d), m.clad, cx, h / 2, cz, { ...c, tint: 0xc4c6c4 });
  B.vis(Assets.boxGeo(w + 0.5, 0.8, d + 0.5), m.smooth, cx, h + 0.2, cz, { ...c, tint: 0xdcdedd });
  B.vis(Assets.boxGeo(w + 0.16, 2.0, d + 0.16), m.glass, cx, 6.6, cz, { ...c, tint: 0x40566a });
  B.vis(Assets.boxGeo(w + 5, 0.3, d + 5), m.smooth, cx - 0.1, 4.6, cz, { ...c, tint: 0xd2d5d6 });
  const door = (x, z, ry) => {
    B.vis(Assets.boxGeo(3.4, 3.0, 0.14), m.smooth, x, 1.5, z, { ...c, ry, tint: 0x3f6f96 });
    B.vis(Assets.boxGeo(2.8, 2.6, 0.2), m.glass, x, 1.35, z, { ...c, ry, tint: 0x2b3944 });
  };
  for (let z = z0 + 6; z < z1 - 3; z += 11) door(x0 - 0.02, z, Math.PI / 2);
  for (let x = x0 + 6; x < x1 - 3; x += 11) door(x, z1 + 0.02, 0);
  for (let z = z0 + 1; z < z1; z += 9) B.vis(Assets.cylGeo(0.14, 0.14, 4.5, 6), m.smooth, x0 - 2.2, 2.25, z, { ...c, tint: 0xd2d5d6 });
  roofGear(B, M, x0 + 4, x1 - 4, z0 + 4, z1 - 4, h + 0.6, 5);
}
