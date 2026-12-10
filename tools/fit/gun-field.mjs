/**
 * A gun as a distance field, from viewmodel/dump.mjs's JSON: the distance to the nearest triangle,
 * negative inside the gun. Inside is decided by casting three rays along the axes and counting the
 * triangles they cross (odd: inside), majority of three, since the gun's parts are closed shells
 * but a single face's direction says little about a point a few millimetres off it. Triangles are
 * bucketed on a 1 cm grid, so a query only looks at nearby ones (up to `reach` away; beyond it
 * returns reach).
 *
 *   import { gunField } from './gun-field.mjs';
 *   const gun = gunField('out/geo/m4a1.json');
 *   gun.dist(x, y, z)            // weapon coordinates (origin at the trigger, bore along -Z)
 *   gun.data.hands               // the model file's hands spec
 */
import fs from 'fs';

export function gunField(file, { cell = 0.01, reach = 0.03 } = {}) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const T = [];
  data.meshes.forEach((m) => { for (let i = 0; i < m.tris.length; i += 9) T.push(m.tris.slice(i, i + 9)); });
  const grid = new Map(), key = (i, j, k) => `${i},${j},${k}`, r = Math.ceil(reach / cell);
  T.forEach((t, n) => {
    const lo = [0, 1, 2].map((a) => Math.floor(Math.min(t[a], t[a + 3], t[a + 6]) / cell) - r);
    const hi = [0, 1, 2].map((a) => Math.floor(Math.max(t[a], t[a + 3], t[a + 6]) / cell) + r);
    for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) {
      const s = key(i, j, k);
      if (!grid.has(s)) grid.set(s, []);
      grid.get(s).push(n);
    }
  });
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // nearest point on a triangle (Ericson, Real-Time Collision Detection 5.1.5)
  function closest(p, a, b, c) {
    const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
    if (d1 <= 0 && d2 <= 0) return a;
    const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
    if (d3 >= 0 && d4 <= d3) return b;
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [a[0] + ab[0] * v, a[1] + ab[1] * v, a[2] + ab[2] * v]; }
    const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
    if (d6 >= 0 && d5 <= d6) return c;
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [a[0] + ac[0] * w, a[1] + ac[1] * w, a[2] + ac[2] * w]; }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return [b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w]; }
    const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
    return [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w];
  }
  function dist(x, y, z) {
    const list = grid.get(key(Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell)));
    if (!list) return reach;
    const p = [x, y, z];
    let best = reach * reach;
    for (const n of list) {
      const t = T[n], q = closest(p, t.slice(0, 3), t.slice(3, 6), t.slice(6, 9)), d = sub(p, q), d2 = dot(d, d);
      if (d2 < best) best = d2;
    }
    return best >= reach * reach ? reach : Math.sqrt(best) * (inside(p) ? -1 : 1);
  }
  // ray parity along +X, +Y and +Z (Moller-Trumbore), with each axis's triangles pre-sorted by bounds
  const byAxis = [0, 1, 2].map((ax) => {
    const o = [(ax + 1) % 3, (ax + 2) % 3];
    return { o, tris: T.map((t) => ({ t, lo: o.map((a) => Math.min(t[a], t[a + 3], t[a + 6])), hi: o.map((a) => Math.max(t[a], t[a + 3], t[a + 6])) })) };
  });
  function crossings(p, ax) {
    const { o, tris } = byAxis[ax], dir = [0, 0, 0];
    dir[ax] = 1;
    let n = 0;
    for (const { t, lo, hi } of tris) {
      if (p[o[0]] < lo[0] || p[o[0]] > hi[0] || p[o[1]] < lo[1] || p[o[1]] > hi[1]) continue;
      const a = t.slice(0, 3), e1 = sub(t.slice(3, 6), a), e2 = sub(t.slice(6, 9), a), h = cross(dir, e2), det = dot(e1, h);
      if (Math.abs(det) < 1e-14) continue;
      const s = sub(p, a), u = dot(s, h) / det;
      if (u < 0 || u > 1) continue;
      const q = cross(s, e1), v = dot(dir, q) / det;
      if (v < 0 || u + v > 1) continue;
      if (dot(e2, q) / det > 0) n++;
    }
    return n;
  }
  const inside = (p) => [0, 1, 2].reduce((k, ax) => k + (crossings(p, ax) % 2), 0) >= 2;
  return { data, dist, triangles: T.length };
}
