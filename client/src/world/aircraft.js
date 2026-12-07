/**
 * Aircraft geometry helpers: lofted airfoils, X-axis lathes, and fuselages
 * lofted through elliptical stations (with holes for open doors).
 */
import * as THREE from 'three';

/**
 * Lofted airfoil surface between a root and a tip section (NACA-like thickness).
 * section: { le, te (x of leading/trailing edge), z, y, h (thickness) }; vertical = true for fins.
 */
export function airfoilLoft(root, tip, n = 10, vertical = false) {
  const f = (c) => (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c * c * c - 0.1036 * c * c * c * c) / 0.1;
  const ring = (s) => {
    const pts = [];
    for (let i = 0; i <= n; i++) { const c = (1 - Math.cos(Math.PI * i / n)) / 2; pts.push([s.le - (s.le - s.te) * c, s.h * 0.6 * f(c)]); }
    for (let i = n - 1; i >= 1; i--) { const c = (1 - Math.cos(Math.PI * i / n)) / 2; pts.push([s.le - (s.le - s.te) * c, -s.h * 0.4 * f(c)]); }
    return pts.map(([x, t]) => vertical ? [x, s.y, s.z + t] : [x, s.y + t, s.z]);
  };
  const A = ring(root), B = ring(tip), m = A.length;
  const pos = [], uv = [];
  const push = (p, u, v) => { pos.push(p[0], p[1], p[2]); uv.push(u, v); };
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m;
    push(A[i], i / m, 0); push(B[i], i / m, 1); push(A[j], j / m, 0);
    push(A[j], j / m, 0); push(B[i], i / m, 1); push(B[j], j / m, 1);
  }
  const cB = B.reduce((a, p) => [a[0] + p[0] / m, a[1] + p[1] / m, a[2] + p[2] / m], [0, 0, 0]);
  for (let i = 0; i < m; i++) { const j = (i + 1) % m; push(B[i], 0, 0); push(cB, 0.5, 0.5); push(B[j], 1, 0); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

// Lathe around the X axis; dir = +1 extends toward +X, -1 toward -X (proper rotation, no mirroring)
export function latheX(pts, seg = 28, dir = 1) {
  const g = new THREE.LatheGeometry(pts.map(([r, t]) => new THREE.Vector2(r, t)), seg);
  g.rotateZ(dir > 0 ? -Math.PI / 2 : Math.PI / 2);
  return g;
}

/**
 * Fuselage loft along X through stations [x, half width, half height, centre height] (elliptical
 * sections; v runs round from the crown, the +Z side first). o.seg: points round, o.x0 / o.length
 * map x to u in 0..1, o.skip(x, t) -> true leaves the quad at x (middle) and angle t from the crown
 * out (an open door; t in 0..2π, +Z side below π), o.inset shrinks every section (a cabin lining).
 */
export function fuselageLoft(stations, o = {}) {
  const x0 = o.x0 ?? stations[0][0], len = o.length ?? (stations[stations.length - 1][0] - x0), inset = o.inset || 0;
  const ts = o.ts || uniformAngles(o.seg || 40), seg = ts.length - 1;
  const pos = [], uv = [], idx = [], row = seg + 1;
  stations.forEach(([x, hw, hh, cy]) => {
    const w = Math.max(0.01, hw - inset), h = Math.max(0.01, hh - inset);
    ts.forEach((t) => {
      pos.push(x, cy + h * Math.cos(t), w * Math.sin(t));
      uv.push((x - x0) / len, 1 - t / (Math.PI * 2));
    });
  });
  for (let i = 0; i < stations.length - 1; i++) {
    const xm = (stations[i][0] + stations[i + 1][0]) / 2;
    for (let j = 0; j < seg; j++) {
      if (o.skip && o.skip(xm, (ts[j] + ts[j + 1]) / 2)) continue;
      const a = i * row + j, b = a + row;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The section at x, interpolated between stations: [half width, half height, centre height]. */
export function stationAt(stations, x) {
  const ascending = stations[stations.length - 1][0] > stations[0][0];
  let i = 0;
  while (i < stations.length - 2 && (ascending ? stations[i + 1][0] < x : stations[i + 1][0] > x)) i++;
  const a = stations[i], b = stations[i + 1], t = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])));
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
}

