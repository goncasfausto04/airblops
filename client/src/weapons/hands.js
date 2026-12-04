/**
 * First-person hands and forearms (viewmodel only).
 *
 * Each gun's info.hands describes wrist position, palm and finger directions,
 * finger pose and elbow for both hands; addHands() builds and orients them.
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { M } from './kit.js';

const FINGERS = [
  { y: 0.026, len: [0.040, 0.025, 0.020], r: 0.0086 },
  { y: 0.009, len: [0.045, 0.028, 0.021], r: 0.0088 },
  { y: -0.008, len: [0.042, 0.026, 0.020], r: 0.0084 },
  { y: -0.024, len: [0.033, 0.020, 0.018], r: 0.0076 }
];
const POSES = {
  trigger: { f: [[0.25, 0.55, 0.35], [1.25, 1.35, 0.9], [1.3, 1.35, 0.9], [1.35, 1.3, 0.9]], thumb: [0.5, 0.35] },
  support: { f: [[0.9, 1.0, 0.7], [0.95, 1.05, 0.7], [1.0, 1.05, 0.7], [1.05, 1.05, 0.7]], thumb: [0.1, 0.1] },
  wrap:    { f: [[1.2, 1.25, 0.8], [1.25, 1.3, 0.8], [1.3, 1.3, 0.8], [1.35, 1.3, 0.8]], thumb: [0.6, 0.4] },
  fist:    { f: [[1.45, 1.5, 1.0], [1.5, 1.55, 1.0], [1.5, 1.55, 1.0], [1.5, 1.5, 1.0]], thumb: [0.9, 0.6] },
  flat:    { f: [[0.3, 0.3, 0.2], [0.3, 0.3, 0.2], [0.35, 0.35, 0.2], [0.4, 0.35, 0.2]], thumb: [0.2, 0.1] }
};

/**
 * Gloved hand. Local frame: wrist at the origin, palm faces -X, fingers extend
 * along -Z and curl toward the palm (rotation about Y). side = +1 right, -1 left.
 */
function makeHand(side, poseName, watch = false) {
  const pose = POSES[poseName] || POSES.wrap;
  const hand = new THREE.Group();
  const glove = M.glove;
  const palm = new THREE.Mesh(Assets.chamferBox(0.026, 0.074, 0.082, 0.008), glove);
  palm.position.set(0, -side * 0.0, -0.045);
  hand.add(palm);
  const back = new THREE.Mesh(Assets.chamferBox(0.008, 0.062, 0.05, 0.003), M.knuckle);
  back.position.set(0.0125, side * 0.0, -0.052);
  hand.add(back);
  const kn = new THREE.Mesh(Assets.chamferBox(0.01, 0.07, 0.016, 0.003), M.knuckle);
  kn.position.set(0.011, 0, -0.084);
  hand.add(kn);
  const cuff = new THREE.Mesh(Assets.cylGeo(0.031, 0.029, 0.04, 16), M.cuff);
  cuff.rotation.x = Math.PI / 2; cuff.position.set(0, 0, 0.012);
  hand.add(cuff);
  if (watch) {
    const w = new THREE.Mesh(Assets.chamferBox(0.012, 0.034, 0.03, 0.004), M.watch);
    w.position.set(0.03, 0, 0.022); hand.add(w);
    const f = new THREE.Mesh(Assets.getGeo('watchface', () => new THREE.PlaneGeometry(0.024, 0.022)), M.watchFace);
    f.rotation.y = Math.PI / 2; f.position.set(0.0365, 0, 0.022); hand.add(f);
  }
  const segGeo = (r, L) => Assets.getGeo(`fseg_${r}_${L}`, () => { const g = new THREE.CylinderGeometry(r * 0.93, r, L, 9); g.rotateX(Math.PI / 2); g.translate(0, 0, -L / 2); return g; });
  FINGERS.forEach((fd, i) => {
    let parent = new THREE.Group();
    parent.position.set(-0.002, side * fd.y, -0.084);
    hand.add(parent);
    const curls = pose.f[i];
    for (let s = 0; s < 3; s++) {
      const joint = s === 0 ? parent : new THREE.Group();
      if (s > 0) { joint.position.set(0, 0, -fd.len[s - 1]); parent.add(joint); }
      joint.rotation.y = curls[s];
      const seg = new THREE.Mesh(segGeo(fd.r * (1 - s * 0.06), fd.len[s]), glove);
      joint.add(seg);
      const kn2 = new THREE.Mesh(Assets.sphGeo(fd.r * (1 - s * 0.06), 9, 7), glove);
      joint.add(kn2);
      if (s === 2) {
        const tip = new THREE.Mesh(Assets.sphGeo(fd.r * 0.86, 9, 7), glove);
        tip.position.z = -fd.len[2]; joint.add(tip);
      }
      parent = joint;
    }
  });
  // Thumb
  const tRoot = new THREE.Group();
  tRoot.position.set(-0.006, side * 0.03, -0.022);
  tRoot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-0.32, side * 0.55, -0.77).normalize());
  hand.add(tRoot);
  let tp = tRoot;
  [0.034, 0.026].forEach((L, s) => {
    const j = s === 0 ? tp : new THREE.Group();
    if (s > 0) { j.position.set(0, 0, -0.034); tp.add(j); }
    j.rotation.y = pose.thumb[s];
    j.add(new THREE.Mesh(segGeo(0.0098 - s * 0.0008, L), glove));
    j.add(new THREE.Mesh(Assets.sphGeo(0.0098 - s * 0.0008, 9, 7), glove));
    if (s === 1) { const tip = new THREE.Mesh(Assets.sphGeo(0.0084, 9, 7), glove); tip.position.z = -L; j.add(tip); }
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

const armGeo = () => Assets.getGeo('vm_arm', () => new THREE.CylinderGeometry(0.047, 0.034, 1, 14, 1, true));
export function addHands(root, parts, spec) {
  if (!spec) return;
  const mk = (key, side, watch) => {
    const s = spec[key];
    if (!s) return;
    const hand = makeHand(side, s.pose, watch);
    hand.position.fromArray(s.pos);
    orientHand(hand, s.palm, s.fingers);
    root.add(hand);
    const arm = new THREE.Mesh(armGeo(), M.sleeve);
    root.add(arm);
    const elbow = new THREE.Vector3().fromArray(s.elbow);
    parts[key + 'Hand'] = hand; parts[key + 'Arm'] = arm;
    parts[key + 'Base'] = { pos: hand.position.clone(), quat: hand.quaternion.clone(), elbow };
    Assets.placeLimb(arm, hand.position, elbow);
  };
  mk('right', 1, false);
  mk('left', -1, true);
}
