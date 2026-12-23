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

/**
 * Smooth a non-indexed geometry's normals across edges flatter than `angle` (degrees), keeping the
 * sharper ones hard: a rounded edge shades round, a corner stays a corner. (r128's extrusions come
 * out flat-shaded per triangle.)
 */
export function creaseNormals(g, angle = 50) {
  const P = g.attributes.position, n = P.count, tris = n / 3;
  const fn = new Float32Array(tris * 3), fu = new Float32Array(tris * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < tris; t++) {
    a.fromBufferAttribute(P, t * 3); b.fromBufferAttribute(P, t * 3 + 1).sub(a); c.fromBufferAttribute(P, t * 3 + 2).sub(a);
    b.cross(c);
    fn[t * 3] = b.x; fn[t * 3 + 1] = b.y; fn[t * 3 + 2] = b.z;
    const l = b.length() || 1;
    fu[t * 3] = b.x / l; fu[t * 3 + 1] = b.y / l; fu[t * 3 + 2] = b.z / l;
  }
  const q = (v) => Math.round(v * 1e5);
  const groups = new Map();
  for (let i = 0; i < n; i++) {
    const k = q(P.getX(i)) + ',' + q(P.getY(i)) + ',' + q(P.getZ(i));
    let l = groups.get(k);
    if (!l) groups.set(k, (l = []));
    l.push(i);
  }
  const cos = Math.cos(angle * Math.PI / 180), N = new Float32Array(n * 3);
  groups.forEach((list) => {
    for (const i of list) {
      const f = (i / 3) | 0;
      let x = 0, y = 0, z = 0;
      for (const j of list) {
        const h = (j / 3) | 0;
        if (fu[f * 3] * fu[h * 3] + fu[f * 3 + 1] * fu[h * 3 + 1] + fu[f * 3 + 2] * fu[h * 3 + 2] < cos) continue;
        x += fn[h * 3]; y += fn[h * 3 + 1]; z += fn[h * 3 + 2];
      }
      const l = Math.hypot(x, y, z) || 1;
      N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l;
    }
  });
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  return g;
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

/**
 * Index for a non-indexed geometry (extrusions, custom lofts): vertices equal in position, normal and
 * uv are welded. Cached per geometry, so each source shape is welded once.
 */
const welded = new WeakMap();
function sourceIndex(g) {
  if (g.index) return g.index.array;
  let idx = welded.get(g);
  if (idx) return idx;
  const P = g.attributes.position.array, N = g.attributes.normal && g.attributes.normal.array, U = g.attributes.uv && g.attributes.uv.array;
  const n = g.attributes.position.count, seen = new Map(), q = (v) => Math.round(v * 1e5);
  idx = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let key = q(P[i * 3]) + ',' + q(P[i * 3 + 1]) + ',' + q(P[i * 3 + 2]);
    if (N) key += ',' + q(N[i * 3]) + ',' + q(N[i * 3 + 1]) + ',' + q(N[i * 3 + 2]);
    if (U) key += ',' + q(U[i * 2]) + ',' + q(U[i * 2 + 1]);
    const k = seen.get(key);
    if (k === undefined) { seen.set(key, i); idx[i] = i; } else idx[i] = k;
  }
  welded.set(g, idx);
  return idx;
}

