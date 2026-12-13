/**
 * What the soldier wears over his clothes, in the bind pose: plate carrier, pouches, pack, belt, holster,
 * knee pads, armband, helmet, headset and goggles.
 *
 *   addGear(collector, lo)   everything but the lens (lo: the distant version, without the small parts)
 *   lensPart(collector)      the goggles' lens, which has its own material
 *   gearProxies(sdf)         the big pieces as rough volumes, for the baked shading
 *
 * Pieces are bound to the bone they sit on; the knee pads share the thigh and the shin.
 */
import * as THREE from 'three';
import { BONE, JOINTS, limbWeights } from './body.js';
import { coarse, rbox, ribbon, ring, tube } from './parts.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const on = (bone) => [[BONE[bone], 1]];

const VEST = { pal: 'vest', rough: 0.9, weave: 'cordura', print: 0.35 };
const GEAR = { pal: 'gear', rough: 0.9, weave: 'cordura', print: 0.35 };
const STRAP = { pal: 'strap', rough: 0.85, weave: 'cordura' };
const HARD = { pal: 'strap', rough: 0.55, weave: 'smooth' };
const PAD = { pal: 'rubber', rough: 0.62, weave: 'smooth' };
const ACCENT = { pal: 'accent', rough: 0.75, weave: 'cordura', glow: 0.02 };

/** A geometry turned and moved into place. */
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));

/** Superellipse round the body: rx, rz half-widths, e how square. */
const oval = (rx, rz, cz = 0, e = 2.6) => (a) => {
  const c = Math.cos(a), s = Math.sin(a), k = Math.pow(Math.pow(Math.abs(c), e) + Math.pow(Math.abs(s), e), -1 / e);
  return [c * k * rx, s * k * rz + cz];
};

export function gearProxies(s) {
  s.box(V(0, 1.31, -0.145), V(0.14, 0.165, 0.028), 0.02);
  s.box(V(0, 1.31, 0.15), V(0.14, 0.165, 0.03), 0.02);
  s.box(V(0, 1.21, -0.185), V(0.125, 0.065, 0.02), 0.01);
  s.box(V(0, 1.3, 0.2), V(0.11, 0.15, 0.035), 0.02);
  s.ellipsoid(V(0, 1.2, 0), V(0.186, 0.07, 0.15));
  s.ellipsoid(V(0, 1.005, 0), V(0.185, 0.03, 0.14));
  s.box(V(0.2, 0.86, 0.0), V(0.02, 0.08, 0.035), 0.01);
  s.ellipsoid(V(0, HY + 0.172, HZ), V(0.112, 0.094, 0.13));
  return s;
}

// ---- torso -------------------------------------------------------------------------------------

