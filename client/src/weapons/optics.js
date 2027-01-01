/**
 * Optics and iron sights. `sy` is the optical centre height above the bore, which must match the
 * gun's sightY (Config.WEAPONS for its own sight, weapons/attachments.js for one put on) so aiming
 * down sights lines up.
 * Sights never take a weapon skin: each stands in a group marked plain (weapons/skins.js).
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { M, innerDark } from './kit.js';

/** A group a weapon skin leaves alone. */
export function plain(parent) {
  const g = new THREE.Group();
  g.userData.plain = true;
  parent.add(g);
  return g;
}

/**
 * Holographic sight, after a picture of the user's: a wide window deep inside a thick rounded
 * hood with a bare bevel round its rear face and a guard over it; below, a button panel that faces the shooter
 * (NV, down and up arrows, OFF, two cross-head screws); a battery tube across the front, a knob on the left. The
 * reticle is a green ring broken by four ticks, with a dot on the aim point. The tunnel widens forward to keep its
 * walls out of the view, and no tinted glass faces the shooter.
 * HOLO: the opening at the hood's rear face, from `sy` (half width, bottom, top, corner), how much it has grown at
 * the front glass, the hood's two ends, and the body's top. Third-person copies are a plain hood and body.
 */
const HOLO = { w: 0.0174, lo: -0.0132, hi: 0.0122, r: 0.0026, grow: 0.0017, rear: 0.022, front: -0.02, body: 0.0168 };
/** The opening's outline grown by d, as a ring for K.loft (counter-clockwise seen from behind, 7 points to a corner). */
const holoRing = (z, d) => {
  const r = HOLO.r + d, w = HOLO.w + d, hi = HOLO.hi + d, lo = HOLO.lo - Math.min(d, 0.0045), pts = [];
  [[w - r, lo + r], [w - r, hi - r], [r - w, hi - r], [r - w, lo + r]].forEach(([x, y], k) => {
    for (let i = 0; i < 7; i++) { const a = (k - 1 + i / 6) * Math.PI / 2; pts.push([x + r * Math.cos(a), y + r * Math.sin(a)]); }
  });
  return { z, pts };
};
/** Lines [x0, y0, x1, y1] drawn `t` wide as one flat mesh: the panel's lettering. */
const strokes = (key, t, lines) => Assets.getGeo(key, () => new THREE.ShapeGeometry(lines.map(([x0, y0, x1, y1]) => {
  const l = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / l * t / 2, uy = (y1 - y0) / l * t / 2;   // each end runs on by half the width, so corners close
  return new THREE.Shape([[x0 - ux + uy, y0 - uy - ux], [x1 + ux + uy, y1 + uy - ux], [x1 + ux - uy, y1 + uy + ux], [x0 - ux - uy, y0 - uy + ux]].map((q) => new THREE.Vector2(...q)));
})));
export function holoSight(K, parent, sy, z, railTop) {
  const p = plain(parent);
  const H = +(sy - HOLO.body - railTop).toFixed(4);   // the body's top above the rail
  K.box(p, 0.03, 0.007, 0.07, M.alloy, 0, railTop + 0.0035, z - 0.006, 0.0015);
  K.shape(p, `holo_body2_${H}`, [[0.0345, 0.004], [-0.046, 0.004, 0.003], [-0.046, H - 0.0055, 0.004], [-0.0285, H - 0.0035, 0.004], [-0.024, H, 0.002], [0.0295, H, 0.001]],
    0.0424, M.sightBlack, { edge: 0.0016, y: railTop, z });
  if (K.lod) {
    const W = HOLO.w, out = 0.0062;
    K.section(p, 'holo_hood2', [[-W - out, HOLO.lo - 0.005], [W + out, HOLO.lo - 0.005], [W + out, HOLO.hi + out, 0.007], [-W - out, HOLO.hi + out, 0.007]], HOLO.rear - HOLO.front, M.sightBlack,
      { y: sy, z: z + (HOLO.rear + HOLO.front) / 2, holes: [[[-W, HOLO.lo], [W, HOLO.lo], [W, HOLO.hi], [-W, HOLO.hi]]] });
    return;
  }
  const at = { y: sy, z, open: true, crease: 30 }, { rear, front, grow } = HOLO;
  // the hood: its dark tunnel, the housing (front lip, outside, rear face), the bare bevel and the guard over it
  K.loft(p, 'holo_tunnel', [holoRing(rear - 0.0007, 0), holoRing(front + 0.0005, grow)], M.inset, at);
  K.loft(p, 'holo_front', [holoRing(front + 0.0005, grow), holoRing(front, grow + 0.0005), holoRing(front, 0.0042), holoRing(front + 0.0008, 0.005), holoRing(rear - 0.0024, 0.005)], M.sightBlack, at);
  K.loft(p, 'holo_bevel', [holoRing(rear - 0.0024, 0.005), holoRing(rear, 0.0034)], M.steelBright, at);
  K.loft(p, 'holo_face', [holoRing(rear, 0.0034), holoRing(rear, 0.0006), holoRing(rear - 0.0007, 0)], M.sightBlack, at);
  K.loft(p, 'holo_guard', [holoRing(-0.0145, 0.0048), holoRing(-0.0145, 0.0062), holoRing(-0.0137, 0.007), holoRing(0.0157, 0.007), holoRing(0.0165, 0.0062), holoRing(0.0165, 0.0048)], M.sightBlack, at);
  // the guard's feet, screwed to the body's sides
  [-1, 1].forEach((s) => {
    K.shape(p, `holo_foot_${H}`, [[0.0265, 0.006, 0.002], [-0.0205, 0.006, 0.002], [-0.0205, H + 0.003, 0.003], [-0.012, H + 0.0062, 0.003], [0.013, H + 0.0062, 0.003], [0.0225, H + 0.001, 0.003]], 0.0042, M.sightBlack,
      { x: s * 0.0229, y: railTop, z, edge: 0.0009 });
    K.cylX(p, 0.0026, 0.0026, 0.001, M.steelDark, s * 0.0252, railTop + H - 0.004, z - 0.013, 16);
  });
  // battery tube across the front with its coin-slot cap, the knob on the left, the clamp's lever and cross-bolt
  K.cylX(p, 0.0072, 0.0072, 0.045, M.sightBlack, 0, railTop + 0.0112, z - 0.042, 24);
  K.cylX(p, 0.0064, 0.0064, 0.0036, M.steelDark, -0.0238, railTop + 0.0112, z - 0.042, 24);
  K.box(p, 0.0004, 0.0016, 0.009, M.inset, -0.0257, railTop + 0.0112, z - 0.042, 0);
  K.cylX(p, 0.0046, 0.0052, 0.0044, M.steelDark, -0.0268, railTop + 0.0102, z + 0.016, 24);
  K.box(p, 0.004, 0.009, 0.026, M.steelDark, 0.0172, railTop + 0.004, z - 0.006, 0.0012);
  K.cylX(p, 0.003, 0.003, 0.04, M.steel, 0, railTop + 0.002, z - 0.022, 10);

  // the button panel, on the body's sloping back: y runs up it from its foot, z out of it
  const back = K.group(p, 'holo_panel', 0, railTop + 0.0042, z + 0.0346), up = H - 0.0046;
  back.rotation.x = -Math.atan2(0.005, H - 0.004);
  K.section(back, `holo_plate_${H}`, [[-0.0205, 0, 0.002], [0.0205, 0, 0.002], [0.0211, up + 0.0006, 0.0004], [0.0168, up - 0.0016, 0.004], [-0.0168, up - 0.0016, 0.004], [-0.0211, up + 0.0006, 0.0004]], 0.0022, M.sightBlack, { edge: 0.0005 });
  const nv = 0.0098, key = 0.0044, arc = Array.from({ length: 13 }, (_, i) => { const a = (-28 + i * 236 / 12) * Math.PI / 180; return [0.0042 * Math.cos(a), nv + 0.0042 * Math.sin(a), 0]; });
  K.section(back, 'holo_ridge', [[-0.0166, 0.0012, 0.001], [0.0166, 0.0012, 0.001], [0.0166, nv - 0.002, 0.001], ...arc, [-0.0166, nv - 0.002, 0.001]], 0.0012, M.sightBlack, { z: 0.0013, edge: 0.0003 });
  const face = 0.0019;   // the ridge's face, which the buttons stand on
  const disc = (r, h, mat, x, y) => K.cylZ(back, r, r, h, mat, x, y, face + h / 2 - 0.0002, 28);
  disc(0.0033, 0.0003, M.inset, 0, nv);
  disc(0.0028, 0.0011, M.polymer, 0, nv);
  [-1, 1].forEach((s) => {
    K.box(back, 0.0102, 0.0060, 0.0003, M.inset, s * 0.0106, key, face, 0);
    K.box(back, 0.0092, 0.0050, 0.0016, M.polymer, s * 0.0106, key, face + 0.0003, 0.0006);
    // the screws: a dark recess, the head and its cross
    K.cylZ(back, 0.0026, 0.0026, 0.0004, M.inset, s * 0.0168, 0.0112, 0.0011, 24);
    K.cylZ(back, 0.0022, 0.0022, 0.0008, M.steelDark, s * 0.0168, 0.0112, 0.0012, 24);
    [0.5, 0.5 + Math.PI / 2].forEach((a) => K.box(back, 0.0030, 0.0007, 0.0002, M.inset, s * 0.0168, 0.0112, 0.0016, 0, 0, 0, a * s));
  });
  const arrow = (x, d) => [[x, key - d * 0.0014, x, key + d * 0.0012], [x - 0.0012, key + d * 0.0002, x, key + d * 0.0014], [x + 0.0012, key + d * 0.0002, x, key + d * 0.0014]];
  const O = (x, y, w, h) => [[x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]];
  const F = (x, y, w, h) => [[x, y, x, y + h], [x, y + h, x + w, y + h], [x, y + h * 0.52, x + w * 0.8, y + h * 0.52]];
  K.add(back, strokes('holo_arrows', 0.0005, [...arrow(-0.0106, -1), ...arrow(0.0106, 1)]), M.steelBright, 0, 0, face + 0.0013);
  K.add(back, strokes('holo_nv', 0.0004, [[-0.0015, nv - 0.0009, -0.0015, nv + 0.0009], [-0.0015, nv + 0.0009, -0.0004, nv - 0.0009], [-0.0004, nv - 0.0009, -0.0004, nv + 0.0009], [0.0003, nv + 0.0009, 0.0010, nv - 0.0009], [0.0010, nv - 0.0009, 0.0017, nv + 0.0009]]),
    M.steelBright, 0, 0, face + 0.0011);
  K.add(back, strokes('holo_off', 0.0004, [[-0.0046, 0.0036, -0.0037, 0.0036], ...O(-0.0027, 0.0026, 0.0013, 0.002), ...F(-0.0005, 0.0026, 0.0011, 0.002), ...F(0.0015, 0.0026, 0.0011, 0.002), [0.0037, 0.0036, 0.0046, 0.0036]]), M.steelBright, 0, 0, face + 0.0002);

  // the coated front glass (seen from the front only) and the reticle, one mesh
  const glass = z + front + 0.003;
  K.add(p, Assets.getGeo('holo_glass3', () => new THREE.ShapeGeometry(new THREE.Shape(holoRing(0, grow).pts.map(([x, y]) => new THREE.Vector2(x, y))))), M.lens, 0, sy, glass, 0, Math.PI, 0);
  K.add(p, Assets.getGeo('holo_reticle', () => {
    const R = 0.0054, t = 0.0004, gap = 0.19, parts = [new THREE.Shape().absarc(0, 0, 0.0005, 0, 2 * Math.PI)];
    for (let q = 0; q < 4; q++) {
      const a = q * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
      parts.push(new THREE.Shape().absarc(0, 0, R + t, a + gap, a + Math.PI / 2 - gap, false).absarc(0, 0, R - t, a + Math.PI / 2 - gap, a + gap, true));
      parts.push(new THREE.Shape([[R - 0.0005, -t], [R + 0.0017, -t], [R + 0.0017, t], [R - 0.0005, t]].map(([x, y]) => new THREE.Vector2(x * c - y * s, x * s + y * c))));
    }
    return new THREE.ShapeGeometry(parts, 14);
  }), M.reticleGreen, 0, sy, glass + 0.0006);
}

