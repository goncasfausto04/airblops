/**
 * G3 battle rifle.
 *
 * The MP5K's big sister, and built like it: the same trigger housing and grip (so the same shooting hand) under a
 * longer stamped receiver, with an ejection port over the magazine and a deep pressed magwell. A long cocking tube runs
 * over the barrel with its handle on the left behind a hooded front post; a rear drum stands on the receiver (or, under
 * an optic, a claw mount with a short rail). Olive furniture: a slim fluted handguard and a fixed stock. A straight
 * steel 20-round magazine, two grenade rings on the barrel and a slotted flash hider.
 * The bolt rides in the `charge` group: the port opens as the handle comes back (player/reload.js).
 *
 * Builder signature: (K, R, parts, look) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import { M } from '../kit.js';
import { Config } from '../../core/config.js';
import { extended, mountSight, sightOf } from '../attachments.js';
import { drumSight, hoodedPost } from '../optics.js';

// The receiver's section (the right half, bottom to top): a flat flank, one deep rolled rib, the round spine.
const SIDE = [[0.0172, -0.006], [0.0172, 0.0052], [0.0186, 0.0072], [0.0186, 0.0112], [0.017, 0.0132], [0.0146, 0.0146], [0.0142, 0.0168],
  [0.0153, 0.0184], [0.0154, 0.0206], [0.0146, 0.0232], [0.0128, 0.026], [0.0098, 0.0284], [0.006, 0.0299], [0.002, 0.0305]];
const LEFT = SIDE.map(([x, y]) => [-x, y]).reverse();
// the same with a channel for the ejection port down its right side, and what fills it before and behind the port
const CHANNEL = [[0.0172, -0.006], [0.0172, 0.0012], [0.003, 0.0012], [0.003, 0.0232], ...SIDE.slice(9), ...LEFT];
const FILL = [[0.003, 0.0012], [0.0172, 0.0012], ...SIDE.slice(1, 10), [0.003, 0.0232]];
const REC = [-0.188, 0.112], PORT = [-0.1, -0.03];

// The cocking tube's section with the handle's slot in its left side.
const TUBE = 0.0108, SLOTTED = [];
for (let i = 0, a0 = Math.PI, a1 = 3 * Math.PI - Math.asin(0.0058 / TUBE); i <= 24; i++) {
  const a = a0 + (a1 - a0) * i / 24;
  SLOTTED.push([TUBE * Math.cos(a), TUBE * Math.sin(a)]);
}
SLOTTED.push([-0.004, 0.0058], [-0.004, 0]);

/** One ring of the handguard: a rounded belly and four flutes (depth g) down each side. */
function guardRing(z, w, lo, hi, g) {
  const half = [];
  for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + i * Math.PI / 10; half.push([0.008 + 0.012 * Math.cos(a), -0.016 + 0.012 * Math.sin(a)]); }
  for (const y of [-0.0125, -0.0065, -0.0005, 0.0055]) half.push([0.02, y - 0.0016], [0.02 - g, y - 0.0008], [0.02 - g, y + 0.0008], [0.02, y + 0.0016]);
  for (let i = 0; i <= 3; i++) { const a = i * Math.PI / 6; half.push([0.016 + 0.004 * Math.cos(a), 0.0085 + 0.0035 * Math.sin(a)]); }
  const fit = half.map(([x, y]) => [x * w / 0.02, lo + (y + 0.028) * (hi - lo) / 0.04]);
  return { z, pts: [...fit, ...fit.map(([x, y]) => [-x, y]).reverse()] };
}
const HANDGUARD = [
  [-0.374, 0.0125, -0.0135, 0.006, 0], [-0.3725, 0.0148, -0.0185, 0.0095, 0], [-0.368, 0.0168, -0.0222, 0.0115, 0], [-0.362, 0.0178, -0.024, 0.012, 0],
  [-0.35, 0.0184, -0.025, 0.012, 0], [-0.348, 0.0185, -0.0251, 0.012, 0.0013], [-0.28, 0.0198, -0.0272, 0.012, 0.0013], [-0.214, 0.02, -0.0278, 0.012, 0.0013],
  [-0.212, 0.02, -0.0278, 0.012, 0], [-0.194, 0.02, -0.0278, 0.012, 0], [-0.19, 0.0192, -0.0268, 0.0114, 0]
];

