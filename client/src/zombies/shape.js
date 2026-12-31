/**
 * The zombies' bodies as pure geometry (no page, no materials: the mesh workers make them, weapons/mesh-recipes.js).
 *
 *   zombieGeometry(tier, level)   one continuous body per kind (walker, runner, sprinter, bloater), level 0 near, 1 far
 *   buildRig(tier)                its skeleton as Object3Ds: { root, bones [in BONES order], and each by name }
 *   bindPose(rig)                 puts a rig in the pose the body is modelled in
 *   BONES, SIZES, EYES_AT, SLOT, VARIANT
 *
 * Every kind is modelled at its own size (SIZES), never stretched when drawn. At rest (all angles 0) the arms and legs
 * hang straight down and the zombie faces -Z; it is modelled with the arms half raised, between hanging and reaching,
 * so the shoulders keep their shape in both.
 *
 * Each vertex carries, for material.js:
 *   zA  x colour slot (SLOT)   y roughness   z occlusion   w blood (0-1)
 *   zB  x variant (VARIANT; 0 always shows)   y cloth 0, skin 1, smooth 2   z raw flesh (0-1)   w torso (where a hi-vis vest sits)
 *   skinIndex, skinWeight
 */
import * as THREE from 'three';
import { SDF, meshSDF } from '../weapons/sdf.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const BONES = ['pelvis', 'spine', 'chest', 'head', 'jaw', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'hipL', 'knL', 'ftL', 'hipR', 'knR', 'ftR'];
const B = Object.fromEntries(BONES.map((k, i) => [k, i]));
export const SLOT = { shirt: 0, pants: 1, skin: 2, boot: 3, hair: 4, teeth: 5, mouth: 6, sac: 7, eye: 8, hat: 9 };
/** Parts only some zombies have: a zombie's mask has bit (n - 1) set for those it shows. */
export const VARIANT = { short: 1, long: 2, hat: 3 };

/** Heights of the leg's parts, shared by all: hip joint at 0.93. */
export const HIP = 0.93, THIGH = 0.43, SHIN = 0.41, ANKLE = 0.09, UPPER = 0.29, FORE = 0.25;
/**
 * By tier, in metres at scale 1: sh, hip: the joints' distance from the middle; w, d: the torso's width and depth;
 * arm: radii at the shoulder, elbow, wrist; leg: at the hip, knee, ankle; hand: its size.
 */
export const SIZES = [
  { sh: 0.188, hip: 0.094, w: 1, d: 1, arm: [0.055, 0.041, 0.028], leg: [0.086, 0.058, 0.042], hand: 1 },
  { sh: 0.158, hip: 0.08, w: 0.82, d: 0.84, arm: [0.041, 0.031, 0.022], leg: [0.068, 0.047, 0.034], hand: 0.98 },
  { sh: 0.15, hip: 0.074, w: 0.76, d: 0.8, arm: [0.034, 0.026, 0.0185], leg: [0.056, 0.039, 0.028], hand: 1.08 },
  { sh: 0.285, hip: 0.135, w: 1.5, d: 1.55, arm: [0.088, 0.066, 0.043], leg: [0.128, 0.086, 0.058], hand: 1.15 }
];
/** The eyes, in the head bone's space. */
export const EYES_AT = [-0.031, 0.031].map((x) => V(x, 0.147, -0.079));

export function buildRig(tier) {
  const S = SIZES[tier], r = { root: new THREE.Object3D() };
  const node = (name, parent, x, y, z, order = 'XYZ') => { const o = r[name] = new THREE.Object3D(); o.position.set(x, y, z); o.rotation.order = order; r[parent].add(o); };
  node('pelvis', 'root', 0, HIP, 0, 'YXZ');
  node('spine', 'pelvis', 0, 0.13, 0);
  node('chest', 'spine', 0, 0.17, 0.005);
  node('head', 'chest', 0, tier === 3 ? 0.2 : 0.275, tier === 3 ? -0.1 : -0.012);
  node('jaw', 'head', 0, 0.1, -0.005);
  for (const [k, x] of [['L', -1], ['R', 1]]) {
    node('sh' + k, 'chest', x * S.sh, 0.21, 0);
    node('el' + k, 'sh' + k, 0, -UPPER, 0);
    node('ha' + k, 'el' + k, 0, -FORE, 0);
    node('hip' + k, 'pelvis', x * S.hip, 0, 0, 'ZYX');
    node('kn' + k, 'hip' + k, 0, -THIGH, 0);
    node('ft' + k, 'kn' + k, 0, -SHIN, 0);
  }
  r.bones = BONES.map((k) => r[k]);
  return r;
}
export function bindPose(r) {
  r.bones.forEach((o) => o.rotation.set(0, 0, 0));
  for (const [k, x] of [['L', -1], ['R', 1]]) {
    r['sh' + k].rotation.set(0.7, 0, x * 0.3);
    r['el' + k].rotation.x = 0.35;
    r['hip' + k].rotation.x = 0.06; r['kn' + k].rotation.x = -0.1; r['ft' + k].rotation.x = 0.04;
  }
  r.root.updateMatrixWorld(true);
  return r;
}

