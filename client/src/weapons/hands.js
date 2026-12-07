/**
 * First-person hands and forearms (viewmodel only).
 *
 * Each gun's info.hands describes wrist position, palm and finger directions,
 * finger pose and elbow for both hands; addHands() builds and orients them.
 * poseArm() lays a forearm (sleeve) from a wrist to its elbow; Viewmodel calls it
 * every frame after moving the hands.
 *
 * The hand is a tactical glove: a rounded, tapered palm (wider at the knuckles)
 * with a leather heel and thumb pad, a thin knuckle guard, three capsule
 * segments a finger (their round ends close the joints at any curl), a two-
 * segment thumb, and a cuff with a strap. The forearm is a sleeve that stops a
 * little behind the wrist, with a hem, so the glove's cuff shows.
 *
 * underGrip() computes a support hand's spec from the handguard it holds (centre,
 * radius, which side the palm presses on), for the long guns' model files.
 *
 * Local frame of a hand: wrist at the origin, palm faces -X, fingers extend
 * along -Z and curl toward the palm (positive rotation about Y). side = +1 for
 * the right hand, -1 for the left (the thumb is on the +Y side of the right hand).
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { M } from './kit.js';

/** Fingers, index to little: root across the knuckles (y), segment lengths, radius. */
const FINGERS = [
  { y: 0.0265, len: [0.041, 0.025, 0.021], r: 0.0093 },
  { y: 0.0085, len: [0.046, 0.028, 0.022], r: 0.0096 },
  { y: -0.009, len: [0.043, 0.026, 0.021], r: 0.0091 },
  { y: -0.0255, len: [0.034, 0.021, 0.018], r: 0.0081 }
];
/**
 * Curl of each finger's three joints (radians) and the thumb's two, plus how far the
 * thumb swings across the palm (thumbIn) and how much the fingers fan (spread).
 */
const POSES = {
  trigger: { f: [[0.12, 0.35, 0.25], [1.2, 1.25, 0.85], [1.25, 1.3, 0.85], [1.3, 1.25, 0.85]], thumb: [0.45, 0.35], thumbIn: 0.6, spread: 0.03 },
  support: { f: [[0.95, 0.95, 0.6], [1.0, 1.0, 0.6], [1.05, 1.0, 0.6], [1.1, 1.0, 0.6]], thumb: [0.15, 0.1], thumbIn: 0.2, spread: 0.04 },
  wrap:    { f: [[1.15, 1.2, 0.75], [1.2, 1.25, 0.75], [1.25, 1.25, 0.75], [1.3, 1.25, 0.75]], thumb: [0.55, 0.4], thumbIn: 0.7, spread: 0.0 },
  fist:    { f: [[1.4, 1.5, 0.95], [1.45, 1.5, 0.95], [1.45, 1.5, 0.95], [1.45, 1.45, 0.95]], thumb: [0.7, 0.55], thumbIn: 1.0, spread: 0.0 }
};

/**
 * Rounded box (a superellipsoid), half sizes hx, hy, hz, its poles on the Z axis (the ends
 * hidden by the cuff and the fingers). taper scales y at +Z (the wrist end) against -Z.
 */
function roundBox(key, hx, hy, hz, taper = 1, e = 0.42) {
  return Assets.getGeo(`hand_rb_${key}`, () => {
    const g = new THREE.SphereGeometry(1, 20, 14);
    g.rotateX(Math.PI / 2);
    const p = g.attributes.position;
    const f = (v) => Math.sign(v) * Math.pow(Math.abs(v), e);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const w = 1 + (taper - 1) * (z + 1) / 2;
      p.setXYZ(i, f(x) * hx, f(y) * hy * w, f(z) * hz);
    }
    g.computeVertexNormals();
    return g;
  });
}

/** Capsule from the origin along -Z: radius r0 at the root, r1 at the tip, L between the centres. */
function capsule(r0, r1, L, flat = 0.9) {
  return Assets.getGeo(`hand_cap_${r0}_${r1}_${L}`, () => {
    const pts = [];
    for (let k = 0; k <= 5; k++) { const a = -Math.PI / 2 + (k / 5) * Math.PI / 2; pts.push(new THREE.Vector2(r0 * Math.cos(a), r0 * Math.sin(a))); }
    for (let k = 0; k <= 5; k++) { const a = (k / 5) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(1e-4, r1 * Math.cos(a)), L + r1 * Math.sin(a))); }
    const g = new THREE.LatheGeometry(pts, 12);
    g.rotateX(-Math.PI / 2);
    g.scale(flat, 1, 1);   // fingers are a little flatter than they are wide
    return g;
  });
}

