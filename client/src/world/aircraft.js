/**
 * Aircraft geometry helpers: lofted airfoils, X-axis lathes, and fuselages
 * lofted through elliptical stations (with holes for open doors), plus shaped
 * openings: a rectangle cut out of a loft is filled again by loftPatch() with
 * rounded windows in it (roundedOutline(), in the skin's own metres), their
 * reveals (outlineReveal()) and frames (offsetOutline()).
 */
import * as THREE from 'three';

/**
 * A wing or fin lofted through any number of sections, smooth across them, with a sharp trailing edge.
 * section: { le, te (x), y, z, h (thickness), cant (angle of the span line from level, radians; a blended
 * wingtip turns it up) }. o.n: points along the chord; o.vertical: a fin (sections up y, thick along z);
 * o.side: -1 for the -Z wing (the sections keep positive z; the result is mirrored);
 * o.uv(x, y, z, upper) -> [u, v] (z positive, upper: the top or a fin's +Z face).
 */
export function wingLoft(sections, o = {}) {
  const n = o.n || 14, side = o.side || 1, row = 2 * n + 2, pos = [], uv = [], idx = [], weld = [];
  const f = (c) => (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c * c * c - 0.1036 * c * c * c * c) / 0.1;
  const put = (s, c, upper) => {
    const x = s.le - (s.le - s.te) * c, d = s.h * (o.vertical ? 0.5 : upper ? 0.6 : 0.4) * Math.max(0, f(c)) * (upper ? 1 : -1), a = s.cant || 0;
    const y = o.vertical ? s.y : s.y + d * Math.cos(a), z = o.vertical ? s.z + d : s.z - d * Math.sin(a);
    pos.push(x, y, z * side); uv.push(...(o.uv ? o.uv(x, y, z, upper) : [upper ? c / 2 : 1 - c / 2, 0]));
  };
  sections.forEach((s, k) => {
    for (const upper of [true, false]) for (let i = 0; i <= n; i++) {
      put(s, (1 - Math.cos((Math.PI * i) / n)) / 2, upper);
      weld.push(k * row + (upper || i === 0 ? i : n + 1 + i));   // (the two faces share the leading edge's normals)
    }
  });
  const outward = (o.vertical ? -1 : 1) * side > 0;
  const tri = (a, b, c) => (outward ? idx.push(a, b, c) : idx.push(a, c, b));
  for (let k = 0; k < sections.length - 1; k++) for (let i = 0; i < n; i++) {
    const a = k * row + i, b = a + row, c = a + n + 1, d = c + row;
    tri(a, a + 1, b); tri(b, a + 1, b + 1);
    tri(c, d, c + 1); tri(d, d + 1, c + 1);
  }
  const last = (sections.length - 1) * row;   // the tip, closed flat
  for (let i = 0; i < n; i++) { tri(last + i, last + i + 1, last + n + 1 + i); tri(last + i + 1, last + n + 2 + i, last + n + 1 + i); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx.map((i) => weld[i]));
  g.computeVertexNormals();
  const nor = g.attributes.normal;
  weld.forEach((w, i) => { if (w !== i) nor.setXYZ(i, nor.getX(w), nor.getY(w), nor.getZ(w)); });
  g.setIndex(idx);
  return g;
}

/**
 * Flat rings laid on a loft round rectangular holes, with rounded corners (a window cut square on the
 * loft's stations looks rounded through one). holes: [{ x0, x1, t0, t1 }]; radius in metres; the ring
 * runs `out` metres past the hole and `over` metres into it at the sides.
 */
