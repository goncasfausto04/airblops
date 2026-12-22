/**
 * M249 light machine gun.
 *
 * A stamped, riveted receiver (raised ribs, a bottom flange, the charging handle's guide on the right) with
 * the feed cover hinged at its front: a flanged lid with a hump under the rail that slopes down behind the
 * rear sight's base to the latch. On the left the belt climbs out of the soft pouch over the feed tray's
 * lip into the cover (`mag`: the pouch, its straps and the belt's first rounds, cartridges pointing forward
 * like the real belt, with their links and green tips). Behind: the pistol-grip trigger housing and the
 * fixed stock, slim behind the grip and deep at the toe, with a ribbed recess each side, a sling slot and a
 * butt plate. In front: the slotted handguard round the gas tube, the vented heat shield, the carry handle
 * on the barrel, the gas block with its regulator, the braced front sight, the folded bipod and a slotted
 * flash hider.
 *
 * The hands are fitted to the grip, guard, trigger, handguard, latch, charging handle, the cover's rear left
 * side and the pouch's base: changing one of those means fitting again (tools/fit/specs/m249*.json).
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
  // the soldiers' version draws one mesh per material: it does without the brighter steel and the rubber
  const fine = !K.lod, steel = fine ? M.steel : M.steelDark, rubber = fine ? M.rubber : M.polymer;
  // ---- receiver ----
  K.shape(R, 'saw_rec3', [[0.105, -0.036, 0.003], [0.105, 0.04], [-0.2, 0.04], [-0.2, -0.024, 0.003], [-0.182, -0.026, 0.004], [-0.166, -0.04, 0.006], [0.09, -0.04, 0.003]], 0.052, M.phosphate, { edge: 0.002 });
  if (fine) K.shape(R, 'saw_trunnion', [[-0.198, 0.039], [-0.198, 0.018], [-0.214, 0.018], [-0.214, 0.028, 0.003], [-0.206, 0.039, 0.003]], 0.038, M.steelDark, { edge: 0.002 });
  if (fine) {
    [-1, 1].forEach((s) => {
      K.box(R, 0.0024, 0.0085, 0.262, M.phosphate, s * 0.0262, -0.0345, -0.028, 0.001);                // bottom flange
      for (let i = 0; i < 6; i++) K.cylX(R, 0.0021, 0.0024, 0.0034, steel, s * 0.0268, -0.0345, 0.09 - i * 0.047, 7);   // its rivets
      for (let i = 0; i < 4; i++) K.cylX(R, 0.0021, 0.0024, 0.0028, steel, s * 0.0262, 0.031, 0.088 - i * 0.092, 7);
    });
    [[-0.019, 0.15, 0.02], [0.006, 0.1, 0.045]].forEach(([y, len, z]) => K.box(R, 0.0036, 0.0085, len, M.phosphate, -0.026, y, z, 0.0016));   // pressed ribs, left
    K.box(R, 0.0036, 0.0085, 0.12, M.phosphate, 0.026, -0.021, 0.02, 0.0016);                                // and right
    K.box(R, 0.0014, 0.0052, 0.15, M.inset, 0.0258, 0, -0.105, 0);                                       // charging handle slot, its guides
    [-1, 1].forEach((s) => K.box(R, 0.003, 0.0024, 0.154, M.steelDark, 0.0264, s * 0.0046, -0.105, 0.0007));
    K.shape(R, 'saw_linkport', [[-0.078, 0.014], [-0.078, 0.034], [-0.02, 0.034], [-0.02, 0.014]], 0.0016, M.steelDark,
      { x: 0.0264, edge: 0.0004, r: 0.003, holes: [[[-0.074, 0.018], [-0.074, 0.03], [-0.024, 0.03], [-0.024, 0.018]]] });   // link port's frame
    K.box(R, 0.0012, 0.012, 0.05, M.inset, 0.0257, 0.024, -0.049, 0);
    K.box(R, 0.011, 0.0032, 0.08, M.steelDark, -0.0305, 0.0345, -0.07, 0.0012);                          // feed tray's lip
    [-0.1095, -0.0305].forEach((z) => K.box(R, 0.009, 0.013, 0.003, M.steelDark, -0.0295, 0.0415, z, 0.0009));   // the belt's guides
    K.box(R, 0.007, 0.012, 0.02, M.steelDark, -0.0285, 0.022, -0.183, 0.002);                            // barrel release
    K.cylX(R, 0.003, 0.003, 0.062, steel, 0, 0.0375, -0.153, 12);                                      // cover's hinge pin
  }

  // ---- feed cover (`cover` lifts in a reload) ----
  const cover = parts.cover = K.group(R, 'cover');
  K.section(cover, 'saw_cover3', [[-0.0275, 0.0385], [0.0275, 0.0385], [0.0275, 0.048, 0.003], [0.0235, 0.0525, 0.003], [-0.0235, 0.0525, 0.003], [-0.0275, 0.048, 0.003]], 0.24, M.phosphate, { z: -0.035, edge: 0.0014 });
  K.shape(cover, 'saw_hump', [[-0.153, 0.05], [-0.143, 0.0585, 0.004], [0.06, 0.0585, 0.004], [0.084, 0.0515]], 0.041, M.phosphate, { edge: 0.0035 });
  K.rail(cover, 0.19, 0, 0.0655, -0.04);
  K.box(cover, 0.034, 0.012, 0.014, M.steelDark, 0, 0.051, 0.093, 0.003);                                 // cover latch
  if (fine) K.box(cover, 0.021, 0.0125, 0.019, M.steelDark, 0, 0.0597, 0.0695, 0.0016);                           // rear sight's base
  if (fine) {
    [-1, 1].forEach((s) => {
      K.cylZ(cover, 0.0024, 0.0024, 0.19, M.phosphate, s * 0.0158, 0.0578, -0.045, 10);                // pressed ribs beside the rail
      for (let i = 0; i < 3; i++) K.box(cover, 0.0012, 0.0014, 0.009, M.inset, s * 0.0172, 0.0478 + i * 0.0028, 0.093, 0);   // latch's grip lines
      K.cylZ(cover, 0.0017, 0.0017, 0.002, steel, s * 0.0073, 0.0605, 0.0788, 10);                  // sight base's screws
    });
    for (let i = 0; i < 5; i++) K.box(cover, 0.0005, i === 2 ? 0.003 : 0.0018, 0.0006, M.blade, (i - 2) * 0.0021, 0.0632, 0.0791, 0);   // windage marks
    // seen with the cover up: its feed pawls and ribs underneath, and the tray in the receiver's top
    K.box(cover, 0.044, 0.0016, 0.216, M.inset, 0, 0.0382, -0.036, 0);
    [-0.013, 0.013].forEach((x) => K.box(cover, 0.004, 0.003, 0.2, steel, x, 0.0372, -0.036, 0.0008));
    [-0.095, -0.045].forEach((z) => K.box(cover, 0.032, 0.0034, 0.011, steel, 0, 0.0368, z, 0.0008));
    K.box(R, 0.045, 0.0016, 0.225, M.inset, 0, 0.0398, -0.036, 0);
    K.box(R, 0.05, 0.0014, 0.072, steel, 0, 0.0403, -0.07, 0.0005);
    [-0.018, -0.006, 0.006, 0.018].forEach((x) => K.box(R, 0.0024, 0.0012, 0.066, M.steelDark, x, 0.0413, -0.07, 0.0004));
    K.box(R, 0.014, 0.004, 0.1, steel, 0, 0.0398, 0.022, 0.0012);                                          // the bolt's carrier behind it
    K.box(cover, 0.0012, 0.0085, 0.074, M.inset, -0.0273, 0.0441, -0.07, 0);                             // where the belt goes in
  }

  const handle = parts.charge = K.group(R, 'charge');
  K.box(handle, 0.02, 0.012, 0.012, steel, 0.034, 0.0, -0.14, 0.002);                                      // charging handle

  // ---- trigger housing, grip ----
  K.shape(R, 'saw_lower', [[0.1, -0.038], [0.1, -0.047, 0.003], [0.08, -0.05, 0.003], [-0.03, -0.05, 0.003], [-0.036, -0.038]], 0.034, M.polymer, { edge: 0.0025 });
  K.shape(R, 'saw_guard', [[-0.028, -0.048], [-0.034, -0.072, 0.006], [0.036, -0.074, 0.008], [0.045, -0.05, 0.004]], 0.012, M.polymer,
    { edge: 0.002, holes: [[[-0.022, -0.051], [0.038, -0.051], [0.034, -0.066, 0.005], [-0.026, -0.066, 0.004]]] });
  if (fine) K.cylX(R, 0.0036, 0.0036, 0.0375, steel, 0, -0.0435, 0.051, 14);                             // push-through safety
  K.shape(R, 'saw_trig', [[-0.002, -0.046], [0.004, -0.046], [0.005, -0.058, 0.004], [0.0095, -0.067, 0.002], [0.006, -0.0675], [-0.0012, -0.059, 0.004]], 0.006, steel, { z: 0.012, edge: 0.0008 });
  K.shape(R, 'saw_grip2', [
    [0.036, -0.046], [0.044, -0.075, 0.02], [0.05, -0.087, 0.004], [0.054, -0.094, 0.004], [0.06, -0.128, 0.02], [0.068, -0.145, 0.006],
    [0.103, -0.141, 0.008], [0.106, -0.13, 0.006], [0.091, -0.082, 0.04], [0.084, -0.046, 0.006]
  ], 0.03, M.polymer, { edge: 0.0085, seg: 3 });

  // ---- stock: a core with a moulded frame over it, so each side has a recess ----
  const slot = [[0.322, -0.078], [0.326, -0.063], [0.356, -0.063], [0.356, -0.078]];
  const side = [[0.118, 0.034], [0.39, 0.029, 0.006], [0.392, -0.093, 0.006], [0.352, -0.098, 0.014], [0.225, -0.054, 0.05], [0.16, -0.033, 0.03], [0.118, -0.036]];
  if (fine) K.shape(R, 'saw_core', [[0.12, 0.028], [0.384, 0.024], [0.386, -0.088], [0.35, -0.091, 0.012], [0.225, -0.047, 0.05], [0.16, -0.028, 0.03], [0.12, -0.03]], 0.032, M.polymer, { edge: 0, holes: [slot] });
  K.shape(R, 'saw_stock3', side, 0.046, M.polymer,
    { edge: 0.007, r: 0.012, holes: fine ? [[[0.19, 0.012], [0.19, -0.02], [0.24, -0.034], [0.352, -0.05], [0.366, -0.046], [0.366, 0.008]], slot] : null });
  if (fine) {
    [-1, 1].forEach((s) => { for (let i = 0; i < 4; i++) K.box(R, 0.004, 0.058 + i * 0.006, 0.005, M.polymer, s * 0.0165, -0.014 - i * 0.003, 0.228 + i * 0.034, 0.0015, -0.35); });   // ribs in the recess
    [-0.0065, 0.0065].forEach((x) => K.box(R, 0.0022, 0.0016, 0.2, M.inset, x, 0.0318, 0.25, 0, 0.0184));   // cheek grooves
    K.cylX(R, 0.0036, 0.0036, 0.0515, steel, 0, 0.022, 0.1125, 12);                                      // the pins that hold it on
    K.cylX(R, 0.0036, 0.0036, 0.0515, steel, 0, -0.024, 0.1125, 12);
    K.cylX(R, 0.0042, 0.0042, 0.03, steel, 0, 0.0285, 0.397, 12);                                        // shoulder rest's hinge
  }
  K.shape(R, 'saw_socket', [[0.103, 0.0375, 0.002], [0.103, -0.0385, 0.002], [0.121, -0.0375, 0.003], [0.121, 0.036, 0.003]], 0.049, M.steelDark, { edge: 0.0025 });
  if (fine) K.shape(R, 'saw_plate', [[0.3885, 0.0305], [0.394, 0.0305], [0.396, -0.096], [0.3905, -0.096]], 0.044, M.steelDark, { edge: 0.001 });
  K.shape(R, 'saw_pad2', [[0.3935, 0.0275], [0.404, 0.028, 0.004], [0.406, -0.096, 0.004], [0.3955, -0.094]], 0.047, rubber, { edge: 0.003 });

  // ---- barrel group: handguard, heat shield, carry handle, gas block, bipod, flash hider ----
  K.cylZ(R, 0.0118, 0.0118, 0.41, steel, 0, 0.004, -0.405, 18);
  K.cylZ(R, 0.0092, 0.0092, 0.28, M.steelDark, 0, -0.024, -0.34, 12);
  if (fine) {
    K.lathe(R, 'saw_step', [[0.0118, 0], [0.0138, 0.003], [0.0138, 0.045], [0.0118, 0.05]], steel, 0, 0.004, -0.425, 18);   // barrel's heavier section
    K.section(R, 'saw_hgcap', [[-0.022, -0.008], [0.022, -0.008], [0.0225, -0.033, 0.004], [0.015, -0.047, 0.011], [-0.015, -0.047, 0.011], [-0.0225, -0.033, 0.004]], 0.006, M.steelDark, { z: -0.3775, edge: 0.001 });
  }
  K.section(R, 'saw_hg2', [[-0.024, -0.006], [0.024, -0.006], [0.0245, -0.034, 0.004], [0.016, -0.049, 0.012], [-0.016, -0.049, 0.012], [-0.0245, -0.034, 0.004]], 0.175, M.polymer, { z: -0.2875, edge: 0.003 });
  K.section(R, 'saw_hs', [[-0.016, 0.004], [-0.013, 0.004], [-0.013, 0.012, 0.004], [-0.008, 0.019, 0.006], [0.008, 0.019, 0.006], [0.013, 0.012, 0.004], [0.013, 0.004], [0.016, 0.004], [0.016, 0.014, 0.005], [0.01, 0.023, 0.008], [-0.01, 0.023, 0.008], [-0.016, 0.014, 0.005]],
    0.16, M.steelDark, { z: -0.29, edge: 0.0008 });
  if (fine) {
    for (let i = 0; i < 5; i++) [-1, 1].forEach((s) => K.box(R, 0.0012, 0.006, 0.014, M.inset, s * 0.0245, -0.022, -0.225 - i * 0.026, 0));   // handguard ribs
    for (let i = 0; i < 7; i++) [-0.006, 0.006].forEach((x) => K.box(R, 0.005, 0.0012, 0.012, M.inset, x, 0.0225, -0.22 - i * 0.022, 0));   // heat shield vents
  }
  // carry handle: a clamp on the barrel, an arm up to the left and the grip lying back beside the heat shield
  K.cylZ(R, 0.0148, 0.0148, 0.022, M.steelDark, 0, 0.004, -0.4, 16);
  K.box(R, 0.036, 0.008, 0.014, M.steelDark, -0.0215, 0.019, -0.4, 0.002, 0, 0, -0.72);
  K.cylZ(R, 0.0052, 0.0052, 0.108, M.steelDark, -0.034, 0.031, -0.354, 10);
  K.lathe(R, 'saw_carry', [[0, 0], [0.0072, 0.001], [0.0086, 0.006], [0.0078, 0.02], [0.0084, 0.042], [0.0078, 0.064], [0.0086, 0.078], [0.0072, 0.083], [0, 0.084]], M.polymer, -0.034, 0.031, -0.302, 14);
  K.section(R, 'saw_gb', [[-0.013, -0.034, 0.006], [0.013, -0.034, 0.006], [0.013, 0.012, 0.006], [-0.013, 0.012, 0.006]], 0.03, M.steelDark, { z: -0.495, edge: 0.0015 });
  if (fine) {
    K.cylZ(R, 0.0105, 0.0105, 0.012, steel, 0, -0.024, -0.514, 14);                                      // gas regulator and its lever
    K.box(R, 0.005, 0.016, 0.005, steel, 0.006, -0.031, -0.516, 0.001, 0, 0, 0.6);
    K.cylX(R, 0.0024, 0.0024, 0.028, steel, 0, -0.012, -0.495, 10);
  }
  // front sight post: up to the rear leaf's aperture when the iron sights are the sight, low under an optic's view
  const sight = sightOf('m249', look), sy = Config.WEAPONS.m249.sightY;
  if (sight === 'iron') {
    K.shape(R, 'saw_tower', [[-0.553, 0.012], [-0.568, sy - 0.0145], [-0.582, sy - 0.0145], [-0.587, 0.012]], 0.007, M.steelDark,
      { edge: 0.001, holes: fine ? [[[-0.563, 0.02], [-0.5715, 0.047], [-0.5785, 0.047], [-0.581, 0.02]]] : null });
    frontPost(K, R, sy, sy - 0.019, -0.575, 0.0036);
    leafSight(K, cover, sy, 0.0655, 0.07);
  } else K.box(R, 0.005, 0.03, 0.01, M.steelDark, 0, 0.025, -0.575, 0.001);
  K.cylZ(R, 0.0142, 0.0142, 0.036, M.steelDark, 0, 0.004, -0.57, 16);                                  // front sight base
  // folded bipod: a clamp round the gas tube, two legs along the barrel
  K.box(R, 0.03, 0.016, 0.02, M.steelDark, 0, -0.03, -0.465, 0.002);
  [-1, 1].forEach((s) => {
    K.cylZ(R, 0.0056, 0.0056, 0.095, M.steelDark, s * 0.0115, -0.038, -0.515, 12);                      // outer tube
    K.cylZ(R, 0.004, 0.004, 0.07, steel, s * 0.0115, -0.038, -0.595, 10);                             // the leg that slides out
    if (!fine) return K.box(R, 0.012, 0.012, 0.016, M.steelDark, s * 0.0115, -0.04, -0.635);
    K.cylZ(R, 0.0066, 0.0066, 0.007, M.steelDark, s * 0.0115, -0.038, -0.56, 12);            // its catch
    K.shape(R, 'saw_foot', [[-0.624, -0.033], [-0.624, -0.044], [-0.646, -0.05, 0.003], [-0.646, -0.045, 0.002], [-0.634, -0.032, 0.003]], 0.014, M.steelDark, { x: s * 0.0115, edge: 0.0015 });
  });
  K.lathe(R, 'saw_fh2', [[0, 0], [0.0122, 0], [0.0126, 0.004], [0.0126, 0.05], [0.0105, 0.054], [0.007, 0.054], [0.007, 0.05], [0, 0.05]], M.steelDark, 0, 0.004, -0.61, 18);
  if (fine) for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    K.box(R, 0.0028, 0.0016, 0.032, M.inset, Math.sin(a) * 0.0121, 0.004 + Math.cos(a) * 0.0121, -0.64, 0, 0, 0, -a);
  }

  // ---- soft pouch (clear of the trigger guard) and the belt climbing over the tray's lip ----
  const mag = K.group(R, 'mag', -0.012, -0.05, -0.065), pz = -0.0155;
  K.section(mag, 'saw_pouch2', [[-0.043, -0.11, 0.014], [0.035, -0.11, 0.014], [0.037, -0.05, 0.03], [0.034, -0.004, 0.012], [-0.043, -0.004, 0.012], [-0.047, -0.05, 0.03]], 0.089, M.odFabric, { z: pz, edge: 0.012 });
  K.section(mag, 'saw_flap2', [[-0.0475, -0.026, 0.003], [-0.0455, -0.026], [-0.044, -0.008, 0.006], [0.036, -0.008, 0.006], [0.0375, -0.026], [0.0395, -0.026, 0.003], [0.039, 0.001, 0.009], [-0.047, 0.001, 0.009]], 0.092, M.odFabric, { z: pz, edge: 0.0012 });
  K.section(mag, 'saw_pbase2', [[-0.044, -0.114, 0.012], [0.036, -0.114, 0.012], [0.036, -0.103], [-0.044, -0.103]], 0.091, M.polymer, { z: pz, edge: 0.003 });
  const belt = K.group(mag, 'belt'); belt.userData.plain = true;   // ammunition never takes a skin
  if (fine) {
    K.box(mag, 0.03, 0.005, 0.06, M.steelDark, 0.008, 0.0025, pz, 0.0012);                                 // the clip that hangs it on the receiver
    [-0.024, 0.024].forEach((dz) => [-1, 1].forEach((s) => {   // webbing over the flap, buckled on each side
      const x = s > 0 ? 0.0385 : -0.0485;
      K.box(mag, 0.0018, 0.042, 0.014, M.webbing, x - s * 0.0008, -0.037, pz + dz, 0.0005);
      K.box(mag, 0.0044, 0.013, 0.018, M.polymer, x, -0.04, pz + dz, 0.0014);
      K.box(mag, 0.0012, 0.0022, 0.012, M.inset, x + s * 0.002, -0.04, pz + dz, 0);
    }));
    const rounds = [[-0.03, 0.006], [-0.032, 0.0165], [-0.0328, 0.027], [-0.0322, 0.0375], [-0.0305, 0.048], [-0.0305, 0.0585], [-0.0315, 0.069], [-0.031, 0.0795], [-0.0275, 0.0893], [-0.0185, 0.0945], [-0.008, 0.0945]];
    rounds.forEach(([x, y], i) => {
      // a bottlenecked case (rim, groove, shoulder, neck), the bullet and its painted tip
      K.lathe(belt, 'saw_case', [[0, 0], [0.0047, 0], [0.0047, 0.0014], [0.004, 0.002], [0.0047, 0.0034], [0.0045, 0.036], [0.0031, 0.0405], [0.0031, 0.045]], M.brass, x, y, 0.026, 9);
      K.lathe(belt, 'saw_ball', [[0.0028, 0], [0.0027, 0.005], [0.0017, 0.011]], M.copper, x, y, -0.0188, 8);
      K.lathe(belt, 'saw_green', [[0.00172, 0], [0.0006, 0.0042], [0, 0.0045]], M.tipGreen, x, y, -0.0297, 7);
      [0.012, -0.004].forEach((z) => K.cylZ(belt, 0.0051, 0.0051, 0.006, M.steelDark, x, y, z, 9));        // the link round it
      if (i) {
        const [px, py] = rounds[i - 1];
        K.box(belt, 0.0022, Math.hypot(x - px, y - py), 0.013, M.steelDark, (x + px) / 2 - 0.0036 * (y - py) / 0.0105, (y + py) / 2 + 0.0036 * (x - px) / 0.0105, 0.004, 0.0006, 0, 0, Math.atan2(px - x, y - py));
      }
    });
  } else {   // the soldiers' belt: one strip of brass and the links down its middle
    K.box(belt, 0.009, 0.098, 0.044, M.brass, -0.031, 0.045, 0.004);
    K.box(belt, 0.011, 0.096, 0.013, M.steelDark, -0.031, 0.045, 0.004);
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
