/**
 * Negev light machine gun: the fast, light-hitting one beside the M249.
 *
 * A black stamped receiver with long pressed ribs, its feed cover ribbed lengthwise and hinged at the front
 * (`cover`), a fire selector over a raked grip with a flared foot, and a folding skeleton stock: a bent tube
 * frame on a hinge block, a cheek sleeve on the top tube and a thick pad. Under the middle hangs a round
 * fabric drum with a zip round its rim and a padded disc each side (`mag`: the drum and the belt's first
 * rounds). In front: a hooped polymer handguard, a round barrel jacket with drilled holes, the carry handle
 * folded to the right, the gas block carrying the front sight on a gusset, flat stamped bipod legs folded
 * under a long bare barrel, and a pronged flash hider.
 *
 * The hands are fitted to the grip, guard, trigger, handguard and the drum's base (tools/fit/specs/negev*.json).
 * The feed cover's rear left side, its latch, the feed tray and the charging handle's knob keep the M249's
 * places and sizes, so its cover and charging hands, and the lid's path in player/reload.js, fit this gun too:
 * move one of those only together with models/m249.js.
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import { M } from '../kit.js';
import { Config } from '../../core/config.js';
import { mountForegrip, mountSight, sightOf } from '../attachments.js';
import { frontPost, peepSight } from '../optics.js';

const SUPPORT = {
  grip: { pose: 'm249GripL', pos: [-0.0139, -0.109, -0.2406], palm: [0.9553, 0, -0.2955], fingers: [-0.2955, 0, -0.9553], elbow: [-0.0831, -0.1813, 0.0634] },
  left: { pose: 'negevL', pos: [-0.0435, -0.0657, -0.2649], palm: [0.48, 0.85, 0.25], fingers: [0.66, -0.1, -0.74], elbow: [-0.2378, -0.2111, -0.0563] }
};

/** A rounded disc's outline in the drum's side view, centred on (0, y). */
const disc = (r, y, n) => Array.from({ length: n }, (_, i) => [Math.sin(i / n * Math.PI * 2) * r, y + Math.cos(i / n * Math.PI * 2) * r]);

