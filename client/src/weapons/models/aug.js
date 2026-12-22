/**
 * AUG-style bullpup rifle.
 *
 * A one-piece moulded stock in olive green running from the trigger guard to the butt (lofted: slim over
 * the grip, swelling round the magazine well, wrapped round the receiver's tail), with the magazine behind
 * the pistol grip and an open ejection port by the shooter's cheek, the bolt behind it (`BODY`, `PORT_Z`);
 * the large guard that closes round the whole firing hand; the cross-bolt safety above the grip; an aluminium
 * receiver on top with a short rail carrying the irons (folded under an optic), the rear one a ring on a slim
 * stem; the charging handle in its slot on the left; the barrel forward of the receiver with its ribbed
 * collar, the gas cylinder on the right and the folding vertical foregrip; a three-prong flash hider; a
 * curved, ribbed polymer magazine.
 *
 * Its pistol grip and trigger are the M4's outlines and its foregrip the MP5K's (same geometry keys):
 * the hands were fitted to them (fit-hand), so a change there means fitting again. The gloves also touch
 * the frame's sides above the grip (`aug_front`), the charging handle's knob and the magazine's base.
 *
 * Builder signature: (K, R, parts, look) -> info; look picks the sight and the magazine (weapons/attachments.js).
 * K = kit (weapons/kit.js), R = root group, parts = named animated sub-groups. See weapons/index.js
 * for the coordinate system and the info object.
 */
import { Config } from '../../core/config.js';
import { extended, mountSight, sightOf } from '../attachments.js';
import { M } from '../kit.js';
import { frontPost, plain } from '../optics.js';

// The stock behind the grip, as ovals along the gun: [z, bottom, top, half width, power].
const BODY = [
  [0.146, -0.037, 0.006, 0.0155, 4], [0.153, -0.041, 0.009, 0.0205, 4], [0.162, -0.0445, 0.0115, 0.0255, 4.5], [0.17, -0.0465, 0.0125, 0.0268, 5],
  [0.206, -0.0545, 0.0125, 0.0268, 5], [0.211, -0.056, 0.02, 0.0268, 4.6], [0.217, -0.058, 0.0318, 0.0266, 4.2], [0.232, -0.0625, 0.0335, 0.0262, 4],
  [0.2445, -0.0665, 0.0338, 0.026, 4], [0.246, -0.0675, 0.0346, 0.0272, 4], [0.29, -0.081, 0.035, 0.0274, 4], [0.325, -0.0915, 0.0348, 0.0276, 4.2], [0.358, -0.098, 0.0335, 0.0278, 4.6]
];
const PORT_Z = [0.17, 0.206], PORT_Y = [-0.015, 0.0045], PORT_X = 0.0125;   // the ejection port: ends, bottom and top, how deep
/**
 * One of BODY's ovals as a ring for K.loft, narrower toward the bottom like a moulding; n points a side.
 * cut: with the ejection port let into its right side (the same number of points in every cut ring).
 */
function ring([z, lo, hi, w, pow], n, cut = false) {
  const mid = (lo + hi) / 2, h = (hi - lo) / 2, e = 2 / pow, A = Math.PI / 2;
  const at = (a) => {
    const s = Math.sin(a), t = Math.sign(s) * Math.abs(s) ** e;
    return [w * Math.cos(a) ** e * (1 - 0.16 * Math.max(0, -t) ** 1.5), mid + h * t];
  };
  const angle = (y) => { const t = (y - mid) / h; return Math.asin(Math.sign(t) * Math.abs(t) ** (pow / 2)); };
  const run = (a, b, k) => Array.from({ length: k + 1 }, (_, i) => at(a + (b - a) * i / k));
  const full = Array.from({ length: n }, (_, i) => at(-A + (i + 0.5) * Math.PI / n));
  const right = !cut ? full : [...run(-A * 0.96, angle(PORT_Y[0]), n >> 1), [PORT_X, PORT_Y[0]], [PORT_X, PORT_Y[1]], ...run(angle(PORT_Y[1]), A * 0.96, n >> 1)];
  return { z, pts: [...right, ...full.map(([x, y]) => [-x, y]).reverse()] };
}