/**
 * Open reflex sight: a rail clamp, an emitter under a faceted hood at the back, a brightness dial with its
 * numbers, and a tall window in a hooded frame at the front, its glass domed like a real collimating lens. The hood
 * stands low in the window, as on the real thing: keep its top at least 6 mm under sy. Heights are from the rail and
 * lengths from z; it reaches no further back than z + 0.036, where bolts and clips have room.
 */
const RD = { lens: -0.035, outer: [[0.0146, 0.0145], [0.0172, 0.0225], [0.0172, 0.037], [0.0118, 0.0492]], inner: [[0.0122, 0.0212], [0.0147, 0.0248], [0.0147, 0.0362], [0.0101, 0.0466]] };
/** The window frame's outline: its right side mirrored, each corner rounded by r in k steps (0: left sharp). Counter-clockwise from behind. */
function rdFrame(side, r, k, grow = 0) {
  const P = [...side, ...side.map(([x, y]) => [-x, y]).reverse()], n = P.length, cy = (side[0][1] + side[3][1]) / 2, out = [];
  P.forEach(([x, y], i) => {
    const to = ([a, b]) => { const l = Math.hypot(a - x, b - y), t = Math.min(r / l, 0.45); return [x + (a - x) * t, y + (b - y) * t]; };
    const a = to(P[(i + n - 1) % n]), b = to(P[(i + 1) % n]);
    for (let j = 0; j <= k; j++) {
      const t = k ? j / k : 0, u = 1 - t, q = k ? [u * u * a[0] + 2 * u * t * x + t * t * b[0], u * u * a[1] + 2 * u * t * y + t * t * b[1]] : [x, y];
      out.push([q[0] + Math.sign(q[0]) * grow, q[1] + Math.sign(q[1] - cy) * grow]);
    }
  });
  return out;
}
export function redDot(K, parent, sy, z, railTop) {
  const p = plain(parent), fine = !K.lod, at = { y: railTop, z }, top = sy - railTop;
  // the clamp: a tall block, its jaws round the rail; the body over it, its deck dropped under the dial
  if (fine) {
    K.section(p, 'rd_clamp', [[-0.0152, -0.0042], [-0.0122, -0.0042], [-0.0122, 0.0003], [0.0122, 0.0003], [0.0122, -0.0042], [0.0152, -0.0042], [0.0152, 0.0093], [-0.0152, 0.0093]], 0.06, M.alloy, { y: railTop, z: z - 0.01, edge: 0.0006 });
  } else K.box(p, 0.0304, 0.0135, 0.06, M.alloy, 0, railTop + 0.00255, z - 0.01);
  K.shape(p, 'rd_body', [[0.012, 0.009], [0.012, 0.0165], [0.0042, 0.0165, 0.0005], [0.0036, 0.0138], [-0.0266, 0.0138], [-0.0272, 0.0165, 0.0005], [-0.0442, 0.0165, 0.001], [-0.0442, 0.0112, 0.002], [-0.041, 0.009]], 0.029, M.alloy, { ...at, edge: 0.0006 });
  // the hood over the emitter: its outside, falling away to the back; its mouth is cut at a slant and hollow
  const slant = (y) => (y - 0.0282) * 0.85;
  const hood = (dz, k, h, lip = 0) => ({ z: dz, pts: [[0.0146 * k, 0.0095], [0.0146 * k, 0.0095 + 0.0125 * h], [0.0096 * k, 0.0095 + 0.0187 * h], [-0.0096 * k, 0.0095 + 0.0187 * h], [-0.0146 * k, 0.0095 + 0.0125 * h], [-0.0146 * k, 0.0095]]
    .map(([x, y]) => [x, y, lip ? Math.max(slant(y), -0.0105) : 0]) });
  const mouth = [[0.0124, 0.0166], [0.0124, 0.0212], [0.0084, 0.0262], [-0.0084, 0.0262], [-0.0124, 0.0212], [-0.0124, 0.0166]];
  const shell = [hood(0.0134, 1, 1, 1), hood(0.027, 1, 1), hood(0.0345, 0.93, 0.78), hood(0.036, 0.88, 0.7)];
  const hollow = [{ z: 0.0205, pts: mouth.map(([x, y]) => [x * 0.86, Math.min(y, 0.0245)]) }, { z: 0.013, pts: mouth.map(([x, y]) => [x, y, Math.max(slant(y), -0.0105)]) }, hood(0.013, 0.965, 0.975, 1)];
  K.loft(p, 'rd_hood', fine ? [...hollow, ...shell] : shell, M.alloy, { ...at, crease: 25 });
  // the window's frame: one closed skin, in at the back, out at the front, which leans back toward the top
  const k = fine ? 4 : 0, lean = (y) => (y - 0.0145) * 0.19;
  const ring = (side, r, dz, front, grow = 0) => ({ z: dz, pts: rdFrame(side, r, k, grow).map(([x, y]) => [x, y, front ? lean(y) : 0]) });
  const back = -0.0285, front = -0.0442;
  const skin = [ring(RD.inner, 0.0025, back, false), ring(RD.inner, 0.0025, front, true)];
  if (fine) skin.push(ring(RD.outer, 0.0035, front, true, -0.0006));
  skin.push(ring(RD.outer, 0.0035, front + (fine ? 0.0006 : 0), true), ring(RD.outer, 0.0035, back - (fine ? 0.0006 : 0), false));
  if (fine) skin.push(ring(RD.outer, 0.0035, back, false, -0.0006));
  skin.push(skin[0]);
  K.loft(p, 'rd_frame', skin, M.alloy, { ...at, open: true, crease: 35 });
  // the dial: a band for the numbers, a knurled cap
  const dz = z - 0.0115, dial = railTop + 0.0138;
  if (!fine) { K.cylY(p, 0.0146, 0.0146, 0.0088, M.steelDark, 0, dial + 0.0044, dz); return; }
  K.lathe(p, 'rd_dial', [[0, 0], [0.0149, 0], [0.0149, 0.0046], [0.0143, 0.0052], [0.0132, 0.0052], [0.0132, 0.0058], [0, 0.0058]], M.steelDark, 0, dial, dz, 48).rotation.x = Math.PI / 2;
  K.section(p, 'rd_cap', Array.from({ length: 96 }, (_, i) => { const a = 2 * Math.PI * i / 96, q = i % 2 ? 0.0144 : 0.0138; return [q * Math.cos(a), q * Math.sin(a), 0]; }), 0.0032, M.steelDark, { y: dial + 0.0074, z: dz, edge: 0.0004, seg: 1 }).rotation.x = -Math.PI / 2;
  K.cylY(p, 0.0112, 0.0116, 0.0005, M.alloy, 0, dial + 0.00925, dz, 40);
  K.box(p, 0.0172, 0.0003, 0.0019, M.inset, 0, dial + 0.0096, dz, 0, 0, 0.5);                          // the battery cap's coin slot
  // the emitter in the hood's mouth, the battery's housing under its back
  K.box(p, 0.0176, 0.0062, 0.0004, M.inset, 0, railTop + 0.0206, z + 0.0202, 0);
  K.cylZ(p, 0.0019, 0.0023, 0.0016, M.steelDark, 0, railTop + 0.0206, z + 0.0194, 18);
  K.cylY(p, 0.0108, 0.0098, 0.0078, M.alloy, 0, railTop + 0.0058, z + 0.0236, 36);
  // screws: windage on the right, elevation on the left, a clamp screw at each end of both sides, the moving jaw's seam
  const screw = (s, x, y, zz, r) => {
    K.cylX(p, r, r, 0.0012, M.steelDark, s * x, railTop + y, z + zz, 20);
    K.cylX(p, r * 0.52, r * 0.52, 0.0003, M.inset, s * (x + 0.00066), railTop + y, z + zz, 6);
  };
  [-1, 1].forEach((s) => {
    screw(s, 0.0146, 0.0146, 0.0165, 0.0031);
    screw(s, 0.0152, 0.0058, 0.0148, 0.0023);
    screw(s, 0.0152, 0.0026, -0.0348, 0.0023);
    K.box(p, 0.0003, 0.0004, 0.0594, M.inset, s * 0.0152, railTop - 0.0006, z - 0.01, 0);
  });
  // what is printed on it: the dial's numbers, and on each side the lock's arrow and the name
  K.add(p, Assets.getGeo('rd_marks', () => {
    const unit = new THREE.PlaneGeometry(1, 1), items = [];
    const part = (geo, [u0, v0, u1, v1], matrix) => {
      const g = geo.clone(), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
      items.push({ geo: g, matrix });
    };
    part(new THREE.CylinderGeometry(0.01498, 0.01498, 0.0042, 48, 1, true), [0, 0.75, 1, 1], new THREE.Matrix4().makeTranslation(0, 0.0138 + 0.0025, -0.0115));
    const label = (s, w, h, y, zz, uv) => part(unit, uv, new THREE.Matrix4().compose(new THREE.Vector3(s * 0.01532, y, zz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s * Math.PI / 2, 0)), new THREE.Vector3(w, h, 1)));
    [-1, 1].forEach((s) => { label(s, 0.0088, 0.0066, 0.0045, 0.0076, [0.75, 0, 1, 0.75]); label(s, 0.0264, 0.0066, 0.0045, -0.0164, [0, 0, 0.75, 0.75]); });
    return Assets.mergeGeometries(items);
  }), M.opticMarks, 0, railTop, z);
  // the glass, one mesh seen from both sides, domed away from the eye; the dot just behind it
  K.add(p, Assets.getGeo('rd_glass', () => {
    const P = rdFrame(RD.inner, 0.0025, 4, 0.0003), cy = 0.034, R = 0.11, pos = [], nor = [], uv = [];
    const put = ([x, y], s) => { const dy = y - cy, n = new THREE.Vector3(-x / R, -dy / R, 1).normalize().multiplyScalar(s); pos.push(x, y, (x * x + dy * dy) / 2 / R - 0.0012); nor.push(n.x, n.y, n.z); uv.push(x, y); };
    for (const s of [1, -1]) for (const f of [0.5, 1]) P.forEach((a, i) => {
      const b = P[(i + 1) % P.length], on = ([x, y], t) => [x * t, cy + (y - cy) * t], tri = (...v) => (s > 0 ? v : v.reverse()).forEach((q) => put(q, s));
      if (f === 0.5) tri([0, cy], on(a, 0.5), on(b, 0.5)); else { tri(on(a, 0.5), a, b); tri(on(a, 0.5), b, on(b, 0.5)); }
    });
    const g = new THREE.BufferGeometry();
    [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]].forEach(([name, v, n]) => g.setAttribute(name, new THREE.Float32BufferAttribute(v, n)));
    return g;
  }), M.lens, 0, railTop, z + RD.lens);
  const led = new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0.0206 - top, 0.0184 - RD.lens - 0.0012);   // the lit emitter, seen from the front, is the same mesh
  K.add(p, Assets.getGeo(`rd_dot_${mm(top)}`, () => Assets.mergeGeometries([new THREE.Matrix4(), led].map((matrix) => ({ geo: new THREE.PlaneGeometry(0.0044, 0.0044), matrix })))), M.dot, 0, railTop + top, z + RD.lens + 0.0012);
}

