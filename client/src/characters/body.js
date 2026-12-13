/**
 * The soldier's body: one continuous clothed skin, his head and his boots, in the bind pose.
 *
 *   JOINTS                 where every joint is in the bind pose (metres, feet at y 0, facing -Z, +X right)
 *   BONE                   bone indices, in skeleton order
 *   bodyShape()            distance shape of the clothed body (SDF): also what the gear's shading reads
 *   addBody(collector, shape, h)  mesh it at grid step h into a Collector (parts.js), with boots and head;
 *                          whole, also under the gear (what's hidden in one pose shows in another)
 *   limbWeights(p, set)    smooth bone weights at a point, among the named bones
 *
 * Clothes are modelled as volume (weapons/sdf.js): blended cones and ellipsoids with real proportions,
 * plus folds where cloth bunches (above the boots, behind the knees, at the elbows, the crotch, over the
 * belt). Finer folds and the weave are drawn by soldier-material.js. The bind pose is close to a soldier
 * aiming a rifle (the right arm folded down and out, the left reaching forward), so the joints are bent
 * little from it in play and keep their volume.
 */
import * as THREE from 'three';
import { SDF, meshSDF } from '../weapons/sdf.js';
import { rbox } from './parts.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Segment lengths; the legs reach the ground from HIP_Y with the knees barely bent. */
export const HIP_Y = 0.95, THIGH = 0.42, SHIN = 0.392, ANKLE = 0.08, UPPER_ARM = 0.3, FOREARM = 0.275;
const SHOULDER_R = V(0.183, 1.5, 0.012), SHOULDER_L = V(-0.17, 1.495, -0.07);   // the left one rolled forward: a bladed stance

const along = (from, dir, len) => from.clone().addScaledVector(dir.clone().normalize(), len);
const elbowR = along(SHOULDER_R, V(0.42, -0.86, -0.22), UPPER_ARM), elbowL = along(SHOULDER_L, V(-0.16, -0.6, -0.78), UPPER_ARM);
export const JOINTS = {
  hips: V(0, HIP_Y, 0), spine: V(0, 1.05, 0), head: V(0, 1.59, -0.02),
  shoulderR: SHOULDER_R, elbowR, wristR: along(elbowR, V(-0.35, 0.3, -0.89), FOREARM),
  shoulderL: SHOULDER_L, elbowL, wristL: along(elbowL, V(0.3, 0.12, -0.95), FOREARM),
  hipR: V(0.098, 0.885, 0), kneeR: V(0.103, 0.885 - THIGH, -0.004), ankleR: V(0.106, ANKLE, 0.012),
  hipL: V(-0.098, 0.885, 0), kneeL: V(-0.103, 0.885 - THIGH, -0.004), ankleL: V(-0.106, ANKLE, 0.012)
};
const J = JOINTS;

/** Skeleton order. twist: the wrist end of the forearm, which turns with the hand. */
export const BONE = {
  hips: 0, spine: 1, head: 2, gun: 3, upperR: 4, foreR: 5, twistR: 6, handR: 7, upperL: 8, foreL: 9, twistL: 10, handL: 11,
  thighR: 12, shinR: 13, footR: 14, thighL: 15, shinL: 16, footL: 17
};

const SEGS = {
  hips: [V(0, 0.9, 0), V(0, 1.02, 0), 0.13], spine: [V(0, 1.1, 0), V(0, 1.5, 0), 0.13], head: [V(0, 1.62, 0), V(0, 1.75, 0), 0.08],
  upperR: [J.shoulderR, J.elbowR, 0.055], foreR: [J.elbowR, J.elbowR.clone().lerp(J.wristR, 0.5), 0.045], twistR: [J.elbowR.clone().lerp(J.wristR, 0.68), J.wristR, 0.038],
  upperL: [J.shoulderL, J.elbowL, 0.055], foreL: [J.elbowL, J.elbowL.clone().lerp(J.wristL, 0.5), 0.045], twistL: [J.elbowL.clone().lerp(J.wristL, 0.68), J.wristL, 0.038],
  thighR: [J.hipR, J.kneeR, 0.075], shinR: [J.kneeR, J.ankleR, 0.06], footR: [V(0.11, 0.05, 0.02), V(0.12, 0.04, -0.12), 0.05],
  thighL: [J.hipL, J.kneeL, 0.075], shinL: [J.kneeL, J.ankleL, 0.06], footL: [V(-0.11, 0.05, 0.02), V(-0.12, 0.04, -0.12), 0.05]
};
const CLOTH = ['hips', 'spine', 'upperR', 'foreR', 'twistR', 'upperL', 'foreL', 'twistL', 'thighR', 'shinR', 'thighL', 'shinL'];
const _ab = V(), _ap = V();
const segDist = (p, [a, b, r]) => {
  _ab.subVectors(b, a); _ap.subVectors(p, a);
  return Math.sqrt(_ap.addScaledVector(_ab, -Math.min(1, Math.max(0, _ap.dot(_ab) / _ab.lengthSq()))).lengthSq()) - r;
};
/** Weights fall off with how much further a bone is than the nearest: joints come out shared evenly. */
export function limbWeights(p, set = CLOTH) {
  const d = set.map((k) => segDist(p, SEGS[k])), m = Math.min(...d);
  return set.map((k, i) => [BONE[k], Math.exp(-(d[i] - m) / 0.02)]).filter((w) => w[1] > 0.02);
}

