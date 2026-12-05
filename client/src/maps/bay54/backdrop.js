/**
 * Scenery outside the playable area (besides the bridge, the A380, Lisbon to
 * the north and the south bank): damaged hangars, a gutted control tower,
 * burnt airliner wrecks, the two headlands at the bridge's ends with their
 * towns, and hills.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { BRIDGE, SHORE } from './layout.js';
import { townHouse, townMaterials } from './lisbon.js';

/** Headlands at the ends of the bridge: flattened ellipsoids rising out of the water. */
const HEADLANDS = [
  { x: -560, z: 330, rx: 260, rz: 230, top: 18, y: -12 },
  { x: 500, z: 330, rx: 260, rz: 230, top: 16, y: -14 }
];

/** Ground height on a headland at (x, z), or -Infinity off it. */
function landHeight(x, z) {
  let best = -Infinity;
  HEADLANDS.forEach((h) => {
    const q = 1 - ((x - h.x) / h.rx) ** 2 - ((z - h.z) / h.rz) ** 2;
    if (q > 0) best = Math.max(best, h.y + (h.top - h.y) * Math.sqrt(q));
  });
  return best;
}

export function backdrop(B, M) {
  // North: two damaged hangars (one still carries its sign) and the control tower
  B.props.farHangar(-70, -80, 46, 30, 16, 0xb4ada2, { ruined: true });
  B.props.farHangar(80, -110, 40, 26, 14, 0xa69f95, { ruined: true, ry: -0.2 });
  const farSign = new THREE.MeshStandardMaterial({ map: B.signTex([{ text: 'AIRBUS', y: 0.55, size: 0.7 }], { w: 1024, h: 256, bg: '#1a3a7a', fg: '#f2efe8' }), roughness: 0.7 });
  B.vis(Assets.boxGeo(24, 6, 0.2), farSign, -70, 12.5, -64.5, { keepUV: true, cast: false, rz: 0.04 });
  B.vis(Assets.cylGeo(2.4, 3.2, 30, 16), M.panel, 70, 15, -50, { tint: 0xb9b3aa, cast: false });
  B.vis(Assets.cylGeo(5.4, 4.2, 4.2, 16, true), M.steel, 70, 32.1, -50, { tint: 0x2a2826, cast: false });
  B.vis(Assets.cylGeo(4.4, 4.4, 4.2, 16), M.dark, 70, 32.1, -50, { cast: false });
  B.vis(Assets.cylGeo(5.8, 5.8, 0.8, 16), M.paint, 70.6, 34.5, -50, { tint: 0x22355a, rz: 0.12, cast: false });

  // Burnt airliners on both aprons
  B.props.wreckedJet(-55, 60, 1.9);
  B.props.wreckedJet(50, 70, -1.2, 1.1);
  B.props.wreckedJet(-78, -10, 0.4);

  // Headlands at the bridge's ends, with their towns
  HEADLANDS.forEach((h) => B.vis(Assets.sphGeo(1, 28, 12), M.grass, h.x, h.y, h.z, { sx: h.rx, sy: h.top - h.y, sz: h.rz, tint: 0x8a9a5e, cast: false, uv: 12 }));
  const mats = townMaterials();
  [[-380, -740, 23], [320, 680, 29]].forEach(([x0, x1, seed]) => {
    for (let i = 0, placed = 0; i < 200 && placed < 70; i++) {
      const x = x0 + (x1 - x0) * Assets.hash(i, 1, seed), z = 150 + 330 * Assets.hash(i, 2, seed), y = landHeight(x, z);
      if (y < 2) continue;
      placed++;
      townHouse(B, mats, x, z, y, i, seed, Assets.hash(i, 3, seed) > 0.8);
    }
  });
  // Hills east and west of the airbase (Lisbon and the south bank have their own terrain)
  const span = BRIDGE.span / 2 + BRIDGE.side + 30;
  B.props.hills((x, z) => (z < SHORE.z || Math.abs(x - BRIDGE.cx) > span + 60) && !(z < -200 && Math.abs(x) < 700) && z < 380);
}