function carrier(c, lo) {
  const spine = on('spine'), seg = lo ? [2, 3, 1] : [6, 8, 1];
  /** A plate bag: curved round the chest, its upper corners cut away for the shoulders. */
  const plate = (sign) => (p) => {
    p.x *= 1 - 0.3 * ss(0.05, 0.17, p.y);
    p.z = sign * (Math.abs(p.z) * Math.sign(p.z * sign)) + -sign * (p.x * p.x * 1.15 + 0.018 * ss(0.06, 0.18, p.y) + 0.01 * ss(-0.08, -0.18, p.y));
    p.y += 1.31; p.z += sign * 0.147;
  };
  c.add(rbox(0.285, 0.34, 0.05, 0.016, seg), VEST, spine, plate(-1));
  c.add(rbox(0.285, 0.34, 0.054, 0.016, seg), VEST, spine, plate(1));
  // cummerbund, its webbing
  c.add(ring(oval(0.168, 0.126, 0.002), 1.125, 1.255, 0.018, lo ? 14 : 32), VEST, spine);
  const front = (x) => -0.174 + x * x * 1.15;   // the front bag's face
  if (!lo) [1.15, 1.19, 1.23].forEach((y) => c.add(ring(oval(0.1858, 0.1438, 0.002), y - 0.0115, y + 0.0115, 0.003, 32), STRAP, spine));
  // shoulder straps, padded
  for (const x of [-1, 1]) {
    c.add(ribbon([[x * 0.088, 1.44, -0.152], [x * 0.098, 1.512, -0.112], [x * 0.104, 1.549, -0.02], [x * 0.1, 1.526, 0.07], [x * 0.088, 1.44, 0.148]], 0.056, 0.016, () => V(1, 0, 0), lo ? 6 : 16, (p) => V(0, p.y - 1.4, p.z * 1.5)), VEST, spine);
    if (!lo) c.add(at(rbox(0.05, 0.02, 0.012, 0.004), x * 0.09, 1.452, -0.166, -0.35), HARD, spine);   // buckle
  }
  // three rifle magazines in open pouches
  for (const x of [-0.083, 0, 0.083]) {
    const z = front(x) - 0.012, ry = x * -1.9;
    c.add(at(rbox(0.074, 0.115, 0.036, 0.009, [1, 1, 1]), x, 1.198, z, 0, ry), GEAR, spine);
    c.add(at(rbox(0.06, 0.06, 0.022, 0.005), x, 1.262, z + 0.001, 0, ry), HARD, spine);
    if (lo) continue;
    c.add(at(rbox(0.078, 0.016, 0.0405, 0.004), x, 1.236, z, 0, ry), STRAP, spine);                  // retention band
    c.add(at(rbox(0.016, 0.034, 0.006, 0.0025), x, 1.212, z - 0.0205, 0, ry), STRAP, spine);         // pull tab
    c.add(at(rbox(0.05, 0.005, 0.026, 0.002), x, 1.293, z + 0.001, 0, ry), PAD, spine);              // magazine base plate
  }
  // admin pouch with its zip and a name strip
  c.add(at(rbox(0.15, 0.075, 0.026, 0.009, [2, 1, 1]), 0, 1.372, front(0) - 0.004, -0.06), GEAR, spine);
  if (!lo) {
    c.add(at(rbox(0.142, 0.004, 0.004, 0.0015), 0, 1.396, front(0) - 0.0165, -0.06), HARD, spine);
    c.add(at(rbox(0.1, 0.026, 0.003, 0.001), 0, 1.368, front(0) - 0.0178, -0.06), STRAP, spine);
    // push-to-talk and its cable up to the headset
    c.add(at(rbox(0.03, 0.045, 0.018, 0.006), -0.112, 1.385, -0.155, 0, 0.3), HARD, spine);
    c.add(tube([[-0.112, 1.408, -0.158], [-0.128, 1.46, -0.145], [-0.118, 1.535, -0.07], [-0.1, 1.5, 0.06], [-0.118, 1.43, 0.14]], 0.0028, 22, 5), PAD, spine);
  }
  // radio in its pouch on the left side, with a folded whip antenna; a first-aid pouch on the right
  c.add(at(rbox(0.045, 0.13, 0.072, 0.01), -0.205, 1.2, 0.035, 0, 0, 0.03), GEAR, spine);
  c.add(at(rbox(0.034, 0.05, 0.055, 0.006), -0.204, 1.278, 0.035), HARD, spine);
  c.add(tube([[-0.2, 1.29, 0.052], [-0.197, 1.39, 0.085], [-0.17, 1.52, 0.135], [-0.152, 1.63, 0.16]], 0.0045, lo ? 4 : 12, lo ? 4 : 6), PAD, spine);
  c.add(at(rbox(0.04, 0.1, 0.11, 0.014), 0.203, 1.185, 0.03), GEAR, spine);
  if (!lo) c.add(at(rbox(0.005, 0.1, 0.022, 0.002), 0.224, 1.185, 0.03), STRAP, spine);
  // a slim assault pack
  const pack = (p) => { p.z += -p.x * p.x * 0.9 - 0.016 * ss(0.05, 0.16, p.y); p.x *= 1 - 0.14 * ss(0.06, 0.16, p.y); p.y += 1.315; p.z += 0.212; };
  c.add(rbox(0.235, 0.32, 0.082, 0.03, lo ? [2, 2, 1] : [4, 5, 1]), GEAR, spine, pack);
  c.add(rbox(0.17, 0.15, 0.03, 0.012, lo ? [1, 1, 1] : [4, 2, 1]), GEAR, spine, (p) => { p.y -= 0.065; p.z += 0.05; pack(p); });
  if (!lo) {
    for (const x of [-0.085, 0.085]) c.add(rbox(0.022, 0.326, 0.006, 0.002, [1, 8, 1]), STRAP, spine, (p) => { p.x += x; p.z += 0.0425 - 0.02 * ss(0.12, 0.16, Math.abs(p.y)); pack(p); });
    c.add(rbox(0.16, 0.005, 0.005, 0.002, [4, 1, 1]), HARD, spine, (p) => { p.y -= 0.004; p.z += 0.065; pack(p); });   // zip
    c.add(tube([[-0.03, 1.472, 0.185], [-0.025, 1.505, 0.2], [0.025, 1.505, 0.2], [0.03, 1.472, 0.185]], 0.006, 10, 6), STRAP, spine);
    for (const y of [1.36, 1.385, 1.41]) c.add(rbox(0.14, 0.018, 0.003, 0.001, [4, 1, 1]), STRAP, spine, (p) => { p.y += y - 1.315; p.z += 0.0415; pack(p); });
  }
  c.add(rbox(0.062, 0.032, 0.005, 0.002, [2, 1, 1]), ACCENT, spine, (p) => { p.y += 0.135; p.z += 0.042; pack(p); });   // recognition patch
}