export function buildG3(K, R, parts, look = null) {
  const fine = !K.lod, furn = M.odGreen;
  // ---- receiver: the stamping with its port, the end cap ----
  const [r0, r1] = REC, [p0, p1] = PORT, pm = (p0 + p1) / 2, pl = p1 - p0;
  if (fine) {
    K.section(R, 'g3_rec', CHANNEL, r1 - r0, M.steelDark, { z: (r0 + r1) / 2, edge: 0 });
    K.section(R, 'g3_fill_f', FILL, p0 - r0, M.steelDark, { z: (p0 + r0) / 2, edge: 0 });
    K.section(R, 'g3_fill_r', FILL, r1 - p1, M.steelDark, { z: (r1 + p1) / 2, edge: 0 });
    K.box(R, 0.0006, 0.021, pl - 0.001, M.inset, 0.0034, 0.0121, pm, 0);                             // the dark inside the port
    K.box(R, 0.013, 0.0006, pl - 0.001, M.inset, 0.0098, 0.0016, pm, 0);
    const bead = (key, z0, z1, s) => K.shape(R, key, [[z0, -0.0035, 0.0022], [z1, -0.0035, 0.0022], [z1, 0.0012, 0.0022], [z0, 0.0012, 0.0022]],
      0.0026, M.steelDark, { x: s * 0.0168, edge: 0.0008 });
    for (const s of [-1, 1]) {
      bead('g3_bead_f', -0.176, -0.13, s);
      bead('g3_bead_r', 0.012, 0.074, s);
      for (const z of [-0.112, 0.03]) K.box(R, 0.004, 0.005, 0.018, M.steelDark, s * 0.0144, 0.0224, z, 0.0008);   // claw lugs
      for (let i = 0; i < 5; i++) K.cylX(R, 0.0018, 0.002, 0.0006, M.steel, s * 0.0173, -0.0034, -0.114 + i * 0.0145, 12);   // spot welds over the magwell
    }
    for (const z of [0.087, -0.038]) {                                                              // the housing's pins, through the receiver
      K.cylX(R, 0.0044, 0.0044, 0.0358, M.inset, 0, 0.0015, z, 16);
      K.cylX(R, 0.0036, 0.0036, 0.0376, M.steel, 0, 0.0015, z, 16);
    }
  } else {
    K.section(R, 'g3_stamping', [...SIDE, ...LEFT], r1 - r0, M.steelDark, { z: (r0 + r1) / 2 });
    K.box(R, 0.002, 0.018, pl, M.inset, 0.0182, 0.012, pm);
    K.box(R, 0.002, 0.011, pl - 0.006, M.steelBright, 0.0186, 0.012, pm);
  }
  K.section(R, 'g3_cap', [[-0.0185, -0.009], [0.0185, -0.009], [0.019, 0.018, 0.004], [0.012, 0.0318, 0.009], [-0.012, 0.0318, 0.009], [-0.019, 0.018, 0.004]],
    0.018, M.steelDark, { z: 0.119, edge: 0.002, seg: 2 });

  // ---- sights: the drum's saddle on the receiver, or the claw mount's rail; the hood stays below every optic ----
  const sight = sightOf('g3', look), sy = Config.WEAPONS.g3.sightY;
  if (sight === 'iron') {
    drumSight(K, R, sy, 0.029, 0.085);
    if (fine) K.section(R, 'g3_foot', [[-0.0142, 0.021], [0.0142, 0.021], [0.0128, 0.0294], [-0.0128, 0.0294]], 0.028, M.steelDark, { z: 0.085, edge: 0.0005, seg: 1 });
  } else {
    if (fine) [-0.112, 0.03].forEach((z) => [-1, 1].forEach((s) => K.box(R, 0.004, 0.013, 0.016, M.steelDark, s * 0.0178, 0.0285, z, 0.001)));
    K.rail(R, 0.18, 0, 0.0405, -0.041);
  }

  // ---- cocking tube, handle, bolt ----
  // The slot runs from the front band (z -0.371) to -0.276: the 70 mm pull (PULL in player/reload.js) ends inside it.
  if (fine) {
    K.cylZ(R, TUBE, TUBE, 0.0165, M.steelDark, 0, 0.022, -0.37925, 24);
    K.section(R, 'g3_tube', SLOTTED, 0.095, M.steelDark, { y: 0.022, z: -0.3235, edge: 0 });
    K.cylZ(R, TUBE, TUBE, 0.092, M.steelDark, 0, 0.022, -0.23, 24);
    K.box(R, 0.0006, 0.0056, 0.0948, M.inset, -0.0044, 0.0249, -0.3235, 0);                          // the dark in the slot
    K.box(R, 0.005, 0.0006, 0.0948, M.inset, -0.0068, 0.0223, -0.3235, 0);
    K.lathe(R, 'g3_collar', [[0.0106, 0], [0.0122, 0.0008], [0.0122, 0.0112], [0.0106, 0.012]], M.steelDark, 0, 0.022, -0.1875, 28);
    K.lathe(R, 'g3_band', [[0.0106, 0], [0.0117, 0.0008], [0.0117, 0.0142], [0.0106, 0.015]], M.steelDark, 0, 0.022, -0.3712, 28);
  } else K.cylZ(R, TUBE, TUBE, 0.2, M.steelDark, 0, 0.022, -0.2875, 18);
  K.lathe(R, 'g3_tcap', [[0, 0], [0.0112, 0], [0.0112, 0.007], [0.0085, 0.0105], [0, 0.0105]], M.steelDark, 0, 0.022, -0.387, 20);
  const handle = parts.charge = K.group(R, 'charge');
  K.shape(handle, 'g3_paddle', [[-0.368, 0.0215], [-0.3635, 0.0295, 0.002], [-0.3475, 0.0285, 0.002], [-0.347, 0.0205]], 0.021, M.polymer, { x: -0.0217, edge: 0.0018, seg: 2 });
  if (fine) {
    K.box(handle, 0.0085, 0.0044, 0.011, M.steel, -0.009, 0.0251, -0.356, 0.0004);                    // the stem, in the slot
    // the bolt, closed behind the port, with its extractor
    K.lathe(handle, 'g3_bolt', [[0, 0], [0.0086, 0], [0.0096, 0.001], [0.0096, 0.022], [0.0088, 0.0228], [0.0088, 0.0252], [0.0096, 0.026], [0.0096, 0.076], [0, 0.076]], M.steelBright, 0.0048, 0.0122, -0.0225, 26);
    K.box(handle, 0.0022, 0.0038, 0.03, M.steel, 0.0139, 0.0136, -0.082, 0.0006);
  }
  hoodedPost(K, R, sy, -0.3785);

  // ---- barrel, its two grenade rings, flash hider ----
  const by = 0.002;
  K.cylZ(R, 0.0086, 0.0086, 0.19, M.steelDark, 0, by, -0.455, 18);
  if (fine) {
    K.lathe(R, 'g3_ferrule', [[0.0084, 0], [0.012, 0], [0.012, 0.005], [0.0104, 0.0065], [0.0084, 0.0065]], M.steelDark, 0, by, -0.372, 24);
    for (const z of [-0.452, -0.522]) K.lathe(R, 'g3_ring', [[0.0084, 0], [0.0101, 0.0008], [0.0101, 0.0062], [0.0084, 0.007]], M.steelDark, 0, by, z, 24);
  }
  K.lathe(R, 'g3_fh', [[0, 0], [0.0098, 0], [0.0108, 0.0015], [0.0108, 0.012], [0.0102, 0.0135], [0.0108, 0.015], [0.0108, 0.053], [0.0098, 0.056], [0.0062, 0.056], [0.0062, 0.05], [0, 0.05]],
    M.steelDark, 0, by, -0.542, 22);
  for (let i = 0; i < 6; i++) {   // its long slots
    const a = i * Math.PI / 3 + Math.PI / 6;
    if (fine) K.box(R, 0.0028, 0.0014, 0.028, M.inset, 0.0104 * Math.cos(a), by + 0.0104 * Math.sin(a), -0.5745, 0, 0, 0, a + Math.PI / 2);
  }

  // ---- olive furniture: handguard and fixed stock ----
  if (fine) {
    K.loft(R, 'g3_hg', HANDGUARD.map((r) => guardRing(...r)), furn, { crease: 35 });
    K.cylX(R, 0.0034, 0.0034, 0.0372, M.inset, 0, 0.0035, -0.3562, 14);                              // retaining pin, in its hole
    K.cylX(R, 0.0025, 0.0025, 0.038, M.steel, 0, 0.0035, -0.3562, 14);
  } else K.shape(R, 'g3_hg', [[-0.19, 0.012], [-0.366, 0.012, 0.004], [-0.374, -0.004, 0.004], [-0.364, -0.024, 0.006], [-0.19, -0.028, 0.004]], 0.0385, furn, { edge: 0.008, seg: 3 });
  K.shape(R, 'g3_stock', [
    [0.127, 0.0265, 0.004], [0.2, 0.0262, 0.05], [0.341, 0.0205, 0.004], [0.345, -0.092, 0.004], [0.328, -0.0965, 0.006],
    [0.232, -0.05, 0.05], [0.172, -0.021, 0.04], [0.127, -0.0105, 0.004]
  ], 0.037, furn, { edge: 0.009, seg: 4 });
  K.shape(R, 'g3_pad', [[0.3435, 0.021, 0.003], [0.355, 0.0195, 0.006], [0.3585, -0.0935, 0.006], [0.346, -0.0945, 0.002]], 0.0385, M.rubber, { edge: 0.006, seg: 3 });
  if (fine) {
    for (const s of [-1, 1]) {
      // a long shallow panel down each side of the stock, and the sling's slot behind it
      K.shape(R, 'g3_stockrib', [[0.212, 0.009, 0.004], [0.326, 0.005, 0.004], [0.327, -0.002, 0.004], [0.212, 0.001, 0.004]], 0.0024, furn, { x: s * 0.0182, edge: 0.0009 });
      K.shape(R, 'g3_slot', [[0.294, -0.036, 0.0035], [0.301, -0.036, 0.0035], [0.303, -0.064, 0.0035], [0.296, -0.064, 0.0035]], 0.0008, M.inset, { x: s * 0.0184, edge: 0 });
    }
    for (let i = 0; i < 5; i++) K.box(R, 0.026, 0.0016, 0.0012, M.inset, 0, 0.004 - i * 0.02, 0.3552 + i * 0.0006, 0);   // the pad's grooves
    for (const z of [0.119]) { K.cylX(R, 0.0036, 0.0036, 0.0402, M.steel, 0, 0.0015, z, 14); K.cylX(R, 0.0016, 0.0016, 0.0408, M.inset, 0, 0.0015, z, 10); }
  }

  // ---- trigger housing, grip, guard, trigger, selector (the MP5K's: hands fitted to one hold both) ----
  K.shape(R, 'mp5_lower2', [[0.098, -0.003], [0.098, -0.014, 0.004], [0.075, -0.02], [0.034, -0.022], [0.012, -0.026], [-0.03, -0.026], [-0.045, -0.012, 0.006], [-0.048, -0.003]], 0.032, M.polymer, { edge: 0.003 });
  K.shape(R, 'mp5_grip2', [
    [0.03, -0.018], [0.036, -0.036, 0.01], [0.04, -0.05, 0.004], [0.043, -0.06, 0.006], [0.0445, -0.072, 0.004], [0.047, -0.084, 0.006], [0.05, -0.096, 0.004],
    [0.056, -0.115, 0.01], [0.061, -0.127, 0.004], [0.097, -0.123, 0.006], [0.093, -0.1, 0.03], [0.083, -0.05, 0.02], [0.078, -0.025, 0.006], [0.074, -0.016]
  ], 0.03, M.polymer, { edge: 0.0085, seg: 3 });
  K.shape(R, 'mp5_guard', [[-0.032, -0.024], [-0.036, -0.052, 0.006], [0.034, -0.048, 0.008], [0.036, -0.028]], 0.01, M.polymer,
    { edge: 0.0015, holes: [[[-0.027, -0.028], [0.028, -0.028], [0.027, -0.0435, 0.004], [-0.03, -0.046, 0.004]]] });
  K.shape(R, 'mp5_trig', [[-0.002, -0.012], [0.003, -0.012], [0.0042, -0.026, 0.004], [0.0092, -0.0352, 0.002], [0.006, -0.036], [-0.0012, -0.0265, 0.004]], 0.0055, M.steel, { edge: 0.0008 });
  if (fine) {
    K.cylX(R, 0.0062, 0.0062, 0.002, M.steel, -0.0165, -0.008, 0.042, 16);
    K.box(R, 0.0032, 0.0062, 0.022, M.steel, -0.0178, -0.008, 0.034, 0.001, -0.3, 0, 0);
    K.cylX(R, 0.0062, 0.0062, 0.0014, M.steel, 0.0165, -0.008, 0.042, 20);
    K.box(R, 0.0008, 0.0012, 0.0088, M.inset, 0.0171, -0.008, 0.042, 0, 0.5, 0, 0);
    for (const s of [-1, 1]) [[-0.0078, M.steelBright], [-0.0128, M.shellRed], [-0.0178, M.shellRed]]
      .forEach(([y, mat]) => K.cylX(R, 0.0008, 0.0008, 0.0006, mat, s * 0.0161, y, 0.0185, 12));       // safe, single, auto
    K.shape(R, 'mp5_panel', [[0.0465, -0.04, 0.004], [0.072, -0.035, 0.004], [0.0755, -0.06], [0.0835, -0.1], [0.086, -0.1135, 0.004], [0.0675, -0.116, 0.004], [0.061, -0.1], [0.0535, -0.076]],
      0.0308, M.rubber, { edge: 0.0004, seg: 1 });
    K.shape(R, 'mp5_gripbase', [[0.062, -0.1225, 0.001], [0.0955, -0.1188, 0.001], [0.0968, -0.1236, 0.002], [0.0618, -0.128, 0.002]], 0.0252, M.polymer, { edge: 0.0015 });
  }

  // ---- magwell and paddle release ----
  K.shape(R, 'g3_well', [[-0.046, -0.004], [-0.122, -0.004], [-0.121, -0.04, 0.002], [-0.046, -0.044, 0.002]], 0.0305, M.steelDark, { edge: 0.0018, seg: 1 });
  K.shape(R, 'g3_wlip', [[-0.0455, -0.039], [-0.1215, -0.035], [-0.122, -0.043, 0.0015], [-0.045, -0.047, 0.0015]], 0.0325, M.steelDark, { edge: 0.0012, seg: 1 });
  if (fine) {
    K.box(R, 0.016, 0.004, 0.012, M.steel, 0, -0.047, -0.0395, 0.001, -0.35, 0, 0);
    for (const s of [-1, 1]) K.shape(R, 'g3_wellrib', [[-0.112, -0.0115, 0.002], [-0.056, -0.0115, 0.002], [-0.056, -0.031, 0.002], [-0.112, -0.029, 0.002]],
      0.0016, M.steelDark, { x: s * 0.0155, edge: 0.0006, holes: [[[-0.106, -0.0165], [-0.062, -0.0165], [-0.062, -0.026], [-0.106, -0.0245]]] });   // a pressed frame
  }

  // ---- magazine: straight steel, pressed ribs down each side ----
  // (extended: the same magazine drawn out down its length, 20 -> 30 rounds)
  const ext = extended('g3', look), k = ext ? 1.42 : 1, e = ext ? 'x' : '';
  const ky = (pts) => pts.map(([z, y, r]) => (r === undefined ? [z, y < 0 ? y * k : y] : [z, y < 0 ? y * k : y, r]));
  const mag = K.group(R, 'mag', 0, -0.04, -0.084);
  K.shape(mag, `g3_mag${e}`, ky([[0.029, 0.026], [-0.03, 0.026], [-0.034, -0.098, 0.003], [0.025, -0.108, 0.003]]), 0.0235, M.steel, { edge: 0.0022, seg: 2 });
  K.shape(mag, `g3_floor${e}`, ky([[-0.0352, -0.0965], [0.0268, -0.107], [0.0265, -0.1125, 0.0015], [-0.0355, -0.102, 0.0015]]), 0.0262, M.steelDark, { edge: 0.0014 });
  if (fine) [-0.0185, -0.004, 0.0105].forEach((z, i) => K.shape(mag, `g3_mrib${i}${e}`,
    ky([[z - 0.0028, -0.017, 0.0024], [z + 0.0028, -0.017, 0.0024], [z - 0.0002, -0.09 + z * -0.16, 0.0024], [z - 0.0058, -0.09 + z * -0.16, 0.0024]]), 0.0254, M.steel, { edge: 0.0009 }));
  mag.userData.extension = [-0.075 * (k - 1), 0];
  parts.mag = mag;

  mountSight(K, R, 'g3', sight);
  return {
    grips: { right: [0, -0.066, 0.064], left: [-0.004, -0.032, -0.27] },
    muzzleZ: -0.6, muzzleY: by, ejector: [0.022, 0.012, -0.06], flashScale: 1.15,
    hands: {
      right: { pose: 'mp5R', pos: [0.0353, -0.0495, 0.1328], palm: [-0.998, 0, 0.06], fingers: [-0.06, -0.2, -0.98], elbow: [0.0783, -0.0833, 0.4277] },
      left: { pose: 'g3L', pos: [-0.0438, -0.043, -0.235], palm: [0.48, 0.85, 0.25], fingers: [0.66, -0.1, -0.74], elbow: [-0.238, -0.1884, -0.0264] }
    },
    magWell: [0, -0.046, -0.084]
  };
}
