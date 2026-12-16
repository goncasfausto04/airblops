/**
 * What moves outside: cars on the street and the avenue, a tram, people on the pavements, boats, gulls, an airliner on
 * its way in. Each kind is one instanced mesh (one draw call), unlit like the rest of the city; their places come from
 * a clock, so nothing is kept per thing and it looks the same after a pause. Not synchronised between players: scenery.
 *
 * API: traffic(B) -> update(dt)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { land, QUAY } from './city.js';
import { cityPaint, DARK, PLAIN } from './facades.js';
import { HZ, STREET } from './layout.js';
import { WATER } from './skyline.js';
import { soup } from './soup.js';

const H = Assets.hash, ROAD = 0.4, K = { keep: true };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _y = new THREE.Vector3(0, 1, 0), white = new THREE.Color(0xffffff);

/** A route through points: at(metres) -> x, z and heading (a car's nose is +X). Corners are cut round. */
function route(pts) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]], r = 5, to = (p) => { const l = Math.hypot(p[0] - b[0], p[1] - b[1]); return [b[0] + ((p[0] - b[0]) / l) * r, b[1] + ((p[1] - b[1]) / l) * r]; }, p = to(a), q = to(c);
    for (let k = 0; k <= 6; k++) { const t = k / 6; out.push([0, 1].map((j) => (1 - t) ** 2 * p[j] + 2 * t * (1 - t) * b[j] + t * t * q[j])); }
  }
  out.push(pts[pts.length - 1]);
  const at = [0]; for (let i = 1; i < out.length; i++) at.push(at[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  return {
    length: at[at.length - 1],
    at(d, o) {
      let i = 1; while (i < at.length - 1 && at[i] < d) i++;
      const t = (d - at[i - 1]) / (at[i] - at[i - 1]), a = out[i - 1], b = out[i];
      o.x = a[0] + (b[0] - a[0]) * t; o.z = a[1] + (b[1] - a[1]) * t; o.ry = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
      return o;
    }
  };
}

export function traffic(B) {
  const mat = cityPaint().atlas;
  // (every one has colours, white or not: three r128 mixes up the shaders of meshes with and without, on one material)
  const many = (geo, n) => { const m = new THREE.InstancedMesh(geo, mat, n); for (let i = 0; i < n; i++) m.setColorAt(i, white); m.frustumCulled = false; m.matrixAutoUpdate = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); B.mesh(m); return m; };
  const put = (mesh, i, x, y, z, ry, sx = 1, sy = 1, sz = 1) => mesh.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(_y, ry), _s.set(sx, sy, sz)));
  const z = HZ + 0.4, o = {};

  // --- cars: along the street both ways, and round the corner from and to the avenue
  const routes = [
    { r: route([[-300, z + 17.2], [300, z + 17.2]]), n: 6, v: 11 }, { r: route([[300, z + 6], [-300, z + 6]]), n: 7, v: 10 },
    { r: route([[-300, z + 14.4], [-8.2, z + 14.4], [-8.2, 172]]), n: 7, v: 9 }, { r: route([[4.7, 172], [4.7, z + 8.8], [-300, z + 8.8]]), n: 6, v: 9.5 },
    { r: route([[-4.7, 60], [-4.7, 172]]), n: 0, v: 8 }, { r: route([[8.2, 172], [8.2, z + 17.2 + 1], [300, z + 17.2 + 1]]), n: 5, v: 10.4 }
  ];
  const cars = many(car(), routes.reduce((a, q) => a + q.n, 0)), paints = [0xf2f2ee, 0xc9342b, 0x2d64a3, 0x2a2e33, 0xc3c8cd, 0xf0c433, 0x1d5b45, 0xf2f2ee, 0x8f979e];
  for (let i = 0; i < cars.count; i++) cars.setColorAt(i, new THREE.Color(paints[Math.floor(H(i, 1, 501) * paints.length)]));
  const tram = many(tramGeo(), 2), rails = route([[-330, z + 11], [330, z + 11]]);

  // --- people: { along x or z, from, to, at, speed, phase }
  const walkers = Array.from({ length: 56 }, (_, i) => {
    const h = (k) => H(i, k, 502), side = i % 4, dir = h(1) < 0.5 ? -1 : 1, v = (0.9 + h(2) * 0.7) * dir, shift = h(3) * 1000;
    if (side < 2) return { x: true, at: side ? z + 19.6 + h(4) * 4.4 : z + 1.2 + h(4) * 2.6, from: -95, len: 190, v, shift };
    return { x: false, at: (side === 2 ? -1 : 1) * (12.8 + h(4) * 1.8), from: 46, len: 124, v, shift };
  });
  const people = many(person(), walkers.length), clothes = [0xf4f1ea, 0xc94b3c, 0x2f5f8f, 0xe8b93a, 0x2c2f34, 0x5c8f6a, 0xd98fa6, 0x8aa9c4];
  walkers.forEach((w, i) => people.setColorAt(i, new THREE.Color(clothes[i % clothes.length])));

  // --- the river
  const boats = [
    { geo: ferry(), n: 2, at: (i, t) => { const d = (t * 7 + i * 420) % 840, back = d > 420, k = (back ? 840 - d : d) / 420; return [105 + k * 60, QUAY + 22 + k * 520, back ? Math.PI / 2 - 0.11 : -Math.PI / 2 - 0.11]; } },
    { geo: sail(), n: 7, at: (i, t) => { const L = 1300, dir = i % 2 ? 1 : -1; return [(((H(i, 1, 503) * L + t * (2.2 + i * 0.2) * dir) % L) + L) % L - L / 2, 350 + i * 62, dir > 0 ? 0.1 : Math.PI + 0.1]; } },
    { geo: ship(), n: 1, at: (i, t) => [((t * 4.5 + 500) % 1900) - 950, 660, 0] }
  ].map((b) => ({ ...b, mesh: many(b.geo, b.n) }));

  const gulls = many(gull(), 9), plane = many(airliner(), 1);
  let t = 40;
  const update = (dt) => {
    t += dt;
    let c = 0;
    routes.forEach((q) => { for (let i = 0; i < q.n; i++, c++) { const gap = q.r.length / q.n; q.r.at((i * gap + H(i, q.n, 504) * gap * 0.5 + t * q.v) % q.r.length, o); put(cars, c, o.x, land(o.x, o.z) + ROAD, o.z, o.ry); } });
    for (let i = 0; i < 2; i++) { rails.at((i * 330 + t * 6.5) % rails.length, o); put(tram, i, o.x, STREET + ROAD, o.z, o.ry); }
    walkers.forEach((w, i) => {
      const d = w.from + ((((w.shift + t * w.v) % w.len) + w.len) % w.len), x = w.x ? d : w.at, zz = w.x ? w.at : d;
      put(people, i, x, land(x, zz) + ROAD + Math.abs(Math.sin(t * 6 + i)) * 0.05, zz, w.x ? 0 : Math.PI / 2, 1, 0.94 + (i % 5) * 0.03, 1);
    });
    boats.forEach((b) => { for (let i = 0; i < b.n; i++) { const [x, bz, ry] = b.at(i, t); put(b.mesh, i, x, WATER + Math.sin(t * 0.8 + i * 2) * 0.12, bz, ry); } b.mesh.instanceMatrix.needsUpdate = true; });
    for (let i = 0; i < gulls.count; i++) {
      const a = t * (0.16 + i * 0.012) + i * 2.1, r = 26 + (i % 3) * 12, flap = Math.sin(t * 7 + i * 1.7) * (Math.sin(t * 0.5 + i) > 0 ? 1 : 0.12);
      put(gulls, i, (i % 3 - 1) * 70 + Math.cos(a) * r, -4 + (i % 4) * 7 + Math.sin(t * 0.3 + i) * 3, 120 + (i % 2) * 50 + Math.sin(a) * r, -a - Math.PI / 2, 1, 0.35 + flap, 1);
    }
    const far = (t * 62) % 4600;                                           // (most of the time it's out of sight)
    put(plane, 0, 1500 - far, 235 - far * 0.045, 760, Math.PI);
    [cars, tram, people, gulls, plane].forEach((m) => { m.instanceMatrix.needsUpdate = true; });
  };
  update(0);
  return update;
}

