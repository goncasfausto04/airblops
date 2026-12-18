/**
 * USP-S suppressed pistol.
 *
 * The slide (rounded edges, a bevelled nose, rear serrations, the ejection port with the barrel hood
 * showing, the extractor, tall suppressor sights) recoils as `slide`. On the frame: the dust cover with
 * its rail grooves, the squared trigger guard, a curved trigger, the slide stop and its pin, the control
 * lever, an external hammer, and the grip with a beavertail and stippled panels. A threaded barrel
 * carries the suppressor (end caps and grip rings).
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { extended, mountSight, sightOf } from '../attachments.js';
import { ironSights } from '../optics.js';

export function buildUSP(K, R, parts, look = null) {
  const fine = !K.lod;
  // ---- slide ----
  const slide = K.group(R, 'slide', 0, 0, 0);
  K.shape(slide, 'usp_slide2', [[0.074, -0.004], [0.075, 0.021, 0.002], [0.07, 0.027, 0.003], [-0.117, 0.027, 0.003], [-0.124, 0.02, 0.003], [-0.124, 0.005, 0.002], [-0.118, -0.004]], 0.029, M.steel, { edge: 0.0035, seg: 3 });
  if (fine) {
    for (let i = 0; i < 9; i++) [-1, 1].forEach((s) => K.box(slide, 0.0008, 0.016, 0.0016, M.inset, s * 0.0143, 0.012, 0.066 - i * 0.0036, 0));
    K.box(slide, 0.0042, 0.0098, 0.034, M.inset, 0.0128, 0.0174, -0.026, 0.0004);                // ejection port (right)
    K.box(slide, 0.0104, 0.0024, 0.034, M.inset, 0.0058, 0.0262, -0.026, 0.0004);
    K.box(slide, 0.0098, 0.007, 0.03, M.steelDark, 0.0058, 0.0212, -0.026, 0.0008);              // barrel hood in the port
    K.box(slide, 0.0012, 0.0034, 0.016, M.steelDark, 0.0146, 0.0152, -0.002, 0.0004);           // extractor
    K.box(slide, 0.0008, 0.0018, 0.07, M.inset, -0.0142, 0.004, -0.05, 0);                     // slide/frame parting line
  }
  const sight = sightOf('usps', look);
  ironSights(K, slide, Config.WEAPONS.usps.sightY, 0.027, sight === 'iron' ? 0.06 : null, -0.112, false);
  if (sight !== 'iron') mountSight(K, slide, 'usps', sight);
  parts.slide = slide;

  // ---- frame: dust cover, guard, trigger, controls ----
  K.shape(R, 'usp_frame2', [[0.08, -0.0035], [-0.12, -0.0035], [-0.123, -0.019, 0.003], [-0.116, -0.0235, 0.003], [-0.03, -0.0235], [0.03, -0.022], [0.078, -0.022]], 0.027, M.polymer, { edge: 0.0025 });
  if (fine) [-1, 1].forEach((s) => K.box(R, 0.0008, 0.0026, 0.05, M.inset, s * 0.0133, -0.0145, -0.088, 0));   // rail grooves
  K.shape(R, 'usp_guard2', [[-0.024, -0.022], [-0.034, -0.047, 0.004], [-0.033, -0.0535, 0.003], [-0.026, -0.054, 0.003], [0.034, -0.051, 0.007], [0.036, -0.026]], 0.0105, M.polymer,
    { edge: 0.002, holes: [[[-0.022, -0.0245], [0.029, -0.0245], [0.029, -0.0455, 0.006], [-0.027, -0.0475, 0.003]]] });
  K.shape(R, 'usp_trig', [[-0.002, -0.012], [0.003, -0.012], [0.0038, -0.027, 0.004], [0.009, -0.0365, 0.002], [0.0058, -0.037], [-0.0012, -0.0275, 0.004]], 0.0058, M.polymer, { edge: 0.0009 });
  K.cylX(R, 0.0028, 0.0028, 0.03, M.steelDark, 0, -0.012, -0.014, 10);                              // slide stop pin
  if (fine) {
    K.shape(R, 'usp_stop', [[-0.03, -0.006], [0.012, -0.006, 0.002], [0.016, -0.011, 0.002], [0.004, -0.016, 0.003], [-0.03, -0.012]], 0.002, M.steelDark, { x: -0.0144, edge: 0.0004 });
    [-1, 1].forEach((s) => K.shape(R, `usp_lever${s}`, [[0.058, -0.006], [0.074, -0.006, 0.002], [0.078, -0.012, 0.002], [0.066, -0.0145, 0.002]], 0.0024, M.steelDark, { x: s * 0.0143, edge: 0.0005 }));
  }
  K.shape(R, 'usp_hammer', [[0.072, -0.004], [0.083, -0.004], [0.091, 0.011, 0.003], [0.088, 0.017, 0.002], [0.081, 0.012, 0.002], [0.076, 0.004]], 0.0085, M.steelDark, { edge: 0.0012 });

  // ---- grip: beavertail, stippled side panels ----
  K.shape(R, 'usp_grip2', [
    [0.031, -0.021], [0.041, -0.06, 0.02], [0.049, -0.1, 0.02], [0.054, -0.124, 0.004], [0.058, -0.13, 0.003],
    [0.093, -0.125, 0.004], [0.096, -0.119, 0.003], [0.087, -0.08, 0.03], [0.076, -0.036, 0.02], [0.08, -0.019, 0.004], [0.09, -0.01, 0.004], [0.086, -0.0035], [0.07, -0.0035]
  ], 0.0285, M.polymer, { edge: 0.0075, seg: 3 });
  if (fine) K.shape(R, 'usp_gtex2', [[0.046, -0.05], [0.078, -0.045, 0.004], [0.088, -0.1, 0.006], [0.09, -0.112, 0.004], [0.061, -0.117, 0.004], [0.054, -0.1, 0.01]], 0.0296, M.rubber, { edge: 0.0018 });

  // ---- barrel thread and suppressor ----
  K.cylZ(R, 0.0068, 0.0068, 0.012, M.steelDark, 0, 0.007, -0.128, 14);
  K.lathe(R, 'usp_sup2', [[0, 0], [0.0098, 0], [0.0142, 0.004], [0.0162, 0.012], [0.0162, 0.163], [0.015, 0.17], [0.0115, 0.1735], [0.0045, 0.1735], [0.0045, 0.17], [0, 0.17]], M.steelDark, 0, 0.007, -0.1235, 24);
  if (fine) {
    K.lathe(R, 'usp_sring', [[0.0163, 0], [0.0168, 0.001], [0.0168, 0.013], [0.0163, 0.014]], M.steel, 0, 0.007, -0.143, 24);
    K.lathe(R, 'usp_sring', [[0.0163, 0], [0.0168, 0.001], [0.0168, 0.013], [0.0163, 0.014]], M.steel, 0, 0.007, -0.272, 24);
  }

  // ---- magazine: the base plate shows under the grip ----
  const mag = K.group(R, 'mag', 0, -0.038, 0.055);
  K.box(mag, 0.019, 0.095, 0.03, M.steel, 0, -0.04, 0.012, 0.002, -0.2);
  const [dy, dz] = extended('usps', look) ? extension(K, mag, [-0.0865, 0.0215], 0.022, 0.033, 0.024, M.polymer) : [0, 0];   // 12 -> 18 rounds
  K.shape(mag, 'usp_mbase', [[0.002, -0.088], [0.04, -0.081], [0.043, -0.088, 0.003], [0.04, -0.094, 0.003], [0.004, -0.1, 0.003], [0, -0.094]], 0.026, M.polymer, { y: dy, z: dz, edge: 0.003 });
  parts.mag = mag;
  return {
    hold: 'pistol',
    grips: { right: [0, -0.072, 0.058], left: [-0.02, -0.082, 0.056] },
    muzzleZ: -0.298, muzzleY: 0.007, ejector: [0.016, 0.02, -0.026], flashScale: 0,
    hands: {
      right: { pose: 'uspR', pos: [0.0261, -0.0462, 0.1334], palm: [-0.995, 0, -0.1], fingers: [0.1, -0.196, -0.97], elbow: [0.0203, -0.0911, 0.4299] },
      left: { pose: 'uspL', pos: [-0.0571, -0.0603, 0.1066], palm: [0.81, 0.583, -0.064], fingers: [0.235, -0.423, -0.875], elbow: [-0.1944, -0.1502, 0.3578] }
    },
    magWell: [0, -0.12, 0.075]
  };
}

/** Extended magazine: the base plate further down the magazine's lean, a sleeve filling the gap. */
function extension(K, mag, bottom, w, d, len, mat) {
  const c = Math.cos(0.2), s = Math.sin(0.2);
  K.box(mag, w, len + 0.01, d, mat, 0, bottom[0] - c * len / 2, bottom[1] + s * len / 2, 0.002, -0.2);
  return [-c * len, s * len];
}