/**
 * Merge geometries (baked matrices) into one indexed BufferGeometry.
 * item: { geo, matrix, color?: THREE.Color, uvScale?: number, ao?: bool, groundY?: number, keep?: (a, b, c) => bool }
 * keep (its corners in world space) leaves out the triangles it returns false for.
 * uvScale > 0 gives world-space UVs (metres per repeat), projected along the axis the triangle faces
 * most: chosen per triangle, so a curved surface never mixes two projections inside one triangle
 * (that smeared the texture into streaks); a vertex shared by triangles projected differently is split.
 * An optional bakedShade attribute multiplies the tint per vertex.
 * ao darkens vertex colours near the ground. indexed: false keeps three vertices per triangle in item
 * order (the glass panes collapse their own vertex ranges). it.bone (an index) adds skinIndex/skinWeight
 * binding the item's vertices wholly to that bone (a rigid part of a SkinnedMesh).
 */
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
let remap = new Int32Array(0);
export function mergeGeometries(items, withColor = false, indexed = true) {
  let cap = 0;
  for (const it of items) { const g = it.geo; cap += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(cap * 3), nor = new Float32Array(cap * 3), uv = new Float32Array(cap * 2);
  const col = withColor ? new Float32Array(cap * 3) : null;
  const skin = items.some((it) => it.bone !== undefined) ? new Uint16Array(cap * 4) : null;
  const index = indexed ? new Uint32Array(cap) : null;
  let o = 0, ic = 0;
  for (const it of items) {
    const g = it.geo, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    const shade = g.attributes.bakedShade;
    const src = indexed ? sourceIndex(g) : (g.index ? g.index.array : null);
    const tris = (src ? src.length : P.count) / 3;
    const proj = it.uvScale ? 3 : 1;
    if (indexed) {
      if (remap.length < P.count * proj) remap = new Int32Array(P.count * proj * 2);
      remap.fill(-1, 0, P.count * proj);
    }
    _nm.getNormalMatrix(it.matrix);
    const cr = it.color ? it.color.r : 1, cg = it.color ? it.color.g : 1, cb = it.color ? it.color.b : 1;
    const groundY = it.groundY ?? 0;
    for (let t = 0; t < tris; t++) {
      const i0 = src ? src[t * 3] : t * 3, i1 = src ? src[t * 3 + 1] : t * 3 + 1, i2 = src ? src[t * 3 + 2] : t * 3 + 2;
      let axis = 0;
      if (it.keep && !it.keep(_a.fromBufferAttribute(P, i0).applyMatrix4(it.matrix), _b.fromBufferAttribute(P, i1).applyMatrix4(it.matrix), _c.fromBufferAttribute(P, i2).applyMatrix4(it.matrix))) continue;
      if (it.uvScale) {
        // the triangle's world normal picks the projection (its vertex normals if it has no area)
        _a.fromBufferAttribute(P, i0).applyMatrix4(it.matrix);
        _b.fromBufferAttribute(P, i1).applyMatrix4(it.matrix).sub(_a);
        _c.fromBufferAttribute(P, i2).applyMatrix4(it.matrix).sub(_a);
        _n.crossVectors(_b, _c);
        if (_n.lengthSq() < 1e-14) {
          if (N) _n.set(N.getX(i0) + N.getX(i1) + N.getX(i2), N.getY(i0) + N.getY(i1) + N.getY(i2), N.getZ(i0) + N.getZ(i1) + N.getZ(i2)).applyMatrix3(_nm);
          else _n.set(0, 1, 0);
        }
        const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
        axis = ay >= ax && ay >= az ? 1 : ax >= az ? 0 : 2;
      }
      for (let c = 0; c < 3; c++) {
        const i = c === 0 ? i0 : c === 1 ? i1 : i2;
        if (indexed) {
          const key = i * proj + (proj === 3 ? axis : 0);
          if (remap[key] >= 0) { index[ic++] = remap[key]; continue; }
          remap[key] = o; index[ic++] = o;
        }
        _v.fromBufferAttribute(P, i).applyMatrix4(it.matrix);
        if (N) _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize(); else _n.set(0, 1, 0);
        pos[o * 3] = _v.x; pos[o * 3 + 1] = _v.y; pos[o * 3 + 2] = _v.z;
        nor[o * 3] = _n.x; nor[o * 3 + 1] = _n.y; nor[o * 3 + 2] = _n.z;
        if (it.uvScale) {
          const u = axis === 2 ? _v.x : axis === 1 ? _v.x : _v.z, w = axis === 1 ? _v.z : _v.y;
          uv[o * 2] = u / it.uvScale; uv[o * 2 + 1] = w / it.uvScale;
        } else if (U) {
          uv[o * 2] = U.getX(i); uv[o * 2 + 1] = U.getY(i);
        }
        if (col) {
          let f = 1;
          if (it.ao) {
            const h = _v.y - groundY;
            if (_n.y < -0.6) f = 0.8;
            else if (_n.y < 0.6) { const s = Math.min(1, Math.max(0, h / 0.5)); f = 0.75 + 0.25 * (s * s * (3 - 2 * s)); }
          }
          if (shade) f *= shade.getX(i);
          col[o * 3] = cr * f; col[o * 3 + 1] = cg * f; col[o * 3 + 2] = cb * f;
        }
        if (skin) skin[o * 4] = it.bone || 0;
        o++;
      }
    }
    it.end = o;   // (its vertices end here: a tool can tell whose a vertex is)
  }
  const out = new THREE.BufferGeometry();
  // copy out only what was used (shared vertices leave the tail of the buffers empty)
  const used = (a, k) => (o * k === a.length ? a : a.slice(0, o * k));
  out.setAttribute('position', new THREE.BufferAttribute(used(pos, 3), 3));
  out.setAttribute('normal', new THREE.BufferAttribute(used(nor, 3), 3));
  out.setAttribute('uv', new THREE.BufferAttribute(used(uv, 2), 2));
  if (col) out.setAttribute('color', new THREE.BufferAttribute(used(col, 3), 3));
  if (skin) {
    const w = new Float32Array(o * 4);
    for (let i = 0; i < o; i++) w[i * 4] = 1;
    out.setAttribute('skinIndex', new THREE.BufferAttribute(used(skin, 4), 4));
    out.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
  }
  if (indexed) out.setIndex(new THREE.BufferAttribute(o > 65535 ? index.slice(0, ic) : Uint16Array.from(index.subarray(0, ic)), 1));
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