export function holeRings(stations, holes, { out = 0.05, over = 0.01, radius = 0.12, proud = 0.005, arc = 5 } = {}) {
  const pos = [], nor = [], idx = [];
  const loop = (w, h, r) => {
    const pts = [];
    [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(([sx, sy, q]) => {
      for (let i = 0; i <= arc; i++) { const a = (q + i / arc) * (Math.PI / 2); pts.push([sx * (w - r) + r * Math.cos(a), sy * (h - r) + r * Math.sin(a)]); }
    });
    return pts;
  };
  holes.forEach((hole) => {
    const xm = (hole.x0 + hole.x1) / 2, tm = (hole.t0 + hole.t1) / 2, R = radiusAt(stations, xm);
    const w = (hole.x1 - hole.x0) / 2, h = ((hole.t1 - hole.t0) / 2) * R;
    const inner = loop(w - over, h - over, radius), outer = loop(w + out, h + out, radius + out), base = pos.length / 3, m = inner.length;
    [inner, outer].forEach((ring) => ring.forEach(([dx, ds]) => {
      const t = tm + ds / R, p = loftPoint(stations, xm + dx, t, -proud);
      pos.push(p.x, p.y, p.z); nor.push(0, Math.cos(t), Math.sin(t));
    }));
    for (let i = 0; i < m; i++) { const j = (i + 1) % m; idx.push(base + i, base + j, base + m + i, base + m + i, base + j, base + m + j); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0.5), 2));
  g.setIndex(idx);
  return g;
}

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

/**
 * The outline moved outward by d metres along the skin (for frames round a window): each point steps d
 * across the outline in the skin's own tangent plane, turned back into (x, t) through the loft's
 * derivatives there. (Unrolled as t × radius from the crown, the step was sheared wherever the hull
 * tapers: a 2.8 cm frame came out 15 to 155 mm wide on the -Z side of the nose.)
 */
export function offsetOutline(stations, poly, d) {
  const n = poly.length, e = 1e-4, P = (x, t) => loftPoint(stations, x, t);
  const area = poly.reduce((a, p, i) => { const q = poly[(i + 1) % n]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
  const sign = area > 0 ? 1 : -1;
  return poly.map(([x, t], i) => {
    const a = poly[(i + n - 1) % n], b = poly[(i + 1) % n];
    const Sx = P(x + e, t).sub(P(x - e, t)), St = P(x, t + e).sub(P(x, t - e));
    const along = Sx.clone().multiplyScalar(b[0] - a[0]).add(St.clone().multiplyScalar(b[1] - a[1]));
    const across = along.cross(new THREE.Vector3().crossVectors(Sx, St)).normalize().multiplyScalar(d);
    // across = u Sx + v St (Sx, St span the tangent plane)
    const g11 = Sx.dot(Sx), g12 = Sx.dot(St), g22 = St.dot(St), r1 = across.dot(Sx), r2 = across.dot(St), det = g11 * g22 - g12 * g12;
    let u = (r1 * g22 - r2 * g12) / det, v = (r2 * g11 - r1 * g12) / det;
    // outward: away from the inside, which lies to the left of a counter-clockwise outline in (x, t)
    if (sign * ((b[1] - a[1]) * u - (b[0] - a[0]) * v) < 0) { u = -u; v = -v; }
    return [x + u * 2 * e, t + v * 2 * e];
  });
}

/**
 * Points on a grid of about `max` metres inside an outline, clear of its edges and of the holes (by
 * 0.6 max): left alone, earcut fans long slivers from the holes' dense outlines to the outline's few
 * corners, and refining those multiplies them (26,000 triangles round three windows).
 */
const hash = (i, j) => { const v = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return v - Math.floor(v); };
function steinerPoints(stations, outer, holes, max) {
  let minX = Infinity, maxX = -Infinity, minT = Infinity, maxT = -Infinity;
  outer.forEach(([x, t]) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minT = Math.min(minT, t); maxT = Math.max(maxT, t); });
  const r = radiusAt(stations, (minX + maxX) / 2), dt = (0.87 * max) / r, clear = max * 0.6;
  if (maxX - minX < 2 * clear || (maxT - minT) * r < 2 * clear) return [];
  const polys = [outer, ...holes];
  const boxes = new Map(holes.map((h) => [h, [Math.min(...h.map((p) => p[0])), Math.max(...h.map((p) => p[0])), Math.min(...h.map((p) => p[1])), Math.max(...h.map((p) => p[1]))]]));
  const inside = (poly, x, t) => {
    const box = boxes.get(poly);
    if (box && (x < box[0] || x > box[1] || t < box[2] || t > box[3])) return false;
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, ti] = poly[i], [xj, tj] = poly[j];
      if ((ti > t) !== (tj > t) && x < ((xj - xi) * (t - ti)) / (tj - ti) + xi) c = !c;
    }
    return c;
  };
  const ct = clear / r;
  const nearEdge = (x, t) => polys.some((poly) => poly.some(([ax, at], i) => {
    const [bx, bt] = poly[(i + 1) % poly.length];
    if ((x < ax - clear && x < bx - clear) || (x > ax + clear && x > bx + clear) || (t < at - ct && t < bt - ct) || (t > at + ct && t > bt + ct)) return false;
    const ux = bx - ax, ut = (bt - at) * r, px = x - ax, pt = (t - at) * r, l2 = ux * ux + ut * ut;
    const k = l2 ? Math.max(0, Math.min(1, (px * ux + pt * ut) / l2)) : 0;
    return Math.hypot(px - ux * k, pt - ut * k) < clear;
  }));
  // A triangular lattice (rows dt apart, every other row shifted half a step), each point nudged by a
  // hash of its row and column: points in line give earcut and the flips degenerate cases (a quasi-
  // random nudge along the rows left them in line, and the flips left slivers 2 m long under them)
  const out = [];
  for (let j = 0, t0 = minT + dt / 2; t0 < maxT; j++, t0 += dt) {
    for (let i = 0, x0 = minX + (j % 2 ? max : max / 2); x0 < maxX; i++, x0 += max) {
      const x = x0 + (hash(i, j) - 0.5) * 0.3 * max, t = t0 + (hash(j, i + 7.3) - 0.5) * 0.3 * dt;
      if (inside(outer, x, t) && !holes.some((h) => inside(h, x, t)) && !nearEdge(x, t)) out.push([x, t]);
    }
  }
  return out;
}