/**
 * The AWP's scope: a 30 mm tube in two broad rings (clamp, post, split ring with its cap screws), a turret
 * block with the elevation and windage drums and the focus drum on the left, a flared objective with a
 * recessed glass, the magnification ring with its lever ahead of the eyepiece.
 */
export function scope(K, parent, sy, z, railTop) {
  const p = plain(parent), fine = !K.lod;
  // z = centre of the main tube; objective toward -Z, ocular toward +Z
  const r = 0.0152, tz = z - 0.008;
  K.cylZ(p, r, r, 0.17, M.steelDark, 0, sy, z, 28);
  K.lathe(p, 'sc_obj2', !fine ? [[r - 0.001, -0.003], [r, 0.01], [0.0255, 0.05], [0.0255, 0.108], [0.022, 0.108], [0, 0.104]] : [[0, 0], [r * 0.9, 0], [r, 0.001], [r, 0.01], [0.0168, 0.018], [0.0242, 0.046], [0.0255, 0.051], [0.0255, 0.076], [0.0249, 0.0766], [0.0249, 0.0784], [0.0255, 0.079],
    [0.0255, 0.107], [0.0247, 0.1085], [0.0228, 0.1085], [0.0222, 0.1], [0, 0.1]], M.steelDark, 0, sy, z - 0.085, 36);
  K.lathe(p, 'sc_oc2', !fine ? [[0, 0.002], [0.0186, 0], [0.0207, 0.003], [0.0207, 0.036], [0.019, 0.06], [r - 0.001, 0.073]] : [[0, 0.004], [0.0176, 0.004], [0.0186, 0], [0.0202, 0.0004], [0.0207, 0.003], [0.0207, 0.016], [0.02, 0.0168], [0.02, 0.0185], [0.0207, 0.0193], [0.0207, 0.036], [0.0188, 0.045], [0.0188, 0.048],
    [0.0196, 0.0486], [0.0196, 0.0592], [0.0188, 0.0598], [0.0165, 0.064], [r, 0.07], [0, 0.07]], M.steelDark, 0, sy, z + 0.155, 32);
  const drum = !fine ? [[0, -0.013], [0.0112, -0.013], [0.0112, 0.0045], [0, 0.0045]] : [[0, -0.013], [0.0104, -0.013], [0.0112, -0.0122], [0.0112, -0.004], [0.0104, -0.0034], [0.0104, -0.0024], [0.0118, -0.0018], [0.0118, 0.0045], [0, 0.0045]];
  const turret = (dir, dist) => {   // a drum along +X (1), -X (-1) or +Y (0), its foot this far from the tube's axis
    const m = K.lathe(p, 'sc_drum', drum, M.steelDark, dir * dist, sy + (dir ? 0 : dist), tz, 24);
    if (dir) m.rotation.y = dir * Math.PI / 2; else m.rotation.x = -Math.PI / 2;
  };
  turret(0, r + 0.0075); turret(1, r + 0.0075); turret(-1, r + 0.0055);
  K.section(p, 'sc_block', [[-0.0185, -0.0105, 0.005], [0.0185, -0.0105, 0.005], [0.0185, 0.0105, 0.004], [0.0105, 0.0185, 0.004], [-0.0105, 0.0185, 0.004], [-0.0185, 0.0105, 0.004]], 0.031, M.steelDark, { y: sy, z: tz, edge: 0.0025 });
  if (fine) {
    for (let i = 0; i < 20; i++) {   // the drums' fluted caps and the magnification ring's grip
      const a = i * Math.PI / 10, c = Math.cos(a), s = Math.sin(a);
      K.box(p, 0.0014, 0.0066, 0.001, M.steelDark, 0.0113 * s, sy + r + 0.0161, tz + 0.0113 * c, 0, 0, a);
      K.box(p, 0.0066, 0.0014, 0.001, M.steelDark, r + 0.0161, sy + 0.0113 * s, tz + 0.0113 * c, 0, -a);
      K.box(p, 0.0014, 0.0009, 0.0086, M.steelDark, 0.0198 * c, sy + 0.0198 * s, z + 0.1011, 0, 0, 0, a + Math.PI / 2);
    }
    for (let i = -3; i <= 3; i++) {   // the elevation drum's scale, toward the shooter
      const a = i * 0.24;
      K.box(p, 0.0004, i % 3 ? 0.0012 : 0.0022, 0.0002, M.steelBright, 0.0119 * Math.sin(a), sy + r + 0.0068, tz + 0.0119 * Math.cos(a), 0, 0, a);
    }
    K.box(p, 0.0045, 0.0075, 0.006, M.steelDark, 0, sy + 0.0222, z + 0.1011, 0.001);                  // throw lever
    K.add(p, Assets.getGeo('sc_lens_f2', () => new THREE.CircleGeometry(0.0224, 28)), M.lensDark, 0, sy, z - 0.085 - 0.1012, 0, Math.PI, 0);
    K.add(p, Assets.getGeo('sc_lens_r2', () => new THREE.CircleGeometry(0.0178, 28)), M.lensDark, 0, sy, z + 0.1512);
  }
  [z + 0.052, z - 0.062].forEach((zz) => {
    const h = sy - railTop, k = mm(h);
    K.section(p, `sc_ring_${k}`, [[-0.0142, -0.0085], [-0.0112, -0.0085], [-0.0112, -0.0008], [0.0112, -0.0008], [0.0112, -0.0085], [0.0142, -0.0085], [0.0158, -0.004, 0.001], [0.0142, 0.004, 0.002], [0.0122, 0.0075, 0.004],
      [0.0152, h - 0.0095, 0.006], [0.0222, h - 0.0035, 0.001], [0.0222, h + 0.0035, 0.001], [0.016, h + 0.0105, 0.005], [0.0085, h + 0.0186, 0.006], [-0.0085, h + 0.0186, 0.006], [-0.016, h + 0.0105, 0.005],
      [-0.0222, h + 0.0035, 0.001], [-0.0222, h - 0.0035, 0.001], [-0.0152, h - 0.0095, 0.006], [-0.0122, 0.0075, 0.004], [-0.0142, 0.004, 0.002], [-0.0158, -0.004, 0.001]], 0.019, M.steelDark, { y: railTop, z: zz, edge: 0.0011, seg: 1, curve: 3 });
    if (!fine) return;
    [-1, 1].forEach((s) => {
      K.box(p, 0.0066, 0.0005, 0.0192, M.inset, s * 0.0191, sy, zz, 0);                               // where the ring's halves meet
      [-0.005, 0.005].forEach((o) => K.cylY(p, 0.0019, 0.0019, 0.0018, M.steelBright, s * 0.0193, sy + 0.004, zz + o, 10));
    });
    K.cylX(p, 0.0036, 0.0036, 0.0365, M.steelBright, 0, railTop - 0.003, zz, 6);                      // cross bolt
  });
}