// ---- waist and legs ----------------------------------------------------------------------------

function belt(c, lo) {
  const hips = on('hips');
  c.add(ring(oval(0.17, 0.126, 0.004, 2.3), 0.98, 1.026, 0.013, lo ? 14 : 32), STRAP, hips);
  c.add(at(rbox(0.056, 0.038, 0.014, 0.005), 0, 1.003, -0.138), { pal: 'steel', rough: 0.45, weave: 'smooth' }, hips);
  // pistol magazines, a dump pouch, a first-aid kit
  for (const [x, z, ry] of [[-0.128, -0.112, 0.75], [-0.162, -0.07, 1.15]]) {
    c.add(at(rbox(0.034, 0.1, 0.03, 0.007), x, 0.972, z, 0, ry), GEAR, hips);
    if (!lo) c.add(at(rbox(0.037, 0.03, 0.034, 0.006), x, 1.01, z, 0, ry), STRAP, hips);
  }
  c.add(at(rbox(0.13, 0.12, 0.05, 0.018, lo ? [1, 1, 1] : [2, 2, 1]), -0.125, 0.955, 0.125, 0.06, -0.62), GEAR, hips);
  c.add(at(rbox(0.12, 0.085, 0.055, 0.014), 0.09, 0.985, 0.148, 0, 0.35), GEAR, hips);
  if (!lo) c.add(at(rbox(0.03, 0.089, 0.0585, 0.004), 0.09, 0.985, 0.1485, 0, 0.35), STRAP, hips);
  // holster on a drop panel, the sidearm's grip showing
  const hol = (p) => limbWeights(p, ['hips', 'thighR']);
  c.add(at(rbox(0.014, 0.13, 0.06, 0.005), 0.187, 0.94, 0.0, 0, 0, 0.06), STRAP, hol);
  c.add(at(rbox(0.036, 0.15, 0.062, 0.011, [1, 2, 1]), 0.208, 0.852, -0.004, 0.08, 0, 0.04), HARD, hol);
  c.add(at(rbox(0.026, 0.082, 0.042, 0.008), 0.212, 0.945, 0.022, 0.32, 0, 0.04), PAD, hol);
  if (!lo) c.add(at(rbox(0.024, 0.022, 0.05, 0.004), 0.212, 0.93, -0.018, 0.08, 0, 0.04), { pal: 'steel', rough: 0.5, weave: 'smooth' }, hol);
}

