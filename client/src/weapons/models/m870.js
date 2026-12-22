/**
 * M870 pump-action shotgun.
 *
 * A phosphated steel receiver with a rounded top and a sloped tail, an open ejection port on the right with
 * the bolt behind it, the loading port and carrier underneath, the trigger group with its guard, crossbolt
 * safety and action release, a moulded stock (a rounded comb, a pistol grip with rubber panels, a spacer and
 * a grooved pad), a side saddle of four shells on the left, the barrel with a ghost-ring rear and a fibre
 * front sight, the magazine tube with its extension, clamp and cap, and a ribbed pump on twin action bars.
 * The bolt rides in the `pump` group, as the action bars carry it: the port opens as the pump comes back
 * (PUMP in player/viewmodel.js is how far).
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { mountSight, sightOf } from '../attachments.js';
import { frontBlade, ghostRing } from '../optics.js';

const boreGeo = () => Assets.getGeo('sg_bore', () => new THREE.CircleGeometry(0.0092, 16));

/** The pump's profile (radius, distance back from its front face): six grooves round a rounded tube. */
function pumpProfile(fine) {
  if (!fine) return [[0, 0], [0.0165, 0], [0.0214, 0.006], [0.0214, 0.164], [0.0165, 0.17], [0, 0.17]];
  const pts = [[0, 0], [0.0165, 0], [0.0205, 0.004], [0.0216, 0.012]];
  for (let i = 0; i < 6; i++) {
    const z = 0.03 + i * 0.022;
    pts.push([0.0216, z - 0.0042], [0.0196, z - 0.003], [0.0196, z + 0.003], [0.0216, z + 0.0042]);
  }
  pts.push([0.0216, 0.158], [0.0205, 0.166], [0.0165, 0.17], [0, 0.17]);
  return pts;
}

// The receiver's section: flat sides, a rounded top with a narrow flat (the right half, bottom to top).
const SIDE = [[0.0155, -0.03], [0.0155, 0.0095], [0.0152, 0.0135], [0.0143, 0.0172], [0.0127, 0.0205], [0.0105, 0.0232], [0.0076, 0.0252], [0.004, 0.0262]];
const LEFT = SIDE.map(([x, y]) => [-x, y]).reverse();
const RECEIVER = [...SIDE, ...LEFT];
// the same with the ejection port cut into its right side
const PORT = [[0.0155, -0.03], [0.0155, -0.002], [0.002, -0.002], [0.002, 0.019], [0.0134, 0.019], ...SIDE.slice(4), ...LEFT];
const tail = (z, top, w) => ({ z, pts: RECEIVER.map(([x, y]) => [x * w, y > 0 ? y * top / 0.0262 : y]) });
const TAIL = [tail(0.044, 0.0262, 1), tail(0.05, 0.0262, 1), tail(0.055, 0.0255, 1), tail(0.062, 0.0236, 0.995), tail(0.069, 0.021, 0.985), tail(0.0735, 0.019, 0.955)];

