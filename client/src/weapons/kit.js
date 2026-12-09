/**
 * Mesh-building kit shared by every gun model.
 *
 * M           shared gun materials (Assets.gun)
 * innerDark   back-face material for bores and ports
 * makeKit(lod) helpers bound to a detail level: lod = world model (fewer
 *             segments, no bevels), otherwise first-person detail.
 *
 * Besides boxes, cylinders and lathes, two helpers shape most parts the way they are made:
 *   K.shape(p, key, pts, thick, mat, o)   a side outline [[z, y, r?], ...] (r: the fillet at that
 *       corner, default o.r) extruded across X to `thick`, its edges rounded by o.edge (o.seg steps),
 *       so a pistol grip or a stock is a soft moulding and a receiver a machined part with eased edges.
 *       o.x / o.y / o.z offset it, o.holes are outlines cut through it, o.rot = [rx, ry, rz].
 *   K.section(p, key, pts, length, mat, o) a cross-section [[x, y, r?], ...] extruded along Z (centred
 *       on o.z), edges rounded by o.edge: handguards, slides, barrels with flats.
 * Both keep their outline's exact size (the rounding is taken from inside it).
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';

export const M = Assets.gun;
export const innerDark = new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 0.9, side: THREE.BackSide });

/** An outline with each corner filleted (a quadratic arc) by its own radius. */
function outline(path, pts, r0) {
  const n = pts.length;
  const P = pts.map((p) => new THREE.Vector2(p[0], p[1]));
  const corners = P.map((p, i) => {
    const r = pts[i][2] ?? r0;
    if (!r) return { a: p, b: p, c: p, r: 0 };
    const u1 = P[(i - 1 + n) % n].clone().sub(p), u2 = P[(i + 1) % n].clone().sub(p);
    const l1 = u1.length(), l2 = u2.length();
    if (l1 < 1e-7 || l2 < 1e-7) return { a: p, b: p, c: p, r: 0 };
    u1.divideScalar(l1); u2.divideScalar(l2);
    const ang = Math.acos(Math.max(-1, Math.min(1, u1.dot(u2))));
    if (ang > Math.PI - 1e-3) return { a: p, b: p, c: p, r: 0 };
    const t = Math.min(r / Math.tan(ang / 2), l1 * 0.5, l2 * 0.5);
    return { a: p.clone().addScaledVector(u1, t), b: p.clone().addScaledVector(u2, t), c: p, r };
  });
  corners.forEach((c, i) => {
    if (i === 0) path.moveTo(c.a.x, c.a.y); else path.lineTo(c.a.x, c.a.y);
    if (c.r) path.quadraticCurveTo(c.c.x, c.c.y, c.b.x, c.b.y);
  });
  path.closePath();
}

/** Extrusion of a filleted outline along +Z (centred), edges rounded by `edge` from inside the outline. */
function roundedExtrude(key, pts, depth, edge, seg, r0, holes, curveSeg) {
  return Assets.getGeo(key, () => {
    const s = new THREE.Shape();
    outline(s, pts, r0);
    if (holes) holes.forEach((h) => { const p = new THREE.Path(); outline(p, h, r0 * 0.5); s.holes.push(p); });
    const b = Math.max(0, Math.min(edge, depth * 0.45));
    const g = new THREE.ExtrudeGeometry(s, b > 0
      ? { depth: Math.max(0.0002, depth - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: seg, curveSegments: curveSeg }
      : { depth, bevelEnabled: false, curveSegments: curveSeg });
    g.translate(0, 0, b > 0 ? -(depth - 2 * b) / 2 : -depth / 2);
    return Assets.creaseNormals(g, 50);
  });
}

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
    shape: (p, key, pts, thick, mat, o = {}) => {
      const edge = lod ? Math.min(o.edge ?? 0.0015, thick * 0.2) * (o.edge > 0.004 ? 1 : 0) : (o.edge ?? 0.0015);
      const geo = Assets.getGeo(`sh_${key}${lod ? '_l' : ''}`, () => {
        const g = roundedExtrude(`she_${key}${lod ? '_l' : ''}`, pts, thick, edge, lod ? 1 : (o.seg ?? 2), lod ? (o.r ?? 0) * 0.5 : (o.r ?? 0), o.holes, lod ? 1 : (o.curve ?? 4)).clone();
        g.rotateY(-Math.PI / 2);   // outline x -> Z, extrusion -> X
        return g;
      });
      const r = o.rot || [0, 0, 0];
      return add(p, geo, mat, o.x || 0, o.y || 0, o.z || 0, r[0], r[1], r[2]);
    },
    section: (p, key, pts, length, mat, o = {}) => {
      const edge = lod ? 0 : (o.edge ?? 0.0012);
      const geo = roundedExtrude(`se_${key}${lod ? '_l' : ''}`, pts, length, edge, o.seg ?? 2, lod ? (o.r ?? 0) * 0.5 : (o.r ?? 0), o.holes, lod ? 1 : (o.curve ?? 4));
      return add(p, geo, mat, o.x || 0, o.y || 0, o.z || 0);
    },
    sph: (p, r, mat, x, y, z, ws = 10, hs = 8) => add(p, Assets.sphGeo(r, lod ? 6 : ws, lod ? 5 : hs), mat, x, y, z),
    group: (p, name, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); p.add(g); return g; },
    /** Picatinny rail along Z: top at yTop, centred on z; slots every 10 mm. */
    rail: (p, len, x, yTop, z, w = 0.021) => {
      if (lod) return add(p, Assets.boxGeo(w, 0.008, len), M.alloy, x, yTop - 0.004, z);
      const geo = Assets.getGeo(`rail2_${len}_${w}`, () => {
        const items = [];
        const n = Math.max(2, Math.floor(len / 0.01));
        // base with the dovetail's bevelled sides, then the crossing lugs
        const base = new THREE.Shape();
        outline(base, [[-w * 0.38, -0.0095], [w * 0.38, -0.0095], [w * 0.5, -0.0062, 0.0005], [w * 0.5, -0.0042, 0.0004], [w * 0.36, -0.0034], [-w * 0.36, -0.0034], [-w * 0.5, -0.0042, 0.0004], [-w * 0.5, -0.0062, 0.0005]], 0);
        const bg = new THREE.ExtrudeGeometry(base, { depth: len, bevelEnabled: false, curveSegments: 2 });
        bg.translate(0, 0, -len / 2);
        items.push({ geo: bg, matrix: new THREE.Matrix4() });
        const tooth = Assets.chamferBox(w * 0.72, 0.0036, len / n - 0.0052, 0.0006);
        for (let i = 0; i < n; i++) items.push({ geo: tooth, matrix: new THREE.Matrix4().makeTranslation(0, -0.0018, -len / 2 + (i + 0.5) * len / n) });
        return Assets.mergeGeometries(items);
      });
      return add(p, geo, M.alloy, x, yTop, z);
    }
  };
  return K;
}