// ---- Shapes, nose toward +X, standing on y = 0 ----
const GLASS = [0.2, 0.28, 0.34], GREY = [0.75, 0.77, 0.8], W = [1.08, 1.06, 1.02];
const build = (f) => { const S = soup(); f((...a) => S.box(...a.slice(0, 6), PLAIN, a[6] || W, { ...K, ...(a[7] || {}) }), S); return S.geometry(); };
const shadow = (S, x, z) => S.quad([-x, 0.04, z], [x, 0.04, z], [x, 0.04, -z], [-x, 0.04, -z], DARK, [0.5, 0.5, 0.6], { ...K, flat: true });

const car = () => build((b, S) => {
  shadow(S, 2.3, 1.05);
  b(-2.05, 0.3, -0.85, 2.05, 0.88, 0.85); b(-1.45, 0.88, -0.74, 0.85, 1.3, 0.74, GLASS); b(-1.3, 1.3, -0.7, 0.6, 1.4, 0.7);
  b(2.05, 0.55, -0.75, 2.08, 0.72, 0.75, [1.2, 1.2, 1]); b(-2.08, 0.55, -0.75, -2.05, 0.72, 0.75, [0.8, 0.08, 0.06]);
  [-1.25, 1.25].forEach((x) => b(x - 0.33, 0.05, -0.88, x + 0.33, 0.62, 0.88, [0.06, 0.06, 0.07]));
});
const tramGeo = () => build((b, S) => {
  const yellow = [1.0, 0.68, 0.06], white = [1.05, 1.02, 0.94];
  shadow(S, 4.9, 1.4);
  b(-4.2, 0.35, -1.15, 4.2, 1.5, 1.15, yellow); b(-4.2, 1.5, -1.12, 4.2, 2.45, 1.12, GLASS); b(-4.4, 2.45, -1.18, 4.4, 2.75, 1.18, white); b(-3.4, 2.75, -0.8, 3.4, 3.0, 0.8, [0.8, 0.78, 0.72]);
  for (let k = 0; k <= 7; k++) b(-4.2 + k * 1.16, 1.5, -1.16, -4.06 + k * 1.16, 2.45, 1.16, white);
  b(-4.22, 1.42, -1.17, 4.22, 1.54, 1.17, white); b(-0.1, 3.0, -0.05, 0.1, 5.2, 0.05, [0.12, 0.12, 0.12]);
});
const person = () => build((b, S) => { shadow(S, 0.35, 0.3); b(-0.13, 0.04, -0.16, 0.13, 0.85, 0.16, [0.14, 0.16, 0.22]); b(-0.16, 0.85, -0.24, 0.16, 1.48, 0.24); b(-0.11, 1.5, -0.1, 0.11, 1.76, 0.1, [0.5, 0.34, 0.25]); });
const ferry = () => build((b, S) => {
  const wake = [1.1, 1.12, 1.15];
  b(-14, 0, -4, 13, 2.4, 4, [0.95, 0.42, 0.08]); b(13, 0.6, -2.4, 17, 2.4, 2.4, [0.95, 0.42, 0.08]); b(-12, 2.4, -3.6, 11, 5, 3.6, W); b(-12.02, 3.2, -3.64, 11.02, 4.2, 3.64, GLASS); b(-2, 5, -2.4, 8, 7.2, 2.4, W); b(2, 5.6, -2.5, 8.1, 6.6, 2.5, GLASS); b(-7, 5, -1, -4, 8.4, 1, [0.95, 0.42, 0.08]);
  const uv = [[PLAIN[0], PLAIN[1]], [PLAIN[2], PLAIN[1]], [PLAIN[2], PLAIN[3]]];
  S.tri([-60, 0.35, 9], [-14, 0.35, 0], [-60, 0.35, 4], uv, wake, K); S.tri([-60, 0.35, -4], [-14, 0.35, 0], [-60, 0.35, -9], uv, wake, K);
});
const sail = () => build((b, S) => {
  b(-4, 0, -1.1, 4, 1, 1.1); b(-0.1, 1, -0.1, 0.1, 12, 0.1, GREY);
  const uv = [[PLAIN[0], PLAIN[1]], [PLAIN[2], PLAIN[1]], [PLAIN[2], PLAIN[3]]], o = { ...K, flat: true };
  [[[-3.8, 1.9, 0], [-0.1, 1.9, 0], [-0.1, 11.8, 0]], [[0.1, 1.4, 0], [4, 1.4, 0], [0.1, 10, 0]]].forEach(([p, q, r]) => { S.tri(p, q, r, uv, [1.2, 1.2, 1.18], o); S.tri(q, p, r, uv, [1.2, 1.2, 1.18], o); });
});
const ship = () => build((b) => {
  b(-70, 0, -11, 66, 4, 11, [0.6, 0.12, 0.1]); b(-70, 4, -11, 72, 11, 11, [0.12, 0.2, 0.34]); b(-66, 11, -9, -52, 30, 9, W); b(-66.2, 25, -9.2, -51.8, 27.5, 9.2, GLASS);
  const c = [[0.85, 0.25, 0.15], [0.15, 0.4, 0.7], [0.9, 0.6, 0.12], [0.2, 0.5, 0.4], [0.8, 0.8, 0.78]];
  for (let k = 0; k < 9; k++) { const x = -46 + k * 12.4, h = 1 + Math.floor(H(k, 1, 505) * 3); for (let l = 0; l <= h; l++) b(x, 11 + l * 2.7, -10, x + 11.8, 13.6 + l * 2.7, 10, c[Math.floor(H(k, l, 506) * 5)]); }
});
/** Two wings raised in a V: squashing the height flaps them. */
const gull = () => build((b, S) => {
  const uv = [[PLAIN[0], PLAIN[1]], [PLAIN[2], PLAIN[1]], [PLAIN[2], PLAIN[3]]], o = { ...K, flat: true };
  [1, -1].forEach((s) => [[[-0.16, 0, 0], [0.2, 0, 0], [-0.1, 0.3, s * 0.75]]].forEach(([p, q, r]) => { S.tri(p, q, r, uv, [1.1, 1.1, 1.1], o); S.tri(q, p, r, uv, [0.85, 0.88, 0.92], o); }));
  b(-0.35, -0.06, -0.07, 0.3, 0.07, 0.07);
});
const airliner = () => build((b, S) => {
  const n = 10, ring = [[-19, 0.4, 0.8], [-12, 1.9, 0.2], [13, 2, 0], [17, 1.4, -0.2], [19, 0.2, -0.4]], at = ([x, r, y], i) => { const a = (i / n) * Math.PI * 2; return [x, y + Math.sin(a) * r, Math.cos(a) * r]; };
  for (let k = 0; k < ring.length - 1; k++) for (let i = 0; i < n; i++) S.quad(at(ring[k], i), at(ring[k + 1], i), at(ring[k + 1], i + 1), at(ring[k], i + 1), PLAIN, W, K);
  const slab = (p, t) => { S.quad(...p, PLAIN, t, K); S.quad(p[1], p[0], p[3], p[2], PLAIN, t, K); };
  [1, -1].forEach((s) => { slab([[-3, -0.8, s * 1.5], [5, -0.8, s * 1.5], [-4, 0.6, s * 17], [-6, 0.6, s * 17]], GREY); slab([[-18, 0.8, 0], [-14, 0.8, 0], [-17.5, 1, s * 6.5], [-19, 1, s * 6.5]], GREY); b(-0.5, -2.8, s * 5.6 - 0.9, 4, -1, s * 5.6 + 0.9, [0.1, 0.2, 0.45]); });
  slab([[-18.5, 1, 0], [-12, 1.6, 0], [-17.5, 8.4, 0], [-20, 8.4, 0]], [0.06, 0.18, 0.5]);
});
