/**
 * The fit behind the shuriken's pose (starR, round 29), kept as a worked example of fitting a hold:
 *
 * 1. The fingers' curls are set by eye (index curled under to make a shelf, the rest in a fist).
 * 2. The thumb (its root, direction, roll and two joint curls: 9 values) is solved by random search
 *    so its pad lies on the star where it rests on the index, facing down onto it, without entering
 *    another finger, with a natural metacarpal (about 46 mm, the thumb continuing its line).
 * 3. The star is placed flat on the index shelf, a point toward the thumb, and checked against the
 *    real glove surface (the distance shape the game meshes).
 *
 *   node fit/star-pinch.mjs       prints the pose, the star's placement and its worst contact
 *
 * The weapon's hands spec and the star's rotation then follow from the hand's placement
 * (palm and fingers in models/shuriken.js); see the end of this file.
 */
import { THREE, skeleton, glove } from './glove.mjs';

const V = (a) => new THREE.Vector3(...a);
const base = { f: [[1.0, 1.25, 0.7], [1.42, 1.55, 0.95], [1.48, 1.55, 0.95], [1.5, 1.5, 0.95]], spread: 0 };
const PINCH = [-0.039, -0.108];        // (x, z) of the pinch in the hand's frame
const STAR_Y = 0.0352 + 0.0027;        // the star's mid-plane, resting on the index
const CMC = V([-0.004, 0.02, -0.008]);
const pose = (p) => ({ ...base, thumbRoot: p.slice(0, 3), thumbDir: p.slice(3, 6), thumbRoll: p[6], thumb: p.slice(7, 9) });

function cost(p, report) {
  const sk = skeleton(1, pose(p)), th = sk[4];
  const d = th[1], L = d.a.distanceTo(d.b), dir = d.b.clone().sub(d.a).normalize();
  const mid = d.a.clone().addScaledVector(dir, L * 0.6), r = d.r0 + (d.r1 - d.r0) * 0.6;
  const pad = mid.clone().addScaledVector(d.palm, r * 0.9);
  const target = V([PINCH[0], STAR_Y + 0.0027, PINCH[1]]);
  let c = pad.distanceToSquared(target) * 4e4 + (1 + d.palm.y) * 3;
  let pen = 0;
  for (const s of [th[0], th[1]]) for (let i = 0; i <= 8; i++) {
    const t = i / 8, q = s.a.clone().lerp(s.b, t), qr = (s.r0 + (s.r1 - s.r0) * t) * 0.9;
    for (let f = 0; f < 4; f++) for (const g of sk[f]) {
      const ab = g.b.clone().sub(g.a), u = Math.max(0, Math.min(1, q.clone().sub(g.a).dot(ab) / ab.lengthSq()));
      const gap = q.distanceTo(g.a.clone().addScaledVector(ab, u)) - qr - (g.r0 + (g.r1 - g.r0) * u) * 0.9;
      if (gap < 0) pen += gap * gap;
    }
    if (q.z < -0.085) { const under = STAR_Y + 0.0022 - (q.y - qr); if (under > 0) pen += under * under; }
  }
  c += pen * 6e4;
  const meta = V(p.slice(0, 3)).distanceTo(CMC);
  c += ((meta - 0.046) * 200) ** 2;
  c += Math.max(0, 0.75 - V(p.slice(0, 3)).sub(CMC).normalize().dot(V(p.slice(3, 6)).normalize())) * 8;
  for (const j of p.slice(7, 9)) c += (Math.max(0, j - 0.8) * 8) ** 2 + (Math.max(0, 0.05 - j) * 8) ** 2;
  c += Math.max(0, p[1] - 0.05) * 600;
  if (report) console.log('thumb pad', (pad.distanceTo(target) * 1000).toFixed(1), 'mm from the target, facing', d.palm.y.toFixed(2), '(-1 is straight down)');
  return c;
}

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
const start = [-0.018, 0.044, -0.048, -0.3, 0.1, -0.95, 0, 0.3, 0.35];
const scale = [0.012, 0.01, 0.012, 0.4, 0.4, 0.3, 1.6, 0.4, 0.4];
let best = start, bc = cost(start);
for (let run = 0; run < 14; run++) {
  let cur = run ? best.map((v, i) => v + rnd() * scale[i] * 2) : start.slice(), cc = cost(cur), step = 1;
  for (let it = 0; it < 2500; it++) {
    const n = cur.map((v, i) => v + rnd() * scale[i] * step * (rnd() > 0.1 ? 1 : 0));
    const nc = cost(n);
    if (nc < cc) { cur = n; cc = nc; } else if (it % 60 === 59) step = Math.max(0.03, step * 0.9);
  }
  if (cc < bc) { best = cur; bc = cc; }
}
cost(best, true);
const p = best.map((v) => +v.toFixed(4));
p.splice(3, 3, ...V(p.slice(3, 6)).normalize().toArray().map((v) => +v.toFixed(4)));
const fitted = pose(p);
console.log('starR:', JSON.stringify(fitted));

// the star flat on the index, its lower point toward the thumb, measured against the real glove
const g = glove(1, fitted), R = 0.045;
const sh = new THREE.Shape();
for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? R * 0.3 : R; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.003, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.0016, bevelSegments: 1 });
geo.translate(0, 0, -0.0015);
const dir = V([-0.5, 0, -0.87]).normalize(), Y = dir.clone().negate(), Z = V([0, 1, 0]), X = new THREE.Vector3().crossVectors(Y, Z);
const centre = V([PINCH[0], STAR_Y, PINCH[1]]).addScaledVector(dir, 0.028);
const starInHand = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(centre);
const pos = geo.attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Vector3();
let worst = 0;
for (let i = 0; i < pos.count; i += 3) {
  a.fromBufferAttribute(pos, i).applyMatrix4(starInHand); b.fromBufferAttribute(pos, i + 1).applyMatrix4(starInHand); c.fromBufferAttribute(pos, i + 2).applyMatrix4(starInHand);
  for (let u = 0; u <= 12; u++) for (let v = 0; v <= 12 - u; v++) {
    q.set(0, 0, 0).addScaledVector(a, u / 12).addScaledVector(b, v / 12).addScaledVector(c, 1 - (u + v) / 12);
    worst = Math.min(worst, g.dist(q.x, q.y, q.z));
  }
}
console.log('star: deepest point', (worst * 1000).toFixed(1), 'mm into the glove');

// with the hand placed in the weapon (palm and fingers from models/shuriken.js), the wrist goes where
// the star's centre lands on the weapon's origin, and the star's rotation is the hand's times the star's
const palm = V([-0.95, -0.05, 0.3]), fingers = V([-0.2, 0.78, -0.6]);
const bx = palm.clone().negate().normalize(), bz = fingers.clone().negate();
bz.addScaledVector(bx, -bz.dot(bx)).normalize();
const hand = new THREE.Matrix4().makeBasis(bx, new THREE.Vector3().crossVectors(bz, bx), bz);
const r4 = (v) => v.map((x) => +x.toFixed(4));
const e = new THREE.Euler().setFromRotationMatrix(hand.clone().multiply(new THREE.Matrix4().extractRotation(starInHand)));
console.log('hands.right.pos', r4(centre.clone().applyMatrix4(hand).negate().toArray()), 'star.rotation', r4([e.x, e.y, e.z]));
