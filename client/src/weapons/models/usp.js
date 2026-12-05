/**
 * USP-S suppressed pistol.
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { ironSights } from '../optics.js';

export function buildUSP(K, R, parts) {
  const slide = K.group(R, 'slide', 0, 0, 0);
  K.prof(slide, 'usp_slide', [[0.074, -0.004], [0.074, 0.022], [0.066, 0.027], [-0.118, 0.027], [-0.124, 0.018], [-0.124, -0.004]], 0.029, M.steel, 0, 0.0025);
  if (!K.lod) for (let i = 0; i < 6; i++) [-1, 1].forEach(s => K.box(slide, 0.0016, 0.016, 0.0026, M.steelDark, s * 0.0147, 0.011, 0.066 - i * 0.005, 0.0004));
  ironSights(K, slide, Config.WEAPONS.usps.sightY, 0.027, 0.06, -0.112, false);
  parts.slide = slide;
  K.prof(R, 'usp_frame', [[0.07, -0.004], [-0.12, -0.004], [-0.12, -0.022], [-0.024, -0.024], [0.03, -0.02], [0.07, -0.016]], 0.027, M.polymer, 0, 0.002);
  K.prof(R, 'usp_guard', [[-0.024, -0.024], [-0.028, -0.05], [0.028, -0.05], [0.028, -0.044], [-0.021, -0.044], [-0.018, -0.024]], 0.011, M.polymer, 0, 0.001);
  K.box(R, 0.0045, 0.018, 0.006, M.steel, 0, -0.033, 0.002, 0.001, 0.3);
  K.prof(R, 'usp_grip', [[0.028, -0.02], [0.075, -0.02], [0.097, -0.118], [0.09, -0.128], [0.054, -0.13], [0.04, -0.07]], 0.028, M.polymer, 0, 0.004);
  if (!K.lod) K.prof(R, 'usp_gtex', [[0.045, -0.05], [0.083, -0.05], [0.095, -0.11], [0.06, -0.115]], 0.0295, M.rubber, 0, 0.001);
  K.lathe(R, 'usp_sup', [[0, 0], [0.009, 0], [0.0128, 0.006], [0.0162, 0.016], [0.0162, 0.165], [0.0148, 0.172], [0.006, 0.174], [0, 0.174]], M.steelDark, 0, 0.007, -0.122, 22);
  if (!K.lod) K.cylZ(R, 0.017, 0.017, 0.016, M.steel, 0, 0.007, -0.15, 22);
  K.cylX(R, 0.005, 0.005, 0.034, M.steelDark, 0, 0.006, -0.012, 10);
  const mag = K.group(R, 'mag', 0, -0.038, 0.055);
  K.box(mag, 0.02, 0.095, 0.034, M.steel, 0, -0.038, 0.008, 0.002, 0.2);
  K.box(mag, 0.026, 0.009, 0.04, M.polymer, 0, -0.09, 0.022, 0.002, 0.2);
  parts.mag = mag;
  return {
    hold: 'pistol',
    grips: { right: [0, -0.072, 0.058], left: [-0.02, -0.082, 0.056] },
    muzzleZ: -0.298, muzzleY: 0.007, ejector: [0.016, 0.02, -0.02], flashScale: 0,
    hands: {
      right: { pose: 'trigger', pos: [0.026, -0.058, 0.113], palm: [-1, 0, 0], fingers: [0, -0.06, -1], elbow: [0.075, -0.2, 0.37] },
      left:  { pose: 'wrap', pos: [-0.04, -0.07, 0.093], palm: [0.97, 0.2, 0.12], fingers: [-0.12, -0.3, -0.95], elbow: [-0.1, -0.22, 0.35] }
    },
    magWell: [0, -0.12, 0.075]
  };
}
