/**
 * A car's outside as one closed skin: curved sides, wheel arches, bonnet, roof and wells. Its windows, lamps, grille,
 * bumpers and door gaps are pieces cut out of that skin, not parts laid on it, so nothing can flicker against it.
 *
 * Two grids, each worked out for the right half and mirrored: the body (up from the floor, round the shoulder, across
 * the bonnet) and the cabin on it. Their columns run from the middle of the nose along the side to the middle of the tail.
 *
 * API: carShell(key, { len, wid, c0, c1, saloon, az, R, r }) -> { side(z, t), geos: { paint, trim, line, glass, grille, head,
 *        amber, red, under } } (front at -Z, heights from the ground; side: half the width at z, t of the way up to the shoulder)
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';

const lerp = (a, b, k) => a + (b - a) * k, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const along = (pts, x) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const k = (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]); return lerp(pts[i - 1][1], pts[i][1], k); }
  return pts[pts.length - 1][1];
};
const FLOOR = 0.26;
/** The body's rows: how far up to the shoulder, how far in; then across the top: how much of the half width, how much higher. */
const UP = [[0, 0.05], [0.08, 0.012], [0.2, 0.004], [0.45, 0.006], [0.58, 0], [0.88, 0.016], [0.96, 0.028], [1, 0.055]];
const OVER = [[0.94, 0.012], [0.9, 0.018], [0.888, 0.019], [0.5, 0.034], [0, 0.04]];

const shells = new Map();
export function carShell(key, o) {
  if (!shells.has(key)) shells.set(key, make(key, o));
  return shells.get(key);
}

