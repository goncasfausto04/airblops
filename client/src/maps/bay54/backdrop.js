/**
 * Scenery outside the playable area (besides the bridge and the A380): ruined
 * hangars, a gutted control tower, burnt airliner wrecks, the two headlands
 * across the river with the ruins of Lisbon (west) and Almada (east), and hills.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { BRIDGE, SHORE } from './layout.js';

/** Headlands across the river: flattened ellipsoids rising out of the water. */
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
  // North: two ruined hangars (one still carries its sign) and the control tower
  B.props.farHangar(-70, -80, 46, 30, 16, 0x9c958b, { ruined: true });
  B.props.farHangar(80, -110, 40, 26, 14, 0x8e877d, { ruined: true, ry: -0.2 });
  const farSign = new THREE.MeshStandardMaterial({ map: B.signTex([{ text: 'AIRBUS', y: 0.55, size: 0.7 }], { w: 1024, h: 256, bg: '#1a2a4a', fg: '#cfc9bd' }), roughness: 0.7 });
  B.vis(Assets.boxGeo(24, 6, 0.2), farSign, -70, 12.5, -64.5, { keepUV: true, cast: false, rz: 0.04 });
  B.vis(Assets.cylGeo(2.4, 3.2, 30, 16), M.panel, 70, 15, -50, { tint: 0x9a948b, cast: false });
  B.vis(Assets.cylGeo(5.4, 4.2, 4.2, 16, true), M.steel, 70, 32.1, -50, { tint: 0x2a2826, cast: false });
  B.vis(Assets.cylGeo(4.4, 4.4, 4.2, 16), M.dark, 70, 32.1, -50, { cast: false });
  B.vis(Assets.cylGeo(5.8, 5.8, 0.8, 16), M.paint, 70.6, 34.5, -50, { tint: 0x1b2433, rz: 0.12, cast: false });

  // Burnt airliners on both aprons
  B.props.wreckedJet(-55, 60, 1.9);
  B.props.wreckedJet(50, 70, -1.2, 1.1);
  B.props.wreckedJet(-78, -10, 0.4);

  // Across the river: headlands, then the ruins on them
  HEADLANDS.forEach((h) => B.vis(Assets.sphGeo(1, 28, 12), M.grass, h.x, h.y, h.z, { sx: h.rx, sy: h.top - h.y, sz: h.rz, tint: 0x6e6152, cast: false, uv: 12 }));
  const facade = facadeMaterial();
  city(B, facade, -390, -720, 170, 480, 34, 11);      // Lisbon
  city(B, facade, 330, 640, 200, 450, 14, 23);        // Almada
  const span = BRIDGE.span / 2 + BRIDGE.side + 30;
  B.props.hills((x, z) => z < SHORE.z || Math.abs(x - BRIDGE.cx) > span + 60);
}

/** A district of gutted buildings with jagged broken tops, standing on the headland. */
function city(B, facade, x0, x1, z0, z1, count, seed) {
  const c = { cast: false };
  for (let i = 0, placed = 0; i < count * 4 && placed < count; i++) {
    const x = x0 + (x1 - x0) * Assets.hash(i, 1, seed), z = z0 + (z1 - z0) * Assets.hash(i, 2, seed);
    const ground = landHeight(x, z);
    if (ground < 2) continue;
    placed++;
    const w = 12 + Assets.hash(i, 3, seed) * 18, d = 12 + Assets.hash(i, 4, seed) * 16, h = 14 + Assets.hash(i, 5, seed) ** 2 * 46;
    const tint = [0x8f877c, 0x7a7268, 0x9d9488, 0x5c554e][i % 4], base = ground - 3;
    B.vis(Assets.boxGeo(w, h * 0.7, d), facade, x, base + h * 0.35, z, { tint, ...c });
    // broken upper floors: two partial blocks of different heights
    B.vis(Assets.boxGeo(w * 0.55, h * 0.3, d * 0.6), facade, x - w * 0.22, base + h * 0.85, z - d * 0.2, { tint, ...c });
    B.vis(Assets.boxGeo(w * 0.35, h * 0.18, d * 0.45), facade, x + w * 0.25, base + h * 0.79, z + d * 0.2, { tint, ...c });
  }
}

/** Facade with a grid of dark, empty windows and soot (world UVs: one cell per 3 m). */
function facadeMaterial() {
  const tex = Assets.canvasTex(256, (ctx, w) => {
    ctx.fillStyle = '#bdb4a6'; ctx.fillRect(0, 0, w, w);
    for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 4; gx++) {
      const k = Assets.hash(gx, gy, 5);
      ctx.fillStyle = k > 0.8 ? '#3a2a1e' : '#17181a';
      ctx.fillRect(gx * 64 + 14, gy * 64 + 12, 36, 40);
    }
    for (let i = 0; i < 8; i++) {
      const x = Assets.hash(i, 1, 8) * w, y = Assets.hash(i, 2, 8) * w, r = 20 + Assets.hash(i, 3, 8) * 50;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(15,12,10,0.7)'); g.addColorStop(1, 'rgba(15,12,10,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.9 });
  m.userData.uv = 12;
  m.envMapIntensity = 0.4;
  return m;
}
