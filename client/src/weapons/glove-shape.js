/**
 * The shape of the gloves: pure geometry (no materials, no page), so a worker can mesh them (mesh-recipes.js) and
 * tools/fit/ can load it in Node.
 *
 * The hand is a tactical glove modelled as one signed-distance shape (weapons/sdf.js) over real anatomy:
 * metacarpals fanned to knuckles that lie on an arc (the middle one furthest forward and highest), the
 * extensor tendons on the back, the two heels of the palm, a thumb on its own metacarpal with the muscle
 * round it and the web to the index, and fingers thinner between their joints than at them (each webbed to
 * the palm only, so fingers side by side stay apart). gloveFields() gives each vertex its smooth distances to
 * the panels' edges, joints and seams, and weapons/glove-material.js draws them: coyote knit on the back,
 * brown leather on the palm side and over the fingertips, stitched seams, a moulded knuckle guard, creases
 * at the joints. The cuff is the glove's gauntlet, on the forearm (see hands.js).
 *
 *   gloveSteps(side, poseName, h), cuffSteps(side, watch, h)   generators that mesh one and return its geometry
 *                              (h: the grid's step, 0.0024 for the first-person ones)
 *   skeleton, gloveShape, gloveDist, gloveFields, CMC          the parts, for the fitting tools
 *
 * Local frame of a hand: wrist at the origin, palm faces -X, fingers extend along -Z and curl toward the palm.
 * side = +1 for the right hand, -1 for the left (the thumb is on the +Y side of the right hand).
 */
import * as THREE from 'three';
import { POSES } from './poses.js';
import { SDF, meshSDFSteps } from './sdf.js';

/**
 * Fingers, index to little: the knuckle (x out of the back, y across, z along the hand), segment lengths,
 * radius at the knuckle.
 */
const FINGERS = [
  { x: -0.002, y: 0.0262, z: -0.0875, len: [0.041, 0.025, 0.021], r: 0.0093 },
  { x: -0.0008, y: 0.0085, z: -0.0895, len: [0.0445, 0.028, 0.022], r: 0.0096 },
  { x: -0.0015, y: -0.0088, z: -0.0865, len: [0.0415, 0.026, 0.021], r: 0.0091 },
  { x: -0.0035, y: -0.0245, z: -0.081, len: [0.034, 0.021, 0.0185], r: 0.0081 }
];
const THUMB = [[0.0275, 0.0108, 0.01], [0.0215, 0.0102, 0.0088]];   // [length, root radius, tip radius]
export const CMC = [-0.0095, 0.0205, -0.012];   // the thumb's base joint, on the palm side by the wrist (its metacarpal starts here)