/**
 * earcut drops outline points that lie in a line with their neighbours (any run along one station or
 * one angle, in (x, t)), so an edge of the outline can come back spanning several of them. Put them
 * back, fanning that edge's triangle through them: the outline keeps every point, and with it the
 * skin's own vertices. polys: [first vertex, count] of the outline and of each hole.
 */
function restoreDropped(polys, tris) {
  const used = new Set(tris.flat()), owner = new Map();
  polys.forEach(([first, n], pi) => { for (let k = 0; k < n; k++) owner.set(first + k, [pi, k]); });
  // the points strictly between u and v along their polygon, if they were all dropped (else null)
  const between = (u, v) => {
    const ou = owner.get(u), ov = owner.get(v);
    if (!ou || !ov || ou[0] !== ov[0]) return null;
    const [first, n] = polys[ou[0]];
    for (const dir of [1, -1]) {
      const run = [];
      for (let k = (ou[1] + dir + n) % n; k !== ov[1]; k = (k + dir + n) % n) run.push(first + k);
      if (run.length && run.every((i) => !used.has(i))) return run;
    }
    return null;
  };
  const out = [], todo = [...tris];
  while (todo.length) {
    const tri = todo.pop();
    let split = false;
    for (let e = 0; e < 3 && !split; e++) {
      const u = tri[e], v = tri[(e + 1) % 3], c = tri[(e + 2) % 3], run = between(u, v);
      if (!run) continue;
      const pts = [u, ...run, v];
      for (let k = 0; k + 1 < pts.length; k++) todo.push([pts[k], pts[k + 1], c]);
      split = true;
    }
    if (!split) out.push(tri);
  }
  return out;
}

/**
 * Lawson's flips: earcut's triangles turned Delaunay (in metres along the skin: t scaled by r), so they
 * are as even as the points allow. Only edges between two triangles flip, so the outline and the
 * holes' edges stay. tris (clockwise in (x, t)) is changed in place. Each flip checks again only the
 * four edges round it (a pass over every edge after each round of flips took 25 rounds).
 */
function delaunayFlips(verts, tris, r) {
  const X = (i) => verts[i][0], T = (i) => verts[i][1] * r;
  const cross = (a, b, c) => (X(b) - X(a)) * (T(c) - T(a)) - (T(b) - T(a)) * (X(c) - X(a));
  // the angles at c and at d, facing the edge ab, add up to more than 180° (their sum's sine < 0)
  const overPi = (a, b, c, d) => {
    const ux = X(a) - X(c), ut = T(a) - T(c), vx = X(b) - X(c), vt = T(b) - T(c);
    const px = X(a) - X(d), pt = T(a) - T(d), qx = X(b) - X(d), qt = T(b) - T(d);
    return Math.abs(ux * vt - ut * vx) * (px * qx + pt * qt) + (ux * vx + ut * vt) * Math.abs(px * qt - pt * qx) < -1e-12;
  };
  const key = (a, b) => (a < b ? a * 1e6 + b : b * 1e6 + a);
  const edges = new Map();   // edge -> the triangles on it
  const link = (a, b, i) => { const k = key(a, b), list = edges.get(k); if (list) list.push(i); else edges.set(k, [i]); };
  const unlink = (a, b, i) => { const list = edges.get(key(a, b)); list.splice(list.indexOf(i), 1); };
  tris.forEach((t, i) => t.forEach((a, k) => link(a, t[(k + 1) % 3], i)));
  const todo = [...edges.keys()];
  for (let guard = 0; todo.length && guard < 200000; guard++) {
    const kk = todo.pop(), list = edges.get(kk);
    if (!list || list.length !== 2) continue;
    const [i, j] = list, t1 = tris[i], t2 = tris[j];
    const k = [0, 1, 2].find((n) => t2.includes(t1[n]) && t2.includes(t1[(n + 1) % 3]));
    const a = t1[k], b = t1[(k + 1) % 3], c = t1[(k + 2) % 3], d = t2.find((v) => v !== a && v !== b);
    if (!overPi(a, b, c, d)) continue;   // already Delaunay
    const s = Math.sign(cross(a, b, c));
    if (Math.sign(cross(a, d, c)) !== s || Math.sign(cross(d, b, c)) !== s) continue;   // not a convex quad
    edges.delete(kk);
    unlink(b, c, i); unlink(a, d, j);
    tris[i] = [a, d, c]; tris[j] = [d, b, c];
    link(a, d, i); link(b, c, j); link(c, d, i); link(c, d, j);
    todo.push(key(a, d), key(d, b), key(b, c), key(c, a));
  }
}

