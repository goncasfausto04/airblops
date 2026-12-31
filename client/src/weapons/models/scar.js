/**
 * SCAR-H battle rifle.
 *
 * A one-piece flat-top upper that runs on as the forend (cooling slots, short side rails at the front, one
 * long top rail), a charging handle on the left that rides in its slot, a polymer lower with a wide well for
 * a straight 20-round 7.62 magazine, the folding stock with its hinge and raised cheek piece, a gas block
 * with a regulator, back-up sights (up as its iron sights, folded under an optic) and a three-prong flash hider.
 *
 * Builder signature: (K, R, parts, look) -> info; look picks the sight and the magazine (weapons/attachments.js).
 * K = kit (weapons/kit.js), R = root group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 *
 * The grip, the forend's lower half and the charging handle's knob share their size with the M4's and the
 * AUG's, so the hands use poses fitted to those (m4R, m4L, m4GripL, augAction): change one, refit its hand.
 */
import { Config } from '../../core/config.js';
import { extended, mountForegrip, mountSight, sightOf } from '../attachments.js';
import { M } from '../kit.js';
import { frontPost, ringSight } from '../optics.js';

const SUPPORT = {
  grip: { pose: 'm4GripL', pos: [-0.0139, -0.081, -0.1886], palm: [0.9553, 0, -0.2955], fingers: [-0.2955, 0, -0.9553], elbow: [-0.0831, -0.1533, 0.1154] },
  left: { pose: 'm4L', pos: [-0.0435, -0.0376, -0.1989], palm: [0.48, 0.85, 0.25], fingers: [0.66, -0.1, -0.74], elbow: [-0.2378, -0.183, 0.0097] }
};

/** The upper's cross-section: slab sides, shoulders sloped up to the rail; the forend's is the same, closed below. */
const TOP = [[0.0195, 0.0185, 0.003], [0.013, 0.029, 0.002], [-0.013, 0.029, 0.002], [-0.0195, 0.0185, 0.003]];
const UPPER = [[-0.0195, -0.004, 0.0015], [0.0195, -0.004, 0.0015], ...TOP];
/** The same with the charging handle's slot milled along the left side. */
const SLOTTED = [...UPPER, [-0.0195, 0.0145], [-0.0165, 0.0145], [-0.0165, 0.0095], [-0.0195, 0.0095]];
const FOREND = [[-0.022, -0.009, 0.005], [-0.011, -0.021, 0.004], [0.011, -0.021, 0.004], [0.022, -0.009, 0.005], [0.022, 0.016, 0.003], [0.013, 0.029, 0.002], [-0.013, 0.029, 0.002], [-0.022, 0.016, 0.003]];

