/**
 * M4A1 carbine (and the suppressed M4A1-S variant).
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { holoSight, redDot } from '../optics.js';

export function buildM4(K, R, parts, suppressed) {
  const rec = suppressed ? M.cerakote : M.alloy;
  const furn = suppressed ? M.polymer : M.polymerTan;
  K.prof(R, 'm4_upper', [[0.088, -0.003], [0.088, 0.022], [0.080, 0.030], [-0.128, 0.030], [-0.128, -0.003]], 0.030, rec, 0, 0.0022);
  K.prof(R, 'm4_lower', [[0.085, -0.003], [-0.110, -0.003], [-0.112, -0.016], [-0.091, -0.027], [-0.091, -0.061], [-0.027, -0.061], [-0.025, -0.024], [0.006, -0.024], [0.040, -0.020], [0.085, -0.014]], 0.0285, rec, 0, 0.0018);
  K.box(R, 0.009, 0.004, 0.062, rec, 0, -0.046, 0.002, 0.001);
  K.box(R, 0.0045, 0.02, 0.006, M.steel, 0, -0.034, 0.006, 0.001, 0.32);
  K.prof(R, 'm4_grip', [[0.032, -0.019], [0.073, -0.019], [0.101, -0.121], [0.093, -0.131], [0.063, -0.133], [0.045, -0.072]], 0.028, M.rubber, 0, 0.004);
  K.cylZ(R, 0.0146, 0.0146, 0.20, M.alloy, 0, 0.008, 0.185, 18);
  K.prof(R, 'm4_stock', [[0.165, 0.032], [0.296, 0.036], [0.306, 0.030], [0.306, -0.072], [0.292, -0.080], [0.262, -0.052], [0.200, -0.020], [0.165, -0.010]], 0.042, furn, 0, 0.004);
  K.box(R, 0.044, 0.112, 0.012, M.rubber, 0, -0.022, 0.311, 0.003);
  const ch = K.group(R, 'charge', 0, 0.025, 0.094);
  K.box(ch, 0.034, 0.0075, 0.011, rec, 0, 0, 0, 0.0015);
  K.box(ch, 0.008, 0.006, 0.03, rec, 0, -0.001, -0.016, 0.001);
  parts.charge = ch;
  K.rail(R, 0.205, 0, 0.0375, -0.022);
  K.cylZ(R, 0.0268, 0.0268, 0.277, M.alloy, 0, 0.004, -0.2665, 8, Math.PI / 8);
  K.rail(R, 0.272, 0, 0.0375, -0.266);
  K.cylZ(R, 0.0088, 0.0088, 0.085, M.steel, 0, 0, -0.4475, 16);
  if (!K.lod) {
    K.box(R, 0.008, 0.014, 0.016, rec, 0.0175, 0.018, 0.032, 0.002);
    K.cylZ(R, 0.0058, 0.0058, 0.026, rec, 0.0195, 0.016, 0.062, 12);
    K.box(R, 0.0022, 0.012, 0.048, M.steel, 0.0155, 0.011, 0.006, 0.0006);
    K.box(R, 0.004, 0.006, 0.014, M.steel, -0.0158, -0.008, 0.052, 0.001, 0, 0, 0.4);
    K.cylX(R, 0.0042, 0.0042, 0.004, M.steel, 0.0158, -0.018, -0.018, 10);
    K.box(R, 0.004, 0.016, 0.01, rec, -0.0158, -0.012, -0.02, 0.001);
    K.cylZ(R, 0.0172, 0.0172, 0.008, M.steel, 0, 0.008, 0.091, 18);
    for (let i = 0; i < 5; i++) {
      const z = -0.165 - i * 0.048;
      [-1, 1].forEach(sx => K.box(R, 0.0022, 0.0075, 0.03, M.inset, sx * 0.0249, 0.004, z, 0.0006));
    }
    K.box(R, 0.018, 0.008, 0.028, M.steel, 0, 0.0415, 0.062, 0.0015);
    K.box(R, 0.018, 0.008, 0.024, M.steel, 0, 0.0415, -0.385, 0.0015);
    K.prof(R, 'm4_afg', [[-0.228, -0.019], [-0.318, -0.019], [-0.303, -0.048], [-0.262, -0.041]], 0.024, furn, 0, 0.003);
  }
  let muzzleZ;
  if (suppressed) {
    K.lathe(R, 'm4s_sup', [[0, 0], [0.0105, 0], [0.0145, 0.008], [0.0178, 0.022], [0.0178, 0.168], [0.0162, 0.177], [0.0072, 0.179], [0.0072, 0.174], [0, 0.174]], M.cerakote, 0, 0, -0.47, 22);
    if (!K.lod) K.cylZ(R, 0.0185, 0.0185, 0.018, M.steelDark, 0, 0, -0.495, 22);
    muzzleZ = -0.65;
  } else {
    K.lathe(R, 'm4_fh', [[0, 0], [0.0108, 0], [0.0112, 0.004], [0.0112, 0.05], [0.0062, 0.052], [0.0062, 0.048], [0, 0.048]], M.steelDark, 0, 0, -0.488, 18);
    if (!K.lod) for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2;
      K.box(R, 0.0028, 0.0028, 0.03, M.inset, Math.cos(a) * 0.0108, Math.sin(a) * 0.0108, -0.522, 0, 0, 0, a);
    }
    muzzleZ = -0.54;
  }
  const mag = K.group(R, 'mag', 0, -0.042, -0.059);
  K.prof(mag, 'm4_mag', [[0.027, 0.016], [-0.027, 0.016], [-0.031, -0.05], [-0.040, -0.11], [-0.055, -0.17], [-0.011, -0.182], [0.004, -0.125], [0.017, -0.06]], 0.0215, furn, 0, 0.002);
  if (!K.lod) {
    K.box(mag, 0.026, 0.009, 0.05, M.polymer, 0, -0.178, -0.034, 0.002, 0.26);
    for (let i = 0; i < 3; i++) K.box(mag, 0.024, 0.004, 0.045, furn, 0, -0.03 - i * 0.03, -0.004 - i * 0.008, 0.001, 0.12 + i * 0.05);
  }
  parts.mag = mag;
  if (suppressed) redDot(K, R, Config.WEAPONS.m4a1s.sightY, -0.03, 0.0375);
  else holoSight(K, R, Config.WEAPONS.m4a1.sightY, -0.03, 0.0375);
  return {
    grips: { right: [0, -0.068, 0.066], left: [-0.004, -0.03, -0.235] },
    muzzleZ, ejector: [0.018, 0.012, 0.006], flashScale: suppressed ? 0 : 1,
    hands: {
      right: { pose: 'trigger', pos: [0.027, -0.044, 0.121], palm: [-1, 0, 0], fingers: [0, -0.27, -0.96], elbow: [0.11, -0.25, 0.42] },
      left:  { pose: 'support', pos: [-0.052, -0.04, -0.232], palm: [0.9, 0.42, 0], fingers: [0.15, 0.7, -0.7], elbow: [-0.36, -0.3, 0.02] }
    },
    magWell: [0, -0.06, -0.059]
  };
}