// ---- iron sights: one sight picture per family (round 80) ----
// Each is a K.section cut across the bore (holes are apertures), so what the eye sees from behind is the
// part's real outline. Keys carry every height that changes the outline.

/** A circle as an outline for K.section holes: n corners, no fillets. */
const circle = (r, cx, cy, n = 18) => Array.from({ length: n }, (_, i) =>
  [cx + r * Math.cos((2 * Math.PI * i) / n), cy + r * Math.sin((2 * Math.PI * i) / n), 0]);
const mm = (v) => (v * 1000).toFixed(1);

/**
 * A pistol's rear sight: a block about half the slide's width with sloped shoulders and rounded top corners,
 * so the target's body shows either side of it, a square notch and a small tritium dot either side.
 * Its top is at sy, its foot at baseTop.
 */
export function notchSight(K, p, sy, baseTop, z) {
  const h = sy - baseTop, g = 0.0019, nb = h - 0.0032;   // notch half-width, notch bottom
  K.section(p, `notch_${mm(h)}`, [[-0.0076, 0], [0.0076, 0], [0.0074, h * 0.36, 0.0012], [0.0056, h, 0.0014], [g, h, 0.0002], [g, nb, 0.0004],
    [-g, nb, 0.0004], [-g, h, 0.0002], [-0.0056, h, 0.0014], [-0.0074, h * 0.36, 0.0012]], 0.009, M.steelDark, { y: baseTop, z, edge: 0.0005 });
  if (!K.lod) [-1, 1].forEach((s) => K.sph(p, 0.0006, M.tritium, s * 0.0038, sy - 0.0021, z + 0.0045, 10, 8));
}

