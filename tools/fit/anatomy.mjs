/**
 * Could a real hand do it? Checks every glove pose (or the ones named) against a hand's limits:
 *
 *   node fit/anatomy.mjs [poses]        e.g. node fit/anatomy.mjs m4L,uspR
 *
 *   - the thumb's metacarpal opens at most 60 degrees from the hand's axis, and is 40-52 mm long
 *   - no joint bends further than a finger's (1.75, 1.9, 1.45 rad) or the thumb's (1.15 rad), or backwards
 *     by more than 0.2 rad
 *   - the panel fields are finite all over the glove, and the left glove mirrors the right one
 *
 * Exits 1 on a failure.
 */
import { THREE, glove, gloveFields, POSES, CMC } from './glove.mjs';

const names = process.argv[2] ? process.argv[2].split(',') : Object.keys(POSES);
let failed = 0;
for (const name of names) {
  const pose = POSES[name], bad = [];
  if (pose.thumbRoot) {
    const m = new THREE.Vector3(...pose.thumbRoot).sub(new THREE.Vector3(...CMC)), len = m.length() * 1000;
    const deg = Math.acos(-m.z / m.length()) * 180 / Math.PI;
    if (deg > 60) bad.push(`thumb base opens ${deg.toFixed(0)} degrees`);
    if (len < 40 || len > 52) bad.push(`thumb base ${len.toFixed(0)} mm long`);
  }
  pose.f.forEach((f, i) => f.forEach((v, j) => { if (v > [1.75, 1.9, 1.45][j] + 1e-3 || v < -0.2) bad.push(`finger ${i} joint ${j} at ${v}`); }));
  pose.thumb.forEach((v, j) => { if (v > 1.15 || v < -0.2) bad.push(`thumb joint ${j} at ${v}`); });
  const R = glove(1, pose), L = glove(-1, pose), fr = gloveFields(R, 1, pose), fl = gloveFields(L, -1, pose), n = new THREE.Vector3(1, 0, 0);
  let worst = 0, finite = true;
  for (let x = -0.06; x <= 0.03; x += 0.006) for (let y = -0.04; y <= 0.06; y += 0.006) for (let z = -0.18; z <= 0.02; z += 0.006) {
    const d = R.dist(x, y, z);
    if (Math.abs(d) > 0.003) continue;
    worst = Math.max(worst, Math.abs(d - L.dist(x, -y, z)));
    const a = fr(new THREE.Vector3(x, y, z), n, 1).slice(), b = fl(new THREE.Vector3(x, -y, z), n, 1);
    a.forEach((v, i) => { if (!Number.isFinite(v)) finite = false; worst = Math.max(worst, Math.abs(v - b[i])); });
  }
  if (!finite) bad.push('a panel field is not a number');
  if (worst > 1e-6) bad.push(`left and right differ by ${(worst * 1000).toFixed(3)} mm`);
  if (bad.length) failed++;
  console.log(bad.length ? 'FAIL' : 'ok  ', name, bad.join('; '));
}
process.exit(failed ? 1 : 0);
