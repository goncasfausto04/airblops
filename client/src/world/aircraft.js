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
  const seg = o.seg || 40, x0 = o.x0 ?? stations[0][0], len = o.length ?? (stations[stations.length - 1][0] - x0), inset = o.inset || 0;
  const pos = [], uv = [], idx = [], row = seg + 1;
  stations.forEach(([x, hw, hh, cy]) => {
    const w = Math.max(0.01, hw - inset), h = Math.max(0.01, hh - inset);
    for (let j = 0; j <= seg; j++) {
      const t = (j / seg) * Math.PI * 2;
      pos.push(x, cy + h * Math.cos(t), w * Math.sin(t));
      uv.push((x - x0) / len, 1 - j / seg);
    }
  });
  for (let i = 0; i < stations.length - 1; i++) {
    const xm = (stations[i][0] + stations[i + 1][0]) / 2;
    for (let j = 0; j < seg; j++) {
      if (o.skip && o.skip(xm, ((j + 0.5) / seg) * Math.PI * 2)) continue;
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
