/**
 * Building blocks for the soldier's meshes: a collector that merges parts into one skinned geometry, and
 * the shapes the gear is made of.
 *
 *   const c = new Collector(occlusion);          occlusion: an SDF of the dressed soldier (baked shading)
 *   c.add(geo, style, weights, warp?, hidden?)   geo in the bind pose's space (metres, feet at y 0)
 *     style    { pal, rough, print, weave, folds, glow, eye(p) } (see soldier-material.js)
 *     weights  [[bone, weight], ...], or a function (p) -> the same
 *     warp     (p) => moves a point in place; the normals follow
 *   c.build()                                    the BufferGeometry
 *
 *   rbox(w, h, d, r, seg)   rounded box; seg [x, y, z] inner divisions (a warp needs some)
 *   ribbon(points, width, thick, side, seg, out)   strap along a smooth path; side(p) is the direction across
 *                                                  it, out(p) roughly which way it faces (away from the body's axis)
 *   ring(shape, y0, y1, thick, seg)   band round the body; shape(angle, y) -> [x, z]
 *   tube(points, radius, seg, radial, closed)
 */
import * as THREE from 'three';
import { PAL, WEAVE } from './soldier-material.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export class Collector {
  constructor(occlusion = null) {
    this.occ = occlusion;
    this.pos = []; this.nor = []; this.a = []; this.b = []; this.si = []; this.sw = []; this.idx = [];
  }

  /** hidden(p): drop the triangles wholly out of sight (under the vest, inside the helmet). */
  add(geo, style, weights, warp = null, hidden = null) {
    const P = geo.attributes.position, N = geo.attributes.normal, base = this.pos.length / 3;
    const p = V(), n = V(), t = V(), u = V(), q = V(), r = V(), E = 0.0005;
    const pal = PAL[style.pal], weave = WEAVE[style.weave || 'cloth'];
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i).normalize();
      if (warp) {
        t.set(Math.abs(n.x) > 0.6 ? 0 : 1, Math.abs(n.x) > 0.6 ? 1 : 0, 0).cross(n).normalize(); u.crossVectors(n, t);
        q.copy(p).addScaledVector(t, E); r.copy(p).addScaledVector(u, E);
        warp(p); warp(q); warp(r);
        n.crossVectors(q.sub(p), r.sub(p)).normalize();
      }
      this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z);
      this.a.push(pal, style.rough ?? 0.9, style.print || 0, weave);
      const folds = typeof style.folds === 'function' ? style.folds(p) : style.folds || 0;
      this.b.push(this.shade(p, n), folds, style.eye ? style.eye(p) : -0.02, style.glow || 0);
      const w = (typeof weights === 'function' ? weights(p) : weights).slice().sort((x, y) => y[1] - x[1]).slice(0, 4);
      const sum = w.reduce((s, x) => s + x[1], 0);
      for (let k = 0; k < 4; k++) { this.si.push(w[k] ? w[k][0] : 0); this.sw.push(w[k] ? w[k][1] / sum : 0); }
    }
    const out = hidden && Array.from({ length: P.count }, (_, i) => hidden(p.fromArray(this.pos, (base + i) * 3)));
    if (geo.index) for (let i = 0; i < geo.index.count; i += 3) {
      const a = geo.index.getX(i), b = geo.index.getX(i + 1), d = geo.index.getX(i + 2);
      if (!out || !(out[a] && out[b] && out[d])) this.idx.push(base + a, base + b, base + d);
    }
    else for (let i = 0; i < P.count; i++) this.idx.push(base + i);
    return this;
  }

  /** Ambient occlusion: how close the rest of the soldier is, out along the normal. */
  shade(p, n) {
    if (!this.occ) return 1;
    let o = 0;
    for (const [t, k] of [[0.02, 0.5], [0.05, 0.3], [0.1, 0.2]]) {
      const d = this.occ.dist(p.x + n.x * t, p.y + n.y * t, p.z + n.z * t);
      o += k * Math.min(1, Math.max(0, (t - d) / t));
    }
    return 1 - 0.72 * o;
  }

  build() {
    const g = new THREE.BufferGeometry(), count = this.pos.length / 3;
    const set = (k, arr, n, T = Float32Array) => g.setAttribute(k, new THREE.BufferAttribute(new T(arr), n));
    set('position', this.pos, 3); set('normal', this.nor, 3); set('sA', this.a, 4); set('sB', this.b, 4);
    set('skinIndex', this.si, 4, Uint16Array); set('skinWeight', this.sw, 4);
    g.setIndex(new THREE.BufferAttribute(count > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    return g;
  }
}

let plain = [1, 1, 1];
/** The distant soldier's boxes: fewer faces unless a call says otherwise. */
export function coarse(on) { plain = on ? [0, 0, 0] : [1, 1, 1]; }
export function rbox(w, h, d, r, seg = plain) {
  const g = new THREE.BoxGeometry(2, 2, 2, seg[0] + 2, seg[1] + 2, seg[2] + 2);
  const P = g.attributes.position, N = g.attributes.normal, H = [w / 2, h / 2, d / 2];
  r = Math.min(r, ...H.map((x) => x * 0.98));
  const p = V(), q = V();
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i);
    ['x', 'y', 'z'].forEach((k, a) => {
      const s = seg[a] + 2, c = Math.round((p[k] + 1) / 2 * s), inner = H[a] - r;
      q[k] = c === 0 ? -inner : c === s ? inner : seg[a] ? -inner + (2 * inner * (c - 1)) / seg[a] : 0;
      p[k] = c === 0 ? -1 : c === s ? 1 : 0;
    });
    p.normalize();
    N.setXYZ(i, p.x, p.y, p.z);
    P.setXYZ(i, q.x + p.x * r, q.y + p.y * r, q.z + p.z * r);
  }
  return g;
}

