/**
 * M249 light machine gun.
 *
 * A stamped, riveted receiver with the feed cover (rail on top, latch at the rear), the feed tray guide
 * on the left where the belt climbs out of the soft pouch (`mag`: the pouch and the belt's first rounds,
 * cartridges pointing forward like the real belt), the charging handle in its slot on the right, the
 * link port, the pistol-grip trigger housing, the fixed stock with its pad. In front: the ribbed
 * handguard round the gas tube, the perforated heat shield, the folded carry handle on the barrel, the
 * gas block with the front sight, the folded bipod and a slotted flash hider.
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import { M } from '../kit.js';
import { Config } from '../../core/config.js';
import { mountForegrip, mountSight, sightOf } from '../attachments.js';
import { frontPost, leafSight } from '../optics.js';

const SUPPORT = {
  grip: { pose: 'm249GripL', pos: [-0.0139, -0.109, -0.2406], palm: [0.9553, 0, -0.2955], fingers: [-0.2955, 0, -0.9553], elbow: [-0.0831, -0.1813, 0.0634] },
  left: { pose: 'm249L', pos: [-0.0441, -0.0655, -0.2652], palm: [0.48, 0.85, 0.25], fingers: [0.66, -0.1, -0.74], elbow: [-0.2383, -0.2109, -0.0565] }
};

export function buildM249(K, R, parts, look = null) {
  const fine = !K.lod;
  // ---- receiver, feed cover, controls ----
  K.section(R, 'saw_rec2', [[-0.026, -0.04], [0.026, -0.04], [0.026, 0.04, 0.003], [-0.026, 0.04, 0.003]], 0.305, M.steelDark, { z: -0.0475, edge: 0.002 });
  const cover = parts.cover = K.group(R, 'cover');
  K.section(cover, 'saw_cover2', [[-0.0275, 0.038], [0.0275, 0.038], [0.0275, 0.051, 0.004], [0.022, 0.059, 0.006], [-0.022, 0.059, 0.006], [-0.0275, 0.051, 0.004]], 0.24, M.steel, { z: -0.035, edge: 0.0016 });
  K.rail(cover, 0.2, 0, 0.0655, -0.04);
  K.box(cover, 0.034, 0.012, 0.014, M.steel, 0, 0.051, 0.093, 0.003);                                     // cover latch
  if (fine) {
    [-1, 1].forEach((s) => {
      for (let i = 0; i < 6; i++) K.cylX(R, 0.0022, 0.0022, 0.003, M.steel, s * 0.0262, -0.032, 0.09 - i * 0.055, 8);   // rivets
      for (let i = 0; i < 4; i++) K.cylX(R, 0.0022, 0.0022, 0.003, M.steel, s * 0.0262, 0.031, 0.06 - i * 0.07, 8);
      K.box(R, 0.0012, 0.003, 0.26, M.inset, s * 0.0261, 0.0, -0.05, 0);                              // pressed rib
    });
    K.box(R, 0.0014, 0.006, 0.13, M.inset, 0.0262, 0.0, -0.105, 0);                                    // charging handle slot
    K.box(R, 0.0028, 0.016, 0.05, M.inset, 0.0258, 0.024, -0.05, 0.0006);                              // link port
    K.box(R, 0.0028, 0.016, 0.05, M.inset, -0.0258, 0.024, -0.05, 0.0006);                             // feed tray opening
  }
  const handle = parts.charge = K.group(R, 'charge');
  K.box(handle, 0.02, 0.012, 0.012, M.steel, 0.034, 0.0, -0.14, 0.002);                                      // charging handle

  // ---- trigger housing, grip ----
  K.shape(R, 'saw_lower', [[0.1, -0.038], [0.1, -0.047, 0.003], [0.08, -0.05, 0.003], [-0.03, -0.05, 0.003], [-0.036, -0.038]], 0.034, M.polymer, { edge: 0.0025 });
  K.shape(R, 'saw_guard', [[-0.028, -0.048], [-0.034, -0.072, 0.006], [0.036, -0.074, 0.008], [0.045, -0.05, 0.004]], 0.012, M.polymer,
    { edge: 0.002, holes: [[[-0.022, -0.051], [0.038, -0.051], [0.034, -0.066, 0.005], [-0.026, -0.066, 0.004]]] });
  K.shape(R, 'saw_trig', [[-0.002, -0.046], [0.004, -0.046], [0.005, -0.058, 0.004], [0.0095, -0.067, 0.002], [0.006, -0.0675], [-0.0012, -0.059, 0.004]], 0.006, M.steel, { z: 0.012, edge: 0.0008 });
  K.shape(R, 'saw_grip2', [
    [0.036, -0.046], [0.044, -0.075, 0.02], [0.05, -0.087, 0.004], [0.054, -0.094, 0.004], [0.06, -0.128, 0.02], [0.068, -0.145, 0.006],
    [0.103, -0.141, 0.008], [0.106, -0.13, 0.006], [0.091, -0.082, 0.04], [0.084, -0.046, 0.006]
  ], 0.03, M.polymer, { edge: 0.0085, seg: 3 });

  // ---- stock ----
  K.shape(R, 'saw_stock2', [[0.104, 0.034], [0.39, 0.026, 0.006], [0.392, -0.092, 0.006], [0.37, -0.097, 0.01], [0.21, -0.064, 0.04], [0.104, -0.038]], 0.046, M.polymer, { edge: 0.01, seg: 3 });
  K.shape(R, 'saw_pad', [[0.39, 0.0275], [0.404, 0.028, 0.004], [0.406, -0.096, 0.004], [0.391, -0.094]], 0.048, M.rubber, { edge: 0.004 });
  if (fine) {
    K.cylX(R, 0.0045, 0.0045, 0.047, M.steelDark, 0, -0.08, 0.33, 10);                               // sling stud
  }

  // ---- barrel group: handguard, heat shield, carry handle, gas block, bipod, flash hider ----
  K.cylZ(R, 0.0118, 0.0118, 0.41, M.steel, 0, 0.004, -0.405, 18);
  K.cylZ(R, 0.0092, 0.0092, 0.28, M.steelDark, 0, -0.024, -0.34, 12);
  K.section(R, 'saw_hg2', [[-0.024, -0.006], [0.024, -0.006], [0.0245, -0.034, 0.004], [0.016, -0.049, 0.012], [-0.016, -0.049, 0.012], [-0.0245, -0.034, 0.004]], 0.175, M.polymer, { z: -0.2875, edge: 0.003 });
  K.section(R, 'saw_hs', [[-0.016, 0.004], [-0.013, 0.004], [-0.013, 0.012, 0.004], [-0.008, 0.019, 0.006], [0.008, 0.019, 0.006], [0.013, 0.012, 0.004], [0.013, 0.004], [0.016, 0.004], [0.016, 0.014, 0.005], [0.01, 0.023, 0.008], [-0.01, 0.023, 0.008], [-0.016, 0.014, 0.005]],
    0.16, M.steelDark, { z: -0.29, edge: 0.0008 });
  if (fine) {
    for (let i = 0; i < 5; i++) [-1, 1].forEach((s) => K.box(R, 0.0012, 0.006, 0.014, M.inset, s * 0.0245, -0.022, -0.225 - i * 0.026, 0));   // handguard ribs
    for (let i = 0; i < 7; i++) [-0.006, 0.006].forEach((x) => K.box(R, 0.005, 0.0012, 0.012, M.inset, x, 0.0225, -0.22 - i * 0.022, 0));   // heat shield vents
  }
  K.cylZ(R, 0.0148, 0.0148, 0.022, M.steelDark, 0, 0.004, -0.4, 16);                                    // carry handle collar
  K.box(R, 0.03, 0.008, 0.016, M.steelDark, -0.022, 0.004, -0.4, 0.002);
  K.cylZ(R, 0.0072, 0.0072, 0.09, M.polymer, -0.04, 0.004, -0.4, 12);                                  // the handle, folded left
  K.section(R, 'saw_gb', [[-0.013, -0.034, 0.006], [0.013, -0.034, 0.006], [0.013, 0.012, 0.006], [-0.013, 0.012, 0.006]], 0.03, M.steelDark, { z: -0.495, edge: 0.0015 });
  // front sight post: up to the rear leaf's aperture when the iron sights are the sight, low under an optic's view
  const sight = sightOf('m249', look), sy = Config.WEAPONS.m249.sightY;
  if (sight === 'iron') {
    K.box(R, 0.007, sy - 0.026, 0.012, M.steelDark, 0, (0.012 + sy - 0.014) / 2, -0.575, 0.001);
    frontPost(K, R, sy, sy - 0.019, -0.575, 0.0036);
    leafSight(K, cover, sy, 0.0655, 0.07);
  } else K.box(R, 0.005, 0.03, 0.01, M.steelDark, 0, 0.025, -0.575, 0.001);
  K.cylZ(R, 0.0136, 0.0136, 0.016, M.steelDark, 0, 0.004, -0.575, 16);                                  // front sight base
  // folded bipod: a clamp round the gas tube, two legs along the barrel
  K.box(R, 0.03, 0.016, 0.02, M.steelDark, 0, -0.03, -0.465, 0.002);
  [-1, 1].forEach((s) => {
    K.cylZ(R, 0.0042, 0.0042, 0.16, M.steelDark, s * 0.0115, -0.038, -0.55, 10);
    K.box(R, 0.01, 0.008, 0.016, M.rubber, s * 0.0115, -0.04, -0.632, 0.002);
  });
  K.lathe(R, 'saw_fh2', [[0, 0], [0.0122, 0], [0.0126, 0.004], [0.0126, 0.05], [0.0105, 0.054], [0.007, 0.054], [0.007, 0.05], [0, 0.05]], M.steelDark, 0, 0.004, -0.61, 18);
  if (fine) for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    K.box(R, 0.0028, 0.0016, 0.032, M.inset, Math.sin(a) * 0.0121, 0.004 + Math.cos(a) * 0.0121, -0.64, 0, 0, 0, -a);
  }

  // ---- soft pouch and the belt climbing into the feed tray ----
  const mag = K.group(R, 'mag', -0.012, -0.05, -0.065);
  K.section(mag, 'saw_pouch', [[-0.043, -0.11, 0.014], [0.035, -0.11, 0.014], [0.038, -0.004, 0.012], [-0.046, -0.004, 0.012]], 0.12, M.odFabric, { edge: 0.008 });
  K.section(mag, 'saw_flap', [[-0.047, -0.012], [0.039, -0.012], [0.04, 0.002, 0.006], [-0.048, 0.002, 0.006]], 0.124, M.odFabric, { edge: 0.003 });
  K.section(mag, 'saw_pbase', [[-0.044, -0.114, 0.012], [0.036, -0.114, 0.012], [0.036, -0.1], [-0.044, -0.1]], 0.122, M.polymer, { edge: 0.003 });
  if (fine) {
    const belt = [[-0.03, 0.006], [-0.032, 0.018], [-0.032, 0.03], [-0.03, 0.042], [-0.026, 0.054], [-0.03, 0.066], [-0.03, 0.078], [-0.029, 0.09], [-0.018, 0.094], [-0.006, 0.094]];
    belt.forEach(([x, y], i) => {
      K.cylZ(mag, 0.0048, 0.0048, 0.044, M.brass, x, y, 0.004, 10);
      K.lathe(mag, 'saw_tip2', [[0.0048, 0], [0.0046, 0.004], [0.0032, 0.012], [0.0008, 0.018], [0, 0.018]], M.copper, x, y, -0.018, 10);
      if (i) K.box(mag, 0.0036, 0.011, 0.018, M.steelDark, (x + belt[i - 1][0]) / 2 - 0.004, (y + belt[i - 1][1]) / 2, -0.004, 0.0008, 0, 0, i > 7 ? Math.PI / 2 : 0);   // links
    });
  }
  parts.mag = mag;
  mountSight(K, cover, 'm249', sight);
  const grip = look?.grip === 'foregrip';
  if (grip) mountForegrip(K, R, -0.049, -0.304);
  return {
    foregrip: SUPPORT.grip,
    grips: { right: [0, -0.088, 0.078], left: grip ? [0, -0.103, -0.304] : [-0.004, -0.05, -0.265] },
    muzzleZ: -0.664, muzzleY: 0.004, ejector: [0.028, 0.024, -0.05], flashScale: 1.15,
    hands: {
      right: { pose: 'm249R', pos: [0.0353, -0.0715, 0.1408], palm: [-0.998, 0, 0.06], fingers: [-0.06, -0.2, -0.98], elbow: [0.0783, -0.1053, 0.4357] },
      left: grip ? SUPPORT.grip : SUPPORT.left
    },
    magWell: [-0.012, -0.05, -0.065]
  };
}
