/**
 * First-person hands and forearms (viewmodel only).
 *
 * Each gun's info.hands describes wrist position, palm and finger directions,
 * finger pose and elbow for both hands; addHands() builds and orients them.
 * poseArm(arm, hand, elbow) lays a forearm (cuff and sleeve) from a hand toward its elbow;
 * Viewmodel calls it every frame after moving the hands.
 *
 * The hand is a tactical glove modelled as one signed-distance shape (weapons/sdf.js): metacarpals
 * fused into a palm with its pads, three phalanges a finger (each finger webbed to the palm only, so
 * fingers lying side by side stay apart), a thumb from the heel of the hand, the wrist, padded finger
 * backs and a moulded knuckle guard. It is meshed once per side and pose (about 175 ms in idle slices,
 * cached; prewarmHands() does the usual ones while the menu idles). The mesh is coloured per vertex:
 * coyote fabric on the back, dark synthetic leather on the palm side and round the fingertips with a
 * stitched seam between, a black guard, and baked occlusion in the creases.
 *
 * The forearm (makeArm) carries the glove's gauntlet cuff with its hook-and-loop strap (another SDF
 * mesh, cached per side and watch; the left one has a watch) and the combat-shirt sleeve above it: an
 * oval tube (wider across the wrist than through it, swelling toward the elbow) with compression folds
 * over the cuff, a rolled hem, ripstop and a camouflage print. The cuff lives on the forearm, not the
 * hand, so a bent wrist never pushes it out of the sleeve. poseArm() puts the arm at the wrist, aims it
 * at the elbow and rolls it with the hand, so its oval follows the wrist.
 *
 * The poses themselves are in poses.js, most of them fitted to their gun. underGrip() computes a
 * support hand's spec from the handguard it holds (centre, radius, which side the palm presses on),
 * with the elbow placed from the wrist's bend, for the long guns' model files.
 *
 * Local frame of a hand: wrist at the origin, palm faces -X, fingers extend
 * along -Z and curl toward the palm (positive rotation about Y). side = +1 for
 * the right hand, -1 for the left (the thumb is on the +Y side of the right hand).
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { M } from './kit.js';
import { POSES, PREWARM } from './poses.js';
import { SDF, meshSDFSteps, surfMaterial } from './sdf.js';

/** Fingers, index to little: root across the knuckles (y), segment lengths, radius. */
const FINGERS = [
  { y: 0.0265, len: [0.041, 0.025, 0.021], r: 0.0093 },
  { y: 0.0085, len: [0.046, 0.028, 0.022], r: 0.0096 },
  { y: -0.009, len: [0.043, 0.026, 0.021], r: 0.0091 },
  { y: -0.0255, len: [0.034, 0.021, 0.018], r: 0.0081 }
];
const THUMB = [[0.036, 0.0112, 0.0104], [0.028, 0.0104, 0.0092]];   // [length, root radius, tip radius]
const CMC = [-0.004, 0.02, -0.008];   // the thumb's base joint, by the wrist (where a moved thumb's metacarpal starts)

const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const GLOVE = {
  fabric: lin(0x7a6a52), leather: lin(0x3b342e), cuff: lin(0x524737), strap: lin(0x222325), guard: lin(0x2a2928), watch: lin(0x161718)
};

// ---- materials -------------------------------------------------------------------------------

/** Fine, even grain for the glove's bump (uv in metres: one tile is 12 mm; no weave, which shimmers as stripes). */
const grain = Assets.pixelTex(128, (u, v, x, y) => {
  const g = 110 + Assets.fbm(u * 16, v * 16, 16, 23, 3) * 90 + Assets.hash(x, y, 17) * 50;
  return [g, g, g];
}, { srgb: false, repeat: [1 / 0.012, 1 / 0.012] });

let gloveMat = null;
function glove() {
  if (!gloveMat) {
    gloveMat = surfMaterial({ roughness: 1, metalness: 0, bumpMap: grain, bumpScale: 0.0005 });
    gloveMat.envMapIntensity = 0.45;
  }
  return gloveMat;
}

