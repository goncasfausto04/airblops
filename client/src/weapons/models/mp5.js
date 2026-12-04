/**
 * MP5K submachine gun.
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { redDot } from '../optics.js';

export function buildMP5(K, R, parts) {
  K.cylZ(R, 0.0215, 0.0215, 0.27, M.steelDark, 0, 0.012, -0.03, 22);
  K.prof(R, 'mp5_lower', [[0.098, -0.004], [-0.055, -0.004], [-0.06, -0.022], [-0.034, -0.026], [0.002, -0.024], [0.035, -0.021], [0.098, -0.016]], 0.03, M.polymer, 0, 0.002);
  K.prof(R, 'mp5_grip', [[0.03, -0.018], [0.072, -0.018], [0.096, -0.118], [0.088, -0.128], [0.06, -0.13], [0.042, -0.07]], 0.028, M.rubber, 0, 0.004);
  K.box(R, 0.009, 0.004, 0.056, M.polymer, 0, -0.044, 0.004, 0.001);
  K.box(R, 0.009, 0.02, 0.004, M.polymer, 0, -0.034, -0.022, 0.001);
  K.box(R, 0.0045, 0.019, 0.006, M.steel, 0, -0.032, 0.006, 0.001, 0.32);
  K.prof(R, 'mp5_well', [[-0.048, -0.006], [-0.086, -0.006], [-0.09, -0.05], [-0.048, -0.05]], 0.026, M.steelDark, 0, 0.0015);
  K.cylZ(R, 0.0105, 0.0105, 0.12, M.steelDark, 0, 0.034, -0.2, 16);
  K.cylZ(R, 0.0125, 0.012, 0.07, M.polymer, 0, 0.004, -0.205, 18);
  K.cylZ(R, 0.0085, 0.0085, 0.06, M.steel, 0, 0.004, -0.27, 16);
  K.lathe(R, 'mp5_lug', [[0, 0], [0.0105, 0], [0.0105, 0.018], [0.0075, 0.02], [0, 0.02]], M.steelDark, 0, 0.004, -0.296, 16);
  K.cylY(R, 0.0135, 0.0145, 0.085, M.rubber, 0, -0.048, -0.205, 16);
  K.box(R, 0.024, 0.012, 0.02, M.polymer, 0, -0.088, -0.21, 0.003);
  K.box(R, 0.034, 0.03, 0.022, M.polymer, 0, -0.004, 0.115, 0.004);
  K.rail(R, 0.15, 0, 0.0405, -0.02);
  if (!K.lod) {
    K.box(R, 0.01, 0.034, 0.012, M.steelDark, 0, 0.022, 0.082, 0.002);
    K.box(R, 0.024, 0.006, 0.012, M.steelDark, -0.016, 0.034, -0.24, 0.0015, 0, 0.5);
    K.box(R, 0.003, 0.016, 0.055, M.inset, 0.0215, 0.016, -0.0, 0.0006);
    K.box(R, 0.005, 0.006, 0.014, M.steel, -0.016, -0.008, 0.05, 0.001, 0, 0, 0.4);
    K.cylY(R, 0.0028, 0.0028, 0.022, M.steelDark, 0, 0.05, -0.245, 8);
    K.add(R, Assets.getGeo('mp5_hood', () => new THREE.TorusGeometry(0.0085, 0.0022, 6, 14)), M.steelDark, 0, 0.058, -0.245);
    for (let i = 0; i < 4; i++) K.box(R, 0.0035, 0.003, 0.003, M.inset, 0, -0.012 - i * 0.015, -0.2128 + 0.0, 0, 0, 0, 0);
  }
  const mag = K.group(R, 'mag', 0, -0.044, -0.068);
  K.prof(mag, 'mp5_mag', [[0.016, 0.03], [-0.016, 0.03], [-0.022, -0.04], [-0.045, -0.12], [-0.078, -0.195], [-0.054, -0.205], [-0.024, -0.13], [0.004, -0.05]], 0.019, M.steel, 0, 0.0016);
  if (!K.lod) K.box(mag, 0.022, 0.006, 0.03, M.polymer, 0, -0.202, -0.066, 0.0015, 0.42);
  parts.mag = mag;
  redDot(K, R, Config.WEAPONS.mp5k.sightY, -0.02, 0.0405);
  return {
    grips: { right: [0, -0.066, 0.064], left: [0, -0.06, -0.205] },
    muzzleZ: -0.318, muzzleY: 0.004, ejector: [0.022, 0.016, 0.0], flashScale: 0.85,
    hands: {
      right: { pose: 'trigger', pos: [0.027, -0.044, 0.117], palm: [-1, 0, 0], fingers: [0, -0.25, -0.97], elbow: [0.11, -0.25, 0.42] },
      left:  { pose: 'wrap', pos: [-0.03, -0.02, -0.16], palm: [0.85, 0, -0.5], fingers: [-0.45, -0.05, -0.85], elbow: [-0.4, -0.22, 0.02] }
    },
    magWell: [0, -0.05, -0.068]
  };
}
