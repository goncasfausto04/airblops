/**
 * Aircraft geometry helpers: lofted airfoils, X-axis lathes, and fuselages
 * lofted through elliptical stations (with holes for open doors), plus shaped
 * openings: a rectangle cut out of a loft is filled again by loftPatch() with
 * rounded windows in it (roundedOutline(), in the skin's own metres), their
 * reveals (outlineReveal()) and frames (offsetOutline()).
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

// ---------------------------------------------------------------------------
// Shaped openings: patches of a loft's surface with real outlines (rounded windows)
// ---------------------------------------------------------------------------
/** The section's "radius" at x (for turning an angle into metres along the skin, roughly). */
const radiusAt = (stations, x) => { const [hw, hh] = stationAt(stations, x); return Math.max(0.05, (hw + hh) / 2); };

/** Arc length along the section at x from the crown to angle t (t in 0..π; the sides mirror). */
export function arcAt(stations, x, t, inset = 0) {
  const [hw, hh] = stationAt(stations, x), w = hw - inset, h = hh - inset, n = 48;
  let s = 0;
  for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * t; s += Math.hypot(h * Math.sin(a), w * Math.cos(a)) * (t / n); }
  return s;
}

/** The angle at x whose arc length from the crown is s (the inverse of arcAt, by bisection). */
export function angleAtArc(stations, x, s) {
  let lo = 0, hi = Math.PI;
  for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (arcAt(stations, x, m) < s) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

/**
 * A rounded polygon in the skin's own metres: corners [x, s, r] (s the arc length from the crown,
 * r the corner radius), returned as loft coordinates [x, t] on the +Z side (mirror with 2π − t).
 */
export function roundedOutline(stations, corners, step = 0.03) {
  const n = corners.length, out = [];
  corners.forEach(([x, s, r], i) => {
    const [px, ps] = corners[(i + n - 1) % n], [nx, ns] = corners[(i + 1) % n];
    const a = [px - x, ps - s], b = [nx - x, ns - s], la = Math.hypot(...a), lb = Math.hypot(...b);
    const ua = [a[0] / la, a[1] / la], ub = [b[0] / lb, b[1] / lb];
    const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
    const rr = Math.min(r || 0, Math.tan(half) * Math.min(la, lb) * 0.49);
    if (rr < 1e-4) { out.push([x, s]); return; }
    const d = rr / Math.tan(half), p0 = [x + ua[0] * d, s + ua[1] * d], p1 = [x + ub[0] * d, s + ub[1] * d];
    const bis = [ua[0] + ub[0], ua[1] + ub[1]], lbis = Math.hypot(...bis), cd = rr / Math.sin(half);
    const c = [x + (bis[0] / lbis) * cd, s + (bis[1] / lbis) * cd];
    const a0 = Math.atan2(p0[1] - c[1], p0[0] - c[0]), a1 = Math.atan2(p1[1] - c[1], p1[0] - c[0]);
    let da = a1 - a0; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
    const k = Math.max(2, Math.ceil(Math.abs(da) * rr / step));
    for (let j = 0; j <= k; j++) { const ang = a0 + (da * j) / k; out.push([c[0] + Math.cos(ang) * rr, c[1] + Math.sin(ang) * rr]); }
  });
  // Straight edges sampled too, so they follow the skin's curve
  const dense = [];
  out.forEach((p, i) => {
    const q = out[(i + 1) % out.length], k = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (step * 2)));
    for (let j = 0; j < k; j++) dense.push([p[0] + ((q[0] - p[0]) * j) / k, p[1] + ((q[1] - p[1]) * j) / k]);
  });
  return dense.map(([x, s]) => [x, angleAtArc(stations, x, s)]);
}

