/**
 * The far side of the apron and the airfield's fittings, where the real ones are: the remote stands (aprons 40 to
 * 60) with their rows of light masts, coaches and stairs, the two arched hangars, the airport's radar, the runway's
 * signs and slope antenna, the fence. The airliners on the stands are in a321.js (site.js REMOTES).
 *
 * Scenery only, like the airlift: nothing moves, casts a shadow or has a collider.
 *
 * API: remote(B, M)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { buildingMats } from './building-parts.js';
import { cartTrain, coach, fuelLorry, mast, van } from './far-props.js';
import { BUILDINGS, LINKS, RADAR, REMOTES, RUNWAY, TAXIWAY } from './site.js';

const c = { cast: false };

export function remote(B, M) {
  BUILDINGS.filter((b) => b.arched).forEach((b) => arched(B, b));
  stands(B, M);
  radar(B);
  airfield(B);
}

/** A round-roofed steel hangar, its doors on the side of gate 21 (-Z). */
function arched(B, { x0, x1, z0, z1, h }) {
  const m = buildingMats(), w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, wall = h * 0.45;
  const roof = Assets.getGeo('arch', () => new THREE.CylinderGeometry(0.5, 0.5, 1, 18, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI));
  B.vis(Assets.boxGeo(w, wall, d), m.clad, cx, wall / 2, cz, { ...c, tint: 0x8b979f });
  B.vis(roof, m.clad, cx, wall, cz, { ...c, sx: w, sy: (h - wall) * 2, sz: d, tint: 0x9aa7af });
  B.vis(Assets.boxGeo(w * 0.72, wall * 1.25, 0.3), m.clad, cx, wall * 0.625, z0 - 0.15, { ...c, uv: 2, tint: 0x5d6971 });
  B.vis(Assets.boxGeo(w * 0.76, 0.5, 0.4), m.smooth, cx, wall * 1.25 + 0.25, z0 - 0.2, { ...c, tint: 0x3f6f96 });
}

function stands(B, M) {
  REMOTES.forEach(({ x, z, ry }, i) => {
    const s = ry > 0 ? 1 : -1;                              // nose toward gate 21 (-Z) or away
    B.line(x, z - 26, x, z + 24, 0.2, M.yellow, 0.02);
    if (i % 3 === 0) coach(B, x - 13, z - s * 8, 0.1); else if (i % 3 === 1) fuelLorry(B, x + 12, z + 4, 0.08); else cartTrain(B, x - 9, z - 6, 0, 2, 'uld');
    if (i % 2) van(B, x + 9, z - s * 17, 0.6);
  });
  for (let x = 50; x <= 340; x += 41.5) { mast(B, x, 103.5); if (x < 150 || x > 190) mast(B, x + 20, 212, 0.4); }
}

/** The approach radar: a lattice tower in red and white, the antenna's curved net on top. */
function radar(B) {
  const m = buildingMats(), { x, z, h } = RADAR, f = B.frame(x, z, 0.5);
  for (let y = 0, i = 0; y < h; y += h / 5, i++) {
    const r = 2.6 - i * 0.28, tint = i % 2 ? 0xe4e5e2 : 0xb23a2c;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => f.vis(Assets.boxGeo(0.3, h / 5, 0.3), m.smooth, a * r, y + h / 10, b * r, { ...c, tint }));
    [-1, 1].forEach((s) => { f.vis(Assets.boxGeo(r * 2.9, 0.16, 0.16), m.smooth, 0, y + h / 10, s * r, { ...c, rz: 0.75 * s, tint }); f.vis(Assets.boxGeo(r * 2, 0.2, 0.2), m.smooth, 0, y + h / 5 - 0.1, s * r, { ...c, tint }); });
  }
  f.vis(Assets.boxGeo(5.6, 0.4, 5.6), m.smooth, 0, h + 0.2, 0, { ...c, tint: 0xd5d8da });
  f.vis(Assets.cylGeo(0.5, 0.7, 2, 8), m.smooth, 0, h + 1.4, 0, { ...c, tint: 0xd5d8da });
  [-1, 0, 1].forEach((k) => f.vis(Assets.boxGeo(3.6, 2.6, 0.25), m.smooth, k * 3.4, h + 3.6, Math.abs(k) * 0.6, { ...c, ry: -k * 0.32, tint: 0xc65a35 }));
  f.vis(Assets.boxGeo(7, 3.4, 5), m.smooth, 7, 1.7, 1, { ...c, tint: 0xd9d4c6 });
}

/** Signs at the holding points, the slope antenna and its hut, the fence along the far side. */
function airfield(B) {
  const m = buildingMats(), edge = RUNWAY.z - RUNWAY.paved / 2;
  LINKS.filter((l) => l[3] === edge && Math.abs(l[0]) < 600).forEach(([x0, x1]) => [x0 - 4, x1 + 4].forEach((x) => {
    B.vis(Assets.boxGeo(4.2, 1.5, 0.3), m.smooth, x, 1.1, edge - 14, { ...c, tint: 0xb3261c });
    B.vis(Assets.boxGeo(3, 1.3, 0.3), m.smooth, x + (x < x0 ? -5 : 5), 1, TAXIWAY.z - 15, { ...c, tint: 0xdfb21c });
  }));
  for (let i = 0; i < 5; i++) B.vis(Assets.boxGeo(0.7, 3.2, 0.7), m.smooth, 236, 1.6 + i * 3.2, 386, { ...c, tint: i % 2 ? 0xe6e7e4 : 0xc2402f });
  [6, 10, 14].forEach((y) => B.vis(Assets.boxGeo(2.4, 0.9, 0.5), m.smooth, 236, y, 385.4, { ...c, tint: 0xe6e7e4 }));
  B.vis(Assets.boxGeo(5, 2.8, 3.4), m.smooth, 241, 1.4, 388, { ...c, tint: 0xc8bda6 });
  B.vis(Assets.boxGeo(1500, 2.3, 0.12), m.smooth, 100, 1.15, 427, { ...c, tint: 0x7f857c });
}
