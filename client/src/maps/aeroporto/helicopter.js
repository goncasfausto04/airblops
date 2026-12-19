/**
 * The army's transport helicopter, parked south-east of the A350's nose: a generic twin-engined machine drawn
 * after photographs of military transports (flat sides and belly, stepped windscreen, the tail growing out of the
 * cabin, main wheels in sponsons). Its rotor is high overhead and you can walk under the tail boom.
 *
 * The body is a loft of rounded-square sections (STATIONS). Windows, seams and the doors are patches laid on that
 * surface: `side` takes corners in (x, height), `roof` in (x, across), so they always follow the skin.
 * In the frame the nose is +Z; the loft's x runs along it. The colliders are steps of boxes inside an older, rounder
 * body (COLLIDE): they are where players stand and stay put when the looks change; one more box stops bullets only,
 * at the new body's corners.
 *
 * API: helicopter(B, M, x, z, ry) (nose toward local +X)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { latheX, mergeSorted, uniformAngles } from '../../world/aircraft.js';
import { bar, bodyGeo, kitMats } from '../../world/vehicle-kit.js';
import { gearShade, wheel } from './ground-shadows.js';
import { label } from './labels.js';

const c0 = { cast: false }, TAU = Math.PI * 2;

/** The body: [x, half width, belly, roof, squareness (2 an ellipse, 4 a rounded box)], tail to nose. */
const STATIONS = [
  [-10.7, 0.12, 2.46, 2.82, 2.4], [-9.4, 0.23, 2.34, 2.88, 2.4], [-7, 0.35, 2.2, 2.94, 2.6], [-5.2, 0.48, 2.04, 2.97, 2.8], [-4.4, 0.64, 1.84, 2.97, 3],
  [-3.6, 0.72, 1.5, 2.95, 3.2], [-2.8, 1.1, 0.86, 2.92, 3.5], [-2.0, 1.33, 0.76, 2.9, 4], [-1.0, 1.41, 0.74, 2.88, 4.4], [2.4, 1.41, 0.74, 2.86, 4.4],
  [3.2, 1.37, 0.75, 2.78, 4], [3.6, 1.24, 0.76, 2.6, 3.6], [4.1, 1.07, 0.79, 2.26, 3.2], [4.5, 0.92, 0.83, 2.02, 3], [4.9, 0.74, 0.92, 1.84, 2.7], [5.2, 0.52, 1.05, 1.67, 2.4], [5.36, 0.24, 1.2, 1.5, 2.2], [5.4, 0.02, 1.34, 1.36, 2]
];
/** The fairing over the gearbox and engines. */
const DECK = [[-4.2, 0.06, 2.8, 2.94, 2.2], [-3.2, 0.34, 2.7, 3.08, 2.6], [-2.2, 0.62, 2.7, 3.34, 3], [-1, 0.74, 2.7, 3.46, 3.2], [0.8, 0.74, 2.7, 3.44, 3.2], [1.5, 0.64, 2.7, 3.26, 3], [2.0, 0.46, 2.7, 3.0, 2.6], [2.3, 0.2, 2.7, 2.87, 2.2]];
/** A sponson, round its own middle (x from the wheel, half width, bottom, top). */
const SPONSON = [[-1.15, 0.02, 0.98, 1.02, 2], [-0.8, 0.17, 0.82, 1.14, 2.4], [-0.2, 0.28, 0.64, 1.22, 2.8], [0.35, 0.28, 0.62, 1.22, 2.8], [0.8, 0.19, 0.7, 1.14, 2.4], [1.0, 0.02, 0.9, 0.94, 2]];
const COLLIDE = [[-4.4, 0.25, 0.3, 2.45], [-3.6, 0.7, 0.75, 2.2], [-2.2, 1.25, 1.05, 1.85], [0, 1.4, 1.15, 1.75], [2.2, 1.35, 1.1, 1.72], [3.6, 1.2, 0.95, 1.6], [4.6, 0.85, 0.7, 1.45], [5.2, 0.35, 0.35, 1.35], [5.4, 0.05, 0.05, 1.3]];