/** Joint chains of a pose: for each finger and the thumb, its segments { a, b, r0, r1, frame }. */
export function skeleton(side, pose) {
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
    base.position.set(fd.x, side * fd.y, fd.z);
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
  const t = chain(tRoot, [THUMB[0][0], THUMB[1][0]], THUMB.map(([, r0, r1]) => [r0, r1]));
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
export function gloveShape(side, pose) {
  const s = new SDF();
  const flatX = new THREE.Matrix3();   // identity: flatten across the hand's thickness
  // Palm: four metacarpals fanned from the wrist to the knuckles, fused, with the pads on the palm side
  FINGERS.forEach((fd, i) => s.cone(V(0.0012, side * fd.y * 0.52, -0.02), V(fd.x + 0.0006, side * fd.y, fd.z + 0.003), 0.0128 - i * 0.0005, 0.0118 - i * 0.0008,
    { k: 0.012, zone: 'palm', flat: 0.78, frame: flatX }));
  s.ellipsoid(V(0.0015, side * 0.001, -0.05), V(0.0078, 0.029, 0.03), { k: 0.012, zone: 'palm' });               // back of the hand
  s.ellipsoid(V(-0.0075, side * 0.002, -0.073), V(0.0066, 0.033, 0.011), { k: 0.008, zone: 'palm' });            // pad under the knuckles
  s.ellipsoid(V(-0.0062, -side * 0.0215, -0.038), V(0.0102, 0.0108, 0.028), { k: 0.011, zone: 'palm' });         // heel, little-finger side
  s.ellipsoid(V(0.001, 0, 0.004), V(0.0184, 0.0248, 0.027), { k: 0.012, zone: 'wrist' });   // (into the forearm's cuff)
  // The knuckles, and the tendons running up to them
  FINGERS.forEach((fd, i) => {
    s.cone(V(0.0092, side * fd.y * 0.42, -0.03), V(fd.x + 0.0092, side * fd.y, fd.z + 0.012), 0.0016, 0.0026, { k: 0.005, zone: 'palm' });
    s.ellipsoid(V(fd.x + 0.0072, side * fd.y, fd.z + 0.001), V(0.0058, 0.0078 - i * 0.0004, 0.0092), { k: 0.005, zone: 'palm' });
  });
  // The thumb's metacarpal, the muscle round it, and the web of skin to the index's metacarpal
  const c = V(CMC[0], side * CMC[1], CMC[2]), tr = pose.thumbRoot || [-0.01, 0.03, -0.024], r = V(tr[0], side * tr[1], tr[2]);
  const along = (t) => c.clone().lerp(r, t), index = (t) => V(0.0012, side * 0.0262 * (0.52 + 0.48 * t), -0.02 - 0.0675 * t);
  s.cone(c, r, 0.0116, 0.0112, { k: 0.014, zone: 'palm' });
  s.cone(along(0.1).lerp(V(-0.006, side * 0.008, -0.03), 0.3), along(0.62).lerp(V(-0.006, side * 0.008, -0.04), 0.25), 0.0118, 0.0105, { k: 0.014, zone: 'palm' });
  s.cone(along(0.45), index(0.18), 0.0105, 0.0095, { k: 0.014, zone: 'palm' });
  s.cone(along(0.72), index(0.42), 0.0072, 0.0072, { k: 0.016, zone: 'palm' });
  // The knuckle guard: a slim strip moulded over the knuckles' arc
  for (let i = 0; i < 3; i++) {
    const a = FINGERS[i], b = FINGERS[i + 1];
    s.cone(V(a.x + 0.0098, side * a.y, a.z + 0.0025), V(b.x + 0.0098, side * b.y, b.z + 0.0025), 0.0046 - i * 0.0002, 0.0044 - i * 0.0002, { k: 0.003, zone: 'guard' });
  }
  // Fingers and thumb: thinner between the joints, a pad at the tip; only the first segment is webbed to the palm
  skeleton(side, pose).forEach((segs, f) => {
    const g = f + 1, thumb = f === 4;
    segs.forEach((q, i) => {
      const last = i === segs.length - 1, waist = last ? 1 : 0.97;
      s.cone(q.a, q.b, q.r0 * (i ? 0.98 : 1), q.r1 * waist, {
        k: i ? 0.0024 : 0, zone: 'finger', flat: thumb ? 0.9 : 0.88, frame: q.frame,
        extra: { g, web: i === 0 ? (thumb ? 0.012 : 0.0075) : 0 }
      });
    });
    segs.forEach((q, i) => {
      const back = q.palm.clone().negate(), L = q.a.distanceTo(q.b);
      // the joint's knuckle, on the back; the pad under the tip
      if (i || thumb) s.ellipsoid(q.a.clone().addScaledVector(back, q.r0 * 0.14), V(q.r0 * 0.94, q.r0 * 1, q.r0 * 1.25), { k: 0.003, zone: 'finger', frame: q.frame, extra: { g } });
      if (i === segs.length - 1) s.ellipsoid(q.a.clone().lerp(q.b, 0.72).addScaledVector(q.palm, q.r1 * 0.22), V(q.r1 * 0.84, q.r1 * 1.02, L * 0.42), { k: 0.004, zone: 'finger', frame: q.frame, extra: { g } });
    });
  });
  return s;
}

/** Hand-specific distance: the palm group, plus each finger (its own blend) webbed to the palm by its first segment. */
export function gloveDist(s) {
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
  s.palm = (x, y, z) => s.union(base, x, y, z);
  return s;
}

/**
 * Panel fields: what each vertex tells the glove's material (see glove-material.js), as a function of its
 * position. Every field is a smooth distance, blended between the parts of the hand that meet at the
 * point (the palm, the thumb's metacarpal, a finger's segments), so the seams drawn from them run clean.
 */
export function gloveFields(s, side, pose) {
  const sk = skeleton(side, pose), rel = new THREE.Vector3(), out = [0, 0, 0, 0, 0, 0, -1, 0];
  const ss = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const smax = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)); return Math.max(a, b) + h * h / k * 0.25; };
  const chains = sk.map((segs, f) => {
    let u = f === 4 ? 0.046 : -FINGERS[f].z;
    return segs.map((q, i) => {
      const L = q.a.distanceTo(q.b), o = { a: q.a, dir: q.b.clone().sub(q.a).divideScalar(L), palm: q.palm, L, r0: q.r0, r1: q.r1, u, i, last: i === segs.length - 1, thumb: f === 4 };
      u += L;
      return o;
    });
  });
  const c = V(CMC[0], side * CMC[1], CMC[2]), root = sk[4][0].a, metaL = c.distanceTo(root);
  const metaDir = root.clone().sub(c).divideScalar(metaL), metaPalm = sk[4][0].palm.clone().add(V(-0.6, 0, 0));
  metaPalm.addScaledVector(metaDir, -metaPalm.dot(metaDir)).normalize();
  const meta = { a: c, dir: metaDir, palm: metaPalm, L: metaL, r0: 0.0138, r1: 0.0112, u: 0, i: 0, meta: true };
  const guard = FINGERS.map((fd) => [side * fd.y, fd.z + 0.0025]);

  return (p, n, ao) => {
    let w = 0, leather = 0, along = 0, crease = 0, strength = 0;
    const add = (k, l, u, cr, st) => { w += k; leather += k * l; along += k * u; if (st * k > strength) { strength = st * k; crease = cr; } };
    /** A segment's part: the side seam a little to the palm side of its middle, the leather cap over the tip, the joints. */
    const segment = (q, d0) => {
      rel.subVectors(p, q.a);
      const t = rel.dot(q.dir), h = rel.dot(q.palm), tc = Math.min(q.L, Math.max(0, t)), r = q.r0 + (q.r1 - q.r0) * tc / q.L;
      const d = Math.sqrt(Math.max(0, rel.lengthSq() - 2 * t * tc + tc * tc)) - r;
      const k = Math.exp(-Math.max(0, d - d0) / 0.0018);
      if (k < 1e-4) return;
      let l = h - (q.meta ? 0.002 : 0.0012);
      if (q.last) l = smax(l, t - q.L * 0.62, 0.006);
      const joint = t < q.L * 0.5 || q.last ? t : t - q.L, first = q.i === 0 && t < q.L * 0.5;
      add(k, l, q.u + t, joint, q.meta ? 0 : (first && !q.thumb ? 0.35 : 0.8) * (1 - ss(0.003, 0.0095, Math.abs(joint))));
    };
    // the finger (or the thumb) the point is on, if it is nearer than the palm's parts by more than the blend
    let own = -1, best = 1e9;
    chains.forEach((segs, f) => segs.forEach((q) => {
      rel.subVectors(p, q.a);
      const t = Math.min(q.L, Math.max(0, rel.dot(q.dir))), r = q.r0 + (q.r1 - q.r0) * t / q.L;
      const d = Math.sqrt(Math.max(0, rel.lengthSq() - 2 * rel.dot(q.dir) * t + t * t)) - r;
      if (d < best) { best = d; own = f; }
    }));
    const palm = s.palm(p.x, p.y, p.z), d0 = Math.min(palm, best);
    chains[own].forEach((q) => segment(q, d0));
    const kp = Math.exp(-Math.max(0, palm - d0) / 0.0018);
    if (kp > 1e-4) {
      // the palm: the seam lies in a plane through the hand's edges; the leather stops short of the wrist
      const y = p.y * side, wrist = 1 - ss(0.002, 0.02, Math.abs(p.z + 0.004));
      const lp = -smax(p.x + 0.0022 - 0.002 * ss(0.01, 0.03, y), p.z + 0.012, 0.01);
      // the thumb's side of the palm goes over to the thumb's own seam
      rel.subVectors(p, meta.a);
      const t = rel.dot(meta.dir), h = rel.dot(meta.palm), tc = Math.min(meta.L, Math.max(0, t));
      const dm = Math.sqrt(Math.max(0, rel.lengthSq() - 2 * t * tc + tc * tc)) - (meta.r0 + (meta.r1 - meta.r0) * tc / meta.L);
      const m = (1 - ss(0.005, 0.014, dm)) * ss(-0.1, 0.35, t / meta.L);
      add(kp, lp + (h - 0.002 - lp) * m, -p.z + (t + p.z) * m, p.z + 0.004, 0.4 * wrist * (1 - ss(0.001, 0.02, -0.008 - p.x)) * (1 - m));
    }
    // the guard: a strip along the knuckles' arc, narrower between them
    let g = -0.02;
    if (p.x > 0) {
      for (let i = 0; i < 3; i++) {
        const [ay, az] = guard[i], [by, bz] = guard[i + 1], ey = by - ay, ez = bz - az, l2 = ey * ey + ez * ez;
        const t = Math.min(1, Math.max(0, ((p.y - ay) * ey + (p.z - az) * ez) / l2));
        const d = Math.hypot(p.y - ay - ey * t, p.z - az - ez * t);
        g = Math.max(g, 0.0066 + 0.0007 * Math.cos(t * Math.PI * 2) - d);
      }
      g = Math.min(g, p.x - 0.0055);
    }
    out[0] = leather / w; out[1] = g; out[2] = along / w; out[3] = ao;
    out[4] = crease; out[5] = Math.min(1, strength / w); out[6] = -0.02; out[7] = 0;
    return out;
  };
}

