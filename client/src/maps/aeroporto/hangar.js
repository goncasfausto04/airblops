/**
 * TAP's maintenance hangar at the west end of the apron: a tall facade with its
 * doors slid open over the middle, the line bay behind it (8 m deep and 52 m
 * long, a fire curtain closes off the rest of the hangar), and low workshop
 * annexes filling the corners to the terminal and the south edge.
 *
 * Inside: an engine on its transport stand, a work stand, tool chests, parts
 * shelves and crates. The bay's ends behind the facade are covered alcoves.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { turbofan } from './airframe.js';
import { BOUNDS } from './layout.js';

/** Facade line, the doors' opening, the bay's depth and ends, heights. */
export const HANGAR = { x: -40, door: 13, back: BOUNDS.minX, end: 26, h: 22, doorH: 14 };
const c = { cast: false };

export function hangar(B, M) {
  const { x, door, back, end, h, doorH } = HANGAR, t = 0.6;
  const clad = { tint: 0xd9dbdc, surface: 'metal' };
  // Facade: either side of the opening, the header above it
  [-1, 1].forEach((s) => {
    B.box(x - t / 2, h / 2, s * (door + end) / 2, t, h, end - door, M.corr, clad);
    // Door leaves slid open, stacked outside the facade
    [0, 1, 2].forEach((k) => B.box(x + 0.25 + k * 0.32, doorH / 2, s * (door + 2.4 + k * 1.5), 0.26, doorH, 4.6, M.panel, { tint: 0xc9cdd1, surface: 'metal' }));
  });
  B.box(x - t / 2, doorH + (h - doorH) / 2, 0, t, h - doorH, door * 2, M.corr, clad);
  B.vis(Assets.boxGeo(0.06, 2.6, 30), hangarSign(B), x + 0.04, doorH + 4, 0, { ...c, keepUV: true });
  B.vis(Assets.boxGeo(0.3, 0.52, door * 2 + 0.4), M.steel, x + 0.1, doorH + 0.24, 0, { tint: 0x5f656c });   // (2 cm below the header's underside)
  B.vis(Assets.boxGeo(0.3, 0.03, door * 2), M.hazard, x + 0.02, 0.015, 0, { uv: 0.8, ...c });   // door track (flush: nothing to trip over)

  // The bay: back wall (fire curtain), roof, lights; floor painted grey. The roof and its beams stop
  // inside the facade (x - t): ending on its face, their end faces flickered against it (z-fighting)
  B.box(back - 0.3, doorH / 2, 0, 0.6, doorH, end * 2, M.corr, { tint: 0x8d949b, surface: 'metal' });
  B.vis(Assets.boxGeo(0.05, 1.2, 40), M.hazard, back + 0.03, 0.6, 0, { uv: 1.2, ...c });
  const inner = x - t;
  B.vis(Assets.boxGeo(inner - back + 1, 0.4, end * 2), M.steel, (inner + back - 1) / 2, doorH + 0.2, 0, { tint: 0x6b7178 });
  for (let z = -end + 2; z < end; z += 4) {
    B.vis(Assets.boxGeo(inner - back, 0.5, 0.25), M.steel, (inner + back) / 2, doorH - 0.25, z, { tint: 0x7d848b });
    B.vis(Assets.boxGeo(1.6, 0.06, 0.5), M.lightPanel, (x + back) / 2, doorH - 0.55, z + 2, c);
    [-0.6, 0.6].forEach((dx) => B.vis(Assets.boxGeo(0.03, 0.54, 0.03), M.steel, (x + back) / 2 + dx, doorH - 0.26, z + 2, { ...c, tint: 0x4a4e54 }));   // (hung from the roof)
  }
  B.vis(B.plane(x - back, end * 2), M.concPlain, (x + back) / 2, 0.01, 0, { ...c, tint: 0x9da3a8, uv: 4 });
  B.line(x - 1, -door, x - 1, door, 0.15, M.yellow);

  // Annexes in the corners (solid), with windows and doors on their apron faces
  [-1, 1].forEach((s) => {
    const z0 = s * end, z1 = s * (BOUNDS.maxZ + 0.6), ah = 7.5;
    B.boxMM(back - 0.6, 0, Math.min(z0, z1), x, ah, Math.max(z0, z1), M.concPlain, { tint: 0xd8d4cb, surface: 'concrete' });
    for (let k = 0; k < 2; k++) B.vis(Assets.boxGeo(0.05, 1.3, 2.4), M.glass, x + 0.03, 4.6, s * (end + 2.2 + k * 3.6), c);
    B.vis(Assets.boxGeo(0.05, 2.2, 1.2), M.paint, x + 0.03, 1.1, s * (end + 4.0), { tint: 0x46505a, ...c });
    B.vis(Assets.boxGeo(0.06, 0.12, Math.abs(z1 - z0)), M.steel, x + 0.05, ah - 0.4, (z0 + z1) / 2, { tint: 0x5f656c });
  });

  // The rest of the hangar beyond the fire curtain (for the long views): a tall shed with a barrel roof.
  // It starts behind the curtain: its front face used to lie on the curtain's (both at x = back) and the
  // two flickered through each other in a diamond pattern
  const depth = 64, hx = back - 0.6 - depth / 2;
  B.vis(Assets.boxGeo(depth, h, 62), M.corr, hx, h / 2, 0, { ...c, tint: 0xd2d4d6, uv: 3 });
  // (a half cylinder: its axis turned to X, flattened to a 9 m rise)
  B.vis(Assets.getGeo('hangarRoof', () => new THREE.CylinderGeometry(31, 31, 64, 24, 1, false, 0, Math.PI)), M.steel, hx, h, 0,
    { ...c, rz: Math.PI / 2, sx: 0.3, tint: 0xa9b0b6 });

  // Cover in the bay
  engineOnStand(B, M, -44.2, -5.4);
  workStand(B, M, -44.4, 6.6);
  [[-47.1, -11], [-47.1, -9.4], [-47.1, 15.6]].forEach(([px, pz], i) => B.props.toolChest(px, pz, Math.PI / 2, i === 2 ? 0x1c8f4f : 0xc62828));
  shelf(B, M, -47.4, -20.5);
  shelf(B, M, -47.4, 21);
  [[-42.4, 18.6, 1.2], [-41.8, -17.4, 1.0], [-43.6, 23.8, 1.3], [-44.2, 11.8, 0.9]].forEach(([px, pz, s], i) => B.props.crate(px, pz, s, 0, i * 0.5));
  B.props.pallet(-44.6, -22.8, Math.PI / 2, 1.2);
  B.props.cone(-38.2, -12.4); B.props.cone(-38.4, 12.6);
}

