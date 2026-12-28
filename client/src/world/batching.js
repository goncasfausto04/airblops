/**
 * Static-mesh batching: every static mesh is queued in a batch (one per material
 * and shadow flag) and merged by flush(), so a whole map costs a few dozen draw
 * calls. A big batch becomes one mesh per area of the map, so what's behind the
 * camera or off to its side is skipped whole; small ones stay a single mesh.
 *
 * What nobody can see isn't kept: given the space the camera stays in (a map's VIEW), flush() leaves out every
 * triangle that faces away from all of it (the far sides and undersides of the scenery), except on what casts a
 * shadow (the shadow pass draws the back faces) or shows both faces. Parts queued with o.deck, a height, are split
 * there: the triangles below it go to meshes of their own, hidden while the camera is low (a map's DECK).
 *
 * A part queued with o.lamp is a lamp that lights the map (its soft light, light-volume.js). The number is its light: how
 * bright it makes a white surface facing it a metre away (1: as bright as white can look). Its colour is its material's
 * glow, or o.lampColor. A flat part facing up or down shines down, one with o.lampTo that way (in the part's own axes),
 * any other (or lampTo: null) all round; a long one is several lamps in a row, o.lampGap (1.5) metres apart. One hung
 * close under a ceiling needs o.lampDrop, how far below the part its light starts (nearer than the volume's points are to
 * each other it leaves a blot), and o.lampSize, how wide it spreads there in metres. Its material has userData.lamp, so it
 * doesn't shade itself. addLight() is a light with no part (a fire). o.night: it is only lit at night. o.halo: the radius
 * in metres of the glow drawn round it (halos.js) at night, o.haloColor its colour, o.haloDay: by day too.
 *
 * A map is built in turns (world/index.js), so what is queued so far can be put aside: queueState(), setQueueState(s)
 * (null: empty queues). flush() is a generator: it pauses after each mesh.
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { addHalo, haloQueue, setHaloQueue } from './halos.js';

let batches = new Map(), lamps = [], loose = [];   // (batches: key -> { mat, cast, low, items })
/** Everything queued so far, halos too, for a map that is only half built. */
export const queueState = () => ({ batches, lamps, loose, halos: haloQueue() });
export function setQueueState(s) {
  ({ batches, lamps, loose } = s || { batches: new Map(), lamps: [], loose: [] });
  setHaloQueue(s?.halos);
}
/** Dev builds opened by a harness: every part remembers the lines that queued it (mesh.userData.items, tools/lib/flicker.mjs). */
const TRACE = import.meta.env.DEV && !!globalThis.__traceGeometry;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();

const _c = new THREE.Vector3(), _col = new THREE.Color();
/**
 * A light of `strength` and a hex colour, `size` metres across, that no part shows. o: to (the way it shines, a unit
 * vector; all round without), night (only then), halo (its glow's radius), haloDay (by day too).
 */
export function addLight(x, y, z, strength, color, size = 0.3, o = {}) {
  const c = _col.setHex(color), lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const at = new THREE.Vector3(x, y, z), to = o.to || null;
  lamps.push({ at, to, light: [c.r, c.g, c.b].map((v) => (v / lum) * strength), size: size / 2, night: !!o.night });
  if (o.halo) addHalo(at, color, o.halo, to, o.haloDay);
}
/** Note a part's lamps down: { at, to (null: all round), light: [r, g, b], size, night (only then) }. */
function addLamp(geo, mat, matrix, o) {
  if (!geo.boundingBox) geo.computeBoundingBox();
  const { boundingBox: box } = geo, centre = box.getCenter(new THREE.Vector3()).applyMatrix4(matrix), size = box.getSize(_c).toArray();
  const axes = [0, 1, 2].map((i) => new THREE.Vector3().setFromMatrixColumn(matrix, i).multiplyScalar(size[i])).sort((a, b) => a.length() - b.length());
  const [thin, wide, long] = axes, flat = thin.length() < 0.4 * wide.length() && Math.abs(thin.y) > 0.8 * thin.length();
  const to = o.lampTo ? new THREE.Vector3(...o.lampTo).transformDirection(matrix) : flat && o.lampTo !== null ? new THREE.Vector3(0, -1, 0) : null;
  const c = o.lampColor ? _col.setHex(o.lampColor) : _col.copy(mat.emissive), lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const n = Math.max(1, Math.round((long.length() - wide.length()) / (o.lampGap ?? 1.5))), light = [c.r, c.g, c.b].map((v) => (v / lum) * (o.lamp / n));
  for (let i = 0; i < n; i++) {
    const at = centre.clone().addScaledVector(long, (i + 0.5) / n - 0.5);
    if (to) at.addScaledVector(to, thin.length() / 2 + 0.04);
    if (o.halo) addHalo(at, o.haloColor ?? o.lampColor ?? 0xffffff, o.halo, to, o.haloDay);
    at.y -= o.lampDrop ?? 0;
    lamps.push({ at, to, light, size: o.lampSize ? o.lampSize / 2 : Math.max(0.3, wide.length() / 2), night: !!o.night });
  }
}