/** Ripstop camouflage for the sleeves (an original four-colour blotch print; tiles round the arm). */
let sleeveMat = null;
function sleeve() {
  if (sleeveMat) return sleeveMat;
  const P = [lin(0x5c5a43), lin(0x7b6d50), lin(0x3f3e2e), lin(0x4d3d2d)];
  const camo = Assets.pixelTex(256, (u, v) => {
    const a = Assets.fbm(u * 5, v * 5, 5, 41, 4), b = Assets.fbm(u * 7 + 3, v * 7, 7, 77, 4), c = Assets.fbm(u * 9, v * 9 + 5, 9, 13, 3);
    let p = P[0];
    if (a > 0.56) p = P[1];
    if (b > 0.6) p = P[2];
    if (c > 0.63) p = P[3];
    const n = 0.9 + Assets.fbm(u * 64, v * 64, 64, 5, 2) * 0.2;
    // (linear colours back to sRGB bytes for the canvas)
    return p.map((l) => Math.round(255 * Math.pow(l * n, 1 / 2.2)));
  });
  camo.repeat.set(1, 0.5);   // (the bump map shares the colour map's repeat)
  const rip = Assets.pixelTex(256, (u, v, x, y) => {
    const grid = (x % 16 === 0 || y % 16 === 0) ? 200 : 0;
    const tw = ((x + y) % 3 === 0 ? 150 : 110) + Assets.hash(x, y, 3) * 40;
    const g = Math.max(grid, tw) * 0.8 + Assets.fbm(u * 8, v * 8, 8, 9, 3) * 50;
    return [g, g, g];
  }, { srgb: false });
  sleeveMat = new THREE.MeshStandardMaterial({ map: camo, bumpMap: rip, bumpScale: 0.0012, roughness: 0.94, metalness: 0 });
  sleeveMat.envMapIntensity = 0.4;
  return sleeveMat;
}

// ---- the glove -------------------------------------------------------------------------------