/** Meshing a glove, as steps (see meshSDFSteps); returns the geometry. */
export function* gloveSteps(side, poseName, h) {
  const pose = POSES[poseName] || POSES.wrap, s = gloveDist(gloveShape(side, pose));
  return yield* meshShape(s, gloveFields(s, side, pose), h);
}

/**
 * The glove's gauntlet cuff, on the forearm (so a bent wrist bends at the wrist, not halfway up the
 * cuff): a band from just inside the hand's wrist to under the sleeve, with its hook-and-loop strap, or
 * on the left wrist the watch's band. Meshed along Z like the hand, then turned to run up the forearm (+Y).
 */
export function* cuffSteps(side, watch, h) {
  const s = new SDF();
  s.band(V(0.0006, 0, 0.033), 0.0236, 0.0306, 0.031, 0.005, { zone: 'cuff', taper: 0.06 });
  if (watch) s.band(V(0.0006, 0, 0.02), 0.025, 0.032, 0.0072, 0.0025, { k: 0.0012, zone: 'band' });
  else {
    s.band(V(0.0006, 0, 0.02), 0.0248, 0.0318, 0.0092, 0.003, { k: 0.0012, zone: 'strap' });
    s.box(V(0.0248, side * 0.007, 0.02), V(0.0028, 0.015, 0.0078), 0.0024, { k: 0.001, zone: 'strap' });
  }
  // the strap's edges (the band round the wrist, and the pull tab on the back)
  const strap = (p) => {
    const z = Math.abs(p.z - 0.02);
    if (watch) return 0.0068 - z;
    const ty = Math.abs(p.y - side * 0.007) - 0.013, tz = z - 0.0058;
    const tab = p.x > 0 ? 0.002 - Math.hypot(Math.max(ty, 0), Math.max(tz, 0)) - Math.min(Math.max(ty, tz), 0) : -0.02;
    return Math.max(0.0088 - z, tab);
  };
  const geo = yield* meshShape(s, (p, n, ao) => [-0.02, -0.02, 0, ao, 0, 0, strap(p), 1], h);
  return geo.rotateX(-Math.PI / 2);
}

function* meshShape(s, fields, h = 0.0024) {
  const min = V(1, 1, 1), max = V(-1, -1, -1);
  s.p.forEach((q) => { const b = q.bound; min.min(V(b.c.x - b.r, b.c.y - b.r, b.c.z - b.r)); max.max(V(b.c.x + b.r, b.c.y + b.r, b.c.z + b.r)); });
  min.subScalar(h * 1.7); max.addScalar(h * 1.7);
  return yield* meshSDFSteps(s, min, max, h, fields);
}