/** A spare engine on its transport stand, its axis along Z (the A350's turbofan, a little smaller). */
function engineOnStand(B, M, x, z) {
  const k = 0.66;
  turbofan(B, M, x, 2.0, z - 2.55, Math.PI / 2, k);   // intake toward -Z, the plug past the stand's +Z end
  // Stand: a yellow cradle on castors
  B.box(x, 0.35, z, 2.6, 0.3, 5.0, M.paint, { tint: 0xe9b422, surface: 'metal' });
  [-1, 1].forEach((s) => B.vis(Assets.boxGeo(0.16, 0.9, 0.16), M.paint, x + s * 1.0, 0.9, z - 1.6, { tint: 0xe9b422 }));
  [-1, 1].forEach((s) => B.vis(Assets.boxGeo(0.16, 0.9, 0.16), M.paint, x + s * 1.0, 0.9, z + 1.6, { tint: 0xe9b422 }));
  // Saddles between the cradle's posts, up to the cowl's belly (it narrows aft)
  [[-1.6, 0.86], [0.55, 0.96]].forEach(([dz, top]) => B.vis(Assets.boxGeo(1.9, top - 0.48, 0.3), M.paint, x, (top + 0.48) / 2, z + dz, { tint: 0xc79a1c }));
  // (the cowl, then the bare core behind it: one box for both was an invisible wall beside the core)
  B.collider(x, 2.0, z - 0.8, 2.3, 2.4, 3.5, 0, { surface: 'metal' });
  B.collider(x, 2.0, z + 1.4, 1.3, 1.3, 0.9, 0, { surface: 'metal', map: false });
}

/** A two-level work stand (scaffold with a grating deck and rails). */
function workStand(B, M, x, z) {
  const h = 2.6, w = 2.4, d = 3.6, yel = { tint: 0xe9b422 };
  B.box(x, h - 0.08, z, w, 0.16, d, M.grating, { tint: 0x9aa0a6, surface: 'metal', uv: 0.5 });
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
    B.vis(Assets.boxGeo(0.1, h + 1.0, 0.1), M.paint, x + sx * (w / 2 - 0.05), (h + 1.0) / 2, z + sz * (d / 2 - 0.05), yel);
    B.collider(x + sx * (w / 2 - 0.05), h / 2, z + sz * (d / 2 - 0.05), 0.12, h, 0.12, 0, { surface: 'metal', map: false });
  });
  [-1, 1].forEach((sx) => B.vis(Assets.boxGeo(0.06, 0.06, d), M.paint, x + sx * (w / 2 - 0.05), h + 1.0, z, yel));
  B.vis(Assets.boxGeo(w, 0.06, 0.06), M.paint, x, h + 1.0, z + d / 2 - 0.05, yel);
  B.vis(Assets.boxGeo(w, 0.06, 0.06), M.paint, x, 0.9, z + d / 2 - 0.05, yel);
  B.box(x, 0.5, z, w - 0.4, 0.9, d - 0.4, M.paint, { tint: 0x6b7178, surface: 'metal' });   // parts bins under the deck
}

function shelf(B, M, x, z) {
  B.box(x, 1.6, z, 0.9, 3.2, 4.4, M.steel, { tint: 0x4e6a8a, surface: 'metal' });
  for (let i = 0; i < 3; i++) {
    for (let k = 0; k < 3; k++) {
      const h = Assets.hash(i, k, Math.round(z));
      B.vis(Assets.boxGeo(0.7, 0.6, 1.1), M.fabric, x + 0.05, 0.5 + i * 1.05, z - 1.4 + k * 1.4, { tint: h > 0.5 ? 0x8d7b5e : 0x6b7178, ...c });   // (set back from the shelf's face)
    }
  }
}

let sign = null;
function hangarSign(B) {
  if (sign) return sign;
  sign = B.decalMat(B.signTex([
    { text: 'TAP AIR PORTUGAL', y: 0.42, size: 0.5, color: '#1c8f4f', x: 0.3 },
    { text: 'MANUTENÇÃO E ENGENHARIA', y: 0.45, size: 0.3, color: '#c8102e', x: 0.74 }
  ], { bg: '#f3f3f1', w: 2048, h: 180, stripe: '#c8102e' }));
  sign.transparent = false; sign.depthWrite = true;
  return sign;
}