/** Joint chains of a pose: for each finger and the thumb, its segments { a, b, r0, r1, frame }. */
function skeleton(side, pose) {
  const root = new THREE.Group();
  const chains = [];
  const chain = (first, lens, radii) => {
    const joints = [];
    let parent = first;
    lens.forEach((L, s) => {
      const j = s === 0 ? first : new THREE.Group();
      if (s > 0) { j.position.set(0, 0, -lens[s - 1]); parent.add(j); }
      joints.push(j); parent = j;
    });
    return { joints, lens, radii };
  };
  FINGERS.forEach((fd, i) => {
    const base = new THREE.Group();
    base.position.set(-0.002, side * fd.y, -0.088);
    base.rotation.x = side * (pose.fan ? pose.fan[i] : -(i - 1.5) * pose.spread);   // (positive: toward the thumb)
    root.add(base);
    const c = chain(base, fd.len, [0, 1, 2].map((s) => [fd.r * (1 - s * 0.07), fd.r * (1 - (s + 1) * 0.07)]));
    c.joints.forEach((j, s) => { j.rotation.y = pose.f[i][s]; });
    chains.push(c);
  });
  const tRoot = new THREE.Group();
  const tr = pose.thumbRoot || [-0.01, 0.03, -0.024];
  tRoot.position.set(tr[0], side * tr[1], tr[2]);
  const td = pose.thumbDir || [-0.3 - 0.3 * pose.thumbIn, 0.6 - 0.25 * pose.thumbIn, -0.75];
  tRoot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), new THREE.Vector3(td[0], side * td[1], td[2]).normalize());
  if (pose.thumbRoll) tRoot.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), side * pose.thumbRoll));
  root.add(tRoot);
  const t = chain(tRoot, [0.036, THUMB[1][0]], THUMB.map(([, r0, r1]) => [r0, r1]));
  t.joints.forEach((j, s) => { j.rotation.y = pose.thumb[s]; });
  chains.push(t);
  root.updateMatrixWorld(true);
  return chains.map((c) => c.joints.map((j, s) => {
    const a = new THREE.Vector3().setFromMatrixPosition(j.matrixWorld);
    const frame = new THREE.Matrix3().setFromMatrix4(j.matrixWorld);
    const dir = new THREE.Vector3(0, 0, -1).applyMatrix3(frame).normalize();
    const L = c === t && s === 1 ? THUMB[1][0] : c.lens[s];
    return { a, b: a.clone().addScaledVector(dir, L), r0: c.radii[s][0], r1: c.radii[s][1], frame, palm: new THREE.Vector3(-1, 0, 0).applyMatrix3(frame).normalize() };
  }));
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** The glove's distance shape: group 0 is the palm and wrist; each finger a group webbed to it. */
function gloveShape(side, pose) {
  const s = new SDF();
  const flatX = new THREE.Matrix3();   // identity: flatten across the hand's thickness
  // Palm: four metacarpals fanned from the wrist to the knuckles, fused, with the pads on the palm side
  FINGERS.forEach((fd, i) => s.cone(V(0.0005, side * fd.y * 0.5, -0.02), V(-0.0015, side * fd.y, -0.086), 0.0128 - i * 0.0004, 0.0122 - i * 0.0007,
    { k: 0.013, zone: 'palm', flat: 0.84, frame: flatX }));
  s.ellipsoid(V(0.002, 0, -0.056), V(0.0075, 0.032, 0.03), { k: 0.012, zone: 'palm' });                           // back of the hand
  s.ellipsoid(V(-0.0085, side * 0.002, -0.073), V(0.0072, 0.035, 0.012), { k: 0.008, zone: 'palm' });            // pad under the knuckles
  s.ellipsoid(V(-0.0065, -side * 0.022, -0.04), V(0.0105, 0.012, 0.03), { k: 0.011, zone: 'palm' });             // heel, little-finger side
  s.ellipsoid(V(-0.0075, side * 0.019, -0.03), V(0.0118, 0.0148, 0.026), { k: 0.011, zone: 'palm' });            // heel, thumb side
  s.ellipsoid(V(0.001, 0, 0.004), V(0.0184, 0.0248, 0.027), { k: 0.012, zone: 'wrist' });   // (into the forearm's cuff)
  // A pose that moves the thumb's root swings its metacarpal (the web and the ball of the thumb) out to it
  if (pose.thumbRoot) s.cone(V(CMC[0], side * CMC[1], CMC[2]), V(pose.thumbRoot[0], side * pose.thumbRoot[1], pose.thumbRoot[2]), 0.0132, 0.0114, { k: 0.012, zone: 'palm' });
  // The knuckle guard
  s.box(V(0.0112, side * 0.0005, -0.0805), V(0.0036, 0.0365, 0.0085), 0.0032, { k: 0.004, zone: 'guard' });
  FINGERS.forEach((fd) => s.ellipsoid(V(0.0128, side * fd.y, -0.081), V(0.0042, 0.0074, 0.0074), { k: 0.0025, zone: 'guard' }));
  // Fingers and thumb: tapered capsules a little flatter than wide, only the first segment webbed to the palm
  skeleton(side, pose).forEach((segs, f) => {
    const g = f + 1;
    segs.forEach((q, i) => s.cone(q.a, q.b, q.r0, q.r1, {
      k: i ? 0.0028 : 0, zone: 'finger', flat: f === 4 ? 0.9 : 0.86, frame: q.frame,
      extra: { g, web: i === 0 ? (f === 4 ? 0.012 : 0.0075) : 0, seg: i, last: i === segs.length - 1, thumb: f === 4, palmDir: q.palm }
    }));
    // moulded rubber pads on the backs of the first two segments (the thumb's first)
    segs.forEach((q, i) => {
      if (i > (f === 4 ? 0 : 1)) return;
      const L = q.a.distanceTo(q.b), back = q.palm.clone().negate();
      const c = q.a.clone().lerp(q.b, 0.5).addScaledVector(back, q.r0 * 0.8);
      s.box(c, V(0.0022, q.r0 * 0.7, L * (i ? 0.3 : 0.34)), 0.0019, { k: 0.0016, zone: 'guard', frame: q.frame, extra: { g } });
    });
  });
  return s;
}

