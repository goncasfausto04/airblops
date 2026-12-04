/**
 * Geometry kit: cached primitives, extruded profiles, lathes, geometry merging.
 *
 * Every helper caches its geometry by parameters, so repeated calls are cheap.
 * See assets/index.js for the full API list.
 */
import * as THREE from 'three';

const geoMap = new Map();
const _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();

export function getGeo(key, fn) {
  let g = geoMap.get(key);
  if (!g) { g = fn(); geoMap.set(key, g); }
  return g;
}
export const boxGeo = (x, y, z) => getGeo(`b_${x}_${y}_${z}`, () => new THREE.BoxGeometry(x, y, z));
export const cylGeo = (r1, r2, h, s = 12, open = false) => getGeo(`c_${r1}_${r2}_${h}_${s}_${open ? 1 : 0}`, () => new THREE.CylinderGeometry(r1, r2, h, s, 1, open));
export const sphGeo = (r, ws = 12, hs = 9) => getGeo(`s_${r}_${ws}_${hs}`, () => new THREE.SphereGeometry(r, ws, hs));

/** Box with chamfered edges (extruded rectangle with bevel); centred, extrusion along Z. */
export function chamferBox(w, h, d, b = 0.002) {
  return getGeo(`cb_${w}_${h}_${d}_${b}`, () => {
    const bb = Math.max(0.0002, Math.min(b, w * 0.4, h * 0.4, d * 0.4));
    const hw = w / 2 - bb, hh = h / 2 - bb;
    const s = new THREE.Shape();
    s.moveTo(-hw, -hh); s.lineTo(hw, -hh); s.lineTo(hw, hh); s.lineTo(-hw, hh); s.closePath();
    const depth = Math.max(0.0002, d - 2 * bb);
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bb, bevelSize: bb, bevelSegments: 1, curveSegments: 1 });
    g.translate(0, 0, -depth / 2);
    return g;
  });
}

/** Side silhouette [[z, y], ...] extruded along X (thickness), centred on x = 0. Optional holes. */
export function profileGeo(key, pts, thick, bevel = 0.002, holes = null) {
  return getGeo(`pf_${key}_${thick}_${bevel}`, () => {
    const s = new THREE.Shape();
    pts.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
    s.closePath();
    if (holes) holes.forEach(h => {
      const p = new THREE.Path();
      h.forEach(([z, y], i) => (i ? p.lineTo(z, y) : p.moveTo(z, y)));
      p.closePath(); s.holes.push(p);
    });
    const b = Math.min(bevel, thick * 0.3);
    const depth = Math.max(0.0004, thick - 2 * b);
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b * 0.75, bevelSegments: b > 0 ? 2 : 0, curveSegments: 4 });
    g.translate(0, 0, -depth / 2);
    g.rotateY(-Math.PI / 2);
    return g;
  });
}

/** Lathe profile [[radius, distance], ...] revolved around the Z axis; distance runs toward -Z. */
export function latheGeo(key, pts, seg = 16) {
  return getGeo(`la_${key}_${seg}`, () => {
    const g = new THREE.LatheGeometry(pts.map(([r, t]) => new THREE.Vector2(r, t)), seg);
    g.rotateX(-Math.PI / 2);
    return g;
  });
}

/** Position, orient and stretch a Y-aligned mesh (authored with length baseLen) between points a and b. */
export function placeLimb(mesh, a, b, baseLen = 1) {
  _d.subVectors(b, a);
  const L = Math.max(1e-5, _d.length());
  mesh.position.copy(a).addScaledVector(_d, 0.5);
  mesh.quaternion.setFromUnitVectors(_up, _d.multiplyScalar(1 / L));
  mesh.scale.set(1, L / baseLen, 1);
}

// Merge geometries (baked matrices) into one non-indexed BufferGeometry.
// item: { geo, matrix, color?: THREE.Color, uvScale?: number, ao?: bool }
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();
export function mergeGeometries(items, withColor = false) {
  let total = 0;
  const prepared = items.map(it => {
    const g = it.geo.index ? it.geo.toNonIndexed() : it.geo;
    total += g.attributes.position.count;
    return { it, g };
  });
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
  const col = withColor ? new Float32Array(total * 3) : null;
  let o = 0;
  for (const { it, g } of prepared) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    _nm.getNormalMatrix(it.matrix);
    const cr = it.color ? it.color.r : 1, cg = it.color ? it.color.g : 1, cb = it.color ? it.color.b : 1;
    const groundY = it.groundY ?? 0;
    for (let i = 0; i < P.count; i++, o++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(it.matrix);
      if (N) _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize(); else _n.set(0, 1, 0);
      pos[o * 3] = _v.x; pos[o * 3 + 1] = _v.y; pos[o * 3 + 2] = _v.z;
      nor[o * 3] = _n.x; nor[o * 3 + 1] = _n.y; nor[o * 3 + 2] = _n.z;
      if (it.uvScale) {
        const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
        let u, w;
        if (ay >= ax && ay >= az) { u = _v.x; w = _v.z; }
        else if (ax >= az) { u = _v.z; w = _v.y; }
        else { u = _v.x; w = _v.y; }
        uv[o * 2] = u / it.uvScale; uv[o * 2 + 1] = w / it.uvScale;
      } else if (U) {
        uv[o * 2] = U.getX(i); uv[o * 2 + 1] = U.getY(i);
      }
      if (col) {
        let f = 1;
        if (it.ao) {
          const h = _v.y - groundY;
          if (_n.y < -0.6) f = 0.55;
          else if (_n.y < 0.6) { const s = Math.min(1, Math.max(0, h / 1.3)); f = 0.52 + 0.48 * (s * s * (3 - 2 * s)); }
        }
        col[o * 3] = cr * f; col[o * 3 + 1] = cg * f; col[o * 3 + 2] = cb * f;
      }
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
}

/** Merge all meshes under a group per material. Named non-mesh children survive as empty markers. */
export function bakeGroup(root, castShadow = true) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const markers = [];
  root.traverse(o => {
    if (o.isMesh && o.visible) {
      const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      if (!buckets.has(o.material)) buckets.set(o.material, []);
      buckets.get(o.material).push({ geo: o.geometry, matrix: m });
    } else if (o !== root && o.name && !o.isMesh) {
      const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      const mk = new THREE.Object3D(); mk.name = o.name;
      mk.position.setFromMatrixPosition(m);
      markers.push(mk);
    }
  });
  const out = new THREE.Group();
  buckets.forEach((items, mat) => {
    const mesh = new THREE.Mesh(mergeGeometries(items), mat);
    mesh.castShadow = castShadow; mesh.receiveShadow = false;
    out.add(mesh);
  });
  markers.forEach(m => out.add(m));
  return out;
}
