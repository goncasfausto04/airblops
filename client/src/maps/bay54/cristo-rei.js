/**
 * The south bank of the river beyond the bridge (backdrop): green hills with
 * a town along the shore and the Cristo Rei sanctuary on the cliff above the
 * bridge's southern end. The monument is a tall four-legged portal pedestal
 * carrying the statue of Christ with open arms, scaled with the bridge.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { BRIDGE } from './layout.js';
import { townHouse, townMaterials } from './lisbon.js';

/** The south bank: one long ridge plus a higher bluff for the monument. */
const BANK = [
  { x: 0, z: 590, rx: 980, rz: 190, top: 34, y: -16 },
  { x: BRIDGE.cx + 120, z: 500, rx: 150, rz: 110, top: 44, y: -16 }
];
/** Where the monument stands (east of the bridge's axis, on the bluff). */
export const CRISTO = { x: BRIDGE.cx + 120, z: 480 };

function bankHeight(x, z) {
  let best = -Infinity;
  BANK.forEach((h) => {
    const q = 1 - ((x - h.x) / h.rx) ** 2 - ((z - h.z) / h.rz) ** 2;
    if (q > 0) best = Math.max(best, h.y + (h.top - h.y) * Math.sqrt(q));
  });
  return best;
}

export function southBank(B, M) {
  const c = { cast: false };
  BANK.forEach((h) => B.vis(Assets.sphGeo(1, 32, 12), M.grass, h.x, h.y, h.z, { sx: h.rx, sy: h.top - h.y, sz: h.rz, tint: 0x8a9a5e, cast: false, uv: 14 }));
  // A town along the bank (clear of the monument's bluff)
  const mats = townMaterials();
  let i = 0;
  for (let gz = 430; gz < 560; gz += 20) {
    for (let gx = -760; gx < 760; gx += 22) {
      i++;
      const x = gx + (Assets.hash(i, 7, 53) - 0.5) * 12, z = gz + (Assets.hash(i, 8, 53) - 0.5) * 10, y = bankHeight(x, z);
      if (y < 3 || Assets.hash(i, 9, 53) < 0.45 || Math.hypot(x - CRISTO.x, z - CRISTO.z) < 90) continue;
      townHouse(B, mats, x, z, y, i, 53);
    }
  }
  cristoRei(B, M, CRISTO.x, CRISTO.z, bankHeight(CRISTO.x, CRISTO.z));
  // Trees on the bluff
  for (let k = 0; k < 40; k++) {
    const a = Assets.hash(k, 1, 91) * Math.PI * 2, r = 30 + Assets.hash(k, 2, 91) * 60;
    const x = CRISTO.x + Math.cos(a) * r, z = CRISTO.z + Math.sin(a) * r, y = bankHeight(x, z), s = 4 + Assets.hash(k, 3, 91) * 3;
    if (y > 2) B.vis(Assets.sphGeo(1, 10, 6), M.grass, x, y + s * 0.6, z, { sx: s * 1.3, sy: s, sz: s * 1.3, tint: 0x46673a, ...c });
  }
}

/**
 * Cristo Rei: a portal pedestal (four tapering legs joined at the top, on a
 * platform) carrying the statue, arms open toward the river (north).
 */
function cristoRei(B, M, x, z, y0) {
  // Pale stone, slightly self-lit: the sun is behind the monument as seen from the map
  const mat = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.85, emissive: 0x3a3833 });
  mat.userData.uv = 6;
  M = Object.assign({}, M, { concPlain: mat });
  const stone = { cast: false };
  const PED = 66, top = y0 + PED;
  // Base platform and steps
  B.vis(Assets.boxGeo(40, 5, 32), M.concPlain, x, y0 + 0.5, z, stone);
  B.vis(Assets.boxGeo(30, 3, 24), M.concPlain, x, y0 + 4.5, z, stone);
  // Four legs leaning inward (two portals, open along x), as tapered boxes
  const legGeo = Assets.getGeo('cristoLeg', () => {
    const g = new THREE.CylinderGeometry(Math.SQRT1_2 * 0.7, Math.SQRT1_2, 1, 4, 1);
    g.rotateY(Math.PI / 4);
    return g;
  });
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => {
    const bx = sx * 11, bz = sz * 7, tx = sx * 6.5, tz = sz * 4.5;
    const len = Math.hypot(tx - bx, PED - 6, tz - bz);
    const mid = new THREE.Vector3(x + (bx + tx) / 2, y0 + 6 + (PED - 6) / 2, z + (bz + tz) / 2);
    const dir = new THREE.Vector3(tx - bx, PED - 6, tz - bz).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    B.vis(legGeo, M.concPlain, mid.x, mid.y, mid.z, { rx: e.x, ry: e.y, rz: e.z, sx: 6, sy: len, sz: 6, ...stone });
  });
  // Cross beams tying the legs, and the crowning block the statue stands on
  [18, 40].forEach((h) => {
    const k = h / PED, wx = 11 - 4.5 * k, wz = 7 - 2.5 * k;
    [-1, 1].forEach((s) => B.vis(Assets.boxGeo(wx * 2 + 4, 3, 3), M.concPlain, x, y0 + h, z + s * wz, stone));
  });
  B.vis(Assets.boxGeo(19, 7, 14), M.concPlain, x, top - 1.5, z, stone);
  B.vis(Assets.boxGeo(15, 2, 11), M.concPlain, x, top + 3, z, stone);
  // The statue (about 26 m): robe, chest, open arms with hanging sleeves, head
  const s0 = top + 4;
  B.vis(Assets.cylGeo(3.0, 4.0, 16, 16), M.concPlain, x, s0 + 8, z, stone);
  B.vis(Assets.cylGeo(3.4, 3.0, 4.5, 16), M.concPlain, x, s0 + 18.2, z, { sz: 0.8, ...stone });
  [-1, 1].forEach((s) => {
    B.vis(Assets.boxGeo(10, 2.4, 2.4), M.concPlain, x + s * 7.6, s0 + 19.6, z - 0.4, { rz: s * 0.1, ry: s * 0.15, ...stone });
    B.vis(Assets.boxGeo(6.5, 3.6, 1.4), M.concPlain, x + s * 6.2, s0 + 17.6, z - 0.2, { rz: s * 0.12, ry: s * 0.15, ...stone });   // sleeves
    B.vis(Assets.sphGeo(1.1, 8, 6), M.concPlain, x + s * 12.6, s0 + 20.4, z - 1.1, stone);                                       // hands
  });
  B.vis(Assets.cylGeo(1.0, 1.2, 1.4, 10), M.concPlain, x, s0 + 21.1, z, stone);
  B.vis(Assets.sphGeo(1.9, 14, 10), M.concPlain, x, s0 + 23.2, z, { sy: 1.15, ...stone });
}