/**
 * Pistols: the notch above, its top level with the post's tip (the aim point, sy), and a
 * thin post on the slide with a dot (fibre: orange). Like a real 3-dot sight, the post fills a little over
 * half the notch from ironZ, a bar of light either side.
 * rearZ or frontZ null: no rear (a red dot stands there) or no front sight.
 */
export function ironSights(K, parent, sy, slideTop, rearZ, frontZ, fiber = false) {
  const p = plain(parent), h = sy - slideTop;
  if (rearZ != null) notchSight(K, p, sy, slideTop, rearZ);
  if (frontZ != null) {
    K.section(p, `irs_post3_${mm(h)}`, [[-0.0023, 0], [0.0023, 0], [0.0022, h, 0.0003], [-0.0022, h, 0.0003]], 0.009, M.steelDark,
      { y: slideTop, z: frontZ, edge: 0.0004 });
    if (!K.lod) K.sph(p, 0.0011, fiber ? M.fiber : M.tritium, 0, sy - 0.0021, frontZ + 0.0043, 10, 8);
  }
}

/** The rear sights' foot: a clamp block across the rail or receiver, top at baseTop + 0.005. */
const foot = (K, p, baseTop, z, w = 0.024, d = 0.02) => K.box(p, w, 0.005, d, M.steelDark, 0, baseTop + 0.0025, z, 0.001);

/**
 * A rifle's rear sight (the flip-up kind, up): a round-topped plate with the large (close-range) aperture,
 * 5.6 mm, centred at sy, between two guard ears up to just under the aperture, a windage knob on the right. baseTop: the
 * top of what it stands on. With the eye at a cheek weld (ironZ) it rings the front sight with clear view.
 */
export function peepSight(K, parent, sy, baseTop, z) {
  const p = plain(parent), b = baseTop + 0.005, h = sy - b, W = 0.0052, top = h + 0.005;
  foot(K, p, baseTop, z, 0.028);
  K.section(p, `peep3_${mm(h)}`, [[-W, 0], [W, 0], [W, top, 0.0048], [-W, top, 0.0048]], 0.0025, M.steelDark,
    { y: b, z, edge: 0.0004, curve: 10, holes: [circle(0.0028, 0, h, 28)] });
  [-1, 1].forEach((s) => K.section(p, `peep3_ear${s}_${mm(h)}`, [[s * 0.0068, 0], [s * 0.0098, 0], [s * 0.009, h - 0.0034, 0.0009], [s * 0.0071, h - 0.0034, 0.0007]],
    0.007, M.steelDark, { y: b, z, edge: 0.0005 }));
  K.cylX(p, 0.0028, 0.0028, 0.003, M.steelDark, 0.0132, b + 0.003, z, 12);   // windage knob
}

/** M4A1, AUG and SCAR-H rear sight: a ring with a 6 mm aperture on a slim tapering stem, so the target's surroundings stay in view. */
export function ringSight(K, parent, sy, baseTop, z) {
  const p = plain(parent), b = baseTop + 0.0065, h = sy - b, r = 0.0042, n = K.lod ? 8 : 26, a0 = -Math.PI / 2 + 0.42;
  const arc = Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (2 * Math.PI - 0.84) * i / n; return [r * Math.cos(a), h + r * Math.sin(a), 0]; });
  const m = K.lod ? 8 : 28;
  const hole = Array.from({ length: m }, (_, i) => { const a = 2 * Math.PI * i / m; return [0.003 * Math.cos(a), h + 0.003 * Math.sin(a), 0]; });
  K.section(p, `ring_${mm(h)}`, [[-0.0036, 0], [0.0036, 0], [0.0016, h * 0.45, 0.004], ...arc, [-0.0016, h * 0.45, 0.004]], 0.003, M.steelDark, { y: b, z, edge: 0.0004, holes: [hole] });
  K.section(p, 'ring_foot', [[-0.0125, 0], [0.0125, 0], [0.0125, 0.0035, 0.001], [0.0065, 0.0068, 0.001], [-0.0065, 0.0068, 0.001], [-0.0125, 0.0035, 0.001]], 0.018, M.steelDark, { y: baseTop, z, edge: 0.0007 });
  if (K.lod) return;
  K.cylX(p, 0.0022, 0.0022, 0.0105, M.steel, 0, b + 0.0012, z, 12);                                // the hinge pin
  K.cylX(p, 0.0032, 0.0032, 0.003, M.steelDark, 0.0136, baseTop + 0.003, z + 0.002, 14);           // windage knob
}

/**
 * A rifle's front sight: a square-topped post whose tip is at sy (w wide: wider on the long guns, so it
 * still shows at their sight radius) rising out of a U of protecting wings a little taller than it, a
 * tritium insert just under the tip so it still shows against the dark.
 */
