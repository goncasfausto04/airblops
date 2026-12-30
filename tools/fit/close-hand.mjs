/**
 * Fit a hand to a weapon (the method of round 26): the palm slides in until it touches, each finger
 * closes until it touches, and the thumb is solved to rest at a target without entering the weapon
 * or the fingers. Prints the pose for poses.js and the hand's spec for the model file.
 *
 *   node viewmodel/dump.mjs <id>                       (once, with the game served)
 *   node fit/close-hand.mjs fit/specs/<name>.json
 *
 * The spec (JSON):
 *   geo        the dump, e.g. "out/geo/m9.json"
 *   side       1 right, -1 left
 *   palm, fingers   the hand's orientation in weapon coordinates (as in a hands spec)
 *   anchor     [hx, hy, hz]: a point in the hand's frame (palm -X, fingers -Z, thumb +Y)...
 *   at         ...that goes to this weapon point (it sets where the hand sits; the palm's contact then
 *              slides it along the palm's normal)
 *   contact    the palm's gap to the weapon (m, default 0.0008)
 *   slide      false: the palm stays where `at` puts it (a hand that holds a part by its fingers alone)
 *   clearance  keep fingers and thumb this far from the centre plane as a handle travels
 *   coupling   how the three joints of a finger close together (default [1, 1.1, 0.75])
 *   spread     finger spread (default 0)
 *   thumb      false: keep the pose's thumb; or { target: "index1" (the index's middle phalanx, on its back), [x, y, z] in the hand's
 *              frame, or weapon: [x, y, z] in the weapon's; facing: [x, y, z], the direction the pad
 *              should face (weapon coordinates, optional); surface: true moves the weapon point
 *              along the facing line onto the weapon's skin, and out (m) further away from it (to rest
 *              on the other hand's thumb); start: [9 numbers: root xyz, direction xyz, roll, two
 *              curls] (optional) }
 *              along: [x, y, z], the way the thumb's tip should point (weapon coordinates, optional);
 *              maxCurl: how far each thumb joint may bend (radians, default 1; lower keeps it straighter)
 *              minCurl: the least each joint bends (default 0.06, so a thumb never bows backwards);
 *              knuckle: [x, y, z], about where the thumb's middle knuckle goes (weapon coordinates,
 *              optional): outboard of the gun, so the thumb curls in toward it
 *              bend: [x, y, z], the same for the thumb's end joint (a thumb hooked over an edge)
 *   trigger    [x, y, z]: the index finger's pad goes here (weapon coordinates) instead of closing on the gun
 *   with       "right" | "left": the other hand, as the dump has it, counts as part of the weapon (the
 *              support fingers of a pistol grip close over the shooting hand's)
 *   keep       "right" | "left": leave that hand where the gun's spec puts it, with its pose's fingers,
 *              and solve only the thumb (geo, thumb and the elbow keys are all it needs)
 *   refit      true, with keep: start from that hand's place, but slide the palm to contact and close the
 *              fingers again (after a change to the glove's shape)
 *   curled     [a, b, c]: start closing the fingers from these joint curls instead of open (radians: a
 *              rifle's open shooting fingers would hit the magazine on the way)
 *   shift      [x, y, z], with refit: move that hand by this first (weapon coordinates)
 *   reach      forearm length (m, default 0.3), ext / dev: the wrist's extension and deviation
 *              in degrees for the elbow (defaults 10 and -25)
 */
import fs from 'fs';
import { THREE, skeleton, glove, POSES, handFrame, CMC as CMC0 } from './glove.mjs';
import { gunField } from './gun-field.mjs';