/** Half width of a section at height y (0 outside it). */
export function halfWidthAt([hw, hh, cy], y) {
  const k = (y - cy) / hh;
  return Math.abs(k) >= 1 ? 0 : hw * Math.sqrt(1 - k * k);
}

/** seg + 1 angles evenly round a section, 0..2π (0 = the crown, the +Z side first). */
export function uniformAngles(seg) {
  return Array.from({ length: seg + 1 }, (_, j) => (j / seg) * Math.PI * 2);
}

/** Sorted values with the extra ones merged in (values closer than eps to one already there are dropped). */
export function mergeSorted(base, extra, eps = 1e-3) {
  const out = [...base, ...extra].sort((a, b) => a - b);
  return out.filter((v, i) => i === 0 || v - out[i - 1] > eps);
}

/**
 * The stations re-sampled at xs as well (every original station is kept), so holes can start
 * and end exactly on a station.
 */
export function resampleStations(stations, xs) {
  const all = mergeSorted(stations.map((s) => s[0]), xs.filter((x) => x > stations[0][0] && x < stations[stations.length - 1][0]), 0.004);
  return all.map((x) => [x, ...stationAt(stations, x)]);
}

/** A point on the loft's surface at x and angle t (from the crown), the section shrunk by inset. */
export function loftPoint(stations, x, t, inset = 0) {
  const [hw, hh, cy] = stationAt(stations, x);
  return new THREE.Vector3(x, cy + (hh - inset) * Math.cos(t), (hw - inset) * Math.sin(t));
}

/**
 * The reveals of holes cut through a skin and a lining inset inside it: strips joining the two
 * surfaces round each hole, facing into it. holes: [{ x0, x1, t0, t1 }] in loft coordinates (the
 * edges should lie on stations and angles of both lofts); xs / ts: those stations and angles.
 */
export function holeReveals(stations, holes, inset, xs, ts) {
  const pos = [];
  const quad = (a, b, c, d, centre) => {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a));
    const mid = new THREE.Vector3().add(a).add(b).add(c).add(d).multiplyScalar(0.25);
    const flip = n.dot(centre.clone().sub(mid)) < 0;
    const tri = flip ? [a, d, c, a, c, b] : [a, b, c, a, c, d];
    tri.forEach((p) => pos.push(p.x, p.y, p.z));
  };
  holes.forEach((h) => {
    const within = (arr, lo, hi) => [lo, ...arr.filter((v) => v > lo + 1e-4 && v < hi - 1e-4), hi];
    const hx = within(xs, h.x0, h.x1), ht = within(ts, h.t0, h.t1);
    const centre = loftPoint(stations, (h.x0 + h.x1) / 2, (h.t0 + h.t1) / 2, inset / 2);
    // The loop round the hole in (x, t): along t0, up x1, back along t1, down x0
    const loop = [...hx.map((x) => [x, h.t0]), ...ht.slice(1).map((t) => [h.x1, t]),
      ...hx.slice(0, -1).reverse().map((x) => [x, h.t1]), ...ht.slice(1, -1).reverse().map((t) => [h.x0, t]), [h.x0, h.t0]];
    for (let k = 0; k < loop.length - 1; k++) {
      const [xa, ta] = loop[k], [xb, tb] = loop[k + 1];
      quad(loftPoint(stations, xa, ta), loftPoint(stations, xb, tb), loftPoint(stations, xb, tb, inset), loftPoint(stations, xa, ta, inset), centre);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0.5), 2));
  g.computeVertexNormals();
  return g;
}
