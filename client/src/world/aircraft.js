/**
 * Aircraft geometry helpers: fuselage shells with cut-outs, lofted airfoils, X-axis lathes.
 */
import * as THREE from 'three';

/**
 * Fuselage tube along X from x0 to x1 (radius R, centre height cy) with rectangular cut-outs.
 * holes: [{ x0, x1, t0, t1 }] where t is the angle around the axis (0 = top, PI/2 = +Z side).
 * inward = true builds the inner lining (normals and winding reversed).
 */
export function fuselageShell(x0, x1, R, cy, segX, segT, holes, inward) {
  const pos = [], nor = [], uv = [];
  const isHole = (x, t) => holes.some(h => x > h.x0 && x < h.x1 && t > h.t0 && t < h.t1);
  const P = (x, t) => [x, cy + R * Math.cos(t), R * Math.sin(t)];
  const N = (t) => inward ? [0, -Math.cos(t), -Math.sin(t)] : [0, Math.cos(t), Math.sin(t)];
  const U = (x, t) => [(x - x0) / (x1 - x0), 1 - t / (Math.PI * 2)];
  const push = (x, t) => { pos.push(...P(x, t)); nor.push(...N(t)); uv.push(...U(x, t)); };
  for (let i = 0; i < segX; i++) {
    const xa = x0 + (x1 - x0) * i / segX, xb = x0 + (x1 - x0) * (i + 1) / segX;
    for (let j = 0; j < segT; j++) {
      const ta = Math.PI * 2 * j / segT, tb = Math.PI * 2 * (j + 1) / segT;
      if (isHole((xa + xb) / 2, (ta + tb) / 2)) continue;
      if (!inward) { push(xa, ta); push(xa, tb); push(xb, ta); push(xb, ta); push(xa, tb); push(xb, tb); }
      else { push(xa, ta); push(xb, ta); push(xa, tb); push(xb, ta); push(xb, tb); push(xa, tb); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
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