export function frontPost(K, parent, sy, baseTop, z, w = 0.0034) {
  const p = plain(parent), b = baseTop + 0.005, h = sy - b, H = h + 0.003, f = Math.min(0.006, h * 0.4);
  K.box(p, 0.02, 0.005, 0.016, M.steelDark, 0, baseTop + 0.0025, z, 0.001);
  K.section(p, `fp_post_${mm(h)}_${mm(w)}`, [[-w / 2, 0], [w / 2, 0], [w * 0.45, h], [-w * 0.45, h]], 0.003, M.steelDark, { y: b, z, edge: 0 });
  if (!K.lod) K.cylZ(p, w * 0.26, w * 0.26, 0.0008, M.tritium, 0, sy - w * 0.55, z + 0.0015, 10);
  K.section(p, `fp_wings_${mm(h)}`, [[-0.0092, 0], [0.0092, 0], [0.0092, f, 0.002], [0.0084, H, 0.0007], [0.0064, H, 0.0007], [0.0056, f + 0.002, 0.0025],
    [-0.0056, f + 0.002, 0.0025], [-0.0064, H, 0.0007], [-0.0084, H, 0.0007], [-0.0092, f, 0.002]], 0.008, M.steelDark, { y: b, z, edge: 0.0005 });
}

/** MP5K: keep the adjustment drum below the line of sight. Only the thin aperture rises above it. */
export function drumSight(K, parent, sy, baseTop, z) {
  const p = plain(parent), b = baseTop + 0.004;
  K.section(p, 'mp5_saddle', [[-0.013, 0], [0.013, 0], [0.01, 0.004], [-0.01, 0.004]],
    0.021, M.steelDark, { y: baseTop, z, edge: 0.0006, seg: 1 });
  K.cylY(p, 0.0085, 0.0095, 0.006, M.steelDark, 0, b + 0.0025, z, 32);
  if (!K.lod) {
    // Flutes on the near half of the dial, visible both at the hip and through the sights.
    for (let i = -6; i <= 6; i++) {
      const a = i * Math.PI / 13;
      K.box(p, 0.0009, 0.004, 0.0015, M.steel, 0.009 * Math.sin(a), b + 0.0025, z + 0.009 * Math.cos(a), 0, 0, a);
    }
  }
  K.section(p, 'mp5_neck', [[-0.005, -0.009], [0.005, -0.009], [0.003, -0.005], [-0.003, -0.005]],
    0.004, M.steelDark, { y: sy, z, edge: 0.0004, seg: 1 });
  const n = K.lod ? 16 : 40;
  K.section(p, 'mp5_aperture', circle(0.0062, 0, 0, n), 0.0026, M.steelDark,
    { y: sy, z, edge: 0.00025, seg: 1, holes: [circle(0.0048, 0, 0, n)] });
}

/** Hood and blade share the rear aperture's centre. Keep both unpainted, even with bright skins. */
export function hoodedPost(K, parent, sy, z) {
  const p = plain(parent), n = K.lod ? 12 : 32;
  K.section(p, 'mp5_hood', circle(0.0105, 0, 0, n), 0.004, M.steelDark,
    { y: sy, z, edge: 0, holes: [circle(0.0093, 0, 0, n)] });
  K.section(p, 'mp5_pedestal', [[-0.006, -0.016], [0.006, -0.016], [0.003, -0.0095], [-0.003, -0.0095]],
    0.01, M.steelDark, { y: sy, z, edge: 0.0006, seg: 1 });
  K.section(p, 'mp5_blade', [[-0.0013, -0.01], [0.0013, -0.01], [0.0008, 0], [-0.0008, 0]],
    0.002, M.inset, { y: sy, z, edge: 0 });
  if (!K.lod) K.cylZ(p, 0.00055, 0.00055, 0.0006, M.tritium, 0, sy - 0.0012, z + 0.001, 10);
}

/** PP-Bizon, rear: a tangent leaf on its block, a square notch in its raised end (top at sy), the range slider across it. */
export function notchLeaf(K, parent, sy, baseTop, z) {
  const p = plain(parent), h = sy - baseTop, g = 0.0023, nb = h - 0.0036;
  K.shape(p, `nleaf_ramp_${mm(h)}`, [[-0.02, -0.001], [-0.02, 0.0024, 0.001], [-0.0015, h - 0.0062], [0.0025, h - 0.0062], [0.0042, -0.001]], 0.0118, M.steelDark, { y: baseTop, z, edge: 0.0006 });
  K.section(p, `nleaf_${mm(h)}`, [[-0.0092, h * 0.52, 0.0012], [0.0092, h * 0.52, 0.0012], [0.0092, h - 0.0022, 0.002], [0.0064, h, 0.0008], [g, h, 0.0002], [g, nb, 0.0004],
    [-g, nb, 0.0004], [-g, h, 0.0002], [-0.0064, h, 0.0008], [-0.0092, h - 0.0022, 0.002]], 0.0034, M.steelDark, { y: baseTop, z: z + 0.0015, edge: 0.0004 });
  if (K.lod) return;
  K.box(p, 0.0182, 0.0046, 0.0062, M.steelDark, 0, baseTop + h * 0.42, z - 0.0085, 0.001);   // slider
  [-1, 1].forEach((s) => K.sph(p, 0.0006, M.tritium, s * 0.0045, sy - 0.0023, z + 0.0032, 10, 8));
}

/** PP-Bizon, front: a round-shouldered post (its tip at sy) between two ears that curve in over it without closing. */
export function earedPost(K, parent, sy, baseTop, z) {
  const p = plain(parent), h = sy - baseTop, H = h + 0.0036;
  K.section(p, `eared_${mm(h)}`, [[-0.0088, -0.001], [0.0088, -0.001], [0.0106, h * 0.55, 0.004], [0.0082, H, 0.0012], [0.006, H + 0.0004, 0.0006], [0.0082, h * 0.6, 0.004], [0.0066, 0.0026, 0.002],
    [-0.0066, 0.0026, 0.002], [-0.0082, h * 0.6, 0.004], [-0.006, H + 0.0004, 0.0006], [-0.0082, H, 0.0012], [-0.0106, h * 0.55, 0.004]], 0.009, M.steelDark, { y: baseTop, z, edge: 0.0005 });
  K.section(p, `eared_post_${mm(h)}`, [[-0.0023, 0.002], [0.0023, 0.002], [0.002, h, 0.0003], [-0.002, h, 0.0003]], 0.004, M.steelDark, { y: baseTop, z, edge: 0.0003, seg: 1 });
  if (!K.lod) K.cylZ(p, 0.0009, 0.0009, 0.0008, M.tritium, 0, sy - 0.0018, z + 0.002, 10);
}

/**
 * The machine gun's rear: a tall leaf hinged on the feed cover, its aperture at sy, the range knob on its
 * right. No ears: it folds forward.
 */
export function leafSight(K, parent, sy, baseTop, z) {
  const p = plain(parent), b = baseTop + 0.003, h = sy - b, top = h + 0.0052;
  K.cylX(p, 0.0022, 0.0022, 0.016, M.steelDark, 0, b, z, 12);   // hinge
  K.section(p, `leaf2_${mm(h)}`, [[-0.0068, 0], [0.0068, 0], [0.006, top, 0.0026], [-0.006, top, 0.0026]], 0.0022, M.steelDark,
    { y: b, z, edge: 0.0004, holes: [circle(0.0027, 0, h, 24)] });
  K.cylX(p, 0.003, 0.003, 0.004, M.steelDark, 0.0088, b + 0.003, z, 14);   // range knob
  if (!K.lod) K.cylX(p, 0.0031, 0.0031, 0.0008, M.inset, 0.0104, b + 0.003, z, 14);
}

/**
 * The shotgun's ghost ring: a slim ring with a wide opening (the eye centres it without trying) standing on
 * a neck out of a saddle that follows the receiver's rounded top (its flat at baseTop), between two ears
 * that end under the opening's middle. Windage screw on the right. Its front is frontBlade.
 */
