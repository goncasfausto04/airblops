/**
 * Static-mesh batching: every static mesh is queued in a batch (one per material
 * and shadow flag) and merged into a single mesh by flush(), so a whole map costs
 * a few dozen draw calls.
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';

const batches = new Map();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();

export function addGeo(geo, mat, matrix, o = {}) {
  const cast = o.cast !== false && !mat.transparent;
  const key = mat.uuid + (cast ? '|c' : '|n');
  let b = batches.get(key);
  if (!b) { b = { mat, cast, items: [] }; batches.set(key, b); }
  b.items.push({
    geo, matrix: matrix.clone(),
    uvScale: o.keepUV ? 0 : (o.uv ?? mat.userData.uv ?? 0),
    color: o.tint ? (o.tint.isColor ? o.tint : new THREE.Color(o.tint)) : null,
    ao: o.ao !== false && !!mat.vertexColors, groundY: o.groundY ?? 0
  });
}
export function compose(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, order = 'XYZ') {
  _e.set(rx, ry, rz, order); _q.setFromEuler(_e);
  return _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}
export function vis(geo, mat, x, y, z, o = {}) {
  addGeo(geo, mat, compose(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, o.sx || 1, o.sy || 1, o.sz || 1, o.order || 'XYZ'), o);
}
/** Queue a ready-made mesh (one with its own vertex attributes, e.g. terrain) to be added at flush. */
const loose = [];
export function addMesh(mesh) { loose.push(mesh); }
/** Merge every batch into a mesh and add it (and the loose meshes) to `parent` (the map's group). */
export function flush(parent) {
  loose.forEach((m) => parent.add(m));
  loose.length = 0;
  batches.forEach((b) => {
    const mesh = new THREE.Mesh(Assets.mergeGeometries(b.items, !!b.mat.vertexColors), b.mat);
    mesh.castShadow = b.cast; mesh.receiveShadow = !b.mat.transparent && !b.mat.userData.noShadow;
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    parent.add(mesh);
  });
  batches.clear();
}