// ---- the clothed body --------------------------------------------------------------------------

/** Folds, as a change of the distance (metres) at a point: only near the joints where cloth bunches. */
function folds(x, y, z) {
  const side = x < 0 ? -1 : 1;
  let d = 0;
  if (y < 0.9) {
    const kx = x - side * 0.105, th = Math.atan2(z, kx * side);
    const boot = ss(0.4, 0.23, y), knee = Math.exp(-(((y - 0.455) / 0.075) ** 2)), top = ss(0.66, 0.86, y);
    d += 0.0062 * boot * Math.sin(y / 0.042 * 6.283 + 1.5 * Math.sin(th + side) + 0.8 * Math.sin(2 * th + 2));
    d += 0.0055 * knee * (z > 0 ? 1 : 0.45) * Math.sin(y / 0.046 * 6.283 + 1.1 * Math.sin(th * 2 + side * 0.7));
    d += 0.0045 * top * Math.sin((y * 0.8 + kx * side * 0.75 - z * 0.25) / 0.055 * 6.283 + side);
    d += 0.003 * Math.sin(y * 19 + 2.2 * Math.sin(th + y * 6) + side * 1.3) * (1 - knee);
  } else if (y < 1.16) d += 0.004 * ss(1.0, 1.06, y) * ss(1.16, 1.1, y) * Math.sin(y / 0.04 * 6.283 + 2 * Math.sin(x * 14 + z * 9));
  if (y > 1.1 && (x > 0.2 || z < -0.17 || (x < -0.2))) {
    const right = x > 0, p = _ap.set(x, y, z), s = right ? [J.shoulderR, J.elbowR, J.wristR] : [J.shoulderL, J.elbowL, J.wristL];
    const e = p.distanceTo(s[1]), k = Math.exp(-((e / 0.085) ** 2)), w = p.distanceTo(s[2]);
    const cuff = Math.exp(-(((w - 0.11) / 0.05) ** 2));
    d += 0.0048 * k * Math.sin(e / 0.036 * 6.283 + 1.4 * Math.sin(x * 30 + z * 22));
    d += 0.003 * cuff * Math.sin(w / 0.034 * 6.283 + 1.2 * Math.sin(y * 40));
    d += 0.002 * Math.sin(w * 46 + 2 * Math.sin(y * 24 + z * 10));
  }
  return d;
}

export function bodyShape() {
  const s = new SDF();
  // pelvis, waist, ribcage, shoulders, neck
  s.ellipsoid(V(0, 0.955, 0.006), V(0.172, 0.125, 0.122), { k: 0.05 });
  s.ellipsoid(V(0, 1.09, 0), V(0.166, 0.17, 0.12), { k: 0.06 });
  s.ellipsoid(V(0, 1.31, 0.004), V(0.168, 0.21, 0.122), { k: 0.07 });
  s.ellipsoid(V(0, 1.4, -0.03), V(0.14, 0.09, 0.095), { k: 0.05 });
  s.cone(V(-0.115, 1.47, -0.03), V(0.125, 1.475, 0.012), 0.07, 0.07, { k: 0.07 });
  s.cone(V(0, 1.49, 0.022), V(0, 1.585, 0.008), 0.088, 0.078, { k: 0.06 });
  for (const side of [1, -1]) {
    const L = side > 0 ? 'R' : 'L', hip = J['hip' + L], knee = J['knee' + L], ankle = J['ankle' + L];
    s.ellipsoid(V(side * 0.078, 0.905, 0.055), V(0.088, 0.1, 0.078), { k: 0.05 });         // seat
    s.cone(V(hip.x * 0.97, 0.875, 0), V(knee.x, knee.y, knee.z), 0.092, 0.069, { k: 0.03 });
    s.ellipsoid(V(side * 0.104, 0.715, -0.02), V(0.079, 0.17, 0.083), { k: 0.05 });        // thigh muscle under loose cloth
    s.cone(knee, V(ankle.x, 0.262, 0.016), 0.067, 0.066, { k: 0.03 });
    s.ellipsoid(V(side * 0.105, 0.345, 0.026), V(0.064, 0.12, 0.066), { k: 0.04 });        // calf
    s.ellipsoid(V(ankle.x, 0.238, 0.014), V(0.075, 0.046, 0.076), { k: 0.025 });           // trousers bloused over the boot
    const sh = J['shoulder' + L], el = J['elbow' + L], wr = J['wrist' + L];
    s.ellipsoid(sh.clone().add(V(side * 0.006, 0.0, 0)), V(0.07, 0.072, 0.07), { k: 0.05 });   // deltoid
    s.cone(sh, el, 0.063, 0.051, { k: 0.035 });
    s.cone(el, el.clone().lerp(wr, 0.74), 0.051, 0.0375, { k: 0.025 });                          // (the glove's cuff takes over)
    s.ellipsoid(el.clone().lerp(wr, 0.28), V(0.05, 0.05, 0.056), { k: 0.03 });
  }
  return s;
}