export function buildSCAR(K, R, parts, look = null) {
  const body = M.polymerTan, black = M.polymer;
  const fine = !K.lod;
  const gun = 'scar', sight = sightOf(gun, look);
  const both = (f) => [-1, 1].forEach(f);

  // ---- upper: receiver, slotted stretch, forend ----
  if (fine) {
    K.section(R, 'scar_up_r', UPPER, 0.166, body, { z: 0.026, edge: 0.0012 });
    K.section(R, 'scar_up_s', SLOTTED, 0.089, body, { z: -0.1015, edge: 0 });
    K.box(R, 0.0006, 0.0052, 0.089, M.inset, -0.0168, 0.012, -0.1015, 0);                             // the slot's dark floor
    K.section(R, 'scar_hg', FOREND, 0.204, body, { z: -0.248, edge: 0.0015 });
  } else {
    K.section(R, 'scar_up_w', UPPER, 0.255, body, { z: -0.0185 });
    K.section(R, 'scar_hg_w', FOREND, 0.204, body, { z: -0.248 });
  }
  K.rail(R, 0.45, 0, 0.0375, -0.121);
  if (fine) {
    // ejection port (right): the carrier in it, a rubbing strip under it, the deflector behind
    K.box(R, 0.0008, 0.0165, 0.066, M.inset, 0.0194, 0.0075, -0.056, 0);
    K.box(R, 0.0012, 0.0115, 0.05, M.steelBright, 0.0195, 0.0072, -0.052, 0.0003);
    K.box(R, 0.0014, 0.0034, 0.022, M.steelDark, 0.0201, 0.0085, -0.064, 0.0004);
    K.shape(R, 'scar_defl', [[-0.019, -0.002, 0.001], [-0.019, 0.0165, 0.001], [-0.004, 0.0125, 0.004], [-0.004, 0.0005, 0.003]], 0.007, body, { x: 0.0205, edge: 0.0018 });
    both((s) => {
      K.box(R, 0.002, 0.0032, 0.098, body, s * 0.0199, 0.0145, 0.052, 0.0008);                        // stiffening rib along the back
      [-0.176, -0.212, -0.248].forEach((z) => {                                                      // cooling slots
        K.shape(R, 'scar_vent', [[-0.0125, -0.0036, 0.0034], [0.0125, -0.0036, 0.0034], [0.0125, 0.0036, 0.0034], [-0.0125, 0.0036, 0.0034]], 0.0008, M.inset, { x: s * 0.0221, y: 0.009, z, edge: 0 });
      });
      // the short accessory rail at the front, on its two screws
      K.box(R, 0.0048, 0.0105, 0.05, M.alloy, s * 0.0238, 0.0045, -0.3155, 0.0008);
      for (let i = 0; i < 5; i++) K.box(R, 0.0032, 0.0165, 0.0052, M.alloy, s * 0.0272, 0.0045, -0.2955 - i * 0.01, 0.0007);
      [[-0.158, -0.0025], [-0.27, -0.0025]].forEach(([z, y]) => {                                    // the barrel's screws
        K.cylX(R, 0.0038, 0.0038, 0.0014, M.steelDark, s * 0.0222, y, z, 18);
        K.cylX(R, 0.0019, 0.0019, 0.0014, M.inset, s * 0.0225, y, z, 6);
      });
    });
    K.box(R, 0.0165, 0.0046, 0.05, M.alloy, 0, -0.0222, -0.317, 0.0008);                              // the bottom rail's stub
    for (let i = 0; i < 5; i++) K.box(R, 0.021, 0.0032, 0.0052, M.alloy, 0, -0.0258, -0.297 - i * 0.01, 0.0007);
  }
  // charging handle: rides in the slot with the bolt
  const ch = K.group(R, 'charge', -0.024, 0.012, -0.14);
  K.box(ch, 0.009, 0.004, 0.012, M.steelDark, -0.0015, 0, 0, 0.0006);
  K.cylX(ch, 0.0058, 0.0058, 0.012, black, -0.011, 0, 0, 16);
  if (fine) K.cylX(ch, 0.0034, 0.0034, 0.0004, M.steelDark, -0.0171, 0, 0, 14);
  parts.charge = ch;

  // ---- lower: frame, magazine well, guard, trigger ----
  K.shape(R, 'scar_lower', [
    [0.106, -0.0035], [0.106, -0.0075, 0.002], [0.096, -0.0125, 0.006], [0.085, -0.0195, 0.004], [0.074, -0.021], [0.034, -0.024], [-0.0255, -0.024, 0.002], [-0.0285, -0.05, 0.002],
    [-0.1135, -0.05, 0.002], [-0.1135, -0.026, 0.006], [-0.128, -0.014, 0.006], [-0.138, -0.0035, 0.002]
  ], 0.0285, body, { edge: 0.002 });
  K.shape(R, 'scar_flare', [[-0.0265, -0.0445], [-0.1155, -0.0445], [-0.117, -0.0565, 0.002], [-0.0255, -0.0565, 0.002]], 0.0345, body, { edge: 0.002 });
  K.shape(R, 'm4_guard', [[-0.021, -0.022], [-0.0275, -0.0485, 0.004], [0.036, -0.046, 0.006], [0.036, -0.03], [0.03, -0.024]], 0.011, body,
    { edge: 0.0015, holes: [[[-0.019, -0.026], [0.029, -0.026], [0.029, -0.0415, 0.003], [-0.022, -0.0435, 0.002]]] });
  K.shape(R, 'm4_trig', [[-0.002, -0.012], [0.003, -0.012], [0.0042, -0.027, 0.004], [0.0092, -0.0365, 0.002], [0.006, -0.0372], [-0.0012, -0.0275, 0.004]], 0.0055, M.steel, { edge: 0.0008 });
  if (fine) {
    both((s) => {
      for (let i = 0; i < 4; i++) K.box(R, 0.0012, 0.0162, 0.0034, body, s * 0.0145, -0.0335, -0.052 - i * 0.012, 0.0005);   // ribs on the well
      K.cylX(R, 0.0035, 0.0035, 0.0014, M.steelDark, s * 0.0146, -0.0125, -0.108, 16);              // takedown pins
      K.cylX(R, 0.0035, 0.0035, 0.0014, M.steelDark, s * 0.0146, -0.0125, 0.079, 16);
      K.cylX(R, 0.0052, 0.0052, 0.002, black, s * 0.0144, -0.0125, 0.047, 18);                      // the selector's axle
    });
    K.box(R, 0.003, 0.0058, 0.018, black, -0.016, -0.0125, 0.04, 0.001, 0.35, 0, 0);                 // its lever (left)
    K.cylX(R, 0.0054, 0.0054, 0.0336, black, 0, -0.033, -0.0215, 16);                                // magazine release
    K.box(R, 0.003, 0.0165, 0.0085, M.steelDark, -0.0155, -0.0125, -0.03, 0.0008);                   // bolt catch (left)
  }
  K.shape(R, 'm4_grip2', [
    [0.030, -0.018], [0.036, -0.04, 0.01], [0.0405, -0.057, 0.006], [0.0445, -0.069, 0.006], [0.05, -0.09, 0.02], [0.058, -0.118, 0.01],
    [0.064, -0.128, 0.004], [0.1, -0.126, 0.006], [0.096, -0.1, 0.03], [0.086, -0.055, 0.02], [0.08, -0.03, 0.006], [0.088, -0.022, 0.003],
    [0.083, -0.016], [0.074, -0.016]
  ], 0.03, black, { edge: 0.0085, seg: 3 });

  // ---- folding stock: hinge, body stepping down to the toe, the raised cheek piece, the pad ----
  K.shape(R, 'scar_hinge', [[0.104, 0.0255, 0.003], [0.121, 0.0255, 0.002], [0.121, -0.0095, 0.002], [0.104, -0.0075, 0.002]], 0.034, black, { edge: 0.002 });
  K.shape(R, 'scar_stock', [
    [0.119, 0.0235, 0.002], [0.148, 0.0275, 0.008], [0.316, 0.0275, 0.004], [0.316, -0.094, 0.004], [0.299, -0.1, 0.006], [0.284, -0.086, 0.01],
    [0.262, -0.044, 0.02], [0.224, -0.031, 0.01], [0.156, -0.0225, 0.012], [0.119, -0.008, 0.002]
  ], 0.036, body, { edge: 0.005, seg: 3 });
  K.shape(R, 'scar_cheek', [[0.158, 0.026], [0.166, 0.0365, 0.004], [0.258, 0.0365, 0.004], [0.264, 0.026], [0.264, 0.006, 0.004], [0.158, 0.006, 0.004]], 0.0405, body, { edge: 0.006, seg: 3 });
  K.shape(R, 'scar_pad', [[0.314, 0.0295, 0.003], [0.329, 0.0285, 0.006], [0.3305, -0.093, 0.006], [0.314, -0.0965, 0.003]], 0.042, M.rubber, { edge: 0.006, seg: 3 });
  if (fine) {
    K.cylY(R, 0.0052, 0.0052, 0.036, M.steelDark, -0.0165, 0.0085, 0.1125, 18);                      // the hinge's pin (left)
    K.box(R, 0.0022, 0.0125, 0.0105, M.steelDark, 0.0176, 0.004, 0.1125, 0.0008);                    // its catch (right)
    both((s) => {
      K.shape(R, 'scar_stockline', [[0.17, -0.0135, 0.002], [0.272, -0.0135, 0.002], [0.272, -0.0105, 0.001], [0.17, -0.0105, 0.001]], 0.0009, M.inset, { x: s * 0.018, edge: 0 });   // the length slide's seam
      K.cylX(R, 0.0056, 0.0056, 0.0018, black, s * 0.0205, 0.0145, 0.176, 18);                       // cheek piece's catch
      K.cylX(R, 0.0056, 0.0056, 0.0016, M.steelDark, s * 0.0182, 0.0125, 0.291, 18);                 // sling cup
      K.cylX(R, 0.0034, 0.0034, 0.0016, M.inset, s * 0.0185, 0.0125, 0.291, 14);
    });
    K.box(R, 0.012, 0.0042, 0.024, black, 0, -0.031, 0.202, 0.0012, 0.09);                           // length lever underneath
    for (let i = 0; i < 6; i++) K.box(R, 0.034, 0.0032, 0.0016, M.rubber, 0, 0.014 - i * 0.0178, 0.3302, 0.0004);
  }

  // ---- back-up sights ----
  if (sight === 'iron') {
    ringSight(K, R, Config.WEAPONS[gun].sightY, 0.0375, 0.07);
    frontPost(K, R, Config.WEAPONS[gun].sightY, 0.0375, -0.33, 0.0042);
  } else if (fine) {
    [[0.07, 0.024, 0.072], [-0.33, 0.022, -0.331]].forEach(([z, d, z2]) => {
      K.box(R, 0.024, 0.008, d, black, 0, 0.0415, z, 0.0015);
      K.box(R, 0.02, 0.0035, d - 0.002, black, 0, 0.047, z2, 0.001);
    });
  }

  // ---- barrel, gas block with its regulator, flash hider ----
  K.lathe(R, 'scar_barrel', fine ? [[0.0108, 0], [0.0108, 0.05], [0.0092, 0.054], [0.0092, 0.162]] : [[0.0104, 0], [0.0094, 0.162]], M.steelDark, 0, 0, -0.342, 22);
  K.section(R, 'scar_gas', [[-0.0115, -0.0125, 0.005], [0.0115, -0.0125, 0.005], [0.0145, 0.004, 0.005], [0.0105, 0.0255, 0.004], [-0.0105, 0.0255, 0.004], [-0.0145, 0.004, 0.005]], 0.034, M.steelDark, { z: -0.366, edge: 0.0015 });
  if (fine) {
    K.lathe(R, 'scar_reg', [[0, 0], [0.0062, 0], [0.0062, 0.005], [0.0076, 0.006], [0.0076, 0.013], [0.0064, 0.0145], [0, 0.0145]], M.steel, 0, 0.0165, -0.382, 20);
    K.box(R, 0.0016, 0.0115, 0.001, M.inset, 0, 0.0165, -0.3966, 0);
    both((s) => K.cylX(R, 0.0022, 0.0022, 0.0014, M.steelBright, s * 0.0143, 0.0045, -0.366, 12));
    K.lathe(R, 'scar_fh', [[0.009, -0.001], [0.0114, 0], [0.0122, 0.0015], [0.0122, 0.011], [0.0108, 0.0125], [0.0108, 0.015], [0.0122, 0.0165], [0.0122, 0.0185], [0.0062, 0.0185], [0.0055, 0.004], [0, 0.004]], M.steelDark, 0, 0, -0.5, 27);
    const arc = (r, a, b) => Array.from({ length: 9 }, (_, i) => [r * Math.cos(a + (b - a) * i / 8), r * Math.sin(a + (b - a) * i / 8), 0]);
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i - 0.5) * Math.PI * 2 / 3 + 0.22, b = a + Math.PI * 2 / 3 - 0.44;   // closed underneath: no dust
      K.section(R, `scar_prong${i}`, [...arc(0.0122, a, b), ...arc(0.0068, b, a)], 0.0315, M.steelDark, { z: -0.534, edge: 0.0007 });
    }
  } else K.lathe(R, 'scar_fh_w', [[0.009, 0], [0.0122, 0.001], [0.0122, 0.05], [0, 0.05]], M.steelDark, 0, 0, -0.5, 20);
  const muzzleZ = -0.55;

  // ---- magazine: straight and wide, steel (extended: drawn out down its length, 20 -> 30 rounds) ----
  const ext = extended(gun, look), k = ext ? 1.45 : 1, e = ext ? 'x' : '';
  const ky = (pts) => pts.map(([z, y, r]) => (r === undefined ? [z, y < 0 ? y * k : y] : [z, y < 0 ? y * k : y, r]));
  const mag = K.group(R, 'mag', 0, -0.042, -0.071);
  K.shape(mag, `scar_mag${e}`, ky([[0.0375, 0.016], [-0.0375, 0.016], [-0.0385, -0.05, 0.04], [-0.0425, -0.106, 0.003], [0.0305, -0.116, 0.003], [0.0355, -0.055, 0.04]]), 0.0245, black, { edge: 0.0026, seg: 2 });
  K.shape(mag, `scar_floor${e}`, ky([[-0.0455, -0.1035], [0.0332, -0.1145], [0.0338, -0.1215, 0.002], [-0.0455, -0.1105, 0.003]]), 0.0278, black, { edge: 0.002 });
  if (fine) {
    // pressed ribs down both sides, the row of round-count holes at the back
    [[-0.0235, -0.027], [-0.005, -0.0095], [0.0135, 0.008]].forEach(([top, bot], i) => K.shape(mag, `scar_magrib${i}${e}`,
      ky([[top - 0.0035, -0.02, 0.002], [top + 0.0035, -0.02, 0.002], [bot + 0.0035, -0.095, 0.002], [bot - 0.0035, -0.095, 0.002]]), 0.0257, black, { edge: 0.0005, seg: 1 }));
    for (let i = 0; i < 4; i++) both((s) => K.cylX(mag, 0.0014, 0.0014, 0.0004, M.brass, s * 0.0123, (-0.032 - i * 0.02) * k, 0.0268 - i * 0.0018, 12));
  }
  mag.userData.extension = [-0.075 * (k - 1), 0];
  parts.mag = mag;

  mountSight(K, R, gun, sight);
  const grip = look?.grip === 'foregrip';
  if (grip) mountForegrip(K, R, -0.021, -0.252);
  return {
    foregrip: SUPPORT.grip,
    grips: { right: [0, -0.068, 0.066], left: grip ? [0, -0.075, -0.252] : [-0.004, -0.03, -0.199] },
    muzzleZ, ejector: [0.021, 0.008, -0.05], flashScale: 1.1,
    hands: {
      right: { pose: 'm4R', pos: [0.0353, -0.046, 0.1358], palm: [-0.998, 0, 0.06], fingers: [-0.06, -0.2, -0.98], elbow: [0.0783, -0.0798, 0.4307] },
      left: grip ? SUPPORT.grip : SUPPORT.left
    },
    magWell: [0, -0.06, -0.071]
  };
}