// The receiver's section (right half, bottom to top), with the handle's slot let into the left, or the port into the right.
const SIDE = [[0.0205, -0.008], [0.0222, -0.0045, 0.001], [0.0222, 0.0165, 0.0015], [0.0208, 0.0185, 0.001], [0.0208, 0.0225, 0.002], [0.0135, 0.0305, 0.003]];
const LEFT = SIDE.map(([x, y, r]) => [-x, y, r]).reverse();
const RECEIVER = [...SIDE, ...LEFT];
const SLOTTED = [...SIDE, ...LEFT.slice(0, 4), [-0.0222, 0.0142], [-0.0185, 0.0142], [-0.0185, 0.0098], [-0.0222, 0.0098], ...LEFT.slice(4)];
const PORTED = [[PORT_X, -0.008], [PORT_X, PORT_Y[1]], [0.0222, PORT_Y[1]], ...SIDE.slice(2), ...LEFT];

// The guard round the firing hand: its inside and outside edges, front top to the grip's heel, smoothed.
const GUARD_IN = [[-0.055, -0.018], [-0.0585, -0.045], [-0.0585, -0.075], [-0.052, -0.103], [-0.036, -0.12], [-0.012, -0.126], [0.03, -0.1255], [0.062, -0.1235]];
const GUARD_OUT = [[-0.079, -0.018], [-0.0735, -0.045], [-0.0725, -0.077], [-0.0655, -0.11], [-0.046, -0.131], [-0.014, -0.138], [0.03, -0.138], [0.094, -0.1365]];
/** A smooth line through points (Catmull-Rom), k steps between each two. */
function curve(P, k) {
  const out = [];
  for (let i = 0; i + 1 < P.length; i++) {
    const [a, b, c, d] = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(P.length - 1, i + 2)]];
    for (let j = 0; j < k; j++) {
      const t = j / k;
      out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3)));
    }
  }
  return [...out, P[P.length - 1]];
}

/** The rear sight: a ring with a 6 mm aperture on a slim tapering stem, so the target's surroundings stay in view. */
function ringSight(K, parent, sy, baseTop, z) {
  const p = plain(parent), b = baseTop + 0.0065, h = sy - b, r = 0.0042, n = K.lod ? 8 : 26, a0 = -Math.PI / 2 + 0.42;
  const arc = Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (2 * Math.PI - 0.84) * i / n; return [r * Math.cos(a), h + r * Math.sin(a), 0]; });
  const m = K.lod ? 8 : 28;
  const hole = Array.from({ length: m }, (_, i) => { const a = 2 * Math.PI * i / m; return [0.003 * Math.cos(a), h + 0.003 * Math.sin(a), 0]; });
  K.section(p, 'aug_ring', [[-0.0036, 0], [0.0036, 0], [0.0016, h * 0.45, 0.004], ...arc, [-0.0016, h * 0.45, 0.004]], 0.003, M.steelDark, { y: b, z, edge: 0.0004, holes: [hole] });
  K.section(p, 'aug_rfoot', [[-0.0125, 0], [0.0125, 0], [0.0125, 0.0035, 0.001], [0.0065, 0.0068, 0.001], [-0.0065, 0.0068, 0.001], [-0.0125, 0.0035, 0.001]], 0.018, M.steelDark, { y: baseTop, z, edge: 0.0007 });
  if (K.lod) return;
  K.cylX(p, 0.0022, 0.0022, 0.0105, M.steel, 0, b + 0.0012, z, 12);                                // the hinge pin
  K.cylX(p, 0.0032, 0.0032, 0.003, M.steelDark, 0.0136, baseTop + 0.003, z + 0.002, 14);           // windage knob
}