/** The section at x: a smooth curve through the stations (straight lines between them showed as creases). */
function at(S, x) {
  let i = 0;
  while (i < S.length - 2 && S[i + 1][0] < x) i++;
  const a = S[i], b = S[i + 1], h = b[0] - a[0], t = Math.min(1, Math.max(0, (x - a[0]) / h)), p = S[i - 1] || a, n = S[i + 2] || b;
  return [1, 2, 3, 4].map((k) => {
    const d = (b[k] - a[k]) / h, d0 = p === a ? d : (a[k] - p[k]) / (a[0] - p[0]), d1 = n === b ? d : (n[k] - b[k]) / (n[0] - b[0]);
    // (no overshoot: a slope is zero where the curve turns, else the gentler of its neighbours' mean)
    const m = (u, v) => (u * v <= 0 ? 0 : 2 * u * v / (u + v)), m0 = p === a ? d : m(d0, d), m1 = n === b ? d : m(d, d1), t2 = t * t, t3 = t2 * t;
    return a[k] * (2 * t3 - 3 * t2 + 1) + b[k] * (3 * t2 - 2 * t3) + h * (m0 * (t3 - 2 * t2 + t) + m1 * (t3 - t2));
  });
}
const sq = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);
/** Half the width at height y, and the roof's height at z across. */
const sideAt = (S, x, y) => { const [w, lo, hi, n] = at(S, x), k = Math.min(1, Math.abs(y - (lo + hi) / 2) / ((hi - lo) / 2)); return w * Math.pow(1 - Math.pow(k, n), 1 / n); };
const roofAt = (S, x, z) => { const [w, lo, hi, n] = at(S, x), k = Math.min(1, Math.abs(z) / w); return (lo + hi) / 2 + (hi - lo) / 2 * Math.pow(1 - Math.pow(k, n), 1 / n); };

