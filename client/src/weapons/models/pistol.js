/**
 * The USP and Glock share the contact surfaces fitted to uspR and uspL, the magazine lean,
 * and the two-hand hold. Each slide and its controls live in the gun's own builder.
 * pistolFrame returns the hold and muzzle data for weapons/index.js.
 */
import { M } from '../kit.js';
import { extended } from '../attachments.js';

export function pistolFrame(K, R, parts, id, look, { tip, bore, flash, extra }) {
  const fine = !K.lod;
  // ---- frame: dust cover, guard, trigger, controls ----
  K.shape(R, 'usp_frame2', [[0.08, -0.0035], [-0.12, -0.0035], [-0.123, -0.019, 0.003], [-0.116, -0.0235, 0.003], [-0.03, -0.0235], [0.03, -0.022], [0.078, -0.022]], 0.027, M.polymer, { edge: 0.0025 });
  if (fine) [-1, 1].forEach((s) => K.box(R, 0.0008, 0.0026, 0.05, M.inset, s * 0.0133, -0.0145, -0.088, 0));   // rail grooves
  K.shape(R, 'usp_guard2', [[-0.024, -0.022], [-0.034, -0.047, 0.004], [-0.033, -0.0535, 0.003], [-0.026, -0.054, 0.003], [0.034, -0.051, 0.007], [0.036, -0.026]], 0.0105, M.polymer,
    { edge: 0.002, holes: [[[-0.022, -0.0245], [0.029, -0.0245], [0.029, -0.0455, 0.006], [-0.027, -0.0475, 0.003]]] });
  K.shape(R, 'usp_trig', [[-0.002, -0.012], [0.003, -0.012], [0.0038, -0.027, 0.004], [0.009, -0.0365, 0.002], [0.0058, -0.037], [-0.0012, -0.0275, 0.004]], 0.0058, M.polymer, { edge: 0.0009 });
  // ---- grip: beavertail, stippled side panels ----
  K.shape(R, 'usp_grip2', [
    [0.031, -0.021], [0.041, -0.06, 0.02], [0.049, -0.1, 0.02], [0.054, -0.124, 0.004], [0.058, -0.13, 0.003],
    [0.093, -0.125, 0.004], [0.096, -0.119, 0.003], [0.087, -0.08, 0.03], [0.076, -0.036, 0.02], [0.08, -0.019, 0.004], [0.09, -0.01, 0.004], [0.086, -0.0035], [0.07, -0.0035]
  ], 0.0285, M.polymer, { edge: 0.0075, seg: 3 });
  if (fine) K.shape(R, 'usp_gtex2', [[0.046, -0.05], [0.078, -0.045, 0.004], [0.088, -0.1, 0.006], [0.09, -0.112, 0.004], [0.061, -0.117, 0.004], [0.054, -0.1, 0.01]], 0.0296, M.rubber, { edge: 0.0018 });

  // The barrel stays back when the slide cycles. Recess the bore inside the crown.
  K.lathe(R, 'pistol_barrel', [[0, 0], [0.0068, 0], [0.0068, 0.044], [0.006, 0.045],
    [0.0045, 0.045], [0.0045, 0.04], [0, 0.04]], M.steelDark, 0, bore, tip + 0.045, 18);
  if (fine) K.cylZ(R, 0.0044, 0.0044, 0.002, M.inset, 0, bore, tip + 0.003, 18);

  // ---- magazine: the base plate shows under the grip ----
  const mag = K.group(R, 'mag', 0, -0.038, 0.055);
  K.box(mag, 0.019, 0.095, 0.03, M.steel, 0, -0.04, 0.012, 0.002, -0.2);
  const [dy, dz] = extended(id, look) ? extension(K, mag, [-0.0865, 0.0215], 0.022, 0.033, extra, M.polymer) : [0, 0];
  K.shape(mag, 'usp_mbase', [[0.002, -0.088], [0.04, -0.081], [0.043, -0.088, 0.003], [0.04, -0.094, 0.003], [0.004, -0.1, 0.003], [0, -0.094]], 0.026, M.polymer, { y: dy, z: dz, edge: 0.003 });
  mag.userData.extension = [dy, dz];
  parts.mag = mag;
  return {
    hold: 'pistol',
    grips: { right: [0, -0.072, 0.058], left: [-0.02, -0.082, 0.056] },
    muzzleZ: tip - 0.001, muzzleY: bore, flashScale: flash, ejector: [0.016, bore + 0.011, -0.026],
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