/** The outline moved outward by d metres along the skin (for frames round a window). */
export function offsetOutline(stations, poly, d) {
  const n = poly.length, m = poly.map(([x, t]) => [x, t * radiusAt(stations, x)]);
  const area = m.reduce((a, p, i) => { const q = m[(i + 1) % n]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
  const sign = area > 0 ? 1 : -1;
  return m.map((p, i) => {
    const a = m[(i + n - 1) % n], b = m[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    const x = p[0] + (sign * dy / l) * d, w = p[1] - (sign * dx / l) * d;
    return [x, w / radiusAt(stations, x)];
  });
}

/**
 * A patch of the loft's surface: the outer outline [[x, t]] with holes (each [[x, t]]), triangulated,
 * then split so no triangle spans more than o.max metres (it follows the curve), mapped onto the
 * surface (inset o.inset), without cracks. Winding, UVs (o.x0, o.length) and outward normals as fuselageLoft's, so a
 * patch can fill a hole cut in a skin seamlessly.
 */
export function loftPatch(stations, outer, holes = [], o = {}) {
  const inset = o.inset || 0, max = o.max || 0.12;
  const x0 = o.x0 ?? stations[0][0], len = o.length ?? (stations[stations.length - 1][0] - x0);
  const v2 = (p) => new THREE.Vector2(p[0], p[1]);
  const verts = [...outer, ...holes.flat()].map((p) => [p[0], p[1]]);
  let tris = THREE.ShapeUtils.triangulateShape(outer.map(v2), holes.map((h) => h.map(v2)));
  // fuselageLoft's quads run clockwise in (x, t)
  tris = tris.map(([a, b, c]) => {
    const A = verts[a], B = verts[b], C = verts[c];
    return (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0 ? [a, c, b] : [a, b, c];
  });
  // Refined conformingly (every long edge is split at its midpoint in both of its triangles, so no
  // cracks open between them), except the outer outline's edges, which meet the skin's own
  const metric = (a, b) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * radiusAt(stations, (a[0] + b[0]) / 2));
  const key = (a, b) => (a < b ? a * 1e6 + b : b * 1e6 + a);
  const fixed = new Set(outer.map((_, i) => key(i, (i + 1) % outer.length)));
  for (let pass = 0; pass < 12; pass++) {
    const mid = new Map();
    tris.forEach((tri) => tri.forEach((a, k) => {
      const b = tri[(k + 1) % 3], kk = key(a, b);
      if (!mid.has(kk) && !fixed.has(kk) && metric(verts[a], verts[b]) > max) {
        mid.set(kk, verts.length); verts.push([(verts[a][0] + verts[b][0]) / 2, (verts[a][1] + verts[b][1]) / 2]);
      }
    }));
    if (!mid.size) break;
    const next = [];
    tris.forEach(([a, b, c]) => {
      const ab = mid.get(key(a, b)), bc = mid.get(key(b, c)), ca = mid.get(key(c, a));
      const n = (ab !== undefined) + (bc !== undefined) + (ca !== undefined);
      if (n === 0) next.push([a, b, c]);
      else if (n === 3) next.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
      else {
        // Rotate so the split edges come first, then fan
        let [p, q, r, pq, qr] = [a, b, c, ab, bc];
        if (ab === undefined && bc !== undefined && ca !== undefined) [p, q, r, pq, qr] = [b, c, a, bc, ca];
        else if (ab === undefined && bc !== undefined) [p, q, r, pq, qr] = [b, c, a, bc, undefined];
        else if (ab === undefined) [p, q, r, pq, qr] = [c, a, b, ca, undefined];
        else if (bc === undefined && ca !== undefined) [p, q, r, pq, qr] = [c, a, b, ca, ab];
        if (qr === undefined) next.push([p, pq, r], [pq, q, r]);
        else next.push([p, pq, r], [pq, q, qr], [pq, qr, r]);
      }
    });
    tris = next;
  }
  const P = (x, t) => loftPoint(stations, x, t, inset);
  const pos = [], nor = [], uv = [];
  verts.forEach(([x, t]) => {
    const p = P(x, t), e = 1e-3;
    const dx = P(x + e, t).sub(P(x - e, t)), dt = P(x, t + e).sub(P(x, t - e));
    const n = new THREE.Vector3().crossVectors(dt, dx).normalize();
    pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push((x - x0) / len, 1 - t / (Math.PI * 2));
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(tris.flat());
  return g;
}

/** The reveal round a shaped opening: a strip from the skin (inset a) to a lining (inset b), facing into it. */
export function outlineReveal(stations, poly, a, b) {
  const pos = [], n = poly.length;
  const cx = poly.reduce((s, p) => s + p[0], 0) / n, ct = poly.reduce((s, p) => s + p[1], 0) / n;
  const centre = loftPoint(stations, cx, ct, (a + b) / 2);
  for (let i = 0; i < n; i++) {
    const p = poly[i], q = poly[(i + 1) % n];
    const A = loftPoint(stations, p[0], p[1], a), B = loftPoint(stations, q[0], q[1], a), C = loftPoint(stations, q[0], q[1], b), D = loftPoint(stations, p[0], p[1], b);
    const nrm = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(D, A));
    const mid = A.clone().add(B).add(C).add(D).multiplyScalar(0.25);
    const tri = nrm.dot(centre.clone().sub(mid)) < 0 ? [A, D, C, A, C, B] : [A, B, C, A, C, D];
    tri.forEach((v) => pos.push(v.x, v.y, v.z));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0.5), 2));
  g.computeVertexNormals();
  return g;
}