export function ghostRing(K, parent, sy, baseTop, z) {
  const p = plain(parent), b = baseTop + 0.0035, h = sy - b, n = K.lod ? 12 : 32;
  K.section(p, 'ghost3_saddle', [[-0.0128, -0.006], [-0.0085, -0.0015], [0.0085, -0.0015], [0.0128, -0.006], [0.0138, -0.0055, 0.0006], [0.0118, 0.0022, 0.002], [0.0098, 0.0035, 0.0012],
    [-0.0098, 0.0035, 0.0012], [-0.0118, 0.0022, 0.002], [-0.0138, -0.0055, 0.0006]], 0.024, M.steelDark, { y: baseTop, z, edge: 0.0007 });
  K.section(p, `ghost3_ring_${mm(h)}`, circle(0.0066, 0, h, n), 0.0032, M.steelDark, { y: b, z, edge: 0.0004, seg: 1, holes: [circle(0.0051, 0, h, n)] });
  K.section(p, `ghost3_neck_${mm(h)}`, [[-0.0048, -0.001], [0.0048, -0.001], [0.003, h - 0.0052], [-0.003, h - 0.0052]], 0.005, M.steelDark, { y: b, z, edge: 0.0005 });
  [-1, 1].forEach((s) => K.shape(p, `ghost3_ear_${mm(h)}`, [[-0.0085, -0.001], [0.0085, -0.001], [0.0045, h - 0.0012, 0.0018], [-0.0025, h - 0.0012, 0.0018]], 0.0018, M.steelDark,
    { x: s * 0.0092, y: b, z, edge: 0.0004 }));
  if (K.lod) return;
  K.cylX(p, 0.0021, 0.0021, 0.0015, M.steelDark, 0.0106, b + 0.0032, z, 14);
  K.box(p, 0.0004, 0.0007, 0.0034, M.inset, 0.0113, b + 0.0032, z, 0, 0.5);
}

/** The shotgun's front: a ramped blade on the barrel, a glowing fibre rod (its top at sy) held between two posts. */
export function frontBlade(K, parent, sy, baseTop, z) {
  const p = plain(parent), r = 0.0023, h = sy - baseTop, c = 0.0029;
  K.shape(p, `blade4_${mm(h)}`, [[-0.011, -0.001], [0.012, -0.001], [0.0065, h - 2 * r, 0.001], [-0.0065, h - 2 * r, 0.001]],
    0.0046, M.steelDark, { y: baseTop, z, edge: 0.0005 });
  K.cylZ(p, r, r, 0.012, M.fiber, 0, sy - r, z, 12);
  if (!K.lod) [-0.0045, 0.0015].forEach((o) => K.section(p, 'blade4_clip', [[-c, -0.003], [c, -0.003], [c, 0], [r, 0], [r, -0.0024], [-r, -0.0024], [-r, 0], [-c, 0]],
    0.0016, M.steelDark, { y: sy - r, z: z + o, edge: 0 }));
}

/**
 * ACOG-style prism sight (round 155): a housing that swells from the eyepiece to a big objective whose hood is cut
 * at a slant, the red fibre strip along its top, capped turrets top and right, on a two-legged rail mount with a
 * thumb nut on the left. Hollow, so it is aimed through like the red dot: the bore widens toward the front to keep
 * its walls out of the view, and an amber chevron, its tip on the aim point, stands near the front glass. No tinted
 * glass on the shooter's side. The world model's is solid. It grows forward from z, never back: bolts and clips are there.
 */