/** Hand-specific distance: the palm group, plus each finger (its own blend) webbed to the palm by its first segment. */
function gloveDist(s) {
  s.compile();
  const base = Int32Array.from(s.p.filter((q) => !q.g).map((q) => q.i)), groups = new Map();
  s.p.forEach((q) => { if (q.g) { if (!groups.has(q.g)) groups.set(q.g, []); groups.get(q.g).push(q); } });
  const fingers = [...groups.values()].map((list) => {
    let cx = 0, cy = 0, cz = 0;
    list.forEach((q) => { cx += q.bx; cy += q.by; cz += q.bz; });
    cx /= list.length; cy /= list.length; cz /= list.length;
    const r = Math.max(...list.map((q) => Math.sqrt((q.bx - cx) ** 2 + (q.by - cy) ** 2 + (q.bz - cz) ** 2) + q.br));
    return { list: Int32Array.from(list.map((q) => q.i)), web: list[0].i, webK: list[0].web, cx, cy, cz, r };
  });
  s.dist = (x, y, z) => {
    const palm = s.union(base, x, y, z);
    let d = palm;
    for (let i = 0; i < fingers.length; i++) {
      const F = fingers[i], dx = x - F.cx, dy = y - F.cy, dz = z - F.cz;
      if (Math.sqrt(dx * dx + dy * dy + dz * dz) - F.r > d + 0.014) continue;
      const f = s.union(F.list, x, y, z);
      if (f < d) d = f;
      const wk = F.webK;
      if (wk > 0) {
        const di = s.one(F.web, x, y, z), hh = wk - Math.abs(palm - di);
        const m = Math.min(palm, di) - (hh > 0 ? hh * hh / wk * 0.25 : 0);
        if (m < d) d = m;
      }
    }
    return d;
  };
  return s;
}

/** Vertex colour, roughness and bump per zone, with a stitched seam where the palm leather meets the back. */
function shadeGlove(side) {
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const ss = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  return (p, n, ao, q) => {
    let c = GLOVE.fabric, rough = 0.93, bump = 1;
    let seam = 0;
    const leatherBy = (dot, thr) => {
      const t = ss(thr - 0.06, thr + 0.06, dot);
      seam = Math.max(seam, 1 - Math.min(1, Math.abs(dot - thr) / 0.035));
      return t;
    };
    let t = 0;
    switch (q.zone) {
      case 'palm': t = leatherBy(-n.x, 0.2); break;
      case 'wrist': t = leatherBy(-n.x, 0.35) * (1 - ss(-0.004, 0.004, p.z)); break;
      case 'finger':
        if (q.last && !q.thumb) t = 1;
        else if (q.last && q.thumb) t = Math.max(leatherBy(n.dot(q.palmDir), -0.3), 0);
        else t = leatherBy(n.dot(q.palmDir), q.thumb ? -0.1 : 0.05);
        break;
      case 'cuff': c = GLOVE.cuff; rough = 0.9; bump = 0.7; break;
      case 'strap': c = GLOVE.strap; rough = 0.82; bump = 0.5; break;
      case 'band': c = GLOVE.watch; rough = 0.7; bump = 0.4; break;
      case 'guard': c = GLOVE.guard; rough = 0.5; bump = 0; break;
    }
    if (t > 0) { c = mix(c, GLOVE.leather, t); rough += (0.58 - rough) * t; bump += (0.2 - bump) * t; }
    const k = ao * (1 - 0.35 * seam * seam);
    return [c[0] * k, c[1] * k, c[2] * k, rough, bump];
  };
}

/** Meshing a glove, as steps (see meshSDFSteps); returns the geometry. */
function* gloveSteps(side, poseName) {
  const pose = POSES[poseName] || POSES.wrap;
  return yield* meshShape(gloveDist(gloveShape(side, pose)), side);
}

/**
 * The glove's gauntlet cuff, on the forearm (so a bent wrist bends at the wrist, not halfway up the
 * cuff): a band from just inside the hand's wrist to under the sleeve, with its hook-and-loop strap, or
 * on the left wrist the watch's band. Meshed along Z like the hand, then turned to run up the forearm (+Y).
 */
function* cuffSteps(side, watch) {
  const s = new SDF();
  s.band(V(0.0012, 0, 0.03), 0.0224, 0.0288, 0.034, 0.006, { zone: 'cuff', taper: 0.06 });
  if (watch) s.band(V(0.0012, 0, 0.02), 0.0242, 0.0306, 0.0072, 0.0025, { k: 0.0012, zone: 'band' });
  else {
    s.band(V(0.0012, 0, 0.02), 0.024, 0.0304, 0.0092, 0.003, { k: 0.0012, zone: 'strap' });
    s.box(V(0.0248, side * 0.007, 0.02), V(0.0028, 0.015, 0.0078), 0.0024, { k: 0.001, zone: 'strap' });
  }
  const geo = yield* meshShape(s, side);
  return geo.rotateX(-Math.PI / 2);
}