export function buildAUG(K, R, parts, look = null) {
  const furn = M.odGreen, rec = M.alloy;
  const fine = !K.lod;
  const gun = 'aug', sight = sightOf(gun, look);
  const both = (f) => [-1, 1].forEach(f);

  // ---- stock: slim over the grip (the firing hand's palm rides up its side), a scoop for the web of the hand,
  // then one moulding to the butt ----
  K.shape(R, 'aug_front', [
    [-0.08, 0.008, 0.006], [0.168, 0.008], [0.168, -0.038], [0.14, -0.036], [0.138, -0.01, 0.006], [0.094, -0.008, 0.008], [0.082, -0.028, 0.004], [0.03, -0.028, 0.004], [-0.06, -0.03, 0.008], [-0.084, -0.012, 0.008]
  ], 0.032, furn, { edge: 0.006, seg: 3 });
  if (fine) {
    const rings = (from, to, cut) => BODY.filter((r) => r[0] >= from && r[0] <= to).map((r) => ring(r, 14, cut));
    K.loft(R, 'aug_body1', rings(0, PORT_Z[0], false), furn, { crease: 40 });
    K.loft(R, 'aug_body2', rings(...PORT_Z, true), furn, { crease: 40 });
    K.loft(R, 'aug_body3', rings(PORT_Z[1], 1, false), furn, { crease: 40 });
  } else K.loft(R, 'aug_body', [0, 2, 4, 6, 9, 12].map((i) => ring(BODY[i], 5)), furn);
  K.loft(R, 'aug_pad2', [[0.3575, -0.0965, 0.032, 0.0262, 4.6], [0.3605, -0.0965, 0.032, 0.0262, 4.6], [0.3606, -0.0988, 0.0342, 0.0282, 4.6], [0.3705, -0.0992, 0.0342, 0.0282, 4.6], [0.374, -0.0972, 0.0322, 0.0262, 4.4], [0.3755, -0.0935, 0.0285, 0.0225, 4]]
    .slice(fine ? 0 : 2, fine ? 6 : 5), M.rubber, { n: 36 });
  if (fine) {
    for (let i = 0; i < 2; i++) K.loft(R, `aug_padrib${i}`, [[0.3632 + i * 0.0036, -0.0998, 0.035, 0.029, 4.6], [0.365 + i * 0.0036, -0.0998, 0.035, 0.029, 4.6]], M.rubber, { n: 36 });
    // the port's dark inside and the closed bolt in it, a deflector behind it; the blanking cover on the left
    K.box(R, 0.0006, 0.0192, 0.0358, M.inset, PORT_X + 0.0002, -0.0052, 0.188, 0);
    K.cylZ(R, 0.0082, 0.0082, 0.035, M.steelBright, 0.0122, -0.0046, 0.188, 20);
    K.box(R, 0.0014, 0.0034, 0.02, M.steelDark, 0.0202, -0.003, 0.181, 0.0005);                       // extractor
    K.shape(R, 'aug_defl', [[0.2085, -0.015, 0.001], [0.2085, 0.0045, 0.001], [0.219, 0.001, 0.003], [0.219, -0.0115, 0.003]], 0.005, furn, { x: 0.0262, edge: 0.0018 });
    K.shape(R, 'aug_blankseam', [[0.1672, -0.0172, 0.003], [0.1672, 0.0067, 0.003], [0.2088, 0.0067, 0.003], [0.2088, -0.0172, 0.003]], 0.001, M.inset, { x: -0.0265, edge: 0 });
    K.shape(R, 'aug_blank', [[0.1682, -0.0162, 0.0025], [0.1682, 0.0057, 0.0025], [0.2078, 0.0057, 0.0025], [0.2078, -0.0162, 0.0025]], 0.0024, furn, { x: -0.0265, edge: 0.0006 });
    for (let i = 0; i < 3; i++) K.box(R, 0.001, 0.0014, 0.028, furn, -0.0279, -0.0105 + i * 0.0052, 0.188, 0.0004);
    // cross-bolt safety through the stock above the grip, the magazine release behind the well
    K.cylX(R, 0.0052, 0.0052, 0.038, M.polymer, 0, -0.012, 0.038, 20);
    K.cylX(R, 0.0066, 0.0066, 0.0326, furn, 0, -0.012, 0.038, 20);
    K.cylX(R, 0.0053, 0.0053, 0.0005, M.shellRed, -0.0165, -0.012, 0.038, 20);
    K.box(R, 0.014, 0.008, 0.01, M.polymer, 0, -0.057, 0.213, 0.0015, 0.4, 0, 0);
    both((s) => {
      K.box(R, 0.0006, 0.0007, 0.17, M.inset, s * 0.0159, -0.0018, 0.0, 0);                          // the mould's seam
      for (let i = 0; i < 6; i++) K.shape(R, 'aug_buttrib', [[-0.0012, -0.0195, 0.001], [0.0012, -0.0195, 0.001], [0.0012, 0.0195, 0.001], [-0.0012, 0.0195, 0.001]], 0.0022, furn, { x: s * 0.0271, y: -0.026 - i * 0.0014, z: 0.275 + i * 0.0068, edge: 0.0006, seg: 1, curve: 1, rot: [0.16, 0, 0] });
      // the sling pin's head
      K.cylX(R, 0.0056, 0.0056, 0.0016, M.steelDark, s * 0.0262, -0.066, 0.338, 20);
      K.cylX(R, 0.0024, 0.0024, 0.0016, M.inset, s * 0.0265, -0.066, 0.338, 6);
    });
    K.box(R, 0.036, 0.006, 0.012, M.steelDark, 0, -0.004, -0.07, 0.0015);                            // front sling loop
  }

  // ---- the guard round the firing hand, grip and trigger ----
  const k3 = fine ? 5 : 1;
  K.shape(R, 'aug_guard2', [...curve(GUARD_OUT, k3), [0.0985, -0.133], [0.0985, -0.1255], [0.068, -0.124], ...curve(GUARD_IN, k3).reverse()].map(([z, y]) => [z, y, 0]), 0.0145, furn, { edge: 0.0045, seg: 3 });
  if (fine) {   // grip ribs down the guard's front for the free hand
    for (let i = 0; i < 7; i++) K.cylX(R, 0.0012, 0.0012, 0.0085, furn, 0, -0.05 - i * 0.0062, -0.0729 + (i > 4 ? (i - 4) * 0.0008 : 0), 10);
  }
  K.shape(R, 'm4_grip2', [
    [0.030, -0.018], [0.036, -0.04, 0.01], [0.0405, -0.057, 0.006], [0.0445, -0.069, 0.006], [0.05, -0.09, 0.02], [0.058, -0.118, 0.01],
    [0.064, -0.128, 0.004], [0.1, -0.126, 0.006], [0.096, -0.1, 0.03], [0.086, -0.055, 0.02], [0.08, -0.03, 0.006], [0.088, -0.022, 0.003],
    [0.083, -0.016], [0.074, -0.016]
  ], 0.03, furn, { edge: 0.0085, seg: 3 });
  if (fine) both((s) => { for (let i = 0; i < 9; i++) K.box(R, 0.0005, 0.0009, 0.021, M.inset, s * 0.0149, -0.06 - i * 0.0062, 0.0645 + i * 0.00165, 0, 0.12); });   // grooves in the grip's sides
  K.shape(R, 'm4_trig', [[-0.002, -0.012], [0.003, -0.012], [0.0042, -0.027, 0.004], [0.0092, -0.0365, 0.002], [0.006, -0.0372], [-0.0012, -0.0275, 0.004]], 0.0055, M.steel, { edge: 0.0008 });

  // ---- receiver on top, its rail, the charging handle in its slot ----
  if (fine) {
    K.section(R, 'aug_rec_f', RECEIVER, 0.007, rec, { z: -0.1515, edge: 0.001 });
    K.section(R, 'aug_rec_s', SLOTTED, 0.121, rec, { z: -0.0875, edge: 0 });
    K.section(R, 'aug_rec_m', RECEIVER, 0.197, rec, { z: 0.0715, edge: 0 });
    K.section(R, 'aug_rec_p', PORTED, 0.044, rec, { z: 0.192, edge: 0 });
    K.box(R, 0.0006, 0.0042, 0.1205, M.inset, -0.0187, 0.012, -0.0875, 0);                          // the slot's dark floor
    K.section(R, 'aug_band', [[-0.0212, -0.0085], [0.0212, -0.0085], [0.0232, -0.0045, 0.001], [0.0232, 0.0175, 0.0015], [0.0216, 0.0232, 0.002], [0.0138, 0.0288], [-0.0138, 0.0288], [-0.0216, 0.0232, 0.002], [-0.0232, 0.0175, 0.0015], [-0.0232, -0.0045, 0.001]], 0.012, rec, { z: 0.004, edge: 0.0008 });
    [0.112, 0.147].forEach((z) => K.section(R, 'aug_recseam', RECEIVER.map(([x, y, r]) => [x * 1.006, y + (y > 0 ? 0.00012 : 0), r]), 0.0009, M.inset, { z, edge: 0 }));   // the back cover's seams
    for (let i = 0; i < 5; i++) K.box(R, 0.021, 0.0012, 0.0024, rec, 0, 0.0307, 0.119 + i * 0.0052, 0.0004);   // ribs across it
    both((s) => {
      [[0.0035, 0.072], [0.0035, 0.13], [0.0035, -0.02]].forEach(([y, z]) => {                       // pins and screws
        K.cylX(R, 0.0032, 0.0032, 0.0012, M.steelDark, s * 0.0222, y, z, 18);
        K.cylX(R, 0.0015, 0.0015, 0.0012, M.inset, s * 0.0224, y, z, 6);
      });
      K.shape(R, 'aug_recpanel', [[0.02, 0.0085, 0.002], [0.104, 0.0085, 0.002], [0.1, 0.0142, 0.002], [0.02, 0.0142, 0.002]], 0.001, rec, { x: s * 0.0223, edge: 0.0004 });
    });
  } else K.section(R, 'aug_rec_w', RECEIVER, 0.372, rec, { z: 0.031 });
  K.rail(R, 0.25, 0, 0.0375, -0.02);
  const ch = K.group(R, 'charge', -0.024, 0.012, -0.14);
  K.box(ch, 0.009, 0.004, 0.012, rec, -0.0015, 0, 0, 0.0006);
  K.cylX(ch, 0.0058, 0.0058, 0.012, M.polymer, -0.011, 0, 0, 16);
  if (fine) K.cylX(ch, 0.0034, 0.0034, 0.0004, M.steelDark, -0.0171, 0, 0, 14);
  parts.charge = ch;
  if (sight === 'iron') {
    ringSight(K, R, Config.WEAPONS[gun].sightY, 0.0375, 0.07);
    frontPost(K, R, Config.WEAPONS[gun].sightY, 0.0375, -0.135);
  } else if (fine) {
    K.box(R, 0.024, 0.008, 0.024, M.polymer, 0, 0.0415, 0.07, 0.0015);
    K.box(R, 0.02, 0.0035, 0.022, M.polymer, 0, 0.047, 0.072, 0.001);
    K.box(R, 0.024, 0.008, 0.022, M.polymer, 0, 0.0415, -0.135, 0.0015);
    K.box(R, 0.02, 0.0035, 0.02, M.polymer, 0, 0.047, -0.136, 0.001);
  }

  // ---- barrel: ribbed collar, gas cylinder, foregrip, flash hider ----
  K.lathe(R, 'aug_collar', [[0, 0], [0.021, 0], [0.0225, 0.003], [0.0225, 0.012], [0.019, 0.016], [0.019, 0.024], [0.0225, 0.026], [0.0225, 0.03], [0.016, 0.034], [0, 0.034]],
    M.steelDark, 0, 0.002, -0.155, 28);
  if (fine) for (let i = 0; i < 18; i++) {   // the collar's knurled ring
    const a = i * Math.PI / 9;
    K.box(R, 0.0022, 0.0012, 0.008, M.steelDark, 0.0225 * Math.cos(a), 0.002 + 0.0225 * Math.sin(a), -0.1625, 0, 0, 0, a + Math.PI / 2);
  }
  // (no thicker behind the gas block: the left palm rests against it)
  K.lathe(R, 'aug_barrel', fine ? [[0.0104, 0], [0.0104, 0.118], [0.0094, 0.121], [0.0092, 0.208], [0.0108, 0.21], [0.0108, 0.219]] : [[0.0105, 0], [0.0096, 0.22]], M.steelDark, 0, 0, -0.186, 22);
  K.cylZ(R, 0.0062, 0.0062, 0.096, M.steelDark, 0.011, 0.009, -0.234, 16);                        // gas cylinder (right)
  K.section(R, 'aug_gas', [[-0.0125, -0.0085, 0.004], [0.0125, -0.0085, 0.004], [0.0185, 0.0035, 0.004], [0.0185, 0.0125, 0.004], [0.0105, 0.0165, 0.004], [-0.004, 0.0125, 0.006], [-0.0125, 0.0055, 0.004]], 0.026, M.steelDark, { z: -0.29, edge: 0.0015 });
  if (fine) {
    K.lathe(R, 'aug_reg', [[0, 0], [0.0048, 0], [0.0048, 0.003], [0.0058, 0.0036], [0.0058, 0.0085], [0.005, 0.0095], [0, 0.0095]], M.steel, 0.011, 0.009, -0.302, 18);   // gas regulator
    K.box(R, 0.0014, 0.0085, 0.001, M.inset, 0.011, 0.009, -0.3116, 0);
    K.cylX(R, 0.0018, 0.0018, 0.0215, M.steelBright, 0, -0.005, -0.29, 10);                         // the block's pin
    K.cylX(R, 0.003, 0.003, 0.0192, M.steel, 0, -0.0145, -0.238, 14);                               // the foregrip's hinge pin
  }
  K.box(R, 0.018, 0.016, 0.03, M.steelDark, 0, -0.013, -0.238, 0.002);                           // the foregrip's hinge
  K.lathe(R, 'mp5_vfg', [[0, 0], [0.0128, 0], [0.0142, 0.012], [0.0136, 0.022], [0.0146, 0.034], [0.0138, 0.046], [0.0148, 0.058], [0.014, 0.07], [0.0172, 0.078], [0.0176, 0.086], [0.012, 0.09], [0, 0.09]],
    furn, 0, -0.018, -0.238, 20).rotation.x = -Math.PI / 2;   // the lathe runs along -Z: turn it to hang down
  if (fine) {
    K.lathe(R, 'aug_fh2', [[0.009, -0.001], [0.0118, 0], [0.0126, 0.0015], [0.0126, 0.012], [0.0116, 0.0135], [0.0116, 0.0155], [0.0126, 0.0165], [0.0126, 0.018], [0.0062, 0.018], [0.0055, 0.004], [0, 0.004]], M.steelDark, 0, 0, -0.402, 27);
    const arc = (r, a, b) => Array.from({ length: 9 }, (_, i) => [r * Math.cos(a + (b - a) * i / 8), r * Math.sin(a + (b - a) * i / 8), 0]);
    for (let i = 0; i < 3; i++) {   // three prongs with open slots between them
      const a = Math.PI / 2 + i * Math.PI * 2 / 3 + 0.2, b = a + Math.PI * 2 / 3 - 0.4;
      K.section(R, `aug_prong${i}`, [...arc(0.0126, a, b), ...arc(0.0068, b, a)], 0.031, M.steelDark, { z: -0.4345, edge: 0.0007 });
    }
  } else K.lathe(R, 'aug_fh', [[0.0092, 0], [0.0126, 0.001], [0.0126, 0.048], [0, 0.048]], M.steelDark, 0, 0, -0.402, 20);
  const muzzleZ = -0.45;

  // ---- magazine behind the grip ----
  // (extended: the same magazine drawn out down its length, 30 -> 42 rounds)
  const ext = extended(gun, look), k = ext ? 1.3 : 1, e = ext ? 'x' : '';
  const ky = (pts) => pts.map(([z, y, r]) => (r === undefined ? [z, y < 0 ? y * k : y] : [z, y < 0 ? y * k : y, r]));
  const mag = K.group(R, 'mag', 0, -0.03, 0.172);
  const front = [[-0.03, 0.02], [-0.033, -0.05], [-0.044, -0.11], [-0.058, -0.158]], back = [[0.03, 0.02], [0.019, -0.058], [0.004, -0.122], [-0.01, -0.172]];
  const line = (t, n) => curve(front.map(([z, y], i) => [z + (back[i][0] - z) * t, y + (back[i][1] - y) * t]), n);
  K.shape(mag, `aug_mag2${e}`, ky([...line(1, fine ? 5 : 1), ...line(0, fine ? 5 : 1).reverse()]), 0.0225, M.polymer, { edge: 0.0028, seg: 2 });
  K.shape(mag, `aug_floor${e}`, ky([[-0.062, -0.154], [-0.007, -0.168], [-0.004, -0.177, 0.002], [-0.061, -0.164, 0.003]]), 0.026, M.polymer, { edge: 0.002 });
  if (fine) [0.24, 0.5, 0.76].forEach((t, i) => {   // ribs down its sides, following the curve
    const cut = (l) => l.filter(([, y]) => y < -0.022 && y > -0.142);
    K.shape(mag, `aug_magrib${i}${e}`, ky([...cut(line(t + 0.035, 6)), ...cut(line(t - 0.035, 6)).reverse()]), 0.0237, M.polymer, { edge: 0.0005, seg: 1 });
  });
  mag.userData.extension = [-0.17 * (k - 1), 0];
  parts.mag = mag;

  mountSight(K, R, gun, sight);
  return {
    grips: { right: [0, -0.068, 0.066], left: [0, -0.06, -0.238] },
    muzzleZ, ejector: [0.028, -0.004, 0.19], flashScale: 0.95, hold: 'bullpup',
    hands: {
      right: { pose: 'augR', pos: [0.0353, -0.046, 0.1358], palm: [-0.998, 0, 0.06], fingers: [-0.06, -0.2, -0.98], elbow: [0.0783, -0.0798, 0.4307] },
      left: { pose: 'augL', pos: [-0.0132, -0.058, -0.1748], palm: [0.9553, 0, -0.2955], fingers: [-0.2955, 0, -0.9553], elbow: [-0.0993, -0.1241, 0.1342] }
    },
    magWell: [0, -0.05, 0.172]
  };
}