/** The skin: rounded-square sections at xs and angles ts (from the roof, the +Z side first). o: skip(x, t), inset, flip (seen from inside). */
function loft(S, xs, ts, o = {}) {
  const pos = [], uv = [], idx = [], row = ts.length, d = o.inset || 0;
  xs.forEach((x) => {
    const [w, lo, hi, n] = at(S, x), cy = (lo + hi) / 2, h = (hi - lo) / 2;
    ts.forEach((t) => { pos.push(x, cy + Math.max(0.005, h - d) * sq(Math.cos(t), 2 / n), Math.max(0.005, w - d) * sq(Math.sin(t), 2 / n)); uv.push(x / 5, t / TAU); });   // (once round, so the paint meets itself at the crown)
  });
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < row - 1; j++) {
    if (o.skip && o.skip((xs[i] + xs[i + 1]) / 2, (ts[j] + ts[j + 1]) / 2)) continue;
    const a = i * row + j, b = a + row;
    if (o.flip) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  // The first and the last angle are the same line along the crown: one normal for both
  const g = geometry(pos, uv, idx), N = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3();
  xs.forEach((_, i) => {
    const p = i * row, q = p + row - 1;
    a.fromBufferAttribute(N, p).add(b.fromBufferAttribute(N, q)).normalize();
    N.setXYZ(p, a.x, a.y, a.z); N.setXYZ(q, a.x, a.y, a.z);
  });
  return g;
}
function geometry(pos, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/**
 * A patch on the skin between four corners [a, b, c, d] (rear-bottom, front-bottom, front-top, rear-top for a side; on the
 * roof "top" is toward the middle), `out` off the skin. point(u, v) -> the skin there, s the side of the body (the loft's Z).
 */
function patch([a, b, c, d], s, out, point, nu = 5, nv = 5, grow = 0) {
  const pos = [], uv = [], idx = [], mid = [(a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4];
  const C = [a, b, c, d].map((p) => p.map((v, k) => v + Math.sign(v - mid[k]) * grow));
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, v = j / nv, q = [0, 1].map((k) => (C[0][k] * (1 - u) + C[1][k] * u) * (1 - v) + (C[3][k] * (1 - u) + C[2][k] * u) * v);
    const p = point(q[0], q[1]), e = 0.01, px = point(q[0] + e, q[1]), py = point(q[0], q[1] + e);
    const n = px.clone().sub(p).cross(py.clone().sub(p)).normalize();
    if (n.z * p.z + n.y * (p.y - 1.7) < 0) n.negate();
    p.addScaledVector(n, out);
    pos.push(p.x, p.y, p.z * s); uv.push(q[0] / 5, q[1] / 5);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const k = i * (nv + 1) + j, l = k + nv + 1; idx.push(...(s > 0 ? [k, l, k + 1, l, l + 1, k + 1] : [k, k + 1, l, l, k + 1, l + 1])); }
  return geometry(pos, uv, idx);
}
const side = (x, y) => new THREE.Vector3(x, y, sideAt(STATIONS, x, y));
const roof = (x, z) => new THREE.Vector3(x, roofAt(STATIONS, x, z), z);

let mats = null;
function materials() {
  if (mats) return mats;
  // Camouflage: two greens and an earth brown in soft blots (repeats every 5 m)
  const camo = Assets.pixelTex(256, (u, v) => {
    const a = Assets.fbm(u * 5, v * 5, 5, 61, 3), b = Assets.fbm(u * 5, v * 5, 5, 87, 3), g = 0.94 + Assets.fbm(u * 32, v * 32, 32, 19, 2) * 0.12;
    const c = a > 0.56 ? [98, 84, 60] : b > 0.55 ? [52, 60, 46] : [86, 94, 70];
    return c.map((k) => k * g);
  });
  const skin = new THREE.MeshStandardMaterial({ map: camo, vertexColors: true, roughness: 0.72, metalness: 0.05, side: THREE.DoubleSide });
  skin.userData.uv = 5; skin.envMapIntensity = 0.45;
  mats = { skin };
  return mats;
}

export function helicopter(B, M, x, z, ry) {
  const f = B.frame(x, z, ry + Math.PI / 2), P = kitMats().paint, G = kitMats().glass, { skin } = materials();
  const turn = { ry: -Math.PI / 2 };   // (the loft runs along X, the frame's +Z is the nose: its +Z side is the frame's -X)
  const lay = (key, make, mat, o = {}) => f.vis(Assets.getGeo(`heli_${key}`, make), mat, 0, 0, 0, { ...turn, ...o });
  colliders(f);

  // The skin, with the cabin door open on the frame's +X side
  const DOOR = { x0: -0.35, x1: 1.45, t0: TAU - 2.27, t1: TAU - 1.2 };
  const xs = mergeSorted([...Array.from({ length: 13 }, (_, i) => -10.7 + i * 0.5), ...Array.from({ length: 33 }, (_, i) => -4.5 + i * 0.3), 5.25, 5.32, 5.37, 5.4], [DOOR.x0, DOOR.x1], 0.03).map((v) => (Math.abs(v - DOOR.x0) < 0.04 ? DOOR.x0 : Math.abs(v - DOOR.x1) < 0.04 ? DOOR.x1 : v));
  const ts = mergeSorted(uniformAngles(40), [DOOR.t0, DOOR.t1], 0.02).map((v) => (Math.abs(v - DOOR.t0) < 0.03 ? DOOR.t0 : Math.abs(v - DOOR.t1) < 0.03 ? DOOR.t1 : v));
  const inDoor = (px, t) => px > DOOR.x0 && px < DOOR.x1 && t > DOOR.t0 && t < DOOR.t1;
  lay('body', () => loft(STATIONS, xs, ts, { skip: inDoor }), skin, { keepUV: true });

  // Glass in dark frames: the stepped windscreen in two halves with its quarter lights, cockpit doors, chin, cabin
  const W = 0x15181a;
  const pane = (key, corners, s, on) => {
    lay(`f_${key}${s}`, () => patch(corners, s, 0.008, on, 6, 5, 0.045), P, { ...c0, tint: W });
    lay(`g_${key}${s}`, () => patch(corners, s, 0.02, on, 6, 5), G, c0);
  };
  [-1, 1].forEach((s) => {
    pane('wind', [[3.34, 0.86], [4.42, 0.64], [4.42, 0.05], [3.34, 0.05]], s, roof);
    pane('quarter', [[3.62, 1.78], [4.4, 1.66], [4.0, 2.06], [3.62, 2.34]], s, side);
    pane('cockpit', [[2.62, 1.66], [3.48, 1.66], [3.48, 2.42], [2.62, 2.5]], s, side);
    pane('chin', [[4.3, 1.02], [4.86, 1.12], [4.8, 1.46], [4.3, 1.42]], s, side);
    pane('rear', [[-2.75, 1.82], [-2.25, 1.8], [-2.25, 2.36], [-2.75, 2.36]], s, side);
  });
  [[-1.5, -0.95], [-0.25, 0.3], [0.9, 1.45]].forEach(([a, b], i) => pane(`cab${i}`, [[a, 1.75], [b, 1.75], [b, 2.35], [a, 2.35]], 1, side));
  // Seams: the cockpit doors, the closed cabin door with its rail, panels, the tail's joint
  const line = (key, x0, y0, x1, y1, s, w = 0.014) => {
    const v = Math.abs(x1 - x0) < Math.abs(y1 - y0), c = v ? [[x0 - w, y0], [x0 + w, y0], [x1 + w, y1], [x1 - w, y1]] : [[x0, y0 - w], [x1, y1 - w], [x1, y1 + w], [x0, y0 + w]];
    lay(`l_${key}${s}`, () => patch(c, s, 0.006, side, v ? 1 : 8, v ? 8 : 1), P, { ...c0, tint: 0x22261f });
  };
  [-1, 1].forEach((s) => {
    line('c0', 2.5, 0.95, 2.5, 2.58, s); line('c1', 3.56, 0.95, 3.56, 2.4, s); line('c2', 2.5, 0.95, 3.56, 0.95, s);
    line('p0', -2.1, 0.95, -2.1, 2.7, s); line('p1', -3.1, 1.3, -3.1, 2.75, s); line('t0', -4.9, 2.2, -4.9, 2.85, s); line('t1', -7.2, 2.35, -7.2, 2.8, s); line('n0', 4.62, 1.0, 4.62, 1.82, s);
    f.vis(Assets.boxGeo(0.04, 0.04, 0.16), P, -s * (sideAt(STATIONS, 2.7, 1.4) + 0.015), 1.4, 2.7, { ...c0, tint: W });
  });
  line('d0', -0.5, 0.95, -0.5, 2.5, 1); line('d1', 1.6, 0.95, 1.6, 2.5, 1); line('d2', -0.5, 0.95, 1.6, 0.95, 1);
  cabin(f, M, P, lay, xs, ts);

  // The open door slid back along its rail, the rails above and below, the sill's step and the rescue winch over it
  const slid = [[-2.2, 0.94], [-0.42, 0.94], [-0.42, 2.46], [-2.2, 2.46]], pn = [[-1.75, 1.72], [-0.85, 1.72], [-0.85, 2.3], [-1.75, 2.3]];
  lay('slid', () => patch(slid, -1, 0.09, side, 8, 6), skin, { keepUV: true });
  lay('slidIn', () => patch(slid, -1, 0.05, side, 8, 6), M.dark, { ...c0, tint: 0x8d9084 });
  lay('slidF', () => patch(pn, -1, 0.098, side, 5, 4, 0.045), P, { ...c0, tint: W });
  lay('slidG', () => patch(pn, -1, 0.11, side, 5, 4), G, c0);
  [[-0.42, 0.07], [-2.2, 0.07]].forEach(([dz]) => bar(f, [1.475, 0.95, dz], [1.46, 2.46, dz], 0.05, P, { tint: 0x3a4034 }));
  [0.9, 2.5].forEach((y) => bar(f, [sideAt(STATIONS, -1, y) + 0.03, y, -2.3], [sideAt(STATIONS, 1, y) + 0.03, y, 1.5], 0.045, P, { ...c0, tint: 0x2c3128 }));
  f.vis(Assets.boxGeo(0.22, 0.04, 1.3), M.grating, 1.4, 0.8, 0.55, { tint: 0x55595e });
  bar(f, [0.95, 2.86, 1.1], [1.62, 2.82, 1.1], 0.09, P, { tint: 0x3a4034 });
  f.vis(Assets.cylGeo(0.12, 0.12, 0.34, 12), P, 1.55, 2.68, 1.1, { rx: Math.PI / 2, tint: 0x2c3128 });
  bar(f, [1.55, 2.6, 1.1], [1.55, 2.32, 1.1], 0.02, M.steel, c0);

  engines(f, M, P, lay, skin);
  rotor(f, M, P);
  tail(B, f, M, P, skin);
  gear(f, M, P, lay, skin);

  // The nose: the sensor ball under the chin, pitot tubes, wipers, landing lamp; aerials along the spine
  f.vis(Assets.sphGeo(0.2, 14, 10), P, 0, 0.92, 5.02, { tint: 0x23272a });
  f.vis(Assets.cylGeo(0.09, 0.09, 0.03, 12), G, 0, 0.92, 5.21, { rx: Math.PI / 2, ...c0 });
  [-1, 1].forEach((s) => {
    bar(f, [s * 0.5, 1.5, 5.15], [s * 0.52, 1.5, 5.62], 0.028, M.steel, { tint: 0x8d939a });
    bar(f, [s * 0.34, roofAt(STATIONS, 4.36, 0.34) + 0.04, 4.36], [s * 0.1, roofAt(STATIONS, 3.8, 0.1) + 0.045, 3.8], 0.022, M.dark, c0);
    f.vis(Assets.cylGeo(0.07, 0.07, 0.04, 12), P, s * 0.46, 0.83, 4.2, { ...c0, tint: 0xe6e8e4 });
    f.vis(Assets.boxGeo(0.06, 0.06, 0.12), P, s * (sideAt(STATIONS, 1.9, 1.9) + 0.02), 1.9, 2.0, { ...c0, tint: s > 0 ? 0xc4241c : 0x2f9e4f });
  });
  bar(f, [0, 2.93, -5.0], [0, 3.5, -5.35], 0.045, P, { ...c0, tint: 0x2c3128 });
  bar(f, [0, 0.76, 1.9], [0, 0.46, 1.75], 0.04, P, { ...c0, h: 0.16, tint: 0x2c3128 });
}

function colliders(f) {
  // Per segment of the old rounder body, three boxes with their corners on its elliptical section
  // (each segment in two, so the steps stay near the skin where the body tapers)
  const cuts = COLLIDE.slice(0, -1).flatMap((a, i) => (i < COLLIDE.length - 2 ? [a, a.map((v, k) => (v + COLLIDE[i + 1][k]) / 2)] : [a]));
  for (let i = 0; i < cuts.length - 1; i++) {
    const [x0, w0, h0, y0] = cuts[i], [x1, w1, h1, y1] = cuts[i + 1], w = Math.min(w0, w1), h = Math.min(h0, h1), c = (y0 + y1) / 2;
    [[0.95, 0.31], [0.78, 0.63], [0.45, 0.89]].forEach(([a, b], k) => f.col(0, c, (x0 + x1) / 2, w * a * 2, h * b * 2, x1 - x0, { surface: 'metal', map: k === 0 }));
  }
  [-1, 1].forEach((s) => f.col(s * 1.45, 0.9, -1.4, 0.5, 0.6, 1.8, { surface: 'metal', map: false }));
  f.col(0, 3.1, -0.4, 1.5, 0.7, 4.2, { surface: 'metal' });
  f.col(0, 2.6, -7.4, 0.9, 1.0, 6.4, { surface: 'metal', map: false });
  f.col(0, 3.5, -10.6, 0.25, 2.3, 1.6, { surface: 'metal' });
  [-1, 1].forEach((s) => f.col(s * 1.25, 0.36, 2.9, 0.3, 0.72, 0.72, { surface: 'metal', map: false }));
  // Bullets only: the flat sides' upper and lower corners, which the steps above leave open
  f.col(0, 1.75, 0.5, 2.66, 1.8, 5.2, { surface: 'metal', move: false, map: false });
}

/** Seen through the open door: lining, floor, end walls, troop seats on both sides and a stretcher's frame. */
function cabin(f, M, P, lay, xs, ts) {
  lay('cabin', () => loft(STATIONS, xs.filter((v) => v > -0.75 && v < 1.95), ts, { inset: 0.06, flip: true, skip: (px, t) => px > -0.36 && px < 1.46 && t > TAU - 2.28 && t < TAU - 1.19 }), M.dark, { ...c0, tint: 0x9a9d90 });
  [-0.7, 1.85].forEach((wz) => f.vis(Assets.boxGeo(2.6, 1.9, 0.04), M.fabric, 0, 1.8, wz, { ...c0, tint: 0x3c4236 }));
  f.vis(Assets.boxGeo(2.5, 0.05, 2.5), M.grating, 0, 0.86, 0.57, { ...c0, tint: 0x55595e });
  [-0.35, 0.2, 0.75, 1.3].forEach((sz) => {
    f.vis(Assets.chamferBox(0.42, 0.07, 0.46, 0.02), M.fabric, -0.95, 1.28, sz, { ...c0, tint: 0x8a3b2a });
    f.vis(Assets.chamferBox(0.06, 0.7, 0.46, 0.02), M.fabric, -1.2, 1.68, sz, { ...c0, tint: 0x8a3b2a });
    f.vis(Assets.boxGeo(0.03, 0.4, 0.03), P, -0.78, 1.07, sz - 0.2, { ...c0, tint: 0x8d939a });
  });
  // (the door's edge: a frame that hides the thickness of the skin)
  const E = 1.385, t = { tint: 0x2c3128 };
  [-0.35, 1.45].forEach((dz) => f.vis(Assets.boxGeo(0.1, 1.56, 0.06), P, E - 0.02, 1.7, dz, t));
  [0.92, 2.47].forEach((y) => f.vis(Assets.boxGeo(0.1, 0.06, 1.86), P, E - 0.05, y, 0.55, t));
  // A cargo net hooked across the doorway: the doorway blocks, and this shows it
  f.vis(Assets.boxGeo(0.02, 1.2, 1.74), M.net, E - 0.06, 1.55, 0.55, { ...c0, uv: 0.7 });
  [0.95, 2.15].forEach((y) => f.vis(Assets.boxGeo(0.03, 0.05, 1.76), P, E - 0.06, y, 0.55, { ...c0, tint: 0xb8a24a }));
}

/** The fairing, two engines beside it with their intakes and turned-out exhausts, and the mast's collar. */
function engines(f, M, P, lay, skin) {
  lay('deck', () => loft(DECK, Array.from({ length: 27 }, (_, i) => -4.2 + i * 0.25), uniformAngles(24)), skin, { keepUV: true });
  const nacelle = Assets.getGeo('heli_nacelle', () => latheX([[0.2, 0], [0.27, 0.02], [0.31, 0.2], [0.34, 0.8], [0.32, 1.6], [0.24, 2.1], [0.2, 2.2]], 18, -1));
  [-1, 1].forEach((s) => {
    const nx = s * 0.72;
    f.vis(nacelle, skin, nx, 3.1, 1.35, { ry: -Math.PI / 2 });
    f.vis(Assets.cylGeo(0.205, 0.205, 0.03, 18), M.dark, nx, 3.1, 1.3, { rx: Math.PI / 2, ...c0 });
    f.vis(Assets.sphGeo(0.1, 10, 8), P, nx, 3.1, 1.3, { ...c0, tint: 0x6b7178 });
    const ex = [nx + s * 0.16, 3.12, -1.05];
    f.vis(Assets.cylGeo(0.2, 0.17, 0.62, 14), M.steel, ex[0], ex[1], ex[2], { ry: -s * 0.5, rx: -Math.PI / 2, tint: 0x5a4c40 });
    f.vis(Assets.cylGeo(0.165, 0.165, 0.02, 14), M.dark, ex[0] + s * 0.15, ex[1], ex[2] - 0.27, { ry: -s * 0.5, rx: -Math.PI / 2, ...c0 });
    [0.75, -0.1].forEach((dz) => f.vis(Assets.getGeo('heli_band', () => new THREE.TorusGeometry(0.338, 0.008, 4, 20)), P, nx, 3.1, dz, { ...c0, tint: 0x22261f }));
  });
  f.vis(Assets.cylGeo(0.34, 0.52, 0.24, 18), skin, 0, 3.52, -0.1);
}

/** The rotor: mast, swashplate and links, a hub with four grips, drooping blades with their pale bands. */
function rotor(f, M, P) {
  f.vis(Assets.cylGeo(0.12, 0.16, 0.8, 14), M.steel, 0, 3.85, -0.1, { tint: 0x55595e });
  f.vis(Assets.cylGeo(0.27, 0.27, 0.06, 18), M.steel, 0, 3.74, -0.1, { tint: 0x6b7178 });
  f.vis(Assets.cylGeo(0.36, 0.36, 0.13, 18), M.steel, 0, 4.13, -0.1, { tint: 0x3a3f44 });
  f.vis(Assets.cylGeo(0.12, 0.26, 0.16, 16), P, 0, 4.27, -0.1, { tint: 0x2c3128 });
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + 0.4, p = (d, y) => [Math.sin(a) * d, y, -0.1 + Math.cos(a) * d];
    bar(f, p(0.25, 4.13), p(1.15, 4.14), 0.17, M.steel, { tint: 0x3a3f44, h: 0.13 });
    bar(f, p(0.28, 3.76), p(0.66, 4.08), 0.04, M.steel, { ...c0, tint: 0x8d939a });
    // The blade: one tapering slab that droops, its tip cut back
    f.vis(Assets.getGeo('heli_blade', () => {
      const R = [[1.05, 0.12, 4.14], [1.5, 0.24, 4.145], [3.2, 0.24, 4.14], [5, 0.23, 4.1], [6.8, 0.22, 4.02], [7.6, 0.2, 3.98], [7.95, 0.09, 3.96]], pos = [], uv = [], idx = [];
      R.forEach(([d, w, y]) => [[-w, 0], [-w * 0.4, 0.035], [w, 0.008], [w, -0.008], [-w * 0.4, -0.03]].forEach(([c, h]) => { pos.push(c, y + h, d); uv.push(0, 0); }));
      for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < 5; j++) { const q = i * 5 + j, r = i * 5 + (j + 1) % 5; idx.push(q, q + 5, r, r, q + 5, r + 5); }
      const e = (R.length - 1) * 5; idx.push(e, e + 2, e + 1, e, e + 3, e + 2, e, e + 4, e + 3);
      return Assets.creaseNormals(geometry(pos, uv, idx).toNonIndexed(), 30);
    }), P, 0, 0, -0.1, { ry: a, tint: 0x24272a });
    bar(f, p(7.1, 4.005), p(7.3, 3.995), 0.43, P, { ...c0, h: 0.074, tint: 0xb8a24a });
  }
}