function* meshShape(s, side) {
  const min = V(1, 1, 1), max = V(-1, -1, -1);
  s.p.forEach((q) => { const b = q.bound; min.min(V(b.c.x - b.r, b.c.y - b.r, b.c.z - b.r)); max.max(V(b.c.x + b.r, b.c.y + b.r, b.c.z + b.r)); });
  min.subScalar(0.004); max.addScalar(0.004);
  return yield* meshSDFSteps(s, min, max, 0.0024, shadeGlove(side));
}

/** Meshes by key ('hand|side|pose', 'cuff|side|watch'): built once, by an idle-time job or on first use. */
const geoCache = new Map(), jobs = new Map();
function stepsFor(key) {
  const [kind, side, a] = key.split('|');
  return kind === 'hand' ? gloveSteps(+side, a) : cuffSteps(+side, a === 'true');
}
function meshFor(key) {
  let g = geoCache.get(key);
  if (g) return g;
  const it = jobs.get(key) || stepsFor(key);
  let r = it.next();
  while (!r.done) r = it.next();
  jobs.delete(key);
  geoCache.set(key, (g = r.value));
  return g;
}

/** Watch head on the back of the left wrist (on the forearm's cuff): steel case, bezel, crown, a dark dial with lume. */
let dialMat = null;
function addWatch(arm) {
  if (!dialMat) {
    const dial = Assets.canvasTex(128, (ctx, w) => {
      ctx.fillStyle = '#0d1115'; ctx.fillRect(0, 0, w, w);
      ctx.translate(w / 2, w / 2);
      for (let i = 0; i < 12; i++) {
        ctx.save(); ctx.rotate((i / 12) * Math.PI * 2);
        ctx.fillStyle = i % 3 ? '#c9d2c4' : '#e8f2d8';
        ctx.fillRect(-(i % 3 ? 2 : 4), -56, i % 3 ? 4 : 8, i % 3 ? 10 : 16);
        ctx.restore();
      }
      ctx.strokeStyle = '#dfe8d6'; ctx.lineCap = 'round';
      ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(26, -24); ctx.stroke();
      ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-12, -44); ctx.stroke();
      ctx.strokeStyle = '#e0533b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(30, 40); ctx.stroke();
      ctx.fillStyle = '#9aa39a'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
    }, { clamp: true });
    dialMat = new THREE.MeshStandardMaterial({ map: dial, roughness: 0.25, metalness: 0.1, emissive: 0x152015, emissiveIntensity: 0.6 });
  }
  const g = new THREE.Group();
  g.position.set(0.0262, 0.02, 0);
  g.rotation.z = -Math.PI / 2;   // the case's axis along +X, out of the back of the wrist (its +X toward the hand)
  const steel = M.steel;
  const mk = (geo, mat, y = 0) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; g.add(m); return m; };
  mk(Assets.latheGeo('watch_case', [[0, 0], [0.0118, 0], [0.0128, 0.0015], [0.0128, 0.0042], [0.0118, 0.0056], [0, 0.0056]], 32), steel).rotation.x = Math.PI / 2;
  mk(Assets.getGeo('watch_bezel', () => new THREE.TorusGeometry(0.0112, 0.0014, 8, 36)), M.steelDark, 0.006).rotation.x = Math.PI / 2;
  const face = mk(Assets.getGeo('watch_dial', () => new THREE.CircleGeometry(0.0098, 32)), dialMat, 0.0058);
  face.rotation.x = -Math.PI / 2;
  const crown = mk(Assets.cylGeo(0.0018, 0.0018, 0.003, 10), steel, 0.003);
  crown.rotation.z = Math.PI / 2; crown.position.x = 0.0135;
  arm.add(g);
}

/**
 * A gloved hand in pose poseName (POSES); side +1 right, -1 left. The fingers never move once posed,
 * so each hand is meshed once per pose and shared.
 */
function makeHand(side, poseName) {
  const hand = new THREE.Group();
  hand.add(new THREE.Mesh(meshFor(`hand|${side}|${POSES[poseName] ? poseName : 'wrap'}`), glove()));
  return hand;
}

/**
 * Mesh the usual gloves while the page idles (a few milliseconds a slice, so the menu never stutters);
 * a weapon equipped before they are done finishes its own at once.
 */