/**
 * A patch of the loft's surface: the outer outline [[x, t]] with holes (each [[x, t]]), triangulated
 * with points about o.max metres apart inside it, made Delaunay, split where the surface stands more
 * than 1.5 mm off an edge, and mapped onto the surface (inset o.inset), without cracks. Winding, UVs
 * (o.x0, o.length) and outward normals as fuselageLoft's, so a patch can fill a hole cut in a skin
 * seamlessly (give its outline a point on every station and angle of the skin along its edges).
 * A generator, since a big one takes 70 ms: `yield* loftPatch(...)` is the geometry.
 */
export function* loftPatch(stations, outer, holes = [], o = {}) {
  const inset = o.inset || 0, max = o.max || 0.12;
  const x0 = o.x0 ?? stations[0][0], len = o.length ?? (stations[stations.length - 1][0] - x0);
  const v2 = (p) => new THREE.Vector2(p[0], p[1]);
  const inner = steinerPoints(stations, outer, holes, max);
  yield 'long';
  const verts = [...outer, ...holes.flat(), ...inner].map((p) => [p[0], p[1]]);
  // (a hole of one point is a Steiner point to earcut: a vertex inside, joined to its neighbours)
  let tris = THREE.ShapeUtils.triangulateShape(outer.map(v2), [...holes.map((h) => h.map(v2)), ...inner.map((p) => [v2(p)])]);
  // fuselageLoft's quads run clockwise in (x, t)
  tris = tris.map(([a, b, c]) => {
    const A = verts[a], B = verts[b], C = verts[c];
    return (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0 ? [a, c, b] : [a, b, c];
  });
  yield;
  const polys = [[0, outer.length]];
  holes.forEach((h) => polys.push([polys[polys.length - 1][0] + polys[polys.length - 1][1], h.length]));
  tris = restoreDropped(polys, tris);
  delaunayFlips(verts, tris, radiusAt(stations, verts.reduce((sum, v) => sum + v[0], 0) / verts.length));
  yield;
  // Refined conformingly (every split edge is split at its midpoint in both of its triangles, so no
  // cracks open between them), except the outer outline's edges, which meet the skin's own. An edge is
  // split while the surface stands more than 1.5 mm off its middle, round the section or along a
  // tapering hull (the masks and frames laid on a patch stand 6 mm or more off it, so two patches
  // never meet). (Splitting every edge longer than max split earcut's slivers again and again: 26,000
  // triangles round three windows, 2 s to build. Measuring only round the section missed the slivers
  // along the hull, which cut up to 28 cm into the nose's crown.)
  const SAG = 0.0015;
  const sagOf = (a, b) => loftPoint(stations, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, inset)
    .distanceTo(loftPoint(stations, a[0], a[1], inset).add(loftPoint(stations, b[0], b[1], inset)).multiplyScalar(0.5));
  const key = (a, b) => (a < b ? a * 1e6 + b : b * 1e6 + a);
  const fixed = new Set(outer.map((_, i) => key(i, (i + 1) % outer.length)));
  const fine = new Set();   // edges already found flat enough
  for (let pass = 0; pass < 12; pass++) {
    const mid = new Map();
    tris.forEach((tri) => tri.forEach((a, k) => {
      const b = tri[(k + 1) % 3], kk = key(a, b);
      if (mid.has(kk) || fixed.has(kk) || fine.has(kk)) return;
      if (sagOf(verts[a], verts[b]) <= SAG) { fine.add(kk); return; }
      mid.set(kk, verts.length); verts.push([(verts[a][0] + verts[b][0]) / 2, (verts[a][1] + verts[b][1]) / 2]);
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
    yield;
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
