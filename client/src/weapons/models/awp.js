/**
 * AWP bolt-action sniper rifle.
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { scope } from '../optics.js';

export function buildAWP(K, R, parts) {
  K.prof(R, 'awp_stock', [
    [0.405, 0.03], [0.205, 0.034], [0.155, 0.014], [0.075, 0.01], [0.075, -0.016], [-0.255, -0.016],
    [-0.262, -0.03], [-0.255, -0.052], [-0.01, -0.056], [0.028, -0.056], [0.042, -0.062], [0.058, -0.13],
    [0.098, -0.134], [0.096, -0.074], [0.165, -0.074], [0.405, -0.108]
  ], 0.044, M.odGreen, 0, 0.004, [[[0.104, -0.022], [0.16, -0.022], [0.168, -0.06], [0.108, -0.064]]]);
  K.box(R, 0.046, 0.118, 0.014, M.rubber, 0, -0.038, 0.412, 0.003);
  K.box(R, 0.03, 0.012, 0.1, M.polymer, 0, 0.042, 0.27, 0.003);
  K.cylZ(R, 0.0172, 0.0172, 0.235, M.steelDark, 0, 0.0, -0.045, 22);
  K.cylZ(R, 0.0135, 0.0112, 0.5, M.steelDark, 0, 0, -0.413, 18);
  K.lathe(R, 'awp_brake', [[0, 0], [0.0148, 0], [0.0148, 0.055], [0.0125, 0.06], [0, 0.06]], M.steelDark, 0, 0, -0.663, 18);
  if (!K.lod) {
    for (let i = 0; i < 3; i++) [-1, 1].forEach(s => K.box(R, 0.004, 0.012, 0.008, M.inset, s * 0.0135, 0, -0.675 - i * 0.014, 0.0008));
    K.box(R, 0.01, 0.004, 0.064, M.steelDark, 0, -0.06, 0.01, 0.001);
    K.box(R, 0.0045, 0.02, 0.006, M.steel, 0, -0.045, 0.02, 0.001, 0.3);
    K.box(R, 0.01, 0.006, 0.18, M.steelDark, -0.022, -0.05, -0.27, 0.001);
    K.box(R, 0.01, 0.006, 0.18, M.steelDark, 0.022, -0.05, -0.27, 0.001);
    K.box(R, 0.02, 0.014, 0.024, M.steelDark, 0, -0.054, -0.235, 0.002);
  }
  K.rail(R, 0.24, 0, 0.0255, -0.045);
  const bolt = K.group(R, 'bolt', 0, 0, 0.04);
  K.cylZ(bolt, 0.0135, 0.0135, 0.05, M.steelBright, 0, 0, 0.025, 16);
  K.box(bolt, 0.034, 0.008, 0.01, M.steelBright, 0.019, 0, 0.01, 0.002, 0, 0, -0.25);
  K.sph(bolt, 0.0095, M.polymer, 0.04, -0.008, 0.014, 12, 10);
  parts.bolt = bolt;
  const mag = K.group(R, 'mag', 0, -0.05, -0.07);
  K.box(mag, 0.032, 0.062, 0.088, M.steelDark, 0, -0.022, 0, 0.003);
  K.box(mag, 0.036, 0.008, 0.092, M.polymer, 0, -0.054, 0, 0.002);
  parts.mag = mag;
  scope(K, R, Config.WEAPONS.awp.sightY, -0.055, 0.0255);
  return {
    grips: { right: [0, -0.094, 0.076], left: [0, -0.062, -0.17] },
    muzzleZ: -0.725, ejector: [0.02, 0.012, 0.02], flashScale: 1.3,
    hands: {
      right: { pose: 'trigger', pos: [0.025, -0.06, 0.125], palm: [-1, 0, 0], fingers: [0, -0.12, -0.99], elbow: [0.11, -0.26, 0.43] },
      left:  { pose: 'support', pos: [-0.045, -0.063, -0.169], palm: [0.15, 1, 0], fingers: [1, -0.15, -0.55], elbow: [-0.34, -0.24, 0.04] }
    },
    magWell: [0, -0.05, -0.07]
  };
}