export function prewarmHands() {
  const todo = ['cuff|1|false', 'cuff|-1|true', ...PREWARM.map(([side, pose]) => `hand|${side}|${pose}`)];
  const idle = window.requestIdleCallback ? (fn) => window.requestIdleCallback(fn, { timeout: 200 }) : (fn) => setTimeout(() => fn(null), 16);
  const slice = (deadline) => {
    const end = performance.now() + Math.min(8, deadline && deadline.timeRemaining ? Math.max(3, deadline.timeRemaining()) : 6);
    while (todo.length && performance.now() < end) {
      const key = todo[0];
      if (geoCache.has(key)) { todo.shift(); continue; }
      if (!jobs.has(key)) jobs.set(key, stepsFor(key));
      const it = jobs.get(key);
      let r = { done: false };
      while (!r.done && performance.now() < end) r = it.next();
      if (r.done) { jobs.delete(key); geoCache.set(key, r.value); todo.shift(); }
    }
    if (todo.length) idle(slice);
  };
  idle(slice);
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

// ---- the sleeve ------------------------------------------------------------------------------

const SLEEVE_LEN = 0.3;
/**
 * The sleeve along +Y from its hem (y 0) to a closed end past the elbow; its oval is thinner along X
 * (through the wrist) than along Z (across it).
 */
function sleeveGeometry() {
  return Assets.getGeo('vm_sleeve2', () => {
    const NU = 40, rows = [];
    const ss = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
    // hem: the inside lip, the rolled edge, then the sleeve
    rows.push({ y: 0.012, k: 0.86, inner: true }, { y: 0.0015, k: 0.9, inner: true }, { y: 0, k: 0.97 }, { y: 0.002, k: 1.02 });
    for (let i = 0; i <= 34; i++) rows.push({ y: 0.006 + (SLEEVE_LEN - 0.006) * Math.pow(i / 34, 1.25), k: 1 });
    // closed end
    for (let i = 1; i <= 5; i++) { const a = (i / 5) * Math.PI / 2; rows.push({ y: SLEEVE_LEN + 0.03 * Math.sin(a), k: Math.cos(a) * 0.98 + 0.02 }); }
    const pos = [], uv = [];
    rows.forEach((r) => {
      const y = r.y, v = Math.min(1, y / SLEEVE_LEN);
      const a0 = 0.0298 + 0.012 * ss(0.05, 1, v) + 0.003 * Math.sin(Math.PI * Math.min(1, v * 1.3));
      const b0 = 0.0355 + 0.012 * ss(0.05, 1, v) + 0.003 * Math.sin(Math.PI * Math.min(1, v * 1.3));
      for (let j = 0; j <= NU; j++) {
        const th = (j / NU) * Math.PI * 2;
        let d = 0;
        if (!r.inner) {
          // compression folds above the cuff, leaning round the arm, fading toward the elbow
          const bunch = 1 - ss(0.03, 0.16, y);
          d += 0.0021 * bunch * Math.sin(y / 0.017 * Math.PI * 2 + 1.7 * Math.sin(th + 0.6) + 0.9 * Math.sin(2 * th + 1.3));
          d += 0.0009 * Math.sin(3 * th + y * 9) + 0.0007 * Math.sin(5 * th - y * 14);
          d += y < 0.016 ? 0.0012 * (1 - y / 0.016) : 0;   // the hem's roll
          d -= 0.0012 * Math.pow(Math.max(0, Math.cos(th - Math.PI)), 24);   // seam along the underside
        }
        const k = r.k;
        pos.push(Math.cos(th) * (a0 + d) * k, y, Math.sin(th) * (b0 + d) * k);
        uv.push(j / NU, y / 0.1);
      }
    });
    const idx = [];
    for (let r = 0; r < rows.length - 1; r++) for (let j = 0; j < NU; j++) {
      const a = r * (NU + 1) + j, b = a + 1, c = a + NU + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // the seam column shares its normals
    const n = g.attributes.normal;
    for (let r = 0; r < rows.length; r++) {
      const a = r * (NU + 1), b = a + NU;
      const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
      n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
    }
    return g;
  });
}

const SLEEVE_GAP = 0.042;   // the sleeve's hem sits this far up the forearm, so the glove's cuff shows

/** The forearm from the wrist up: the glove's cuff (and the watch on the left), then the sleeve. */
function makeArm(side, watch) {
  const arm = new THREE.Group();
  arm.add(new THREE.Mesh(meshFor(`cuff|${side}|${!!watch}`), glove()));
  const sl = new THREE.Mesh(sleeveGeometry(), sleeve());
  sl.position.y = SLEEVE_GAP;
  arm.add(sl);
  if (watch) addWatch(arm);
  return arm;
}
const _a = new THREE.Vector3(), _d = new THREE.Vector3(), _x = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();
/** Lay a forearm from a hand's wrist toward its elbow, rolled so the cuff's and sleeve's oval follows the wrist. */
export function poseArm(arm, hand, elbow) {
  _d.subVectors(elbow, hand.position).normalize();
  _a.copy(hand.position);
  _x.set(1, 0, 0).applyQuaternion(hand.quaternion);
  _x.addScaledVector(_d, -_x.dot(_d));
  if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0).addScaledVector(_d, -_d.x);
  _x.normalize();
  _z.crossVectors(_x, _d);
  _m.makeBasis(_x, _d, _z);
  arm.quaternion.setFromRotationMatrix(_m);
  arm.position.copy(_a);
}

const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
const DEG = Math.PI / 180;
/**
 * Support hand cupping a round handguard from below: centre [x, y, z] (z where the palm sits), radius r
 * (out to the glove's palm). o.dir is where the palm presses in the x-y plane (default under the
 * handguard, a little to the left). The fingers leave the palm across the handguard and forward (o.fwd,
 * radians toward the muzzle) so their curl wraps up its far side, and the thumb lies along the near side.
 * o.pose names the fitted pose (poses.js), o.lift moves the hand along the palm's normal (the fit's
 * contact). The elbow follows from the hand, so the wrist bends as a wrist can: o.ext degrees of
 * extension (the back of the hand toward the forearm, default 40, so the forearm hangs below the gun)
 * and o.dev of deviation (negative is toward the little finger, default -20), o.reach metres away.
 * Returns { pose, pos, palm, fingers, elbow }.
 */
export function underGrip(centre, r, o = {}) {
  const d = norm(o.dir || [-0.36, -0.93]);
  const palm = [-d[0], -d[1], 0];
  const fwd = o.fwd ?? 0.6;
  const f = norm([-d[1] * Math.cos(fwd), d[0] * Math.cos(fwd), -Math.sin(fwd)]);
  const bx = new THREE.Vector3(d[0], d[1], 0);
  const bz = new THREE.Vector3(-f[0], -f[1], -f[2]);
  // the palm's face is 0.017 inside the hand's mid-plane, its middle 0.047 ahead of the wrist
  const contact = new THREE.Vector3(centre[0] + d[0] * r, centre[1] + d[1] * r, centre[2]);
  const wrist = contact.clone().addScaledVector(bx, 0.017 - (o.lift || 0)).addScaledVector(bz, 0.047);
  // the forearm's line: fingers + tan(ext) palm - tan(dev) thumb (a left hand's thumb is -Y)
  const by = new THREE.Vector3().crossVectors(bz, bx);
  const fa = new THREE.Vector3(...f).addScaledVector(bx, -Math.tan((o.ext ?? 40) * DEG))
    .addScaledVector(by, Math.tan((o.dev ?? -20) * DEG)).normalize();
  const reach = o.reach || 0.32;
  const r4 = (v) => +v.toFixed(4);
  return {
    pose: o.pose || 'support', pos: wrist.toArray().map(r4), palm: palm.map(r4), fingers: f.map(r4),
    elbow: wrist.clone().addScaledVector(fa, -reach).toArray().map(r4)
  };
}

export function addHands(root, parts, spec) {
  if (!spec) return;
  const mk = (key, side, watch) => {
    const s = spec[key];
    if (!s) return;
    const hand = makeHand(side, s.pose);
    hand.position.fromArray(s.pos);
    orientHand(hand, s.palm, s.fingers);
    root.add(hand);
    const arm = makeArm(side, watch);
    root.add(arm);
    const elbow = new THREE.Vector3().fromArray(s.elbow);
    parts[key + 'Hand'] = hand; parts[key + 'Arm'] = arm;
    parts[key + 'Base'] = { pos: hand.position.clone(), quat: hand.quaternion.clone(), elbow };
    poseArm(arm, hand, elbow);
  };
  mk('right', 1, false);
  mk('left', -1, true);
}