export function buildM870(K, R, parts, look = null) {
  const fine = !K.lod, frame = fine ? M.phosphate : M.steelDark;
  // ---- receiver: front, port, rear and sloped tail; the trigger group ----
  if (fine) {
    K.section(R, 'sg_rec_f', RECEIVER, 0.066, frame, { z: -0.103, edge: 0.0016 });
    K.section(R, 'sg_rec_p', PORT, 0.075, frame, { z: -0.035, edge: 0 });
    K.section(R, 'sg_rec_r', RECEIVER, 0.05, frame, { z: 0.025, edge: 0.0016 });
    K.box(R, 0.0006, 0.0204, 0.0696, M.inset, 0.0022, 0.0085, -0.035, 0);                            // the dark inside the port
    K.box(R, 0.012, 0.0006, 0.0696, M.inset, 0.0079, -0.0018, -0.035, 0);
  } else K.section(R, 'sg_rec_w', RECEIVER, 0.186, frame, { z: -0.043 });
  K.loft(R, 'sg_tail', TAIL, frame);
  K.shape(R, 'sg_tg', [[0.064, -0.028], [0.064, -0.035, 0.003], [0.05, -0.038, 0.003], [-0.034, -0.038, 0.003], [-0.04, -0.028]], 0.025, M.alloy, { edge: 0.0018 });
  K.shape(R, 'sg_guard', [[-0.03, -0.036], [-0.036, -0.055, 0.006], [0.044, -0.059, 0.008], [0.06, -0.037, 0.006]], 0.011, M.alloy,
    { edge: 0.002, holes: [[[-0.024, -0.0385], [0.052, -0.0385], [0.046, -0.0515, 0.006], [-0.028, -0.0505, 0.004]]] });
  K.shape(R, 'sg_trig', [[-0.002, -0.034], [0.003, -0.034], [0.0042, -0.045, 0.003], [0.0085, -0.0525, 0.002], [0.0055, -0.053], [-0.0012, -0.0455, 0.003]], 0.006, M.steel, { z: 0.02, edge: 0.0008 });
  K.cylX(R, 0.0032, 0.0032, 0.0292, M.steel, 0, -0.033, 0.048, 14);                                  // crossbolt safety
  if (fine) {
    K.lathe(R, 'sg_safety', [[0, 0], [0.0038, 0], [0.0038, 0.0006], [0, 0.0006]], M.shellRed, -0.0135, -0.033, 0.048, 14).rotation.y = -Math.PI / 2;   // its red ring
    K.box(R, 0.022, 0.0028, 0.08, M.inset, 0, -0.0298, -0.08, 0.0006);                              // loading port
    K.box(R, 0.016, 0.003, 0.05, M.steel, 0, -0.027, -0.072, 0.0006);                               // carrier
    K.box(R, 0.0024, 0.012, 0.006, M.steel, -0.0166, -0.034, -0.026, 0.0006, 0, 0, 0.2);            // action release
    [0.03, -0.018].forEach((z) => {                                                                 // trigger plate pins, in their holes
      K.cylX(R, 0.0036, 0.0036, 0.0312, M.inset, 0, -0.022, z, 14);
      K.cylX(R, 0.0027, 0.0027, 0.0318, M.steel, 0, -0.022, z, 14);
    });
    K.shape(R, 'sg_plate', [[-0.124, -0.012, 0.002], [-0.086, -0.012, 0.002], [-0.086, -0.021, 0.002], [-0.124, -0.021, 0.002]], 0.0004, M.steelDark, { x: 0.0157, edge: 0 });   // serial plate
  }

  // ---- stock: a moulded grip running back into a rounded butt, spacer, grooved pad ----
  K.shape(R, 'sg_grip4', [
    [0.066, 0.0188], [0.095, 0.0165, 0.012], [0.146, 0.0022, 0.05], [0.166, -0.0005], [0.166, -0.0555], [0.14, -0.056, 0.016], [0.1145, -0.109, 0.05],
    [0.1165, -0.133, 0.007], [0.0835, -0.1405, 0.008], [0.057, -0.062, 0.03], [0.058, -0.03, 0.006]
  ], 0.039, M.polymer, { edge: 0.011, seg: 4, curve: 6 });
  K.loft(R, 'sg_butt2', [[0.136, -0.051, 0.0005, 0.0165, 4], [0.156, -0.0568, 0.0008, 0.0198, 4], [0.172, -0.0582, -0.0002, 0.0201, 3.8], [0.2, -0.0618, -0.0005, 0.0203, 3.3], [0.24, -0.069, 0.001, 0.0203, 3],
    [0.3, -0.081, 0.0036, 0.0206, 3], [0.35, -0.0915, 0.006, 0.0212, 3.2], [0.378, -0.097, 0.0074, 0.0215, 3.4]], M.polymer, { n: 40 });
  K.loft(R, 'sg_pad3', [[0.3835, -0.0985, 0.0078, 0.0217, 3.4], [0.398, -0.1005, 0.0086, 0.0217, 3.4], [0.4045, -0.0995, 0.0075, 0.0205, 3.2], [0.4075, -0.096, 0.004, 0.017, 3]], M.rubber, { n: 32 });
  if (fine) {
    K.loft(R, 'sg_spacer', [[0.377, -0.0962, 0.0068, 0.0208, 3.4], [0.385, -0.0978, 0.0072, 0.0209, 3.4]], M.alloy, { n: 32 });
    for (let i = 0; i < 3; i++) K.loft(R, `sg_padrib${i}`, [[0.3872 + i * 0.0042, -0.0996, 0.0089, 0.0224, 3.4], [0.3892 + i * 0.0042, -0.0999, 0.0091, 0.0224, 3.4]], M.rubber, { n: 32 });
    K.shape(R, 'sg_gripPanel2', [[0.0735, -0.062, 0.006], [0.114, -0.065, 0.008], [0.1025, -0.095, 0.02], [0.1045, -0.122, 0.005], [0.0905, -0.126, 0.005]], 0.0398, M.rubber, { edge: 0.0005, seg: 1 });
    [-1, 1].forEach((s) => {
      K.shape(R, 'sg_recess', [[0.236, -0.03, 0.006], [0.334, -0.0285, 0.006], [0.334, -0.064, 0.008], [0.236, -0.0465, 0.006]], 0.0012, M.rubber, { x: s * 0.0204, edge: 0.0004, seg: 1 });   // side panel
      K.cylX(R, 0.0062, 0.0062, 0.0016, M.steel, s * 0.0203, -0.0265, 0.2, 18);                     // sling cup
      K.cylX(R, 0.0042, 0.0042, 0.0018, M.inset, s * 0.0205, -0.0265, 0.2, 16);
    });
  }

  // ---- side saddle: four shells on the left ----
  K.shape(R, 'sg_saddle', [[-0.087, 0.018], [-0.003, 0.018, 0.003], [-0.003, -0.026, 0.003], [-0.087, -0.026, 0.003]], 0.004, M.polymer, { x: -0.0175, edge: 0.0012 });
  if (fine) {
    K.box(R, 0.0135, 0.0175, 0.0875, M.polymer, -0.0255, -0.0045, -0.0432, 0.0018);                 // the clips' block
    [-0.0795, -0.0068].forEach((z) => K.cylX(R, 0.0028, 0.0028, 0.0012, M.steel, -0.0198, 0.0135, z, 12));   // its screws
    for (let i = 0; i < 4; i++) {
      const z = -0.077 + i * 0.0225, down = (key, pts, mat) => { K.lathe(R, key, pts, mat, -0.0285, 0.014, z, 16).rotation.x = -Math.PI / 2; };
      down('sg_hull2', [[0, 0.0016], [0.0032, 0.0015], [0.0076, 0], [0.0088, 0], [0.0096, 0.0015], [0.0096, 0.038], [0, 0.038]], M.shellRed);
      down('sg_head', [[0, 0.038], [0.0099, 0.038], [0.0099, 0.0475], [0.0108, 0.0478], [0.0108, 0.0505], [0, 0.0505]], M.brass);
      K.cylY(R, 0.0032, 0.0032, 0.0008, M.steel, -0.0285, -0.0366, z, 12);                          // primer
      for (let k = 0; k < 3; k++) K.box(R, 0.0125, 0.0014, 0.0004, M.inset, -0.0285, 0.0128, z, 0, 0, k * Math.PI / 3);   // the crimp's folds
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const z = -0.077 + i * 0.0225;
      K.cylY(R, 0.0098, 0.0098, 0.038, M.shellRed, -0.0285, -0.005, z);
      K.cylY(R, 0.0104, 0.0104, 0.0125, M.steelDark, -0.0285, -0.0302, z);
    }
  }

  // ---- barrel, sights, magazine tube, clamp ----
  K.lathe(R, 'sg_barrel', [[0, 0], [0.0128, 0], [0.0128, 0.012], [0.0116, 0.016], [0.0106, 0.1], [0.0104, 0.47], [0, 0.47]], M.steelDark, 0, 0.007, -0.13, 22);
  K.lathe(R, 'sg_crown2', [[0.0092, 0], [0.0112, 0], [0.0112, 0.006], [0.0104, 0.0072], [0.0092, 0.0072], [0.0092, 0]], M.steelDark, 0, 0.007, -0.599, 20);
  K.add(R, boreGeo(), M.inset, 0, 0.007, -0.603, 0, Math.PI, 0);
  // the ghost ring on the receiver, or an optic on a short rail there; the fibre blade stays on the barrel
  const sight = sightOf('m870', look), SY = Config.WEAPONS.m870.sightY;
  if (sight === 'iron') ghostRing(K, R, SY, 0.0262, 0.036);
  frontBlade(K, R, SY, 0.0268, -0.565);
  if (sight !== 'iron') { K.rail(R, 0.13, 0, 0.0345, -0.03, 0.017); mountSight(K, R, 'm870', sight); }
  K.shape(R, 'sg_ramp', [[-0.589, 0.0155], [-0.578, 0.027, 0.002], [-0.551, 0.027, 0.002], [-0.528, 0.0155]], 0.0092, M.steelDark, { edge: 0.0012 });   // front sight's ramp
  K.cylZ(R, 0.0115, 0.0115, 0.42, M.steelDark, 0, -0.018, -0.345, 18);
  K.lathe(R, 'sg_cap', [[0, 0], [0.0122, 0], [0.0132, 0.003], [0.0132, 0.018], [0.0112, 0.024], [0.004, 0.026], [0, 0.026]], M.steelDark, 0, -0.018, -0.554, 18);
  K.section(R, 'sg_clamp2', [[-0.0142, -0.0325, 0.012], [0.0142, -0.0325, 0.012], [0.0142, -0.011, 0.007], [0.0128, -0.006, 0.003], [0.0135, 0.001, 0.004], [0.0135, 0.0205, 0.011], [-0.0135, 0.0205, 0.011],
    [-0.0135, 0.001, 0.004], [-0.0128, -0.006, 0.003], [-0.0142, -0.011, 0.007]], 0.018, M.steelDark, { z: -0.538, edge: 0.0014 });
  if (fine) {
    K.cylX(R, 0.0036, 0.0036, 0.033, M.steel, 0, -0.006, -0.538, 14);                               // clamp bolt, its hex socket
    K.cylX(R, 0.0018, 0.0018, 0.0334, M.inset, 0, -0.006, -0.538, 6);
    K.lathe(R, 'sg_nut', [[0, 0], [0.0126, 0], [0.0136, 0.0015], [0.0136, 0.0195], [0.0126, 0.021], [0, 0.021]], M.steelDark, 0, -0.018, -0.392, 22);   // the extension's coupling
    for (let i = 0; i < 18; i++) {
      const a = i * Math.PI / 9;
      K.box(R, 0.0014, 0.0012, 0.0145, M.steelDark, 0.0137 * Math.cos(a), -0.018 + 0.0137 * Math.sin(a), -0.4025, 0, 0, 0, a + Math.PI / 2);
      if (i % 2) K.box(R, 0.0024, 0.0014, 0.012, M.inset, 0.0128 * Math.cos(a), -0.018 + 0.0128 * Math.sin(a), -0.567, 0, 0, 0, a + Math.PI / 2);   // the cap's flutes
    }
  }

  // ---- pump on its action bars, and the bolt they carry ----
  const pump = K.group(R, 'pump', 0, -0.018, -0.29);
  const bright = fine ? M.steelBright : M.steelDark;
  K.lathe(pump, 'sg_pump3', pumpProfile(fine), M.polymer, 0, -0.002, 0.085, 24);
  [-1, 1].forEach((s) => K.box(pump, 0.0026, 0.0055, 0.15, bright, s * 0.0118, 0.0105, 0.14, 0.0006));
  if (fine) {
    K.lathe(pump, 'sg_pumpnut', [[0, 0], [0.0142, 0], [0.0142, 0.004], [0, 0.004]], bright, 0, 0, -0.0845, 20);
    const by = 0.0265, bz = 0.29;   // the bolt, closed: gun y 0.0085, z -0.068 to -0.002
    K.lathe(pump, 'sg_bolt', [[0, 0], [0.0088, 0], [0.0095, 0.001], [0.0095, 0.043], [0.0086, 0.0438], [0.0086, 0.0462], [0.0095, 0.047], [0.0095, 0.065], [0.0088, 0.066], [0, 0.066]], bright, 0.0042, by, bz - 0.002, 26);
    K.box(pump, 0.0022, 0.0036, 0.034, M.steel, 0.0131, by + 0.0015, bz - 0.05, 0.0006);            // extractor
  }
  parts.pump = pump;
  parts.mag = null;
  return {
    grips: { right: [0, -0.08, 0.085], left: [0, -0.042, -0.29] },
    muzzleZ: -0.606, muzzleY: 0.007, ejector: [0.02, 0.005, -0.03], flashScale: 1.35,
    hands: {
      right: { pose: 'm870R', pos: [0.0489, -0.0565, 0.1442], palm: [-0.998, 0, 0.06], fingers: [-0.06, -0.2, -0.98], elbow: [0.0919, -0.0903, 0.4392] },
      left: { pose: 'm870L', pos: [-0.0431, -0.0564, -0.2347], palm: [0.48, 0.85, 0.25], fingers: [0.66, -0.1, -0.74], elbow: [-0.2374, -0.2018, -0.026] }
    },
    magWell: [0, -0.034, -0.065]
  };
}