const smin = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * 0.25; };
/** a with b cut out of it, the edge rounded by k. */
const carve = (a, b, k) => -smin(-a, b, k);
/** A torn edge: how far (metres) it wanders, round the angle a. */
const torn = (a, s) => 0.016 * Math.sin(a * 3 + s) + 0.013 * Math.sin(a * 7 + s * 2.3) + 0.01 * Math.sin(a * 13 + s * 5.1);

export function zombieGeometry(tier, level) {
  const S = SIZES[tier], far = level === 1, rig = bindPose(buildRig(tier));
  const at = (name, x = 0, y = 0, z = 0) => V(x, y, z).applyMatrix4(rig[name].matrixWorld);
  const step = (near, away) => (far ? away : near), H = tier === 3 ? step(0.028, 0.05) : step(0.0235, 0.044);
  const sides = ['L', 'R'].map((k, i) => ({
    k, x: i ? 1 : -1, sh: at('sh' + k), el: at('el' + k), wr: at('ha' + k), hip: at('hip' + k), kn: at('kn' + k), an: at('ft' + k)
  }));

  // ---- the naked body: torso, arms and legs, each a shape of its own ----
  const torso = new SDF(), w = S.w, d = S.d;
  if (tier === 3) {
    torso.ellipsoid(V(0, 0.95, 0.01), V(0.225, 0.14, 0.19), { k: 0.08 });
    torso.ellipsoid(V(0, 1.09, -0.095), V(0.285, 0.245, 0.27), { k: 0.1 });            // the belly
    torso.ellipsoid(V(0, 1.03, -0.13), V(0.25, 0.15, 0.24), { k: 0.06 });              // hanging over the belt
    torso.ellipsoid(V(0, 1.31, 0.01), V(0.25, 0.2, 0.175), { k: 0.09 });
    torso.ellipsoid(V(0, 1.38, 0.085), V(0.19, 0.12, 0.12), { k: 0.06 });              // a hump of swollen back
    for (const x of [-1, 1]) torso.ellipsoid(V(x * 0.115, 1.285, -0.13), V(0.105, 0.085, 0.085), { k: 0.035 });
    torso.cone(V(-0.2, 1.43, 0), V(0.2, 1.43, 0), 0.088, 0.088, { k: 0.08 });
    torso.ellipsoid(V(0, 1.465, 0.055), V(0.17, 0.115, 0.1), { k: 0.07 });               // no neck: the shoulders slope up to the head
  } else {
    const thin = tier === 0 ? 1 : tier === 1 ? 0.9 : 0.8;                               // the waist
    torso.ellipsoid(V(0, 0.95, 0.004), V(0.158 * w, 0.115, 0.112 * d), { k: 0.05 });
    torso.ellipsoid(V(0, 1.1, 0.006), V(0.14 * w * thin, 0.17, 0.1 * d * thin), { k: 0.07 });
    torso.ellipsoid(V(0, 1.3, 0.004), V(0.158 * w, 0.185, 0.118 * d), { k: 0.06 });
    torso.ellipsoid(V(0, 1.37, 0.05 * d), V(0.13 * w, 0.12, 0.085 * d), { k: 0.06 });   // a rounded back
    torso.cone(V(-0.115 * w, 1.425, 0.004), V(0.115 * w, 1.425, 0.004), 0.05 * w + 0.004, 0.05 * w + 0.004, { k: 0.06 });
    for (const x of [-1, 1]) torso.cone(V(x * 0.025, 1.5, 0.022), V(x * 0.15 * w, 1.45, 0.008), 0.034, 0.026, { k: 0.05 });
  }
  const neck = S.w * 0.014 + (tier === 3 ? 0.058 : 0.036);
  torso.cone(V(0, 1.44, 0.02), V(0, tier === 3 ? 1.5 : 1.55, 0.004), neck + 0.012, neck, { k: 0.06 });
  const [a0, a1, a2] = S.arm, [l0, l1, l2] = S.leg;
  const arms = sides.map(({ sh, el, wr, x }) => {
    const s = new SDF();
    s.ellipsoid(sh.clone().add(V(-x * 0.008, 0.002, 0)), V(a0 * 1.02, a0 * 1.08, a0 * 1.02), { k: 0.04 });
    s.cone(sh, el, a0 * 0.92, a1, { k: 0.03 });
    s.ellipsoid(sh.clone().lerp(el, 0.5), V(a0 * 0.92, a0 * 1.5, a0 * 0.92), { k: 0.04, frame: new THREE.Matrix3().setFromMatrix4(rig[x < 0 ? 'shL' : 'shR'].matrixWorld) });
    s.cone(el, wr, a1 * 0.94, a2, { k: 0.02 });
    s.cone(el.clone().lerp(wr, 0.12), el.clone().lerp(wr, 0.42), a1 * 1.02, a1 * 0.92, { k: 0.03 });
    if (tier < 3) s.ellipsoid(el.clone().add(V(0, -0.004, 0.012)), V(a1 * 0.72, a1 * 0.8, a1 * 0.95), { k: 0.012 });   // a bony elbow
    return s;
  });
  const legs = sides.map(({ hip, kn, an, x }) => {
    const s = new SDF();
    s.cone(V(hip.x, 0.9, 0.004), kn, l0, l1, { k: 0.04 });
    s.ellipsoid(V(hip.x - x * 0.006, 0.915, 0.05 * d), V(l0 * 0.98, 0.095, l0 * 0.85), { k: 0.05 });
    s.cone(kn, an, l1 * 0.92, l2, { k: 0.025 });
    s.ellipsoid(kn.clone().lerp(an, 0.3).add(V(0, 0, l1 * 0.36)), V(l1 * 0.82, 0.105, l1 * 0.85), { k: 0.04 });
    s.ellipsoid(kn.clone().add(V(0, 0, -l1 * 0.3)), V(l1 * 0.72, l1 * 0.85, l1 * 0.72), { k: 0.012 });
    return s;
  });
  /** Metres down an arm, from the shoulder (UPPER is the elbow). */
  const _q = V(), dirs = sides.map(({ sh, el, wr }) => [el.clone().sub(sh).normalize(), wr.clone().sub(el).normalize()]);
  const down = (i, p) => { const f = _q.copy(p).sub(sides[i].el).dot(dirs[i][1]); return f > 0 ? UPPER + f : Math.min(UPPER, _q.copy(p).sub(sides[i].sh).dot(dirs[i][0])); };
  const round = (i, p) => Math.atan2(p.x - (sides[i].sh.x + sides[i].wr.x) / 2, p.y + p.z);

  // ---- shading: how close the rest of the body is, out along the normal ----
  const whole = (x, y, z) => Math.min(torso.dist(x, y, z), arms[0].dist(x, y, z), arms[1].dist(x, y, z), legs[0].dist(x, y, z), legs[1].dist(x, y, z));
  const shade = (p, n) => {
    let o = 0;
    for (const [t, k] of [[0.025, 0.45], [0.06, 0.33], [0.12, 0.22]]) o += k * Math.min(1, Math.max(0, (t - whole(p.x + n.x * t, p.y + n.y * t, p.z + n.z * t)) / t));
    return 1 - 0.55 * o;   // (light enough for an armpit that opens when an arm goes up)
  };

  // ---- bone weights ----
  const belly = tier === 3 ? 0.2 : 0.1 * w;
  const SEG = {
    pelvis: [V(0, 0.9, 0), V(0, 0.98, 0), belly], spine: [V(0, 1.07, 0), V(0, 1.17, 0), belly], chest: [V(0, 1.27, 0), V(0, 1.44, 0), belly], head: [V(0, 1.6, 0), V(0, 1.7, 0), 0.05]
  };
  sides.forEach(({ k, sh, el, wr, hip, kn, an }) => Object.assign(SEG, {
    ['sh' + k]: [sh, el, a1], ['el' + k]: [el, wr, a2 + 0.004], ['hip' + k]: [hip, kn, l0 * 0.8], ['kn' + k]: [kn, an, l1 * 0.8]
  }));
  const _ab = V(), _ap = V();
  const segment = (p, [a, b, r]) => {
    _ab.subVectors(b, a); _ap.subVectors(p, a);
    return _ap.addScaledVector(_ab, -Math.min(1, Math.max(0, _ap.dot(_ab) / _ab.lengthSq()))).length() - r;
  };
  const near = (names, soft = 0.022) => (p) => {
    const ds = names.map((n) => segment(p, SEG[n])), m = Math.min(...ds);
    return names.map((n, i) => [B[n], Math.exp(-(ds[i] - m) / soft)]);
  };
  const UP = near(['pelvis', 'spine', 'chest', 'shL', 'elL', 'shR', 'elR'], tier === 3 ? 0.035 : 0.024), LOW = near(['pelvis', 'spine', 'hipL', 'knL', 'hipR', 'knR']);

  // ---- collecting the parts ----
  const out = { pos: [], nor: [], a: [], b: [], si: [], sw: [], idx: [] };
  /** style: { slot, rough, kind, blood(p), flesh(p), torso, variant, ao }, each a number or a function of the point; m: its place. */
  const put = (geo, style, weights, m = null) => {
    const P = geo.attributes.position, N = geo.attributes.normal, base = out.pos.length / 3, p = V(), n = V(), l = V();
    const get = (k, or) => (typeof style[k] === 'function' ? style[k](l, p) : style[k] ?? or);
    for (let i = 0; i < P.count; i++) {
      l.fromBufferAttribute(P, i); p.copy(l); n.fromBufferAttribute(N, i);
      if (m) { p.applyMatrix4(m); n.transformDirection(m); }
      out.pos.push(p.x, p.y, p.z); out.nor.push(n.x, n.y, n.z);
      out.a.push(get('slot'), get('rough', 0.9), style.ao === undefined ? shade(p, n) : get('ao'), get('blood', 0));
      out.b.push(style.variant || 0, style.kind ?? 0, get('flesh', 0), get('torso', 0));
      const ws = (typeof weights === 'function' ? weights(m ? l : p) : weights).slice().sort((x, y) => y[1] - x[1]).slice(0, 4), sum = ws.reduce((t, x) => t + x[1], 0) || 1;
      for (let k = 0; k < 4; k++) { out.si.push(ws[k] ? ws[k][0] : 0); out.sw.push(ws[k] ? ws[k][1] / sum : 0); }
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) out.idx.push(base + geo.index.getX(i));
    else for (let i = 0; i < P.count; i++) out.idx.push(base + i);
  };
  const none = () => [0, 0, 0, 0, 0, 0, 0, 0];
  const skinOf = (dist, min, max, h) => meshSDF({ compile() {}, dist }, min, max, h, none);
  const p = V();
  const reach = Math.max(...sides.map((s) => s.wr.x)) + 0.08, ahead = Math.min(sides[0].wr.z, sides[1].wr.z) - 0.08;

  // ---- skin: the arms, and the torso where it shows ----
  // (metres down each arm where the sleeve ends, left then right: one is always torn off shorter)
  const sleeve = [[0.44, 0.23], [0.13, 0.2], [0, 0], [0, 0]][tier], bare = tier >= 2;
  const bones = (x, y, z) => {                                                         // ribs, collarbones and spine under thin skin
    if (tier === 3) {
      const roll = Math.exp(-(((y - 1.2) / 0.03) ** 2)) + 0.8 * Math.exp(-(((y - 0.955) / 0.03) ** 2));
      return roll * 0.014 * ss(0.12, -0.05, z);
    }
    const k = tier === 2 ? 1 : 0.8, cage = ss(1.13, 1.18, y) * ss(1.42, 1.36, y) * ss(0.03, 0.07, Math.abs(x));
    const arch = ss(0.085 + 0.02 * k, 0.03, Math.abs(x)) * ss(0.02, -0.03, z) * ss(1.24, 1.13, y) * ss(0.98, 1.06, y);
    const rib = 0.0062 * k * cage * Math.cos((y + Math.abs(x) * (z < 0 ? 0.55 : -0.3)) * Math.PI * 2 / 0.041);
    const back = z > 0.02 ? -0.006 * k * Math.exp(-((x / 0.014) ** 2)) * (0.5 + 0.5 * Math.cos(y * Math.PI * 2 / 0.042)) * ss(1.5, 1.4, y) : 0;
    return rib + 0.017 * k * arch + back;
  };
  const skinDist = (x, y, z) => {
    let dist = 1e3;
    p.set(x, y, z);
    if (tier === 0) {
      for (let i = 0; i < 2; i++) { const s = arms[i].dist(x, y, z); if (s < dist) dist = Math.min(dist, Math.max(s, sleeve[i] - 0.05 - down(i, p))); }
      return dist;
    }
    dist = Math.min(arms[0].dist(x, y, z), arms[1].dist(x, y, z));
    dist = smin(torso.dist(x, y, z) + bones(x, y, z), dist, 0.045);
    return Math.max(dist, 0.93 + (tier === 3 ? z * 0.4 : 0) - y, y - 1.52);
  };
  const handsOn = (q) => ss(0.36, 0.56, Math.max(down(0, q) * (q.x < 0 ? 1 : 0), down(1, q) * (q.x > 0 ? 1 : 0)));
  put(skinOf(skinDist, V(-reach, 0.9, ahead - (tier === 3 ? 0.12 : 0)), V(reach, 1.6, 0.3), H * (tier === 3 || far ? 1 : 0.76)), {
    slot: SLOT.skin, rough: 0.62, kind: 1, blood: (q) => 0.75 * handsOn(q) + (tier === 3 ? 0 : 0.22 * ss(1.35, 1.5, q.y) * ss(0, -0.08, q.z)), torso: 0
  }, bare || tier === 1 ? near(['pelvis', 'spine', 'chest', 'shL', 'elL', 'shR', 'elR'], tier === 3 ? 0.035 : 0.024) : near(['shL', 'elL', 'shR', 'elR'], 0.016));

  // ---- the shirt, with torn sleeves and hem ----
  if (!bare) {
    const hem = tier === 0 ? 0.9 : 1.13;
    const fold = (x, y, z) => {
      const a = Math.atan2(x, -z), waist = ss(1.22, 1.02, y);
      return 0.005 * waist * Math.sin(y * 62 + 3 * Math.sin(a * 2 + 1)) + 0.0032 * Math.sin((x * 0.7 + y) * 62 + 2 * Math.sin(z * 26)) * ss(0.05, 0.14, Math.abs(x));
    };
    const shirt = (x, y, z) => {
      p.set(x, y, z);
      let dist = torso.dist(x, y, z) - (tier === 0 ? 0.017 : 0.011) - (tier === 0 ? 0.012 * ss(1.1, 0.92, y) : 0);
      for (let i = 0; i < 2; i++) {
        const s = arms[i].dist(x, y, z) - 0.013;
        if (s > dist + 0.06 && s > 0.06) continue;
        const l = down(i, p), a = round(i, p);
        dist = smin(dist, Math.max(s - 0.007 * ss(sleeve[i] - 0.1, sleeve[i], l) + 0.003 * Math.sin(l * 95 + 3 * Math.sin(a * 2)), l - sleeve[i] - torn(a, i * 2 + tier)), 0.03);
      }
      const a = Math.atan2(x, -z);
      dist = Math.max(dist + fold(x, y, z), hem + 1.35 * torn(a, 1.7 + tier) - y, y - 1.515 - z * 0.35);
      return dist;
    };
    put(skinOf(shirt, V(-reach, hem - 0.08, ahead), V(reach, 1.6, 0.28), H), {
      slot: SLOT.shirt, rough: 0.92, kind: 0, torso: (q) => (tier ? 0 : ss(-0.012, 0.012, Math.min(arms[0].dist(q.x, q.y, q.z), arms[1].dist(q.x, q.y, q.z)) - torso.dist(q.x, q.y, q.z) + 0.012)),
      blood: (q) => 0.55 * ss(1.28, 1.5, q.y) * ss(0.02, -0.08, q.z) + 0.3 * ss(sleeve[0] - 0.08, sleeve[0], down(q.x < 0 ? 0 : 1, q))
    }, UP);
  }

  // ---- trousers, torn off at different heights, and the shins below them ----
  const cut = [[0.17, 0.3], [0.33, 0.21], [0.47, 0.36], [0.4, 0.31]][tier], loose = [0.015, 0.012, 0.012, 0.014][tier];
  const trousers = (x, y, z) => {
    let dist = y > 0.8 ? torso.dist(x, y, z) - loose * 0.6 : 1e3;
    for (let i = 0; i < 2; i++) {
      const s = legs[i].dist(x, y, z), a = Math.atan2(x - sides[i].kn.x, z), wide = loose * (1 + 0.7 * ss(0.55, 0.2, y));
      const knee = Math.exp(-(((y - 0.5) / 0.08) ** 2)), low = ss(cut[i] + 0.16, cut[i], y);
      const folds = (0.0055 * knee + 0.0045 * low) * Math.sin(y * 105 + 3 * Math.sin(a * 1.5 + i)) + 0.0045 * Math.sin(y * 31 + a * 2 + i * 2) * Math.sin(y * 13 + a);
      dist = smin(dist, Math.max(s - wide + folds, cut[i] + 1.3 * torn(a, i * 3 + tier * 1.3) - y), 0.03);
    }
    return Math.max(dist, y - (tier === 3 ? 0.975 + z * 0.4 : 1.0));
  };
  put(skinOf(trousers, V(-0.34, Math.min(...cut) - 0.07, -0.42), V(0.34, 1.06, 0.28), H), { slot: SLOT.pants, rough: 0.94, kind: 0, blood: (q) => 0.22 * ss(0.5, 0.25, q.y) }, LOW);
  const barefoot = tier === 2;
  put(skinOf((x, y, z) => { const i = x < 0 ? 0 : 1; return Math.max(legs[i].dist(x, y, z), y - cut[i] - 0.06, (barefoot ? 0.07 : 0.1) - y); }, V(-0.26, 0.04, -0.14), V(0.26, Math.max(...cut) + 0.09, 0.2), H * 0.9), {
    slot: SLOT.skin, rough: 0.62, kind: 1, blood: (q) => 0.35 * ss(cut[q.x < 0 ? 0 : 1] - 0.1, cut[q.x < 0 ? 0 : 1], q.y)
  }, near(['hipL', 'knL', 'hipR', 'knR'], 0.02));

  // ---- feet (in the ankle's space: the ground is ANKLE below) ----
  for (const { k, x } of sides) {
    const s = new SDF(), g = tier === 3 ? 1.22 : barefoot ? 0.8 : tier === 1 ? 0.9 : 1, q = (a, b, c) => V(x * a * g, b, c * (barefoot ? 1 : Math.min(g, 1.08)));
    if (!barefoot) s.cone(q(0, tier === 1 ? 0.025 : 0.085, 0.004), q(0, 0, 0.004), l2 + 0.014, l2 + 0.01, { k: 0.02 });
    else s.cone(q(0, 0.02, 0.0), q(0, -0.03, 0.004), l2, l2 * 1.05, { k: 0.02 });
    s.ellipsoid(q(0, -0.046, 0.03), V(0.037 * g, 0.045, 0.045), { k: 0.025 });
    s.cone(q(0, -0.012, -0.02), q(0.003, -0.05, -0.105), 0.04 * g, 0.03 * g, { k: 0.025 });
    s.ellipsoid(q(0.004, -0.056, -0.14), V(0.044 * g, barefoot ? 0.02 : 0.034, 0.056), { k: 0.02 });
    if (barefoot && !far) for (let i = 0; i < 5; i++) s.cone(q(-0.034 + i * 0.019, -0.066, -0.165 + i * i * 0.0022), q(-0.036 + i * 0.021, -0.074, -0.205 + i * 0.011), 0.0115 - i * 0.0008, 0.0085, { k: 0.008 });
    const foot = skinOf((a, b, c) => Math.max(s.dist(a, b, c), -ANKLE + 0.002 - b), V(-0.09, -0.1, -0.24), V(0.09, 0.16, 0.1), step(barefoot ? 0.0105 : 0.0175, 0.032));
    const m = new THREE.Matrix4().makeRotationY(-x * 0.13).setPosition(sides[x < 0 ? 0 : 1].an.x, ANKLE, sides[x < 0 ? 0 : 1].an.z);
    put(foot, { slot: barefoot ? SLOT.skin : SLOT.boot, rough: barefoot ? 0.65 : 0.7, kind: barefoot ? 1 : 2, ao: (l) => 0.45 + 0.55 * ss(-0.09, -0.02, l.y), blood: barefoot ? 0.45 : 0.15 },
      (l) => { const t = ss(0.055, -0.005, l.y); return [[B['ft' + k], t], [B['kn' + k], 1 - t]]; }, m);
  }

  // ---- hands (in the wrist's space: fingers down, the palm to +Z) ----
  for (const { k, x } of sides) {
    const s = new SDF(), g = S.hand, fat = tier === 3 ? 1.35 : tier === 2 ? 0.86 : 1, more = far ? 0.006 : 0.001;
    s.cone(V(0, 0.02, 0), V(0, -0.03, 0), a2 * 0.98 + more, a2 * 1.02 + more, { k: 0.02 });
    s.ellipsoid(V(0, -0.052 * g, 0), V(0.039 * fat, 0.047 * g, 0.0165 * fat + more), { k: 0.022 });
    const tips = [];
    for (let i = 0; i < 4; i++) {
      // each finger hooked a little differently, like a claw
      const fx = x * (-0.0285 + i * 0.019) * fat, len = [0.036, 0.041, 0.038, 0.029][i] * g, curl = [0.5, 0.75, 0.45, 0.9][i], spread = x * (-0.16 + i * 0.11);
      const a = V(fx, -0.086 * g + Math.abs(i - 1.3) * 0.004, 0), b = a.clone().add(V(Math.sin(spread) * len, -Math.cos(curl * 0.5) * len, Math.sin(curl * 0.5) * len));
      const c = b.clone().add(V(Math.sin(spread) * len * 0.8, -Math.cos(curl * 1.5) * len * 0.9, Math.sin(curl * 1.5) * len * 0.9));
      s.cone(a, b, 0.0098 * fat + more, 0.0082 * fat + more, { k: 0.012 }); s.cone(b, c, 0.0084 * fat + more, 0.0052 * fat + more, { k: 0.004 });
      tips.push(c);
    }
    const t0 = V(-x * 0.024 * fat, -0.028, 0.006), t1 = V(-x * 0.055 * fat, -0.062 * g, 0.024), t2 = V(-x * 0.059 * fat, -0.094 * g, 0.036);
    s.cone(t0, t1, 0.0145 * fat + more, 0.0102 * fat + more, { k: 0.015 }); s.cone(t1, t2, 0.0098 * fat + more, 0.0062 * fat + more, { k: 0.004 });
    tips.push(t2);
    const nail = (l) => Math.max(...tips.map((c) => ss(0.016, 0.007, l.distanceTo(c))));
    put(skinOf((a, b, c) => s.dist(a, b, c), V(-0.1, -0.21, -0.05), V(0.1, 0.05, 0.12), step(0.0084, 0.0185)), {
      slot: SLOT.skin, rough: 0.55, kind: 1, ao: (l) => 0.62 + 0.38 * ss(0.03, -0.01, l.z), blood: (l) => 0.55 + 0.3 * ss(-0.05, -0.13, l.y), flesh: (l) => 0.7 * nail(l)
    }, (l) => { const t = ss(0.022, -0.018, l.y); return [[B['ha' + k], t], [B['el' + k], 1 - t]]; }, rig['ha' + k].matrixWorld);
  }

  // ---- the head (in its bone's space) ----
  const lean = [0, 0.5, 1, 0][tier], fat = tier === 3 ? 1 : 0, head = new SDF(), E = EYES_AT[1];
  head.ellipsoid(V(0, 0.187, 0.02), V(0.0755 + fat * 0.004, 0.088, 0.096), { k: 0.03 });
  head.ellipsoid(V(0, 0.118, -0.028), V(0.054 + fat * 0.016 - lean * 0.004, 0.078, 0.058), { k: 0.03 });
  if (fat) { head.ellipsoid(V(0, 0.035, -0.025), V(0.078, 0.045, 0.07), { k: 0.03 }); }                                  // a swollen throat
  for (const x of [-1, 1]) {
    head.cone(V(x * 0.058, 0.128, -0.02), V(x * 0.036, 0.118, -0.072), 0.0125, 0.0135, { k: 0.018 });                  // cheekbones
    head.cone(V(x * 0.008, 0.169, -0.084), V(x * 0.047, 0.171, -0.062), 0.0115, 0.0105, { k: 0.014 });                // brow
    head.cone(V(x * 0.053, 0.1, 0.004), V(x * 0.018, 0.046, -0.07), 0.0135 + fat * 0.01, 0.0125, { k: 0.018 });         // jaw
    head.cone(V(x * 0.07, 0.158, 0.006), V(x * 0.075, 0.12, 0.004), 0.012, 0.007, { k: 0.006 });                       // ears
  }
  head.ellipsoid(V(0, 0.045, -0.076), V(0.021, 0.015, 0.014), { k: 0.018 });                                            // chin
  head.cone(V(0, 0.156, -0.086), V(0, 0.122, tier === 2 ? -0.092 : -0.107), 0.0068, 0.0098, { k: 0.012 });               // nose
  head.cone(V(0, -0.1, fat ? 0.12 : 0.02), V(0, 0.07, fat ? 0.04 : 0.014), neck + 0.004, neck - 0.002, { k: 0.028 });
  if (!fat) for (const x of [-1, 1]) head.cone(V(x * 0.022, -0.09, -0.012), V(x * 0.044, 0.085, 0.014), 0.0085, 0.008, { k: 0.012 });   // cords of the neck
  const sockets = new SDF(), hollow = new SDF(), mouth = new SDF();
  for (const x of [-1, 1]) {
    sockets.ellipsoid(V(x * E.x, E.y, -0.09), V(0.0205, 0.0165, 0.02), { k: 0.004 });
    hollow.ellipsoid(V(x * 0.06, 0.084, -0.05), V(0.017 + lean * 0.004, 0.026, 0.03), { k: 0.004 });
    hollow.ellipsoid(V(x * 0.081, 0.182, -0.04), V(0.013, 0.026, 0.028), { k: 0.004 });
  }
  if (tier > 0 && !fat) sockets.ellipsoid(V(0, 0.121, -0.106), V(0.0085, 0.0125, 0.016), { k: 0.003 });                  // the nose is gone
  mouth.ellipsoid(V(0, 0.08, -0.088), V(0.03 + lean * 0.004, 0.0185 + lean * 0.003, 0.04), { k: 0.004 });
  mouth.ellipsoid(V(0.021, 0.083, -0.078), V(0.024, 0.011, 0.024), { k: 0.01 });                                        // torn open at one corner
  const headDist = (x, y, z) => carve(carve(carve(head.dist(x, y, z), hollow.dist(x, y, z), 0.03), sockets.dist(x, y, z), 0.008), mouth.dist(x, y, z), 0.006);
  const headAt = rig.head.matrixWorld;
  const jawed = (l) => {                                                                                                // what the jaw takes with it
    const j = ss(0.094, 0.07, l.y + Math.max(0, l.z + 0.05) * 0.3) * ss(0.008, -0.034, l.z) * ss(-0.03, 0.02, l.y - l.z * 0.35);
    const nk = ss(0.01, -0.085, l.y);
    return [[B.jaw, j * (1 - nk)], [B.head, (1 - j) * (1 - nk)], [B.chest, nk]];
  };
  const inMouth = (l) => ss(0.004, -0.002, mouth.dist(l.x, l.y, l.z)), inEye = (l) => ss(0.004, -0.001, sockets.dist(l.x, l.y, l.z));
  put(skinOf(headDist, V(-0.115, -0.11, -0.14), V(0.115, 0.3, 0.14), step(0.0088, 0.02)), {
    slot: SLOT.skin, rough: 0.58, kind: 1, ao: (l) => (1 - 0.7 * inEye(l)) * (1 - 0.45 * ss(0.01, -0.004, hollow.dist(l.x, l.y, l.z))) * (1 - 0.35 * ss(0.03, -0.06, l.y)),
    flesh: (l) => Math.max(inMouth(l), 0.55 * inEye(l), tier > 0 && !fat ? 0.8 * ss(0.022, 0.008, l.distanceTo(_q.set(0, 0.121, -0.1))) : 0),
    blood: (l) => 0.95 * ss(0.03, 0.002, mouth.dist(l.x, l.y, l.z)) + (fat ? 0.2 : 0.7) * ss(0.05, 0.0, l.y) * ss(0.0, -0.03, l.z)
  }, jawed, headAt);
  // eyes and teeth
  for (const e of EYES_AT) put(new THREE.IcosahedronGeometry(0.0155, far ? 1 : 2).translate(e.x, e.y, e.z), { slot: SLOT.eye, rough: 0.3, kind: 2, ao: 1 }, [[B.head, 1]], headAt);
  const teeth = far ? 3 : 8;
  for (let i = 0; i < teeth; i++) for (const up of [1, 0]) {
    if (!far && (i * 5 + up * 3) % 11 === 4) continue;                                                                   // a few are missing
    const a = (i + 0.5) / teeth * 2.1 - 1.05, wide = far ? 0.016 : 0.0068, tall = (far ? 0.011 : 0.0105 + ((i * 7 + up) % 3) * 0.0016);
    const t = new THREE.BoxGeometry(wide, tall, 0.005);
    if (!far) { const P = t.attributes.position; for (let j = 0; j < P.count; j++) if ((P.getY(j) < 0) === (up === 1)) { P.setX(j, P.getX(j) * 0.55); P.setZ(j, P.getZ(j) * 0.5); } }
    t.rotateY(-a); t.translate(Math.sin(a) * 0.0265, up ? 0.0925 : 0.0665, -0.058 - Math.cos(a) * 0.0265 + (up ? 0 : 0.003));
    put(t, { slot: SLOT.teeth, rough: 0.4, kind: 2, ao: up ? 0.8 : 0.65, blood: 0.35 }, [[up ? B.head : B.jaw, 1]], headAt);
  }

  // ---- what only some of them have: patchy short hair, long strands, a hard hat ----
  if (tier < 3) {
    const onHead = [[B.head, 1]];
    const line = (x, y, z) => 0.232 - 0.02 * Math.cos(x * 28) - ss(-0.06, 0.05, z) * 0.105 - y;                          // the hairline, positive below it
    const patch = (x, y, z) => Math.sin(x * 71 + 2 * Math.sin(y * 47)) * Math.sin(z * 63 + 1.7 * Math.sin(x * 52)) - 0.9 + 0.35 * ss(0.26, 0.2, y);   // (balding lower down)
    const short = (x, y, z) => {
      const strands = 0.0035 * Math.sin(Math.atan2(x, 0.35 - y) * 60 + z * 40) + 0.002 * Math.sin(z * 210 + x * 90);
      return Math.max(head.dist(x, y, z) - 0.0065 + strands, line(x, y, z) + 0.006 * Math.sin(x * 160 + z * 90), patch(x, y, z) * 0.03, 0.1 - y);
    };
    put(skinOf(short, V(-0.1, 0.08, -0.11), V(0.1, 0.3, 0.14), step(0.0125, 0.024)), { slot: SLOT.hair, rough: 0.8, kind: 2, ao: (l) => 0.6 + 0.4 * ss(0.13, 0.24, l.y), variant: VARIANT.short }, onHead, headAt);
    if (tier > 0 || !far) {
      const n = far ? 11 : 27;
      for (let i = 0; i < n; i++) {
        const a = -2.35 + 4.7 * (i + 0.5) / n + Math.sin(i * 9.1) * 0.08, s = Math.sin(a), c = Math.cos(a), len = 0.17 + 0.075 * Math.sin(i * 5.3) ** 2;   // (0 is the back)
        const pts = [V(s * 0.022, 0.279, 0.02 + c * 0.03), V(s * 0.066, 0.246, 0.02 + c * 0.082), V(s * 0.083, 0.18, 0.02 + c * 0.102), V(s * (0.084 + 0.01 * Math.sin(i * 3)), 0.265 - len, 0.018 + c * 0.103)];
        const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), far ? 4 : 7, 1, far ? 3 : 4, false), P = geo.attributes.position, seg = far ? 4 : 7, ring = far ? 4 : 5;
        for (let j = 0; j < P.count; j++) {                                                                             // flat locks, thinning to a point
          const q = Math.floor(j / ring), mid = new THREE.CatmullRomCurve3(pts).getPointAt(q / seg), r = (far ? 0.017 : 0.0105) * (1 - 0.8 * (q / seg) ** 2);
          P.setXYZ(j, mid.x + (P.getX(j) - mid.x) * r, mid.y + (P.getY(j) - mid.y) * r, mid.z + (P.getZ(j) - mid.z) * r);
        }
        put(geo, { slot: SLOT.hair, rough: 0.55, kind: 2, ao: (l) => 0.55 + 0.45 * ss(0.1, 0.25, l.y), variant: VARIANT.long }, (l) => { const t = ss(0.0, 0.1, l.y); return [[B.head, t], [B.chest, 1 - t]]; }, headAt);
      }
    }
    if (tier === 0) {
      const hat = (x, y, z) => {
        const ridge = 0.006 * ss(0.022, 0.012, Math.abs(x)) * ss(0.21, 0.24, y), k = 1 / 0.104, u = V(x * k, (y - 0.2) / 0.097, (z - 0.012) / 0.124).length();
        const dome = Math.max((u - 1) * 0.1 - ridge, 0.2 - y), r = Math.hypot(x / 0.114, (z + 0.008) / (z < -0.008 ? 0.158 : 0.134));
        return smin(dome, Math.max((r - 1) * 0.12, Math.abs(y - 0.203 - (z < 0 ? z * 0.09 : 0)) - 0.0045), 0.008);
      };
      put(skinOf(hat, V(-0.14, 0.17, -0.19), V(0.14, 0.32, 0.16), step(0.013, 0.025)), { slot: SLOT.hat, rough: 0.45, kind: 2, ao: (l) => 0.75 + 0.25 * ss(0.2, 0.22, l.y), blood: 0.3, variant: VARIANT.hat }, onHead, headAt);
    }
  }

  // ---- a bloater's bile sacs, half sunk in its skin ----
  if (tier === 3) {
    const from = V(0, 1.18, -0.03);
    for (const [x, y, z, r] of [[0.5, 0.9, 1, 0.06], [-0.5, 0.2, 1, 0.075], [0.1, 1.5, 1, 0.05], [1, 0.35, 0.1, 0.055], [-1, -0.25, -0.2, 0.062], [0.45, -0.1, -1, 0.066], [-0.55, 0.35, -1, 0.054],
      [-0.75, 0.75, 0.4, 0.05], [0.1, 0.45, 1, 0.045], [-0.12, -0.42, -1, 0.042], [0.62, 0.32, -0.8, 0.036], [0.75, -0.3, 0.5, 0.05]]) {
      const dir = V(x, y, z).normalize(), c = from.clone();
      for (let i = 0; i < 40; i++) { const q = torso.dist(c.x, c.y, c.z); if (q > -0.002) break; c.addScaledVector(dir, Math.max(0.004, -q * 0.7)); }
      c.addScaledVector(dir, -r * 0.42);
      put(new THREE.IcosahedronGeometry(r, far ? 1 : 2).translate(c.x, c.y, c.z), { slot: SLOT.sac, rough: 0.2, kind: 2, ao: (q) => ss(-0.01, 0.03, torso.dist(q.x, q.y, q.z)) }, UP(c));
    }
  }

  const geo = new THREE.BufferGeometry(), count = out.pos.length / 3;
  const set = (k, a, n, T = Float32Array) => geo.setAttribute(k, new THREE.BufferAttribute(new T(a), n));
  set('position', out.pos, 3); set('normal', out.nor, 3); set('zA', out.a, 4); set('zB', out.b, 4); set('skinIndex', out.si, 4); set('skinWeight', out.sw, 4);
  geo.setIndex(new THREE.BufferAttribute(count > 65535 ? new Uint32Array(out.idx) : new Uint16Array(out.idx), 1));
  return geo;
}