const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };

/**
 * A gloved hand in pose poseName (POSES); side +1 right, -1 left; watch on the left wrist.
 * The fingers never move once posed, so each hand is merged into one mesh per material, once per
 * pose, and cloned (the clones share the geometry).
 */
const handCache = new Map();
function makeHand(side, poseName, watch = false) {
  const key = `${side}|${poseName}|${watch}`;
  if (!handCache.has(key)) handCache.set(key, Assets.bakeGroup(buildHand(side, poseName, watch), false));
  return handCache.get(key).clone();
}

function buildHand(side, poseName, watch) {
  const pose = POSES[poseName] || POSES.wrap;
  const hand = new THREE.Group();
  // Palm: tapered from the wrist (narrow) to the knuckles, the leather heel and thumb pad on the palm side
  hand.add(mesh(roundBox('palm', 0.0158, 0.0425, 0.047, 0.8), M.glove, 0, 0, -0.047));
  hand.add(mesh(roundBox('heel', 0.008, 0.034, 0.03, 0.9), M.glovePalm, -0.0105, -side * 0.004, -0.04));
  hand.add(mesh(roundBox('thenar', 0.0125, 0.017, 0.027, 1), M.glovePalm, -0.009, side * 0.022, -0.026));
  // Back of the hand: a thin padded panel and the knuckle guard across the finger roots
  hand.add(mesh(roundBox('panel', 0.004, 0.022, 0.016, 1.1), M.knuckle, 0.0135, 0, -0.054));
  hand.add(mesh(roundBox('guard', 0.0065, 0.041, 0.0105, 1), M.knuckle, 0.0115, 0, -0.084));
  // Cuff and its strap round the wrist
  // (rounded at the back: where the forearm leaves at an angle, the cuff reads as a wrist, not a disc)
  hand.add(mesh(roundBox('cuff', 0.0262, 0.031, 0.032, 1, 0.55), M.glove, 0, 0, 0.01));
  hand.add(mesh(roundBox('strap', 0.0278, 0.0328, 0.0085, 1, 0.3), M.cuff, 0, 0, 0.016));
  if (watch) {
    hand.add(mesh(roundBox('watch', 0.006, 0.017, 0.016, 1, 0.5), M.watch, 0.029, 0, 0.034));
    const face = mesh(Assets.getGeo('watchface', () => new THREE.CircleGeometry(0.0115, 16)), M.watchFace, 0.0352, 0, 0.034);
    face.rotation.y = Math.PI / 2; hand.add(face);
  }
  // Fingers: three segments, each a capsule whose round root fills the joint
  FINGERS.forEach((fd, i) => {
    const curls = pose.f[i];
    let parent = new THREE.Group();
    parent.position.set(-0.002, side * fd.y, -0.088);
    parent.rotation.x = -side * (i - 1.5) * pose.spread;   // fan
    hand.add(parent);
    for (let s = 0; s < 3; s++) {
      const joint = s === 0 ? parent : new THREE.Group();
      if (s > 0) { joint.position.set(0, 0, -fd.len[s - 1]); parent.add(joint); }
      joint.rotation.y = curls[s];
      const r0 = fd.r * (1 - s * 0.07), r1 = fd.r * (1 - (s + 1) * 0.07);
      joint.add(new THREE.Mesh(capsule(+r0.toFixed(4), +r1.toFixed(4), fd.len[s]), s === 2 ? M.glovePalm : M.glove));
      parent = joint;
    }
  });
  // Thumb: from the heel of the hand, forward and across the palm by thumbIn
  const tRoot = new THREE.Group();
  tRoot.position.set(-0.01, side * 0.03, -0.024);
  tRoot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-0.3 - 0.3 * pose.thumbIn, side * (0.6 - 0.25 * pose.thumbIn), -0.75).normalize());
  hand.add(tRoot);
  let tp = tRoot;
  [[0.036, 0.0112, 0.0104], [0.028, 0.0104, 0.0092]].forEach(([L, r0, r1], s) => {
    const j = s === 0 ? tp : new THREE.Group();
    if (s > 0) { j.position.set(0, 0, -0.036); tp.add(j); }
    j.rotation.y = pose.thumb[s];
    j.add(new THREE.Mesh(capsule(r0, r1, L), s === 1 ? M.glovePalm : M.glove));
    tp = j;
  });
  return hand;
}