const CLOTH_STYLE = { pal: 'uniform', rough: 0.94, print: 1, weave: 'cloth', folds: 1 };

/** Mesh a distance function inside a box. */
function mesh(dist, min, max, h) { return meshSDF({ compile() {}, dist }, min, max, h, () => [0, 0, 0, 0, 0, 0, 0, 0]); }

export function addBody(c, shape, h) {
  // the collar ends in a lip standing clear of the balaclava, cut a little lower at the front
  const collar = (y, z) => y - 1.588 - z * 0.25;
  const g = mesh((x, y, z) => Math.max(shape.dist(x, y, z) + folds(x, y, z), collar(y, z)), V(-0.36, 0.16, -0.66), V(0.4, 1.64, 0.2), h);
  c.add(g, CLOTH_STYLE, (p) => (p.y > 1.5 && Math.abs(p.x) < 0.09 ? limbWeights(p, ['spine', 'head']) : limbWeights(p)));
  addHead(c, h);
  addBoot(c, 1, h); addBoot(c, -1, h);
}

// ---- the head: a balaclava with an eye opening -------------------------------------------------

function headShape() {
  const s = new SDF(), y = J.head.y, z = J.head.z;
  s.ellipsoid(V(0, y + 0.14, z + 0.014), V(0.077, 0.098, 0.098), { k: 0.03 });                     // skull
  s.ellipsoid(V(0, y + 0.076, z - 0.026), V(0.057, 0.074, 0.062), { k: 0.03 });                     // face
  s.ellipsoid(V(0, y + 0.026, z - 0.056), V(0.032, 0.022, 0.03), { k: 0.03 });                     // chin
  s.cone(V(-0.046, y + 0.04, z + 0.0), V(-0.014, y + 0.02, z - 0.06), 0.018, 0.016, { k: 0.02 });  // jaw
  s.cone(V(0.046, y + 0.04, z + 0.0), V(0.014, y + 0.02, z - 0.06), 0.018, 0.016, { k: 0.02 });
  s.cone(V(0, y + 0.112, z - 0.072), V(0, y + 0.08, z - 0.096), 0.0075, 0.0105, { k: 0.014 });    // nose
  for (const x of [-1, 1]) {
    s.cone(V(x * 0.01, y + 0.139, z - 0.085), V(x * 0.048, y + 0.137, z - 0.064), 0.009, 0.009, { k: 0.014 });   // brow
  }
  s.cone(V(0, y - 0.07, z + 0.034), V(0, y + 0.05, z + 0.02), 0.068, 0.064, { k: 0.03 });          // neck
  return s;
}
function addHead(c, h) {
  const s = headShape(), y0 = J.head.y, g = mesh((x, y, z) => s.dist(x, y, z), V(-0.1, y0 - 0.1, -0.14), V(0.1, y0 + 0.27, 0.12), h * 0.58);
  const eye = (p) => (p.z > -0.04 ? -0.02 : 0.021 - Math.hypot(Math.max(0, Math.abs(p.x) - 0.035), (p.y - y0 - 0.121)));
  c.add(g, { pal: 'bala', rough: 0.95, weave: 'cloth', folds: (p) => ss(y0 + 0.05, y0 - 0.02, p.y) * 0.5, eye }, (p) => {
    const w = ss(y0 - 0.06, y0 + 0.03, p.y);
    return [[BONE.head, w], [BONE.spine, 1 - w]];
  });
}

// ---- boots -------------------------------------------------------------------------------------