const spec = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const here = new URL('../', import.meta.url).pathname;
const gun = gunField(spec.geo.startsWith('/') ? spec.geo : here + spec.geo);
// keep: "right" | "left": the hand stays where the gun's hands spec puts it, with its pose's fingers,
// and only the thumb is solved (the dump carries the spec)
const kept = spec.keep ? gun.data.hands[spec.keep] : null;
// with: "right" | "left": the other hand (where the dump's spec puts it, in its pose) counts as part of
// the weapon, so this hand closes onto it (a pistol's support fingers over the shooting ones)
if (spec.with) {
  const o = gun.data.hands[spec.with], og = glove(spec.with === 'left' ? -1 : 1, POSES[o.pose]);
  const inv = handFrame(o).invert(), q = new THREE.Vector3(), alone = gun.dist;
  gun.dist = (x, y, z) => { q.set(x, y, z).applyMatrix4(inv); return Math.min(alone(x, y, z), og.dist(q.x, q.y, q.z)); };
}
// the solver asks for the same small region millions of times: remember the distances on a 1 mm lattice
{
  const exact = gun.dist, H = 0.001, memo = new Map();
  const at = (i, j, k) => { const n = (i + 2048) * 16777216 + (j + 2048) * 4096 + k + 2048; let d = memo.get(n); if (d === undefined) memo.set(n, (d = exact(i * H, j * H, k * H))); return d; };
  gun.dist = (x, y, z) => {
    const i = Math.floor(x / H), j = Math.floor(y / H), k = Math.floor(z / H), u = x / H - i, v = y / H - j, w = z / H - k;
    const row = (b, c) => at(i, j + b, k + c) * (1 - u) + at(i + 1, j + b, k + c) * u;
    return (row(0, 0) * (1 - v) + row(1, 0) * v) * (1 - w) + (row(0, 1) * (1 - v) + row(1, 1) * v) * w;
  };
}
if (kept) Object.assign(spec, { side: spec.keep === 'left' ? -1 : 1, palm: kept.palm, fingers: kept.fingers, at: kept.pos.map((v, i) => v + (spec.shift ? spec.shift[i] : 0)), anchor: [0, 0, 0] });
const side = spec.side ?? 1, gap = spec.contact ?? 0.0008, coupling = spec.coupling || [1, 1.1, 0.75];
const LIMIT = [1.75, 1.9, 1.45];
const V = (a) => new THREE.Vector3(...a);

// the hand's frame in weapon coordinates (as orientHand builds it)
const bx = V(spec.palm).negate().normalize(), bz = V(spec.fingers).negate();
bz.addScaledVector(bx, -bz.dot(bx)).normalize();
const by = new THREE.Vector3().crossVectors(bz, bx);
const basis = new THREE.Matrix4().makeBasis(bx, by, bz);
const pos = V(spec.at).sub(V(spec.anchor).applyMatrix4(basis));
const frame = () => basis.clone().setPosition(pos);