const _bx = new THREE.Vector3(), _by = new THREE.Vector3(), _bz = new THREE.Vector3(), _bm = new THREE.Matrix4();
/** Orient a hand from world-space palm-normal and finger directions. */
function orientHand(hand, palm, fingers) {
  _bx.set(-palm[0], -palm[1], -palm[2]).normalize();
  _bz.set(-fingers[0], -fingers[1], -fingers[2]);
  _bz.addScaledVector(_bx, -_bz.dot(_bx)).normalize();
  _by.crossVectors(_bz, _bx);
  _bm.makeBasis(_bx, _by, _bz);
  hand.quaternion.setFromRotationMatrix(_bm);
}

/** Sleeve: a unit cylinder (radius 0.048 at the elbow, 0.037 at the wrist end) with a hem ring at the wrist end. */
function makeArm() {
  const arm = new THREE.Group();
  arm.add(new THREE.Mesh(Assets.getGeo('vm_sleeve', () => new THREE.CylinderGeometry(0.048, 0.037, 1, 16, 1, true)), M.sleeve));
  const hem = new THREE.Mesh(Assets.getGeo('vm_hem', () => new THREE.CylinderGeometry(0.0395, 0.0395, 0.018, 16)), M.sleeve);
  arm.add(hem);
  arm.userData.hem = hem;
  return arm;
}

const SLEEVE_GAP = 0.032;   // the sleeve stops this far behind the wrist, so the glove's cuff shows
const _a = new THREE.Vector3(), _d = new THREE.Vector3();
/** Lay a forearm from the wrist (a hand's position) to its elbow. */
export function poseArm(arm, wrist, elbow) {
  _d.subVectors(elbow, wrist);
  const full = _d.length(), L = Math.max(0.02, full - SLEEVE_GAP);
  _a.copy(wrist).addScaledVector(_d, SLEEVE_GAP / Math.max(full, 1e-5));
  Assets.placeLimb(arm, _a, elbow);
  const hem = arm.userData.hem;
  hem.scale.y = 1 / L;
  hem.position.y = -0.5 + 0.008 / L;
}

const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
/**
 * Support hand on a round handguard: centre [x, y, z] (z where the palm sits), radius r (out to the
 * glove's palm). o.dir is the side the palm presses on in the x-y plane (default the left side, a
 * little low). The fingers leave the palm down and forward (o.fwd, radians from straight down the
 * side toward the muzzle) so their curl wraps under the barrel, the thumb lies forward over the top,
 * and the back of the hand faces the camera. o.elbowDir and o.reach place the forearm.
 * Returns { pose, pos, palm, fingers, elbow }.
 */
export function underGrip(centre, r, o = {}) {
  const d = norm(o.dir || [-0.82, -0.57]);
  const palm = [-d[0], -d[1], 0];
  const fwd = o.fwd ?? 0.8;
  const f = norm([-d[1] * Math.cos(fwd), d[0] * Math.cos(fwd), -Math.sin(fwd)]);
  const bx = new THREE.Vector3(d[0], d[1], 0);
  const bz = new THREE.Vector3(-f[0], -f[1], -f[2]);
  // the palm's face is 0.017 inside the hand's mid-plane, its middle 0.047 ahead of the wrist
  const contact = new THREE.Vector3(centre[0] + d[0] * r, centre[1] + d[1] * r, centre[2]);
  const wrist = contact.clone().addScaledVector(bx, 0.017).addScaledVector(bz, 0.047);
  const e = norm(o.elbowDir || [-0.25, -0.86, 0.45]);
  const reach = o.reach || 0.32;
  const r4 = (v) => +v.toFixed(4);
  return {
    pose: o.pose || 'support', pos: wrist.toArray().map(r4), palm: palm.map(r4), fingers: f.map(r4),
    elbow: [wrist.x + e[0] * reach, wrist.y + e[1] * reach, wrist.z + e[2] * reach].map(r4)
  };
}

export function addHands(root, parts, spec) {
  if (!spec) return;
  const mk = (key, side, watch) => {
    const s = spec[key];
    if (!s) return;
    const hand = makeHand(side, s.pose, watch);
    hand.position.fromArray(s.pos);
    orientHand(hand, s.palm, s.fingers);
    root.add(hand);
    const arm = makeArm();
    root.add(arm);
    const elbow = new THREE.Vector3().fromArray(s.elbow);
    parts[key + 'Hand'] = hand; parts[key + 'Arm'] = arm;
    parts[key + 'Base'] = { pos: hand.position.clone(), quat: hand.quaternion.clone(), elbow };
    poseArm(arm, hand.position, elbow);
  };
  mk('right', 1, false);
  mk('left', -1, true);
}