function addBoot(c, side, h) {
  const lo = h > 0.018, ankle = J[side > 0 ? 'ankleR' : 'ankleL'], foot = BONE[side > 0 ? 'footR' : 'footL'], shin = BONE[side > 0 ? 'shinR' : 'shinL'];
  const turn = side * 0.1, cos = Math.cos(turn), sin = Math.sin(turn);
  /** Boot space (x 0 the middle of the foot) to the bind pose: toes turned out a little. */
  const place = (p) => { const x = p.x * side, z = p.z; p.x = ankle.x + x * cos - z * sin; p.z = 0.012 + x * sin * 1 + z * cos; };
  const s = new SDF();
  s.cone(V(0, 0.215, 0.004), V(0, 0.1, 0.002), 0.054, 0.047, { k: 0.02 });                    // shaft
  s.ellipsoid(V(0, 0.054, 0.028), V(0.039, 0.056, 0.047), { k: 0.025 });                      // heel
  s.cone(V(0, 0.088, -0.018), V(0.003, 0.05, -0.1), 0.043, 0.036, { k: 0.025 });              // instep
  s.ellipsoid(V(0.004, 0.042, -0.135), V(0.046, 0.037, 0.062), { k: 0.025 });                 // toe box
  s.ellipsoid(V(0.006, 0.034, -0.08), V(0.047, 0.026, 0.07), { k: 0.02 });                    // ball of the foot
  if (!lo) s.cone(V(-0.04, 0.2, 0.004), V(0.04, 0.2, 0.004), 0.0185, 0.0185, { k: 0.02 });   // padded collar
  const g = mesh((x, y, z) => Math.max(s.dist(x, y, z), 0.02 - y), V(-0.08, 0.005, -0.22), V(0.08, 0.28, 0.1), h * 0.68);
  const w = (p) => { const k = ss(0.175, 0.095, p.y); return [[foot, k], [shin, 1 - k]]; };
  const mirror = (geo) => { if (side < 0) { const I = geo.index; for (let i = 0; i < I.count; i += 3) { const a = I.getX(i); I.setX(i, I.getX(i + 1)); I.setX(i + 1, a); } } return geo; };
  const put = (geo, style) => {
    // (the warp's normals come from its handedness: a mirrored boot gets them turned back)
    const P = geo.attributes.position, N = geo.attributes.normal, p = V();
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i); place(p); P.setXYZ(i, p.x, p.y, p.z);
      p.fromBufferAttribute(N, i); const x = p.x * side, z = p.z; N.setXYZ(i, x * cos - z * sin, p.y, x * sin + z * cos);
    }
    c.add(mirror(geo), style, w);
  };
  put(g, { pal: 'boot', rough: 0.72, weave: 'leather', folds: 0.25 });
  // sole: the foot's outline, a lug sole with a raised heel
  const outline = (k, y0, y1, zMax, zMin) => {
    const pts = [], N = lo ? 12 : 24;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, z = -Math.cos(a), x = Math.sin(a), t = (z + 1) / 2;   // t 0 toe, 1 heel
      const half = 0.05 - 0.013 * Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 2 - 0.006 * t;
      pts.push(new THREE.Vector2(Math.sign(x) * Math.pow(Math.abs(x), 0.72) * half * k + 0.005 * (1 - t), -(zMin + (zMax - zMin) * t)));
    }
    const e = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: y1 - y0, bevelEnabled: false });
    e.rotateX(-Math.PI / 2); e.translate(0, y0, 0);
    const n = e.attributes.position.count, id = new Uint16Array(n); for (let i = 0; i < n; i++) id[i] = i;
    e.setIndex(new THREE.BufferAttribute(id, 1));
    return e;
  };
  const rubber = { pal: 'rubber', rough: 0.9, weave: 'smooth' };
  put(outline(1, 0.012, 0.03, 0.082, -0.206), rubber);
  if (lo) return;
  put(outline(0.94, 0, 0.0125, 0.078, 0.005), rubber);
  put(outline(0.94, 0.001, 0.0125, -0.04, -0.196), rubber);
  // toe cap, laces up the instep and the shaft, a pull loop
  const lace = { pal: 'strap', rough: 0.85, weave: 'cordura' };
  for (let i = 0; i < 7; i++) {
    const t = i / 6, low = t < 0.5, q = low ? t / 0.5 : (t - 0.5) / 0.5;
    const y = low ? 0.094 + 0.028 * q : 0.128 + 0.07 * q, z = low ? -0.088 + 0.04 * q : -0.051 + 0.003 * q;
    const l = rbox(0.05 - 0.006 * t, 0.0065, 0.008, 0.003);
    l.rotateZ((i % 2 ? 1 : -1) * 0.16); l.rotateX(low ? 0.6 : 0.05); l.translate(0, y, z);
    put(l, lace);
  }
  const loop = rbox(0.018, 0.05, 0.006, 0.0025); loop.translate(0, 0.2, 0.06); put(loop, lace);
}
