/**
 * M870 pump-action shotgun.
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { ironSights } from '../optics.js';

export function buildM870(K, R, parts) {
  K.prof(R, 'sg_rec', [[0.075, -0.028], [0.075, 0.018], [0.06, 0.026], [-0.135, 0.026], [-0.135, -0.03], [-0.02, -0.032], [0.04, -0.03]], 0.031, M.steelDark, 0, 0.0022);
  K.cylZ(R, 0.0106, 0.0106, 0.47, M.steelDark, 0, 0.007, -0.37, 18);
  K.cylZ(R, 0.0115, 0.0115, 0.42, M.steelDark, 0, -0.018, -0.345, 16);
  K.box(R, 0.026, 0.036, 0.018, M.steelDark, 0, -0.006, -0.54, 0.003);
  K.prof(R, 'sg_stock', [[0.072, 0.02], [0.1, 0.018], [0.16, -0.002], [0.395, 0.006], [0.4, 0.0], [0.4, -0.1], [0.385, -0.108], [0.2, -0.06], [0.135, -0.058], [0.105, -0.115], [0.072, -0.122], [0.056, -0.06], [0.06, -0.028]], 0.04, M.polymer, 0, 0.004);
  K.box(R, 0.042, 0.112, 0.014, M.rubber, 0, -0.048, 0.402, 0.003);
  K.box(R, 0.009, 0.004, 0.05, M.steelDark, 0, -0.05, 0.03, 0.001);
  K.box(R, 0.0045, 0.02, 0.006, M.steel, 0, -0.04, 0.025, 0.001, 0.3);
  ironSights(K, R, Config.WEAPONS.m870.sightY, 0.026, 0.055, -0.565, true);
  if (!K.lod) {
    K.box(R, 0.0028, 0.03, 0.075, M.inset, 0.0158, 0.0, -0.035, 0.0006);
    K.box(R, 0.022, 0.003, 0.08, M.inset, 0, -0.0305, -0.065, 0.0006);
    K.box(R, 0.004, 0.034, 0.09, M.polymer, -0.018, -0.004, -0.04, 0.0015);
    for (let i = 0; i < 4; i++) {
      const z = -0.075 + i * 0.0225;
      K.cylY(R, 0.0098, 0.0098, 0.042, M.shellRed, -0.0265, 0.004, z, 12);
      K.cylY(R, 0.0102, 0.0102, 0.012, M.brass, -0.0265, -0.022, z, 12);
    }
  }
  const pump = K.group(R, 'pump', 0, -0.018, -0.27);
  K.cylZ(pump, 0.0215, 0.0215, 0.17, M.polymer, 0, -0.002, 0, 18);
  if (!K.lod) for (let i = 0; i < 6; i++) K.cylZ(pump, 0.0228, 0.0228, 0.008, M.polymer, 0, -0.002, -0.06 + i * 0.024, 18);
  K.box(pump, 0.006, 0.006, 0.17, M.steelDark, 0.014, 0.018, 0.08, 0.001);
  parts.pump = pump;
  parts.mag = null;
  return {
    grips: { right: [0, -0.08, 0.085], left: [0, -0.042, -0.27] },
    muzzleZ: -0.606, muzzleY: 0.007, ejector: [0.02, 0.005, -0.03], flashScale: 1.35,
    hands: {
      right: { pose: 'trigger', pos: [0.025, -0.055, 0.13], palm: [-1, 0, 0], fingers: [0, -0.32, -0.95], elbow: [0.11, -0.26, 0.43] },
      left:  { pose: 'support', pos: [-0.056, -0.058, -0.245], palm: [0.9, 0.42, 0], fingers: [0.15, 0.7, -0.7], elbow: [-0.36, -0.32, 0.0] }
    },
    magWell: [0, -0.034, -0.065]
  };
}