/** A closed cross-section [[across, out], ...] swept along frames: the base of ribbon() and ring(). */
function sweep(frames, section, closed) {
  const pos = [], idx = [], m = section.length, n = frames.length;
  frames.forEach((f) => section.forEach(([a, o]) => pos.push(f.p.x + f.s.x * a + f.n.x * o, f.p.y + f.s.y * a + f.n.y * o, f.p.z + f.s.z * a + f.n.z * o)));
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let j = 0; j < m; j++) {
    const a = i * m + j, b = i * m + (j + 1) % m, c = ((i + 1) % n) * m + j, d = ((i + 1) % n) * m + (j + 1) % m;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const strapSection = (w, t) => { const b = Math.min(t * 0.5, w * 0.2), h = w / 2; return [[-h, 0], [-h, t - b], [-h + b, t], [h - b, t], [h, t - b], [h, 0]]; };

const radial = (p) => V(p.x, 0, p.z);
export function ribbon(points, width, thick, side, seg = 12, out = radial) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => V(...p)), false, 'centripetal'), frames = [];
  for (let i = 0; i <= seg; i++) {
    const p = curve.getPointAt(i / seg), t = curve.getTangentAt(i / seg), s = side(p).clone();
    s.addScaledVector(t, -s.dot(t)).normalize();
    const n = V().crossVectors(s, t).normalize();
    if (n.dot(out(p)) < 0) { s.negate(); n.negate(); }
    frames.push({ p, s, n });
  }
  return sweep(frames, strapSection(width, thick), false);
}

export function ring(shape, y0, y1, thick, seg = 28) {
  const frames = [], y = (y0 + y1) / 2, up = V(0, 1, 0);
  const at = (a) => { const [x, z] = shape(a, y); return V(x, y, z); };
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2, p = at(a), t = at(a + 0.02).sub(at(a - 0.02)).normalize();
    const n = V().crossVectors(up, t).normalize();
    if (n.x * p.x + n.z * p.z < 0) n.negate();
    frames.push({ p, s: up, n });
  }
  const g = sweep(frames, strapSection(y1 - y0, thick), true);
  return outward(g);
}

export function tube(points, radius, seg = 12, radial = 6, closed = false) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => V(...p)), closed, 'centripetal'), seg, radius, radial, closed);
}

/** Flip a ring's faces if they came out facing the axis. */
function outward(g) {
  const P = g.attributes.position, N = g.attributes.normal;
  let cx = 0, cz = 0, s = 0;
  for (let i = 0; i < P.count; i++) { cx += P.getX(i) / P.count; cz += P.getZ(i) / P.count; }
  for (let i = 0; i < P.count; i++) s += N.getX(i) * (P.getX(i) - cx) + N.getZ(i) * (P.getZ(i) - cz);
  return s < 0 ? flip(g) : g;
}
/** Turn a geometry inside out (after a mirror). */
export function flip(g) {
  const I = g.index, N = g.attributes.normal;
  for (let i = 0; i < I.count; i += 3) { const a = I.getX(i); I.setX(i, I.getX(i + 1)); I.setX(i + 1, a); }
  for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i));
  return g;
}
