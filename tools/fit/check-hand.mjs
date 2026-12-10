/**
 * Offline check of a weapon's hands against its gun (no browser): samples each glove's surface and
 * reports how deep it goes into the gun, and where (in the hand's frame, so you know which finger).
 *
 *   node viewmodel/dump.mjs m4a1            (once, with the game served)
 *   node fit/check-hand.mjs out/geo/m4a1.json
 *
 * Use it while fitting a pose in poses.js: palm touching (about 1 mm), fingers closed to contact,
 * nothing deeper than about 2 mm. Faster to iterate than viewmodel/pen.mjs, which needs the browser.
 */
import { THREE, glove, POSES, handFrame } from './glove.mjs';
import { gunField } from './gun-field.mjs';

const gun = gunField(process.argv[2]);
const h = 0.002;
for (const [key, side] of [['right', 1], ['left', -1]]) {
  const spec = gun.data.hands && gun.data.hands[key];
  if (!spec) continue;
  const g = glove(side, POSES[spec.pose] || POSES.wrap), M = handFrame(spec), p = new THREE.Vector3();
  let worst = 0, n = 0, touching = 0;
  const deep = [];
  // the glove's surface: grid points within half a step of its zero level
  for (let x = -0.05; x <= 0.05; x += h) for (let y = -0.06; y <= 0.07; y += h) for (let z = -0.19; z <= 0.03; z += h) {
    const d = g.dist(x, y, z);
    if (Math.abs(d) > h / 2) continue;
    n++;
    p.set(x, y, z).applyMatrix4(M);
    const e = gun.dist(p.x, p.y, p.z);
    if (Math.abs(e) < 0.0012) touching++;
    if (e < worst) worst = e;
    if (e < -0.002) deep.push([x, y, z, e]);
  }
  const zone = (q) => {
    const [x, y, z] = q;
    if (z > -0.09) return 'palm';
    const ys = [0.0265, 0.0085, -0.009, -0.0255].map((v) => v * side);
    if (side * y > 0.04 || (x < -0.015 && z > -0.11)) return 'thumb';
    const i = ys.reduce((b, v, k) => (Math.abs(y - v) < Math.abs(y - ys[b]) ? k : b), 0);
    return ['index', 'middle', 'ring', 'little'][i];
  };
  const byZone = {};
  deep.forEach((q) => { const zn = zone(q); byZone[zn] = Math.min(byZone[zn] || 0, q[3]); });
  console.log(`${key} (${spec.pose}): ${n} surface samples, ${touching} touching, worst ${(worst * 1000).toFixed(1)} mm`,
    Object.fromEntries(Object.entries(byZone).map(([k, v]) => [k, `${(v * 1000).toFixed(1)} mm`])));
}