export function addGeo(geo, mat, matrix, o = {}) {
  if (o.lamp && !o.part) addLamp(geo, mat, matrix, o);
  const cast = o.cast !== false && !mat.transparent;
  if (o.deck !== undefined && !o.part) { addGeo(geo, mat, matrix, { ...o, part: 'low' }); o = { ...o, part: 'high' }; }
  const low = o.part === 'low', key = mat.uuid + (cast ? '|c' : '|n') + (low ? '|low' : '');
  let b = batches.get(key);
  if (!b) { b = { mat, cast, low, items: [] }; batches.set(key, b); }
  b.items.push({
    deck: o.deck, low,
    geo, matrix: matrix.clone(),
    uvScale: o.keepUV ? 0 : (o.uv ?? mat.userData.uv ?? 0),
    color: o.tint ? (o.tint.isColor ? o.tint : new THREE.Color(o.tint)) : null,
    ao: o.ao !== false && !!mat.vertexColors, groundY: o.groundY ?? 0,
    from: TRACE ? new Error().stack : null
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
export function addMesh(mesh) { loose.push(mesh); }
const _ab = new THREE.Vector3(), _ac = new THREE.Vector3(), _n = new THREE.Vector3();
/** Whether triangle abc shows its front to any point of the box v: [x0, x1, y0, y1, z0, z1]. */
function faces(v, a, b, c) {
  _n.crossVectors(_ab.subVectors(b, a), _ac.subVectors(c, a));
  const x = _n.x > 0 ? v[1] : v[0], y = _n.y > 0 ? v[3] : v[2], z = _n.z > 0 ? v[5] : v[4];   // (the corner furthest along its normal)
  return _n.x * (x - a.x) + _n.y * (y - a.y) + _n.z * (z - a.z) > 0;
}
// ---- Areas ----
/** A piece of a batch needs this many triangles to be a mesh of its own (a draw call): the smaller ones share one. */
const PIECE = 2500;
/** Slices across the middle of the map, where you are; wedges of 45 degrees round it. */
const INNER = 50, SLICE = 14;
const _o = new THREE.Vector3();
function area(it) {
  if (!it.geo.boundingSphere) it.geo.computeBoundingSphere();
  _o.copy(it.geo.boundingSphere.center).applyMatrix4(it.matrix);
  if (Math.hypot(_o.x, _o.z) < INNER) return 's' + Math.floor(_o.x / SLICE);
  return 'w' + Math.floor((Math.atan2(_o.z, _o.x) / Math.PI + 1) * 4);
}
const triangles = (it) => (it.geo.index ? it.geo.index.count : it.geo.attributes.position.count) / 3;
/** A batch's items, split into the lists that become a mesh each. */
function pieces(items) {
  const areas = new Map(), rest = [], out = [];
  items.forEach((it) => { const k = area(it), a = areas.get(k) || { items: [], n: 0 }; a.items.push(it); a.n += triangles(it); areas.set(k, a); });
  areas.forEach((a) => { if (a.n >= PIECE) out.push(a.items); else rest.push(...a.items); });
  if (rest.length) out.push(rest);
  return out;
}

/**
 * Merge every batch into meshes and add them (and the loose meshes) to `parent` (the map's group). view: the box the
 * camera stays in, or nothing to keep every triangle. Track deck visibility and static non-casters separately, and hand
 * over the lamps. In turns: a pause after each mesh.
 */
export function* flush(parent, view = null) {
  const lows = [], nonCasters = [];
  loose.forEach((m) => parent.add(m));
  loose.length = 0;
  for (const b of batches.values()) {
    const cull = view && !b.cast && b.mat.side === THREE.FrontSide;
    b.items.forEach((it) => {
      if (!cull && it.deck === undefined) return;
      it.keep = (p, q, r) => (it.deck === undefined || (Math.max(p.y, q.y, r.y) <= it.deck) === it.low) && (!cull || faces(view, p, q, r));
    });
    // (what you see through keeps its one mesh: its parts are drawn in the order they were queued)
    for (const items of b.mat.transparent ? [b.items] : pieces(b.items)) {
      const geo = Assets.mergeGeometries(items, !!b.mat.vertexColors);
      if (!geo.index.count) continue;
      const mesh = new THREE.Mesh(geo, b.mat);
      mesh.castShadow = mesh.userData.still = b.cast;   // (still: its shadow is drawn once, sun-shadows.js)
      mesh.receiveShadow = !b.mat.transparent && !b.mat.userData.noShadow;
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      if (TRACE) mesh.userData.items = items.map((it) => ({ from: it.from, end: it.end }));
      parent.add(mesh);
      if (b.low) lows.push(mesh);
      if (!b.cast) {
        // Merged vertices are in world space. Keep a little margin at the frustum edges.
        geo.computeBoundingBox();
        geo.boundingBox.expandByScalar(0.01);
        nonCasters.push(mesh);
      }
      yield;
    }
  }
  batches.clear();
  return { lows, nonCasters, lamps: lamps.splice(0) };
}