const ACOG = { back: 0.048, bore: [0.0195, 0.0228], neck: -0.03, glass: -0.055 };
export function acog(K, parent, sy, z, railTop) {
  const p = plain(parent), fine = !K.lod, eye = z + ACOG.back;
  // the housing's outside, front to back: [z, half width, bottom, top, power, slant]
  const skin = [[-0.066, 0.0292, -0.0282, 0.0306, 2.2, 0.01], [-0.05, 0.0288, -0.0278, 0.0302, 2.3, 0.006], [-0.034, 0.0268, -0.026, 0.0284, 2.6, 0.001], [-0.02, 0.0252, -0.0246, 0.0272, 3, 0],
    [0.006, 0.0243, -0.0238, 0.026, 3.3, 0], [0.02, 0.0238, -0.0234, 0.025, 3, 0], [0.027, 0.0224, -0.0224, 0.0232, 2.4, 0]];
  const n = fine ? 40 : 8;
  const ring = ([dz, w, lo, hi, pow, slant]) => ({ z: dz, pts: Array.from({ length: n }, (_, i) => {
    const a = 2 * Math.PI * (i + 0.5) / n, c = Math.cos(a), q = Math.sin(a), e = 2 / pow;
    const y = (lo + hi) / 2 + (hi - lo) / 2 * Math.sign(q) * Math.abs(q) ** e;
    return [w * Math.sign(c) * Math.abs(c) ** e, y, -slant * y / 0.029];
  }) });
  const round = (dz, r, slant = 0) => [dz, r, -r, r, 2, slant];
  const rings = fine ? [round(ACOG.neck, ACOG.bore[1]), round(-0.036, 0.0246, 0.001), round(-0.066, 0.0272, 0.01), [-0.0672, 0.0279, -0.0274, 0.0289, 2.1, 0.01], ...skin, round(0.0275, 0.02)] : skin;
  K.loft(p, 'acog_body3', rings.map(ring), M.alloy, { y: sy, z, open: fine, crease: 40 });
  K.lathe(p, 'acog_eye3', fine ? [[0.0194, 0.0006], [0.0204, 0], [0.0226, 0], [0.0238, 0.0012], [0.0238, 0.0052], [0.0229, 0.006], [0.0229, 0.0074], [0.0238, 0.0082], [0.0238, 0.0122], [0.0229, 0.013], [0.0229, 0.0144],
    [0.0236, 0.0152], [0.0236, 0.0186], [0.0222, 0.0225], [0.0194, 0.0225], [0.0194, 0.0006]] : [[0, 0.003], [0.0195, 0], [0.0238, 0.001], [0.0238, 0.0186], [0.0222, 0.0225], [0, 0.0225]], M.rubber, 0, sy, eye, fine ? 40 : 10);
  // the mount: jaws over the rail, two legs up into the housing's wall (not through it: they would show in the window)
  const legs = sy - 0.0235 - railTop - 0.008;
  K.section(p, 'acog_jaws', [[-0.0158, -0.0042], [-0.0158, 0.0058, 0.001], [-0.0125, 0.0092, 0.001], [0.0125, 0.0092, 0.001], [0.0158, 0.0058, 0.001], [0.0158, -0.0042], [0.0122, -0.0042], [0.0122, 0.0003], [-0.0122, 0.0003], [-0.0122, -0.0042]],
    0.07, M.alloy, { y: railTop, z: z - 0.002, edge: 0.0008 });
  K.shape(p, `acog_legs2_${mm(legs)}`, [[0.031, 0], [0.024, legs + 0.0017], [-0.032, legs - 0.0008], [-0.036, 0]], 0.02, M.alloy,
    { y: railTop + 0.008, z, edge: 0.0012, holes: fine ? [[[0.013, 0.0014], [0.008, legs - 0.001, 0.001], [-0.013, legs - 0.001, 0.001], [-0.019, 0.0014]]] : undefined });
  const strip = 0.066, tilt = 0.068, sz = z - 0.031, sTop = sy + 0.0286;   // the fibre strip: its middle, following the housing's slope
  K.box(p, 0.0112, 0.0056, strip, M.steelDark, 0, sTop - 0.0008, sz, 0.0014, tilt);
  if (!fine) {
    K.box(p, 0.0046, 0.002, strip - 0.008, M.fiberRed, 0, sTop + 0.0022, sz, 0, tilt);
    K.cylY(p, 0.0092, 0.0092, 0.012, M.alloy, 0, sy + 0.031, z + 0.0135);
    K.cylX(p, 0.0092, 0.0092, 0.011, M.alloy, 0.0285, sy, z + 0.004);
    return;
  }
  // the bore, from the eyepiece's lip to where the hood's own inner wall starts, and the coated front glass (seen from the front only)
  const len = ACOG.back - 0.0006 - ACOG.neck;
  K.add(p, Assets.cylGeo(ACOG.bore[0], ACOG.bore[1], len, 40, true), innerDark, 0, sy, z + ACOG.neck + len / 2, Math.PI / 2, 0, 0);
  K.add(p, Assets.getGeo('acog_front', () => new THREE.CircleGeometry(0.0262, 36)), M.lens, 0, sy, z + ACOG.glass - 0.001, 0, Math.PI, 0);
  // the fibre in its clear tube, held by a clip at each end and one between
  K.add(p, Assets.cylGeo(0.0024, 0.0024, strip - 0.006, 14), M.fiberRed, 0, sTop + 0.0018, sz, Math.PI / 2 + tilt, 0, 0);
  [-0.0295, 0.0295].forEach((o) => K.box(p, 0.0088, 0.0036, 0.0052, M.steelDark, 0, sTop + 0.0028 - o * tilt, sz + o, 0.001, tilt));
  // a knurled cap (one mesh) with a coin slot, on a collar: dir 0 up, 1 right, -1 left
  const knob = (key, r, h, dir, x, y, zz, slot = true) => {
    const m = K.section(p, key, Array.from({ length: 48 }, (_, i) => { const a = 2 * Math.PI * i / 48, q = i % 4 < 2 ? r : r - 0.0006; return [q * Math.cos(a), q * Math.sin(a), 0]; }), h, M.steelDark, { edge: 0.0006, seg: 1 });
    m.position.set(x, y, zz);
    if (dir) m.rotation.y = dir * Math.PI / 2; else m.rotation.x = -Math.PI / 2;
    if (!slot) return;
    const d = h / 2 + 0.0001;
    if (dir) K.box(p, 0.0004, 0.0016, r * 1.3, M.inset, x + dir * d, y, zz, 0); else K.box(p, r * 1.3, 0.0004, 0.0016, M.inset, x, y + d, zz, 0);
  };
  K.cylY(p, 0.0102, 0.0112, 0.006, M.alloy, 0, sy + 0.0268, z + 0.0135, 28);
  knob('acog_cap', 0.0094, 0.0075, 0, 0, sy + 0.0333, z + 0.0135);
  K.cylX(p, 0.0102, 0.0112, 0.006, M.alloy, 0.0255, sy, z + 0.004, 28);
  knob('acog_cap', 0.0094, 0.0075, 1, 0.032, sy, z + 0.004);
  // cast panels on the housing's sides, with a blank data plate on the left; the mount's screws and its thumb nut
  [-1, 1].forEach((s) => K.shape(p, 'acog_panel', [[0.018, -0.0125, 0.002], [0.018, 0.0125, 0.003], [-0.016, 0.0135, 0.003], [-0.02, 0.002, 0.004], [-0.011, -0.0125, 0.003]], 0.0032, M.alloy, { x: s * 0.0243, y: sy, z, edge: 0.0009 }));
  [0.0045, 0.0012, -0.0021].forEach((y, i) => K.box(p, 0.0003, 0.0009, 0.019 - i * 0.004, M.inset, -0.026, sy + y, z - i * 0.002, 0));
  [-0.023, 0.021].forEach((o) => {
    K.cylX(p, 0.0036, 0.0036, 0.0016, M.steel, 0.0163, railTop + 0.0012, z + o, 18);
    K.box(p, 0.0003, 0.0011, 0.0056, M.inset, 0.0172, railTop + 0.0012, z + o, 0, 0.6);
  });
  K.cylX(p, 0.0048, 0.0048, 0.004, M.steel, -0.0174, railTop + 0.0018, z - 0.022, 18);
  knob('acog_nut', 0.0082, 0.0078, -1, -0.0232, railTop + 0.0018, z - 0.022);
  // the chevron over two drop marks, each on a dark edge so it shows against bright walls
  const glass = z + ACOG.glass;
  const chevron = (key, w, h, t, top) => Assets.getGeo(key, () => {   // t: its thickness down the middle
    const c = new THREE.Shape(), leg = w * t / h;
    [[0, top], [w, top - h], [w - leg, top - h], [0, top - t], [leg - w, top - h], [-w, top - h]].forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y)));
    return new THREE.ShapeGeometry(c);
  });
  K.add(p, chevron('acog_chev_edge', 0.0039, 0.0043, 0.0023, 0.0005), M.inset, 0, sy, glass + 0.0004);
  K.add(p, chevron('acog_chev2', 0.0031, 0.0034, 0.0013, 0), M.fiber, 0, sy, glass + 0.0008);
  const mark = (w, h) => Assets.getGeo(`acog_mark_${mm(w)}_${mm(h)}`, () => new THREE.PlaneGeometry(w, h));   // like the chevron, seen from behind only
  [[0.0024, 0.0056], [0.0016, 0.0082]].forEach(([w, d]) => {
    K.add(p, mark(w + 0.0006, 0.001), M.inset, 0, sy - d, glass + 0.0004);
    K.add(p, mark(w, 0.0005), M.fiber, 0, sy - d, glass + 0.0008);
  });
}

/**
 * A small open red dot on a pistol's slide, where the rear sight was: a low body on a plate, the
 * window's hood (one extruded frame), the lens and its dot. `slideTop` is the top of the slide.
 */
export function miniDot(K, parent, sy, z, slideTop) {
  const p = plain(parent);
  const len = 0.03, base = slideTop + 0.0005;
  K.box(p, 0.021, 0.004, len + 0.002, M.steelDark, 0, base + 0.002, z, 0.0008);
  // the emitter body behind the window, down low
  K.shape(p, 'md_body', [[len / 2, 0.003], [-len * 0.1, 0.003], [-len * 0.1, 0.0075, 0.002], [len / 2, 0.0085, 0.002]], 0.022, M.polymer, { y: base, z, edge: 0.0012 });
  const w = 0.0115, top = sy + 0.0085 - base, bottom = sy - 0.0075 - base;
  K.section(p, 'md_hood', [[-w, 0.003], [w, 0.003], [w, top - 0.002, 0.003], [w * 0.7, top, 0.003], [-w * 0.7, top, 0.003], [-w, top - 0.002, 0.003]], 0.012, M.polymer,
    { y: base, z: z - len / 2 + 0.006, edge: 0.0012, holes: [[[-w + 0.0022, bottom], [w - 0.0022, bottom], [w - 0.0022, top - 0.0035, 0.002], [-w + 0.0022, top - 0.0035, 0.002]]] });
  if (!K.lod) {
    K.add(p, Assets.getGeo('md_lens', () => new THREE.PlaneGeometry(2 * (w - 0.0022), top - 0.0035 - bottom)), M.lens, 0, base + (top - 0.0035 + bottom) / 2, z - len / 2 + 0.006);
    K.add(p, Assets.getGeo('md_dot', () => new THREE.CircleGeometry(0.0007, 12)), M.reticle, 0, sy, z - len / 2 + 0.0063);
  }
}
