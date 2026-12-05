/**
 * M249 light machine gun.
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { holoSight } from '../optics.js';

export function buildM249(K, R, parts) {
  K.prof(R, 'saw_rec', [[0.105, -0.034], [0.105, 0.036], [0.09, 0.044], [-0.2, 0.044], [-0.2, -0.036], [-0.08, -0.042], [0.02, -0.04]], 0.052, M.steelDark, 0, 0.003);
  K.prof(R, 'saw_cover', [[0.09, 0.044], [0.08, 0.058], [-0.15, 0.058], [-0.16, 0.044]], 0.056, M.steel, 0, 0.002);
  K.rail(R, 0.2, 0, 0.0655, -0.04);
  K.cylZ(R, 0.0118, 0.0118, 0.41, M.steel, 0, 0.004, -0.405, 18);
  K.cylZ(R, 0.0092, 0.0092, 0.28, M.steelDark, 0, -0.024, -0.34, 12);
  K.lathe(R, 'saw_fh', [[0, 0], [0.0125, 0], [0.0125, 0.052], [0.0068, 0.054], [0, 0.054]], M.steelDark, 0, 0.004, -0.61, 18);
  K.box(R, 0.052, 0.04, 0.17, M.polymer, 0, -0.026, -0.29, 0.005);
  K.box(R, 0.04, 0.014, 0.16, M.steelDark, 0, 0.022, -0.3, 0.003);
  K.box(R, 0.006, 0.034, 0.012, M.steelDark, 0, 0.03, -0.575, 0.001);
  K.prof(R, 'saw_grip', [[0.038, -0.036], [0.08, -0.036], [0.108, -0.135], [0.1, -0.145], [0.07, -0.146], [0.052, -0.085]], 0.03, M.rubber, 0, 0.004);
  K.box(R, 0.01, 0.004, 0.06, M.steelDark, 0, -0.064, 0.02, 0.001);
  K.box(R, 0.0045, 0.02, 0.006, M.steel, 0, -0.05, 0.016, 0.001, 0.32);
  K.prof(R, 'saw_stock', [[0.105, 0.03], [0.39, 0.024], [0.395, 0.018], [0.395, -0.09], [0.38, -0.096], [0.2, -0.062], [0.105, -0.034]], 0.046, M.polymer, 0, 0.004);
  K.box(R, 0.048, 0.118, 0.012, M.rubber, 0, -0.034, 0.398, 0.003);
  if (!K.lod) {
    K.cylX(R, 0.006, 0.006, 0.062, M.steel, 0, 0.05, 0.075, 10);
    K.box(R, 0.016, 0.02, 0.03, M.steelDark, 0.03, 0.0, -0.03, 0.002);
    K.box(R, 0.006, 0.07, 0.006, M.steelDark, -0.012, -0.03, -0.52, 0.001, 0.2);
    K.box(R, 0.006, 0.07, 0.006, M.steelDark, 0.012, -0.03, -0.52, 0.001, 0.2);
    K.cylY(R, 0.006, 0.006, 0.045, M.steelDark, 0, 0.055, -0.15, 10);
    K.box(R, 0.012, 0.01, 0.07, M.steelDark, 0, 0.08, -0.15, 0.002);
    K.box(R, 0.004, 0.024, 0.14, M.inset, 0.027, 0.0, -0.05, 0.001);
  }
  const mag = K.group(R, 'mag', -0.012, -0.05, -0.065);
  K.box(mag, 0.078, 0.11, 0.12, M.odFabric, -0.004, -0.055, 0, 0.012);
  K.box(mag, 0.08, 0.012, 0.122, M.polymer, -0.004, -0.112, 0, 0.004);
  if (!K.lod) {
    K.box(mag, 0.05, 0.03, 0.004, M.polymer, -0.004, -0.04, 0.062, 0.002);
    const rnd = Assets.cylGeo(0.0042, 0.0042, 0.034, 8), tip = Assets.getGeo('saw_tip', () => new THREE.ConeGeometry(0.0042, 0.012, 8));
    for (let i = 0; i < 5; i++) {
      const y = 0.008 + i * 0.011, x = -0.036 + i * 0.006;
      const c = K.add(mag, rnd, M.brass, x, y, 0, 0, 0, Math.PI / 2); c.rotation.z = Math.PI / 2;
      K.add(mag, tip, M.copper, x - 0.023, y, 0, 0, 0, Math.PI / 2);
    }
  }
  parts.mag = mag;
  holoSight(K, R, Config.WEAPONS.m249.sightY, -0.045, 0.0655);
  return {
    grips: { right: [0, -0.088, 0.078], left: [-0.004, -0.05, -0.265] },
    muzzleZ: -0.67, muzzleY: 0.004, ejector: [0.028, 0.01, -0.02], flashScale: 1.15,
    hands: {
      right: { pose: 'trigger', pos: [0.029, -0.06, 0.128], palm: [-1, 0, 0], fingers: [0, -0.27, -0.96], elbow: [0.12, -0.26, 0.43] },
      left:  { pose: 'support', pos: [-0.047, -0.055, -0.254], palm: [0.15, 1, 0], fingers: [1, -0.15, -0.55], elbow: [-0.34, -0.24, 0.04] }
    },
    magWell: [-0.012, -0.05, -0.065]
  };
}