/** The deepest a set of capsules goes into the weapon (negative: a gap), sampled along each axis. */
function depth(segs, M, n = 7) {
  let worst = -1;
  for (const s of segs) for (let i = 0; i <= n; i++) {
    const t = i / n, p = s.a.clone().lerp(s.b, t).applyMatrix4(M), r = (s.r0 + (s.r1 - s.r0) * t) * 0.93;
    const d = gun.dist(p.x, p.y, p.z);
    const gap = spec.clearance ? Math.min(d, side * p.x - spec.clearance) : d;
    worst = Math.max(worst, r - gap);
  }
  return worst;
}
const pose = kept && !spec.refit ? JSON.parse(JSON.stringify(POSES[kept.pose])) : { f: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], thumb: [0.2, 0.2], thumbIn: 0, spread: spec.spread ?? 0 };
if (!kept || spec.refit) {

// 1. the palm: slide the open hand along the palm's normal until the palm touches (unless slide is false). The palm's
// points are on the open glove's real surface (marched out along -X), so the pads at the finger roots count.
const palmPts = [], open = glove(side, pose);
for (let z = -0.088; z <= -0.012; z += 0.004) for (let y = -0.026; y <= 0.028; y += 0.004) {
  let x = 0;
  if (open.dist(0, y * side, z) > 0) continue;            // off the hand's outline
  while (open.dist(x, y * side, z) < 0) x -= 0.0004;
  palmPts.push(V([x, y * side, z]));
}
const palmDepth = () => { const M = frame(); return Math.max(...palmPts.map((p) => { const q = p.clone().applyMatrix4(M); return -gun.dist(q.x, q.y, q.z); })); };
const normal = bx.clone().negate();   // toward the palm side
const range = spec.slide === false ? 0 : 0.03;
let lo = -range, hi = range;
const base = pos.clone();
for (let i = 0; range && i < 40; i++) {
  const mid = (lo + hi) / 2;
  pos.copy(base).addScaledVector(normal, mid);
  if (palmDepth() > -gap) hi = mid; else lo = mid;
}
pos.copy(base).addScaledVector(normal, lo);
console.log('palm moved', (lo * 1000).toFixed(1), 'mm along its normal');

// 2. the fingers: close the joints together; when a segment touches it stops and the ones after it go on
{
const M = frame();
for (let f = 0; f < 4; f++) {
  const j = (spec.curled || [0, 0, 0]).slice(), frozen = [false, false, false];
  for (let step = 0; step < 400 && frozen.some((x) => !x); step++) {
    const k = frozen.indexOf(false);
    const trial = j.slice();
    for (let s = k; s < 3; s++) trial[s] = Math.min(LIMIT[s], trial[s] + 0.01 * coupling[s]);
    if (trial.every((v, s) => v === j[s])) break;
    pose.f[f] = trial;
    const segs = skeleton(side, pose)[f];
    let hit = -1;
    for (let s = 0; s < 3; s++) if (depth([segs[s]], M) > -gap) { hit = s; break; }
    if (hit < 0) { j.splice(0, 3, ...trial); continue; }
    for (let s = 0; s <= Math.max(hit, k); s++) frozen[s] = true;
    pose.f[f] = j.slice();
  }
  // (a finger that found nothing to close on lies beside its neighbour, not in a fist)
  if (f && j.every((v, i) => v >= LIMIT[i] - 1e-6)) j.splice(0, 3, ...pose.f[f - 1]);
  pose.f[f] = j.map((v) => +v.toFixed(3));
}
console.log('fingers', JSON.stringify(pose.f));
}

}
// 2b. trigger: the index's pad on the trigger. Its curls and its fan (sideways, toward the thumb) are
// searched so the pad's middle lands on the point without the finger entering the gun.
if (spec.trigger) {
  const M = frame(), goal = V(spec.trigger).applyMatrix4(new THREE.Matrix4().copy(M).invert());
  const fan0 = pose.fan ? pose.fan.slice() : [0, 1, 2, 3].map((i) => -(i - 1.5) * (pose.spread || 0));
  let tseed = 7;
  const r = () => ((tseed = (tseed * 16807) % 2147483647) / 2147483647) - 0.5;
  const tcost = (q, report) => {
    pose.fan = [q[0], ...fan0.slice(1)]; pose.f[0] = q.slice(1, 4);
    const d = skeleton(side, pose)[0];
    const s = d[2], pad = s.a.clone().lerp(s.b, 0.5).addScaledVector(s.palm, s.r0 * 0.9);
    const pen = Math.max(0, Math.max(...d.map((g) => depth([g], M))) + gap);
    if (report) console.log('trigger pad', (pad.distanceTo(goal) * 1000).toFixed(1), 'mm from the trigger; into the weapon', (pen * 1000).toFixed(1), 'mm');
    return pad.distanceToSquared(goal) * 4e4 + pen * pen * 6e5 + q.slice(1).reduce((a, v, i) => a + (Math.max(0, v - LIMIT[i] + 0.03) * 30) ** 2 + (Math.max(0, -v) * 8) ** 2, 0);
  };
  const was = kept && POSES[kept.pose];   // (a refitted hand starts from the trigger finger it had)
  let best = was ? [(was.fan || [0])[0], ...was.f[0]] : [0.1, 0.5, 0.9, 0.3], bc = tcost(best);
  for (let run = 0; run < 6; run++) {
    let cur = run ? best.map((v) => v + r() * 0.6) : best.slice(), cc = tcost(cur), step = 1;
    for (let it = 0; it < 1500; it++) {
      const n = cur.map((v) => v + r() * 0.3 * step);
      const nc = tcost(n);
      if (nc < cc) { cur = n; cc = nc; } else if (it % 60 === 59) step = Math.max(0.03, step * 0.9);
    }
    if (cc < bc) { best = cur; bc = cc; }
  }
  tcost(best, true);
  pose.fan = [+best[0].toFixed(3), ...fan0.slice(1)]; pose.f[0] = best.slice(1).map((v) => +v.toFixed(3));
  console.log('index on the trigger', JSON.stringify(pose.f[0]), 'fan', pose.fan[0]);
}
const M = frame();

