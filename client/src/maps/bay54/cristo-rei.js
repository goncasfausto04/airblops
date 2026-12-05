/**
 * Cristo Rei, at its real place on the Almada plateau just east of the
 * bridge's southern end (geo.js), facing Lisbon across the river: a tall
 * four-legged portal pedestal carrying the statue of Christ with open arms,
 * on a stepped platform among trees. Built in its own frame (front = -Z),
 * then turned toward the projected north and batched.
 *
 * API: cristoRei(B, M)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { GEO, groundAt } from './geo.js';

/** Overall scale (1 = the proportions below: pedestal 66 m, statue about 26 m), a little taller than
 *  the real one next to the bridge so that it rises over the map's north fence. */
const K = 0.75;

export function cristoRei(B, M) {
  const [x, z, nx, nz] = GEO.marks.cristoRei;
  const y0 = groundAt(x, z);
  const root = new THREE.Group();
  // Pale stone, faintly self-lit so it reads bright against the hills
  const stone = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.85, emissive: 0x1e1d1a });
  stone.userData.uv = 6;
  const add = (geo, px, py, pz, o = {}) => {
    const m = new THREE.Mesh(geo, stone);
    m.position.set(px * K, py * K, pz * K);
    m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ');
    if (o.q) m.quaternion.copy(o.q);
    m.scale.set((o.sx || 1) * K, (o.sy || 1) * K, (o.sz || 1) * K);
    m.userData = { cast: false };
    root.add(m);
  };
  const PED = 66, top = PED;
  // Base platform and steps (sunk into the slope)
  add(Assets.boxGeo(40, 9, 32), 0, -3.5, 0);
  add(Assets.boxGeo(30, 3, 24), 0, 2.5, 0);
  // Four legs leaning inward (two portals, open along x), as tapered boxes
  const legGeo = Assets.getGeo('cristoLeg', () => {
    const g = new THREE.CylinderGeometry(Math.SQRT1_2 * 0.7, Math.SQRT1_2, 1, 4, 1);
    g.rotateY(Math.PI / 4);
    return g;
  });
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => {
    const bx = sx * 11, bz = sz * 7, tx = sx * 6.5, tz = sz * 4.5;
    const len = Math.hypot(tx - bx, PED - 4, tz - bz);
    const dir = new THREE.Vector3(tx - bx, PED - 4, tz - bz).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    add(legGeo, (bx + tx) / 2, 4 + (PED - 4) / 2, (bz + tz) / 2, { q, sx: 6, sy: len, sz: 6 });
  });
  // Cross beams tying the legs, and the crowning block the statue stands on
  [18, 40].forEach((h) => {
    const k = h / PED, wx = 11 - 4.5 * k, wz = 7 - 2.5 * k;
    [-1, 1].forEach((s) => add(Assets.boxGeo(wx * 2 + 4, 3, 3), 0, h, s * wz));
  });
  add(Assets.boxGeo(19, 7, 14), 0, top - 1.5, 0);
  add(Assets.boxGeo(15, 2, 11), 0, top + 3, 0);
  // The statue: robe, chest, open arms with hanging sleeves, hands, head
  const s0 = top + 4;
  add(Assets.cylGeo(3.0, 4.0, 16, 16), 0, s0 + 8, 0);
  add(Assets.cylGeo(3.4, 3.0, 4.5, 16), 0, s0 + 18.2, 0, { sz: 0.8 });
  [-1, 1].forEach((s) => {
    add(Assets.boxGeo(10, 2.4, 2.4), s * 7.6, s0 + 19.6, -0.4, { rz: s * 0.1, ry: s * 0.15 });
    add(Assets.boxGeo(6.5, 3.6, 1.4), s * 6.2, s0 + 17.6, -0.2, { rz: s * 0.12, ry: s * 0.15 });
    add(Assets.sphGeo(1.1, 8, 6), s * 12.6, s0 + 20.4, -1.1);
  });
  add(Assets.cylGeo(1.0, 1.2, 1.4, 10), 0, s0 + 21.1, 0);
  add(Assets.sphGeo(1.9, 14, 10), 0, s0 + 23.2, 0, { sy: 1.15 });

  root.position.set(x, y0, z);
  root.rotation.y = Math.atan2(-nx, -nz);
  B.group(root, { cast: false });

  // Trees around the sanctuary
  for (let k = 0; k < 26; k++) {
    const a = Assets.hash(k, 1, 91) * Math.PI * 2, r = 16 + Assets.hash(k, 2, 91) * 30;
    const tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r, ty = groundAt(tx, tz), s = 2.6 + Assets.hash(k, 3, 91) * 2;
    if (ty > 2) B.vis(Assets.sphGeo(1, 8, 5), M.grass, tx, ty + s * 0.6, tz, { sx: s * 1.3, sy: s, sz: s * 1.3, tint: 0x46673a, cast: false });
  }
}
