/**
 * Mesh-building kit shared by every gun model.
 *
 * M           shared gun materials (Assets.gun)
 * innerDark   back-face material for bores and ports
 * makeKit(lod) helpers bound to a detail level: lod = world model (fewer
 *             segments, no bevels), otherwise first-person detail.
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';

export const M = Assets.gun;
export const innerDark = new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 0.9, side: THREE.BackSide });


/** Mesh-building helpers bound to a detail level (lod = world model: fewer segments, no bevels). */
export function makeKit(lod) {
  const add = (p, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    p.add(m); return m;
  };
  const K = {
    lod, add,
    box: (p, w, h, d, mat, x, y, z, b = 0.0015, rx = 0, ry = 0, rz = 0) =>
      add(p, (lod || b <= 0) ? Assets.boxGeo(w, h, d) : Assets.chamferBox(w, h, d, b), mat, x, y, z, rx, ry, rz),
    cylZ: (p, r1, r2, len, mat, x, y, z, seg = 16, spin = 0, open = false) =>
      add(p, Assets.cylGeo(r1, r2, len, lod ? Math.min(seg, 8) : seg, open), mat, x, y, z, Math.PI / 2, spin, 0),
    cylX: (p, r1, r2, len, mat, x, y, z, seg = 12) => add(p, Assets.cylGeo(r1, r2, len, lod ? 6 : seg), mat, x, y, z, 0, 0, -Math.PI / 2),
    cylY: (p, r1, r2, len, mat, x, y, z, seg = 12, rx = 0, rz = 0) => add(p, Assets.cylGeo(r1, r2, len, lod ? 6 : seg), mat, x, y, z, rx, 0, rz),
    lathe: (p, key, pts, mat, x, y, z, seg = 20) => add(p, Assets.latheGeo(key, pts, lod ? 8 : seg), mat, x, y, z),
    prof: (p, key, pts, thick, mat, x = 0, bevel = 0.002, holes = null) =>
      add(p, Assets.profileGeo(key + (lod ? '_l' : ''), pts, thick, lod ? 0 : bevel, holes), mat, x, 0, 0),
    sph: (p, r, mat, x, y, z, ws = 10, hs = 8) => add(p, Assets.sphGeo(r, lod ? 6 : ws, lod ? 5 : hs), mat, x, y, z),
    group: (p, name, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); p.add(g); return g; },
    rail: (p, len, x, yTop, z, w = 0.021) => {
      if (lod) return add(p, Assets.boxGeo(w, 0.008, len), M.alloy, x, yTop - 0.004, z);
      const geo = Assets.getGeo(`rail_${len}_${w}`, () => {
        const items = [];
        const n = Math.max(2, Math.floor(len / 0.0105));
        items.push({ geo: Assets.boxGeo(w * 0.72, 0.0055, len), matrix: new THREE.Matrix4().makeTranslation(0, -0.0062, 0) });
        const tooth = Assets.chamferBox(w, 0.0036, 0.0054, 0.0008);
        for (let i = 0; i < n; i++) items.push({ geo: tooth, matrix: new THREE.Matrix4().makeTranslation(0, -0.0018, -len / 2 + (i + 0.5) * len / n) });
        return Assets.mergeGeometries(items);
      });
      return add(p, geo, M.alloy, x, yTop, z);
    }
  };
  return K;
}