/** The fin swept up from the boom, the tail rotor on its side, the stabiliser. */
function tail(B, f, M, P, skin) {
  f.vis(bodyGeo('heliFin', 0.22, [[-11.35, 2.5], [-11.44, 2.75], [-11.62, 4.5], [-11.5, 4.64], [-10.86, 4.64], [-10.1, 3.2], [-9.3, 2.82], [-9.3, 2.6]], 2.42, [], { bevel: 0.07 }), skin, 0, 0, 0);
  f.vis(Assets.getGeo('heli_stab', () => {
    const s = new THREE.Shape(); s.moveTo(0, -0.42); s.lineTo(1.55, -0.2); s.lineTo(1.55, 0.2); s.lineTo(0, 0.34); s.lineTo(-1.55, 0.2); s.lineTo(-1.55, -0.2); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.02, bevelSegments: 1 }); g.rotateX(-Math.PI / 2); return g;
  }), skin, 0, 2.72, -10.1);
  f.vis(Assets.cylGeo(0.12, 0.2, 0.2, 14), skin, 0.18, 4.1, -11.1, { rz: -Math.PI / 2 });
  f.vis(Assets.cylGeo(0.09, 0.11, 0.16, 12), M.steel, 0.34, 4.1, -11.1, { rz: -Math.PI / 2, tint: 0x55595e });
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + 0.5, p = (d) => [0.36, 4.1 + Math.sin(a) * d, -11.1 + Math.cos(a) * d];
    bar(f, p(0.06), p(0.36), 0.06, M.steel, { h: 0.08, tint: 0x3a3f44 }); bar(f, p(0.3), p(1.25), 0.03, P, { h: 0.18, tint: 0x24272a }); bar(f, p(1.1), p(1.2), 0.034, P, { ...c0, h: 0.186, tint: 0xb8a24a });
  }
  f.vis(Assets.boxGeo(0.06, 0.08, 0.1), P, 0, 4.7, -11.2, { ...c0, tint: 0xc4241c });
  [-1, 1].forEach((s) => label(B, f, 'MEDEVAC 04', s * 0.452, 2.62, -6.05, 1.6, { ry: s * (Math.PI / 2 + 0.072) }));
}