function make(key, { len, wid, c0, c1, saloon, az, R, r }) {
  const h = len / 2, W = wid / 2, tris = [], parts = [];
  /** cols x rows points; part(i, j) names the piece between columns i, i+1 and rows j, j+1 (null: left out). */
  const skin = (cols, rows, at, part) => {
    const P = cols.map((c, i) => Array.from({ length: rows }, (_, j) => at(c, j, i)));
    for (let i = 0; i + 1 < cols.length; i++) for (let j = 0; j + 1 < rows; j++) {
      const name = part(cols[i], cols[i + 1], j);
      if (!name) continue;
      const [a, b, c, d] = [P[i][j], P[i][j + 1], P[i + 1][j], P[i + 1][j + 1]];
      [[a, b, c], [c, b, d]].forEach((t) => {
        const [p, q, s] = t.map((v) => new THREE.Vector3(...v));
        if (q.clone().sub(p).cross(s.clone().sub(p)).length() < 1e-7) return;
        tris.push(...t.flat()); parts.push(name);
        t.reverse().forEach((v) => tris.push(-v[0], v[1], v[2])); parts.push(name);
      });
    }
  };

  // ---- The body ----
  const shoulder = [[-h, 0.735], [-h + 0.16, 0.79], [c0 - 0.16, 0.92], [c1, 0.95], [h - 0.16, saloon ? 0.94 : 0.92], [h, 0.87]];
  const half = (z) => W * (1 - 0.045 * clamp((Math.abs(z) - h * 0.5) / (h * 0.5)) ** 2);
  const RX = 0.2, RZ = 0.27, BOW = 0.05, end = half(h - RZ);
  const doors = [c0 + 0.02, (c0 + c1) / 2 + 0.06, Math.min(c1 - (saloon ? 0.24 : 0.1), az - R - 0.05)], cowl = [c0 - 0.17, c0 - 0.09], lid = saloon ? c1 + 0.13 : null;
  const nose = (e) => {   // (from the middle to where the side starts; e: -1 the nose, 1 the tail)
    const out = [0, 0.2, 0.44, 0.5, 0.64].map((k) => ({ x: k * W, z: e * (h - BOW * (k * W / (end - RX)) ** 2), k, nx: 0, nz: e, e }));
    [0, 30, 58, 74].forEach((deg) => { const a = deg * Math.PI / 180; out.push({ x: end - RX + RX * Math.sin(a), z: e * (h - BOW - RZ * (1 - Math.cos(a))), k: 1, deg, nx: Math.sin(a), nz: e * Math.cos(a), e }); });
    return out;
  };
  const zs = [-h + BOW + RZ, h - BOW - RZ, ...cowl, ...doors.flatMap((d) => [d - 0.006, d + 0.006]), ...(lid ? [lid - 0.006, lid + 0.006] : [])];
  [-az, az].forEach((c) => { [-1, 1].forEach((s) => zs.push(c + s * (R + 0.004))); for (let i = 0; i <= 8; i++) zs.push(c - Math.cos(i / 8 * Math.PI) * R); });
  const side = [...new Set(zs.map((z) => +z.toFixed(4)))].sort((a, b) => a - b).filter((z) => Math.abs(z) <= h - BOW - RZ + 1e-3).map((z) => ({ z, x: half(z), k: 1, nx: 1, nz: 0, e: 0 }));
  const cols = [...nose(-1), ...side, ...nose(1).reverse()];
  const arch = (z) => { const d = Math.min(Math.abs(z - az), Math.abs(z + az)); return d < R + 1e-4 ? r + Math.sqrt(Math.max(0, R * R - d * d)) : 0; };
  const flare = (z) => 0.016 * clamp(1 - (Math.min(Math.abs(z - az), Math.abs(z + az)) - R * 0.9) / 0.14);
  const body = (c, j) => {
    const top = along(shoulder, c.z), n = UP.length;
    if (j > n) { const [k, up] = OVER[j - n - 1]; return [(c.x - 0.055 * c.nx) * k, top + up * clamp((h - 0.04 - Math.abs(c.z)) / 0.3), c.z - 0.055 * c.nz]; }
    const [t, inset] = UP[Math.max(0, j - 1)], low = Math.max(lerp(FLOOR, top, t), arch(c.z));
    // (the bumpers stand out; so do the arches)
    const out = -inset + (c.e && t > 0.05 && t < 0.5 ? 0.03 : 0) + (c.e ? 0 : flare(c.z) * (t < 0.9 && t > 0 ? 1 : 0));
    return [j ? c.x + c.nx * out : 0, low, c.z + c.nz * out];
  };
  const gap = (a, b, list) => list.some((d) => d && Math.abs((a.z + b.z) / 2 - d) < 1e-3);
  skin(cols, UP.length + 1 + OVER.length, body, (a, b, j) => {
    if (j === 0) return 'under';
    const row = j - 1, e = a.e || b.e, inner = e ? (a.e && (!b.e || e < 0) ? a : b) : null, z = (a.z + b.z) / 2;
    if (row >= UP.length - 1) {   // the top
      if (e) return 'paint';
      if (z > c0 + 0.1 && z < c1 - 0.15 && row > UP.length - 1) return null;   // (under the cabin)
      if (z > cowl[0] && z < cowl[1] && row > UP.length - 1) return 'trim';
      if (row === UP.length + 1 && z < cowl[0]) return 'line';
      return gap(a, b, [lid]) ? 'line' : 'paint';
    }
    if (row === 0) return 'trim';
    if (e && row < 3) return 'trim';
    if (e && row === 4) {
      const { k, deg } = e < 0 ? a : b;
      if (e < 0) return k < 0.44 ? 'grille' : k < 0.5 ? 'paint' : deg >= 50 ? 'amber' : 'head';
      return k < 0.64 || deg >= 50 ? 'paint' : 'red';
    }
    if (inner) return 'paint';
    return gap(a, b, doors) ? 'line' : 'paint';
  });

  // ---- The cabin ----
  const foot = W - 0.075, wide = (y) => lerp(foot, W * 0.8, clamp((y - 0.88) / 0.5));
  const tail = saloon ? [[0.88, c1 + 0.13], [1.385, c1 - 0.37], [1.435, c1 - 0.46], [1.462, c1 - 0.6]] : [[0.88, c1 + 0.17], [1.385, c1 - 0.14], [1.435, c1 - 0.22], [1.462, c1 - 0.36]];
  const front = [[0.88, c0 - 0.2], [1.385, c0 + 0.42], [1.435, c0 + 0.52], [1.462, c0 + 0.68]];
  const rows = [[0.88, 0], [0.985, 0], [1.005, 0], [1.19, -0.012], [1.365, 0], [1.385, 0], [1.435, 0.035], [1.462, 0.1]], roof = [[0.55, 0.018], [0, 0.026]];
  const m = doors[1], turn = (e) => [{ e, k: 0 }, { e, k: 0.45 }, { e, k: 0.86 }, ...[35, 65].map((deg) => ({ e, deg }))];
  const ring = [...turn(-1), { s: 'a' }, { s: 'm', d: -0.035 }, { s: 'm', d: 0.035 }, { s: 'c' }, ...turn(1).reverse()];
  const cabin = (c, j) => {
    const over = j >= rows.length ? roof[j - rows.length] : null, [y, inset] = rows[Math.min(j, rows.length - 1)], w = wide(y) - inset, zf = along(front, y), zr = along(tail, y);
    let x = w, z;
    if (c.e) {
      const from = c.e < 0 ? zf : zr, k = c.k ?? 0.86, a = (c.deg || 0) * Math.PI / 180;
      x = w * (k + (c.deg ? 0.14 * Math.sin(a) : 0));
      z = from - c.e * (0.06 * (k / 0.86) ** 2 + (c.deg ? 0.13 * (1 - Math.cos(a)) : 0));
    } else z = c.s === 'a' ? zf + 0.2 : c.s === 'c' ? zr - (saloon ? 0.2 : 0.24) : clamp(m + c.d, zf + 0.21, zr - 0.25);
    return over ? [x * over[0], y + over[1] * clamp(Math.min(z - zf, zr - z) / 0.25), z] : [x, y, z];
  };
  skin(ring, rows.length + roof.length, cabin, (a, b, j) => {
    const pillar = a.deg || b.deg, glazed = j >= 2 && j < 4, post = a.s === 'm' && b.s === 'm';
    if (j < 1 || j > 4 || pillar) return 'paint';
    return glazed && !post ? 'glass' : 'trim';
  });

  // ---- One smooth surface, then cut into its pieces ----
  const whole = new THREE.BufferGeometry();
  whole.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tris), 3));
  const P = whole.attributes.position.array, N = Assets.creaseNormals(whole, 38).attributes.normal.array, geos = {};
  for (const name of new Set(parts)) {
    const p = [], n = [];
    parts.forEach((q, t) => { if (q === name) for (let i = t * 9; i < t * 9 + 9; i++) { p.push(P[i]); n.push(N[i]); } });
    geos[name] = Assets.getGeo(`shell_${key}_${name}`, () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.length / 3 * 2), 2));
      return g;
    });
  }
  return { geos, doors, side: (z, t) => half(z) - along(UP, t) };
}