function legGear(c, side, lo) {
  const L = side > 0 ? 'R' : 'L', knee = JOINTS['knee' + L], thigh = on('thigh' + L), both = [[BONE['thigh' + L], 0.5], [BONE['shin' + L], 0.5]];
  const CLOTH = { pal: 'uniform', rough: 0.94, print: 1, weave: 'cloth', folds: 0.4 };
  // cargo pocket with its flap
  const wrap = (p) => { p.x -= p.z * p.z * 2.6; p.x = side * (p.x + 0.184 + 0.07 * (p.y)); p.y += 0.69; p.z -= 0.004; };
  const warp = side > 0 ? wrap : (p) => { p.x = -p.x; wrap(p); };
  c.add(rbox(0.03, 0.165, 0.135, 0.011, lo ? [1, 1, 2] : [1, 3, 4]), CLOTH, thigh, warp);
  if (!lo) c.add(rbox(0.036, 0.045, 0.141, 0.008, [1, 1, 4]), CLOTH, thigh, (p) => { p.y += 0.064; warp(p); });
  // strap holding the holster
  if (side > 0 && !lo) c.add(ring((a) => [0.101 + Math.cos(a) * 0.0885, Math.sin(a) * 0.0915 - 0.004], 0.806, 0.832, 0.005, 22), STRAP, thigh);
  // knee pad: a dished cap on a strapped pad
  const bend = (dz, y) => (p) => { p.z += 10 * p.x * p.x + 5 * p.y * p.y; p.x += knee.x; p.y += y; p.z += knee.z - dz; };
  c.add(rbox(0.118, 0.165, 0.022, 0.009, lo ? [2, 2, 1] : [4, 4, 1]), STRAP, both, bend(0.079, knee.y));
  c.add(rbox(0.092, 0.11, 0.026, 0.012, lo ? [2, 2, 1] : [4, 4, 1]), PAD, both, bend(0.091, knee.y + 0.006));
  if (!lo) for (const dy of [0.055, -0.062]) c.add(ring((a) => [knee.x + Math.cos(a) * 0.0735, Math.sin(a) * 0.0745 + 0.002], knee.y + dy - 0.011, knee.y + dy + 0.011, 0.004, 20), STRAP, dy > 0 ? (p) => limbWeights(p, ['thigh' + L, 'shin' + L]) : (p) => limbWeights(p, ['thigh' + L, 'shin' + L]));
}

/** The recognition band round the upper arm. */
function armband(c, side, lo) {
  const L = side > 0 ? 'R' : 'L', a = JOINTS['shoulder' + L], b = JOINTS['elbow' + L], dir = b.clone().sub(a).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir), mid = a.clone().lerp(b, 0.42);
  const g = ring((t) => [Math.cos(t) * 0.0635, Math.sin(t) * 0.0635], -0.013, 0.013, 0.0045, lo ? 10 : 20);
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q).setPosition(mid));
  c.add(g, ACCENT, on('upper' + L));
}

// ---- head --------------------------------------------------------------------------------------

const HY = JOINTS.head.y, HZ = JOINTS.head.z + 0.014;
const HELMET = { pal: 'helmet', rough: 0.68, print: 0.8, weave: 'smooth' };
const HC = V(0, HY + 0.148, HZ), HR = V(0.11, 0.119, 0.13);

/** A point on the helmet: azimuth (0 the front, + toward the right), angle down from the top, height off the shell. */
function onHelmet(az, t, out = 0) {
  const n = V(Math.sin(az) * Math.sin(t), Math.cos(t), -Math.cos(az) * Math.sin(t));
  const p = V(n.x * HR.x, n.y * HR.y, n.z * HR.z), N = V(n.x / HR.x, n.y / HR.y, n.z / HR.z).normalize();
  return { p: p.add(HC).addScaledVector(N, out), n: N };
}
/** How far down the shell reaches (angle from the top): a brow, cut high over the ears, low at the back. */
function rim(az) {
  const a = Math.abs(az), y = 0.02 + 0.024 * ss(0.5, 1.1, a) - 0.075 * ss(1.95, 2.5, a);
  return Math.acos(y / HR.y);
}