export function buildNegev(K, R, parts, look = null) {
  // the soldiers' version draws one mesh per material: it does without the brighter steel and the rubber
  const fine = !K.lod, steel = fine ? M.steel : M.steelDark, rubber = fine ? M.rubber : M.polymer;
  // ---- receiver ----
  K.shape(R, 'negev_rec', [[0.11, -0.036, 0.004], [0.11, 0.028, 0.006], [0.1, 0.04, 0.004], [-0.168, 0.04, 0.004], [-0.21, 0.0275, 0.004], [-0.21, -0.018, 0.003], [-0.17, -0.04, 0.008], [0.1, -0.04, 0.004]], 0.05, M.steelDark, { edge: 0.002 });
  if (fine) {
    [-1, 1].forEach((s) => {
      K.box(R, 0.005, 0.0065, 0.26, M.steelDark, s * 0.0252, -0.031, -0.03, 0.0014);                      // long pressed ribs, low on both sides
      [0.1, 0.02, -0.06, -0.14].forEach((z) => K.cylX(R, 0.0026, 0.0028, 0.0024, steel, s * 0.0252, -0.022, z, 10));   // spot-welded pins between them
      K.box(R, 0.0044, 0.034, 0.012, steel, s * 0.0244, 0.006, -0.2, 0.0012);                           // barrel trunnion's plate
    });
    [0.026, 0.0165, 0.007].forEach((y) => K.box(R, 0.0052, 0.0056, 0.092, M.steelDark, -0.0252, y, 0.048, 0.0018));   // stiffening ribs behind the feed tray
    [0.026, 0.0165].forEach((y) => K.box(R, 0.0052, 0.0056, 0.092, M.steelDark, 0.0252, y, 0.048, 0.0018));
    K.box(R, 0.0014, 0.0052, 0.15, M.inset, 0.0248, 0, -0.105, 0);                                       // charging handle slot, a guide under it
    K.box(R, 0.0036, 0.003, 0.16, M.steelDark, 0.0256, -0.0052, -0.105, 0.0009);
    K.shape(R, 'negev_port', [[-0.09, 0.011], [-0.09, 0.033, 0.004], [-0.024, 0.033, 0.004], [-0.024, 0.011]], 0.0018, steel,
      { x: 0.0254, edge: 0.0004, r: 0.003, holes: [[[-0.086, 0.015], [-0.086, 0.029], [-0.028, 0.029], [-0.028, 0.015]]] });   // ejection port's frame
    K.box(R, 0.0012, 0.014, 0.058, M.inset, 0.0247, 0.022, -0.057, 0);
    K.box(R, 0.011, 0.0032, 0.08, steel, -0.0305, 0.0345, -0.07, 0.0012);                               // feed tray's lip and its guides
    [-0.1095, -0.0305].forEach((z) => K.box(R, 0.009, 0.013, 0.003, M.steelDark, -0.0295, 0.0415, z, 0.0009));
    K.cylX(R, 0.0034, 0.0034, 0.0605, steel, 0, 0.0375, -0.153, 12);                                   // cover's hinge pin
    K.cylX(R, 0.0075, 0.0075, 0.004, steel, -0.0262, -0.0135, 0.074, 18);                               // fire selector: its hub and lever
    K.box(R, 0.0036, 0.006, 0.026, steel, -0.0284, -0.0165, 0.062, 0.0014, -0.28);
  }

  // ---- feed cover (`cover` lifts in a reload) ----
  const cover = parts.cover = K.group(R, 'cover');
  K.section(cover, 'negev_cover', [[-0.0275, 0.0385], [0.0275, 0.0385], [0.0275, 0.0475, 0.002], [0.019, 0.0555, 0.003], [-0.019, 0.0555, 0.003], [-0.0275, 0.0475, 0.002]], 0.24, M.steelDark, { z: -0.035, edge: 0.0014 });
  K.rail(cover, 0.17, 0, 0.0635, -0.05);
  K.box(cover, 0.034, 0.012, 0.014, steel, 0, 0.051, 0.093, 0.003);                                      // cover latch
  K.box(cover, 0.024, 0.009, 0.022, M.steelDark, 0, 0.059, 0.066, 0.0016);                               // rear sight's base
  if (fine) {
    [-1, 1].forEach((s) => {
      K.box(cover, 0.0034, 0.0034, 0.2, M.steelDark, s * 0.0152, 0.0562, -0.045, 0.0014);                // pressed ribs beside the rail
      for (let i = 0; i < 3; i++) K.box(cover, 0.0012, 0.0014, 0.009, M.inset, s * 0.0172, 0.0478 + i * 0.0028, 0.093, 0);   // latch's grip lines
    });
    // seen with the cover up: its feed pawls and ribs underneath, and the tray in the receiver's top
    K.box(cover, 0.044, 0.0016, 0.216, M.inset, 0, 0.0382, -0.036, 0);
    [-0.013, 0.013].forEach((x) => K.box(cover, 0.004, 0.003, 0.2, steel, x, 0.0372, -0.036, 0.0008));
    [-0.095, -0.045].forEach((z) => K.box(cover, 0.032, 0.0034, 0.011, steel, 0, 0.0368, z, 0.0008));
    K.box(R, 0.045, 0.0016, 0.225, M.inset, 0, 0.0398, -0.036, 0);
    K.box(R, 0.049, 0.0014, 0.072, steel, 0, 0.0403, -0.07, 0.0005);
    [-0.018, -0.006, 0.006, 0.018].forEach((x) => K.box(R, 0.0024, 0.0012, 0.066, M.steelDark, x, 0.0413, -0.07, 0.0004));
    K.box(R, 0.014, 0.004, 0.1, steel, 0, 0.0398, 0.022, 0.0012);                                          // the bolt's carrier behind it
    K.box(cover, 0.0012, 0.0085, 0.074, M.inset, -0.0273, 0.0436, -0.07, 0);                             // where the belt goes in
  }

  const handle = parts.charge = K.group(R, 'charge');
  K.box(handle, 0.02, 0.012, 0.012, steel, 0.034, 0.0, -0.14, 0.002);                                      // charging handle

  // ---- trigger housing, grip ----
  K.shape(R, 'negev_lower', [[0.104, -0.038], [0.1, -0.05, 0.005], [-0.032, -0.05, 0.004], [-0.04, -0.038]], 0.036, M.polymer, { edge: 0.0025 });
  K.shape(R, 'negev_guard', [[-0.029, -0.048], [-0.031, -0.07, 0.01], [-0.02, -0.0765, 0.008], [0.036, -0.0765, 0.006], [0.046, -0.05, 0.004]], 0.013, M.polymer,
    { edge: 0.002, holes: [[[-0.023, -0.051], [0.038, -0.051], [0.034, -0.0695, 0.005], [-0.018, -0.0695, 0.006], [-0.0245, -0.065, 0.005]]] });
  K.shape(R, 'negev_trig', [[-0.002, -0.046], [0.004, -0.046], [0.005, -0.058, 0.004], [0.0095, -0.068, 0.002], [0.006, -0.0685], [-0.0012, -0.059, 0.004]], 0.007, steel, { z: 0.012, edge: 0.0008 });
  K.shape(R, 'negev_grip', [
    [0.037, -0.046], [0.045, -0.076, 0.014], [0.0565, -0.105, 0.03], [0.0625, -0.132, 0.014], [0.06, -0.149, 0.004],
    [0.108, -0.149, 0.005], [0.107, -0.134, 0.012], [0.093, -0.088, 0.04], [0.086, -0.046, 0.006]
  ], 0.031, M.polymer, { edge: 0.009, seg: 3 });
  if (fine) [-1, 1].forEach((s) => { for (let i = 0; i < 5; i++) K.box(R, 0.0014, 0.0016, 0.021 - i * 0.0006, M.inset, s * 0.0152, -0.1 - i * 0.0075, 0.0755 + i * 0.0022, 0, 0.1); });   // grip's moulded lines

  // ---- folding stock: hinge block, tube frame, cheek sleeve, pad ----
  K.shape(R, 'negev_hinge', [[0.108, 0.034, 0.004], [0.108, -0.036, 0.004], [0.132, -0.032, 0.006], [0.136, 0.03, 0.006]], 0.04, M.steelDark, { edge: 0.003 });
  if (fine) {
    K.cylY(R, 0.0068, 0.0068, 0.074, steel, -0.0185, -0.001, 0.128, 16);                                 // hinge pin, on the left where it folds
    K.box(R, 0.007, 0.016, 0.014, steel, 0.0205, -0.004, 0.121, 0.002);                                  // its catch on the right
  }
  K.shape(R, 'negev_frame', [[0.126, 0.03, 0.006], [0.366, 0.026, 0.014], [0.374, -0.092, 0.016], [0.352, -0.096, 0.012], [0.128, -0.03, 0.01]], 0.021, M.steelDark,
    { edge: 0.008, seg: fine ? 3 : 1, r: 0.012, holes: [[[0.148, 0.009, 0.006], [0.346, 0.0055, 0.012], [0.352, -0.071, 0.012], [0.148, -0.013, 0.006]]] });
  K.section(R, 'negev_cheek', [[-0.012, -0.0135, 0.006], [0.012, -0.0135, 0.006], [0.0165, 0.004, 0.008], [0.011, 0.0165, 0.008], [-0.011, 0.0165, 0.008], [-0.0165, 0.004, 0.008]], 0.13, M.polymer,
    { y: 0.0178, z: 0.262, edge: 0.004 });
  if (fine) for (let i = 0; i < 6; i++) K.box(R, 0.018, 0.0012, 0.0028, M.inset, 0, 0.0343, 0.217 + i * 0.018, 0);   // the sleeve's grooves
  K.shape(R, 'negev_butt', [[0.362, 0.034, 0.006], [0.376, 0.035, 0.003], [0.386, -0.106, 0.003], [0.366, -0.104, 0.008]], 0.034, M.polymer, { edge: 0.004 });
  K.shape(R, 'negev_pad', [[0.3745, 0.0365, 0.003], [0.39, 0.032, 0.012], [0.4, -0.1, 0.012], [0.3845, -0.108, 0.003]], 0.038, rubber, { edge: 0.005 });
  if (fine) for (let i = 0; i < 6; i++) K.box(R, 0.0385, 0.0016, 0.009, M.inset, 0, 0.015 - i * 0.019, 0.3815 + i * 0.00137, 0);   // the pad's cuts, seen on its sides

  // ---- barrel group: handguard, jacket, carry handle, gas block, sight, bipod, flash hider ----
  K.cylZ(R, 0.0108, 0.0108, 0.43, steel, 0, 0.004, -0.415, 18);
  K.cylZ(R, 0.0088, 0.0088, 0.28, M.steelDark, 0, -0.024, -0.34, 12);
  const hg = (g) => [[-0.0225 - g, -0.004 + g], [0.0225 + g, -0.004 + g], [0.0245 + g, -0.016, 0.006], [0.0235 + g, -0.034, 0.008], [0.0135, -0.049 - g, 0.008], [-0.0135, -0.049 - g, 0.008], [-0.0235 - g, -0.034, 0.008], [-0.0245 - g, -0.016, 0.006]];
  K.section(R, 'negev_hg', hg(0), 0.182, M.polymer, { z: -0.3, edge: 0.003 });
  if (fine) for (let i = 0; i < 10; i++) K.section(R, 'negev_hoop', hg(0.0011), 0.0075, M.polymer, { z: -0.2205 - i * 0.0172, edge: 0.001 });   // hoops round it
  K.section(R, 'negev_jacket', Array.from({ length: 13 }, (_, i) => { const a = (-0.12 + i / 12 * 1.24) * Math.PI; return [Math.cos(a) * 0.0175, 0.005 + Math.sin(a) * 0.0175]; }), 0.176, M.steelDark, { z: -0.3, edge: 0.0015 });
  if (fine) for (let i = 0; i < 8; i++) [-0.95, -0.32, 0.32, 0.95].forEach((a, j) => {   // drilled holes, each row set half a step from its neighbour
    const z = -0.226 - i * 0.0195 - (j % 2) * 0.0098;
    const c = K.cylY(R, 0.0036, 0.0036, 0.001, M.inset, Math.sin(a) * 0.0174, 0.005 + Math.cos(a) * 0.0174, z, 12);
    c.rotation.z = -a;
  });
  // carry handle: a collar on the barrel, an arm up to the right and the grip lying back beside the jacket
  K.cylZ(R, 0.0146, 0.0146, 0.018, M.steelDark, 0, 0.004, -0.408, 16);
  K.box(R, 0.036, 0.007, 0.012, M.steelDark, 0.022, 0.018, -0.408, 0.002, 0, 0, 0.7);
  K.section(R, 'negev_carry', [[-0.0062, -0.009, 0.004], [0.0062, -0.009, 0.004], [0.0072, 0.004, 0.005], [0.003, 0.0095, 0.003], [-0.003, 0.0095, 0.003], [-0.0072, 0.004, 0.005]], 0.112, M.polymer, { x: 0.036, y: 0.03, z: -0.354, edge: 0.003 });
  K.section(R, 'negev_gas', [[-0.0115, -0.034, 0.008], [0.0115, -0.034, 0.008], [0.014, 0.004, 0.008], [0.009, 0.0185, 0.004], [-0.009, 0.0185, 0.004], [-0.014, 0.004, 0.008]], 0.036, M.steelDark, { z: -0.47, edge: 0.0015 });
  if (fine) {
    K.cylZ(R, 0.0112, 0.0112, 0.014, steel, 0, -0.024, -0.494, 8);                                       // gas regulator: an eight-sided plug
    K.box(R, 0.024, 0.0036, 0.004, steel, 0, -0.024, -0.5, 0.001);
    K.cylX(R, 0.0024, 0.0024, 0.03, steel, 0, -0.01, -0.462, 10);
  }
  // front sight: a gusset on the gas block when the iron sights are the sight, low under an optic's view
  const sight = sightOf('negev', look), sy = Config.WEAPONS.negev.sightY;
  if (sight === 'iron') {
    K.shape(R, 'negev_gusset', [[-0.4545, 0.016], [-0.463, sy - 0.015], [-0.481, sy - 0.015], [-0.4865, 0.016]], 0.0085, M.steelDark,
      { edge: 0.001, holes: fine ? [[[-0.463, 0.023], [-0.4675, sy - 0.021], [-0.4765, sy - 0.021], [-0.479, 0.023]]] : null });
    frontPost(K, R, sy, sy - 0.018, -0.472, 0.0032);
    peepSight(K, cover, sy, 0.0635, 0.066);
  } else K.box(R, 0.007, 0.012, 0.022, M.steelDark, 0, 0.022, -0.47, 0.001);
  // folded bipod: a yoke round the gas tube, two flat stamped legs under the barrel
  K.box(R, 0.036, 0.014, 0.018, M.steelDark, 0, -0.032, -0.438, 0.002);
  [-1, 1].forEach((s) => {
    const x = s * 0.0145;
    K.shape(R, 'negev_leg', [[-0.43, -0.026, 0.004], [-0.43, -0.041, 0.005], [-0.6, -0.034, 0.002], [-0.6, -0.023, 0.002]], 0.0058, M.steelDark,
      { x, edge: 0.001, holes: fine ? [[[-0.47, -0.031, 0.002], [-0.47, -0.036, 0.002], [-0.57, -0.0315, 0.002], [-0.57, -0.0275, 0.002]]] : null });
    K.shape(R, 'negev_shoe', [[-0.592, -0.02, 0.002], [-0.592, -0.037, 0.002], [-0.612, -0.045, 0.003], [-0.618, -0.038, 0.003], [-0.606, -0.02, 0.003]], 0.013, M.steelDark, { x, edge: 0.0014 });
  });
  // flash hider: a collar and an open cage of long prongs round the dark bore
  K.lathe(R, 'negev_fh', [[0, 0], [0.0128, 0], [0.0128, 0.012], [0.0112, 0.016], [0.0112, 0.054], [0.0095, 0.058], [0.0066, 0.058], [0.0066, 0.052], [0, 0.052]], M.steelDark, 0, 0.004, -0.622, 18);
  if (fine) for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    K.box(R, 0.0034, 0.0016, 0.034, M.inset, Math.sin(a) * 0.0108, 0.004 + Math.cos(a) * 0.0108, -0.659, 0, 0, 0, -a);
  }

  // ---- fabric drum (clear of the trigger guard) and the belt climbing over the tray's lip ----
  const mag = K.group(R, 'mag', -0.008, -0.05, -0.1), cy = -0.058;
  const drum = (g) => !fine ? [[-0.054, -0.036], [-0.034, -0.007], [0.034, -0.007], [0.054, -0.036], [0.054, -0.078], [0.03, -0.112], [-0.03, -0.112], [-0.054, -0.078]] : [[-0.054 - g, -0.004 + g, 0.036], [0.054 + g, -0.004 + g, 0.036], [0.054 + g, -0.112 - g, 0.046], [-0.054 - g, -0.112 - g, 0.046]];
  K.shape(mag, 'negev_drum', drum(0), 0.084, M.webbing, { edge: fine ? 0.014 : 0.01, seg: fine ? 4 : 1, r: 0 });
  K.shape(mag, 'negev_dbase', [[-0.03, -0.106], [0.03, -0.106], [0.027, -0.118, 0.004], [-0.027, -0.118, 0.004]], 0.056, M.polymer, { edge: 0.003 });
  const belt = K.group(mag, 'belt', -0.004, 0, 0.035); belt.userData.plain = true;   // ammunition never takes a skin
  if (fine) {
    K.shape(mag, 'negev_zip', drum(0.0014), 0.007, M.polymer, { edge: 0.001 });                            // zip round the rim, its teeth and pull
    K.shape(mag, 'negev_teeth', drum(0.0022), 0.0022, M.steelDark, { edge: 0.0004 });
    K.box(mag, 0.005, 0.016, 0.003, steel, 0, -0.048, 0.0572, 0.001);
    K.shape(mag, 'negev_disc', disc(0.033, cy, 28), 0.0885, M.odFabric, { edge: 0.0025, r: 0 });              // padded disc each side
    K.shape(mag, 'negev_disc2', disc(0.026, cy, 28), 0.0915, M.webbing, { edge: 0.002, r: 0 });
    K.box(mag, 0.04, 0.007, 0.07, M.polymer, 0.008, 0.0015, 0, 0.002);                                      // the clip that hangs it on the receiver
    K.box(mag, 0.018, 0.012, 0.06, M.polymer, -0.034, -0.004, 0.005, 0.003);                               // the mouth the belt comes out of
    const rounds = [[-0.03, 0.006], [-0.032, 0.0165], [-0.0328, 0.027], [-0.0322, 0.0375], [-0.0305, 0.048], [-0.0305, 0.0585], [-0.0315, 0.069], [-0.031, 0.0795], [-0.0275, 0.0893], [-0.0185, 0.0945], [-0.008, 0.0945]];
    rounds.forEach(([x, y], i) => {
      // a bottlenecked case (rim, groove, shoulder, neck) and its bullet
      K.lathe(belt, 'saw_case', [[0, 0], [0.0047, 0], [0.0047, 0.0014], [0.004, 0.002], [0.0047, 0.0034], [0.0045, 0.036], [0.0031, 0.0405], [0.0031, 0.045]], M.brass, x, y, 0.026, 9);
      K.lathe(belt, 'negev_ball', [[0.0028, 0], [0.0027, 0.005], [0.0017, 0.011], [0.0006, 0.0152], [0, 0.0155]], M.copper, x, y, -0.0188, 8);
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
  mountSight(K, cover, 'negev', sight);
  const grip = look?.grip === 'foregrip';
  if (grip) mountForegrip(K, R, -0.049, -0.304);
  return {
    foregrip: SUPPORT.grip,
    grips: { right: [0, -0.088, 0.078], left: grip ? [0, -0.103, -0.304] : [-0.004, -0.05, -0.265] },
    muzzleZ: -0.68, muzzleY: 0.004, ejector: [0.028, 0.022, -0.057], flashScale: 1.05,
    hands: {
      right: { pose: 'negevR', pos: [0.0358, -0.0715, 0.1407], palm: [-0.998, 0, 0.06], fingers: [-0.06, -0.2, -0.98], elbow: [0.0788, -0.1053, 0.4357] },
      left: grip ? SUPPORT.grip : SUPPORT.left
    },
    magWell: [-0.008, -0.05, -0.1]
  };
}