// (thumb: false leaves the pose's thumb as it is)
let fitted = { ...pose };
if (spec.thumb !== false) {
// 3. the thumb: its pad at the target, facing it, outside the weapon and the fingers, a natural metacarpal
// (thumbRoot is in the right hand's frame for either side, so the palm point it hangs from is too)
const CMC = V(CMC0);
const sk0 = skeleton(side, pose);
let target, targetNormal;
const toHand = new THREE.Matrix4().copy(M).invert();
if (spec.thumb && spec.thumb.weapon) {
  const w = V(spec.thumb.weapon);
  if (spec.thumb.surface && spec.thumb.facing) {
    // slide the target along the facing line onto the weapon's skin, then out by `out`
    const f = V(spec.thumb.facing).normalize();
    for (let i = 0; i < 160 && gun.dist(w.x, w.y, w.z) < 0; i++) w.addScaledVector(f, -0.0005);
    for (let i = 0; i < 160 && gun.dist(w.x, w.y, w.z) > 0.0005; i++) w.addScaledVector(f, 0.0005);
    w.addScaledVector(f, -(spec.thumb.out || 0));
    console.log('thumb target', w.toArray().map((v) => +v.toFixed(4)));
  }
  target = w.applyMatrix4(toHand);
  targetNormal = spec.thumb.facing ? V(spec.thumb.facing).transformDirection(toHand).negate() : null;
} else if (spec.thumb && Array.isArray(spec.thumb.target)) { target = V(spec.thumb.target); targetNormal = null; } else {
  const s = sk0[0][1];   // the index's middle phalanx: its back (away from its palm side)
  const back = s.palm.clone().negate();
  target = s.a.clone().lerp(s.b, 0.5).addScaledVector(back, s.r0 + 0.009);
  targetNormal = back;
}
const along = spec.thumb && spec.thumb.along ? V(spec.thumb.along).transformDirection(toHand) : null;
const minCurl = (spec.thumb && spec.thumb.minCurl) ?? 0.06;
const knuckle = spec.thumb && spec.thumb.knuckle ? V(spec.thumb.knuckle).applyMatrix4(toHand) : null;
const bend = spec.thumb && spec.thumb.bend ? V(spec.thumb.bend).applyMatrix4(toHand) : null;
const maxCurl = (spec.thumb && spec.thumb.maxCurl) ?? 1.0;   // how far each thumb joint may bend (radians)
const tpose = (p) => ({ ...pose, thumbRoot: [p[0], p[1] * side, p[2]].map((v, i) => (i === 1 ? p[1] : v)), thumbDir: p.slice(3, 6), thumbRoll: p[6], thumb: p.slice(7, 9) });
function cost(p, report) {
  const P = tpose(p), sk = skeleton(side, P), th = sk[4];
  const d = th[1], L = d.a.distanceTo(d.b), dir = d.b.clone().sub(d.a).normalize();
  const mid = d.a.clone().addScaledVector(dir, L * 0.6), r = d.r0 + (d.r1 - d.r0) * 0.6;
  const pad = mid.clone().addScaledVector(d.palm, r * 0.9);
  let c = pad.distanceToSquared(target) * 4e4;
  if (targetNormal) c += (1 + d.palm.dot(targetNormal)) * 2;     // the pad faces the target
  if (along) c += (1 - dir.dot(along)) * 25;                        // the tip points this way
  let pen = Math.max(0, depth([th[0], th[1]], M) + gap) ** 2;
  for (const s of [th[0], th[1]]) for (let i = 0; i <= 8; i++) {
    const t = i / 8, q = s.a.clone().lerp(s.b, t), qr = (s.r0 + (s.r1 - s.r0) * t) * 0.9;
    for (let f = 0; f < 4; f++) for (const g of sk[f]) {
      const ab = g.b.clone().sub(g.a), u = Math.max(0, Math.min(1, q.clone().sub(g.a).dot(ab) / ab.lengthSq()));
      const gp = q.distanceTo(g.a.clone().addScaledVector(ab, u)) - qr - (g.r0 + (g.r1 - g.r0) * u) * 0.9;
      if (gp < 0) pen += gp * gp;
    }
  }
  c += pen * 6e5;   // going into the gun or the fingers costs far more than missing the target
  const meta = V(P.thumbRoot).distanceTo(CMC);
  c += ((meta - 0.038) * 400) ** 2;
  // a real thumb's metacarpal opens about 55 degrees from the hand's axis at most, and stays on its thumb side
  const md = V(P.thumbRoot).sub(CMC).normalize();
  c += (Math.max(0, 0.574 + md.z) * 30) ** 2 + (Math.max(0, -0.05 - md.y) * 20) ** 2 + (Math.max(0, md.x - 0.1) * 20) ** 2;
  c += Math.max(0, 0.7 - V(P.thumbRoot).sub(CMC).normalize().dot(V(p.slice(3, 6)).normalize())) * 8;
  for (const jv of p.slice(7, 9)) c += (Math.max(0, jv - maxCurl) * 8) ** 2 + (Math.max(0, minCurl - jv) * 25) ** 2;
  if (bend) c += th[1].a.distanceToSquared(bend) * 4e4;
  if (knuckle) c += th[0].a.distanceToSquared(knuckle) * 4e4;
  if (report) console.log('thumb pad', (pad.distanceTo(target) * 1000).toFixed(1), 'mm from its target; into the weapon',
    (Math.max(0, depth([th[0], th[1]], M)) * 1000).toFixed(1), 'mm; at',
    pad.clone().applyMatrix4(M).toArray().map((v) => +v.toFixed(3)).join(' '), 'pointing', dir.clone().transformDirection(M).toArray().map((v) => +v.toFixed(2)).join(' '),
    '; base opens', (Math.acos(-md.z) * 180 / Math.PI).toFixed(0), 'degrees, cost', c.toFixed(2));
  return c;
}
let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
const start = (spec.thumb && spec.thumb.start) || [-0.03, 0.035, -0.035, -0.5, 0.2, -0.85, 0, 0.4, 0.4];
const scale = [0.012, 0.01, 0.012, 0.4, 0.4, 0.3, 1.6, 0.4, 0.4];
let best = start, bc = cost(start);
for (let run = 0; run < 16; run++) {
  let cur = run ? best.map((v, i) => v + rnd() * scale[i] * 2) : start.slice(), cc = cost(cur), step = 1;
  for (let it = 0; it < 2000; it++) {
    const n = cur.map((v, i) => v + rnd() * scale[i] * step * (rnd() > 0.1 ? 1 : 0));
    const nc = cost(n);
    if (nc < cc) { cur = n; cc = nc; } else if (it % 60 === 59) step = Math.max(0.03, step * 0.9);
  }
  if (cc < bc) { best = cur; bc = cc; }
}
cost(best, true);
const p = best.map((v) => +v.toFixed(4));
p.splice(3, 3, ...V(p.slice(3, 6)).normalize().toArray().map((v) => +v.toFixed(4)));
fitted = tpose(p);
}
delete fitted.thumbIn;

// the elbow from the wrist's bend: the forearm's line is fingers + tan(ext) palm - tan(dev) thumb
// (the thumb is +Y of the frame on a right hand, -Y on a left one)
const DEG = Math.PI / 180, fdir = V(spec.fingers).normalize();
const fa = fdir.clone().addScaledVector(bx, -Math.tan((spec.ext ?? 10) * DEG)).addScaledVector(by, -side * Math.tan((spec.dev ?? -25) * DEG)).normalize();
// (a refitted hand keeps its forearm's line)
const elbow = kept ? V(kept.elbow).sub(V(kept.pos)).add(pos) : pos.clone().addScaledVector(fa, -(spec.reach ?? 0.3));
const r4 = (v) => v.map((x) => +x.toFixed(4));
console.log('pose:', JSON.stringify(fitted));
if (kept && !spec.refit) console.log('kept: the hand and fingers are unchanged; poses.js only');
else console.log('hand:', JSON.stringify({ pos: r4(pos.toArray()), palm: spec.palm, fingers: spec.fingers, elbow: r4(elbow.toArray()) }));