/** Main wheels half inside their sponsons, nose wheels on short oleo legs with a brace. */
function gear(f, M, P, lay, skin) {
  gearShade(f, 0, 0.5, 6.6, 12.5);
  const pod = Assets.getGeo('heli_sponson', () => loft(SPONSON, Array.from({ length: 16 }, (_, i) => -1.15 + i * 0.1433), uniformAngles(20)));
  const chrome = { tint: 0xc9ced3 }, leg = { tint: 0x3a4034 };
  [-1, 1].forEach((s) => {
    f.vis(pod, skin, s * 1.46, 0, -1.4, { ry: -Math.PI / 2, keepUV: true });
    wheel(f, M, s * 1.4, -1.4, 0.42, 0.24, { rim: 0x8d9084 });
    wheel(f, M, s * 1.25, 2.9, 0.36, 0.22, { rim: 0x8d9084 });
    f.vis(Assets.cylGeo(0.075, 0.075, 0.3, 10), P, s * 1.04, 0.7, 2.9, leg);
    f.vis(Assets.cylGeo(0.045, 0.045, 0.3, 10), M.chrome, s * 1.04, 0.46, 2.9, chrome);
    f.vis(Assets.boxGeo(0.22, 0.09, 0.1), P, s * 1.1, 0.36, 2.9, leg);
    bar(f, [s * 1.04, 0.5, 2.88], [s * 1.0, 0.78, 2.4], 0.05, P, leg);
    f.vis(Assets.boxGeo(0.02, 0.3, 0.66), skin, s * 1.2, 0.66, 2.55, { rz: s * 0.5 });   // the open gear door
  });
}