function helmetShell(lo) {
  const NA = lo ? 18 : 40, NT = lo ? 6 : 12, pos = [], idx = [];
  const rows = NT + 4;
  for (let i = 0; i <= NA; i++) {
    const az = (i / NA) * Math.PI * 2 - Math.PI, end = rim(az);
    for (let j = 0; j < rows; j++) {
      // over the top, down to the rim, rolled round its edge and up inside
      const k = Math.min(1, j / NT), edge = j - NT;
      const t = end * k + (edge === 1 ? 0.018 : edge === 2 ? 0.01 : edge === 3 ? -0.12 : 0), off = edge === 1 ? -0.002 : edge === 2 ? -0.009 : edge === 3 ? -0.011 : 0;
      const { p } = onHelmet(az, t, off + 0.0025 * ss(0.86, 1, k) * (edge <= 1 ? 1 : 0));
      pos.push(p.x, p.y, p.z);
      if (i && j) { const a = (i - 1) * rows + j - 1, b = a + 1, d = i * rows + j - 1, e = d + 1; idx.push(a, d, b, b, d, e); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // the seam at the back shares its normals
  const N = g.attributes.normal;
  for (let j = 0; j < rows; j++) { const b = NA * rows + j, n = V(N.getX(j) + N.getX(b), N.getY(j) + N.getY(b), N.getZ(j) + N.getZ(b)).normalize(); N.setXYZ(j, n.x, n.y, n.z); N.setXYZ(b, n.x, n.y, n.z); }
  for (let i = 0; i <= NA; i++) N.setXYZ(i * rows, 0, 1, 0);
  return g;
}
/** A part sitting flat on the shell. */
function stuck(g, az, t, out, roll = 0) {
  const { p, n } = onHelmet(az, t, out), up = V(0, 1, 0).addScaledVector(n, -n.y);
  if (up.lengthSq() < 0.01) up.set(0, 0, 1).addScaledVector(n, -n.z);
  up.normalize();
  const m = new THREE.Matrix4().makeBasis(V().crossVectors(up, n), up, n).setPosition(p);
  return g.applyMatrix4(new THREE.Matrix4().makeRotationZ(roll)).applyMatrix4(m);
}

function helmet(c, lo) {
  const head = on('head');
  c.add(helmetShell(lo), HELMET, head);
  // mount on the brow, side rails, the pouch that balances night vision at the back
  c.add(stuck(rbox(0.04, 0.044, 0.012, 0.004), 0, 1.02, 0.004), HARD, head);
  for (const s of [-1, 1]) {
    const path = []; for (let i = 0; i <= 6; i++) { const a = 0.95 + i * 0.2, q = onHelmet(s * a, rim(a) - 0.15, 0.001).p; path.push([q.x, q.y, q.z]); }
    c.add(ribbon(path, 0.022, 0.009, () => V(0, 1, 0), lo ? 4 : 12, (p) => V(p.x, 0, 0)), HARD, head);
  }
  c.add(stuck(rbox(0.07, 0.045, 0.024, 0.009), Math.PI, 1.42, 0.008), GEAR, head);
  c.add(stuck(rbox(0.026, 0.014, 0.006, 0.002), Math.PI, 1.02, 0.002), ACCENT, head);
  if (!lo) {
    c.add(stuck(rbox(0.026, 0.026, 0.014, 0.003), 0, 1.02, 0.008), PAD, head);
    for (const s of [-1, 1]) {
      c.add(stuck(rbox(0.05, 0.034, 0.003, 0.0012, [3, 2, 1]), s * 1.35, 0.78, 0.0006), STRAP, head);
      c.add(stuck(rbox(0.012, 0.012, 0.005, 0.002), s * 0.62, 1.2, 0.002), { pal: 'steel', rough: 0.5, weave: 'smooth' }, head);
    }
    c.add(stuck(rbox(0.05, 0.07, 0.003, 0.0012, [3, 3, 1]), 0, 0.06, 0.0015), STRAP, head);
    // a small strobe on top and a torch on the right rail
    c.add(stuck(rbox(0.03, 0.04, 0.016, 0.005), 0.0, 0.42, 0.006), PAD, head);
    const q = onHelmet(1.0, rim(1) - 0.12, 0.018).p;
    c.add(at(new THREE.CylinderGeometry(0.0095, 0.0085, 0.052, 10), q.x, q.y, q.z, Math.PI / 2 - 0.05, 0, 0), PAD, head);
  }
  // headset: cups on arms from the rails, a microphone at the mouth
  for (const s of [-1, 1]) {
    const cup = rbox(0.034, 0.078, 0.06, 0.016, [1, 1, 1]);
    c.add(at(cup, s * 0.094, HY + 0.104, HZ + 0.004, 0.1, 0, s * 0.06), GEAR, head);
    c.add(at(rbox(0.018, 0.084, 0.066, 0.009), s * 0.08, HY + 0.104, HZ + 0.004, 0.1, 0, s * 0.06), PAD, head);
    if (!lo) c.add(tube([[s * 0.11, HY + 0.12, HZ + 0.004], [s * 0.119, HY + 0.15, HZ + 0.004], [s * 0.113, HY + 0.185, HZ + 0.002]], 0.004, 6, 6), HARD, head);
    // chin strap
    c.add(ribbon([[s * 0.094, HY + 0.185, HZ - 0.05], [s * 0.078, HY + 0.1, HZ - 0.062], [s * 0.052, HY + 0.035, HZ - 0.07], [s * 0.016, HY + 0.004, HZ - 0.075]], 0.016, 0.003, () => V(0, 0, 1), lo ? 3 : 10, (p) => V(p.x, -0.02, 0)), STRAP, head);
  }
  if (!lo) {
    c.add(tube([[-0.1, HY + 0.08, HZ - 0.02], [-0.092, HY + 0.058, HZ - 0.065], [-0.06, HY + 0.05, HZ - 0.108], [-0.03, HY + 0.05, HZ - 0.122]], 0.0028, 14, 5), PAD, head);
    c.add(at(rbox(0.024, 0.014, 0.013, 0.005), -0.026, HY + 0.05, HZ - 0.123), PAD, head);
  }
  goggles(c, lo);
}

/** The goggles' curved face: u, v in -1..1, out along the view. */
function face(u, v, out) {
  const a = u * 1.02, r = 0.083 + out;
  const nose = 0.009 * Math.exp(-((u / 0.27) ** 2)), top = 0.153, bottom = 0.086 + nose;   // a notch over the nose
  return V(Math.sin(a) * r * 0.97, HY + (top + bottom) / 2 + v * (top - bottom) / 2, HZ - 0.003 - Math.cos(a) * (r + 0.018));
}
const outlineAt = (t, k, out) => {   // round the lens: a rounded rectangle in u, v
  const c = Math.cos(t), s = Math.sin(t), e = 4.5, m = Math.pow(Math.pow(Math.abs(c), e) + Math.pow(Math.abs(s), e), -1 / e);
  return face(c * m * k, s * m * k, out);
};
function goggles(c, lo) {
  const head = on('head'), N = lo ? 14 : 36;
  const loop = (k, out) => Array.from({ length: N }, (_, i) => outlineAt((i / N) * Math.PI * 2, k, out).toArray());
  c.add(tube(loop(1.0, 0.007), 0.0062, lo ? 20 : 60, lo ? 4 : 7, true), HARD, head);
  c.add(tube(loop(1.01, -0.003), 0.0095, lo ? 20 : 60, lo ? 4 : 7, true), PAD, head);
  // the strap goes back over the helmet
  for (const s of [-1, 1]) {
    const p0 = face(s * 1.02, 0.1, 0.001), path = [p0.toArray()];
    for (const a of [1.25, 1.6, 2.1, 2.6, Math.PI]) { const q = onHelmet(s * a, Math.min(rim(a) - 0.1, 1.36), 0.004).p; path.push([q.x, q.y, q.z]); }
    c.add(ribbon(path, 0.026, 0.004, () => V(0, 1, 0), lo ? 8 : 24, (p) => V(p.x, 0, p.z - HZ)), STRAP, head);
  }
}

export function lensPart(c, lo) {
  const nu = lo ? 6 : 18, nv = lo ? 3 : 8, pos = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const a = (i / nu) * 2 - 1, b = (j / nv) * 2 - 1;
    const u = a * (1 - 0.05 * b ** 4), v = b * (1 - 0.14 * a ** 6);
    const p = face(u, v, 0.006 + 0.007 * (1 - a ** 4) * (1 - b ** 4));
    pos.push(p.x, p.y, p.z);
    if (i && j) { const q = j * (nu + 1) + i, w = q - nu - 1; idx.push(w - 1, q - 1, w, w, q - 1, q); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  c.add(g, { pal: 'strap' }, on('head'));
}

export function addGear(c, lo) {
  coarse(lo);
  carrier(c, lo); belt(c, lo); helmet(c, lo);
  for (const s of [1, -1]) { legGear(c, s, lo); armband(c, s, lo); }
  coarse(false);
}
