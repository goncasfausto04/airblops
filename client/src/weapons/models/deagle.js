/**
 * Desert Eagle heavy pistol.
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { ironSights } from '../optics.js';

export function buildDeagle(K, R, parts) {
  const slide = K.group(R, 'slide', 0, 0, 0);
  K.prof(slide, 'de_slide', [[0.08, -0.004], [0.08, 0.026], [0.072, 0.031], [-0.168, 0.031], [-0.172, 0.02], [-0.172, -0.004]], 0.034, M.stainless, 0, 0.0025);
  if (!K.lod) {
    for (let i = 0; i < 7; i++) [-1, 1].forEach(s => K.box(slide, 0.0016, 0.02, 0.0028, M.stainDark, s * 0.0172, 0.012, 0.072 - i * 0.0055, 0.0004));
    K.add(slide, Assets.getGeo('de_bore', () => new THREE.CircleGeometry(0.0062, 14)), M.inset, 0, 0.008, -0.1725, 0, Math.PI, 0);
    K.box(slide, 0.004, 0.018, 0.12, M.stainDark, 0.0172, 0.012, -0.09, 0.0006);
    K.box(slide, 0.004, 0.018, 0.12, M.stainDark, -0.0172, 0.012, -0.09, 0.0006);
  }
  ironSights(K, slide, Config.WEAPONS.deagle.sightY, 0.031, 0.065, -0.156, false);
  parts.slide = slide;
  K.prof(R, 'de_frame', [[0.076, -0.004], [-0.14, -0.004], [-0.14, -0.024], [-0.026, -0.026], [0.03, -0.022], [0.076, -0.018]], 0.03, M.stainDark, 0, 0.002);
  K.prof(R, 'de_guard', [[-0.026, -0.026], [-0.03, -0.054], [0.03, -0.054], [0.03, -0.047], [-0.022, -0.047], [-0.019, -0.026]], 0.012, M.stainDark, 0, 0.001);
  K.box(R, 0.0045, 0.019, 0.006, M.steel, 0, -0.035, 0.002, 0.001, 0.3);
  K.prof(R, 'de_grip', [[0.03, -0.021], [0.08, -0.021], [0.104, -0.126], [0.096, -0.136], [0.058, -0.138], [0.042, -0.075]], 0.032, M.rubber, 0, 0.004);
  K.box(R, 0.012, 0.016, 0.012, M.stainDark, 0, 0.02, 0.083, 0.002, -0.4);
  const mag = K.group(R, 'mag', 0, -0.04, 0.06);
  K.box(mag, 0.022, 0.1, 0.038, M.steel, 0, -0.04, 0.008, 0.002, 0.2);
  K.box(mag, 0.03, 0.01, 0.046, M.stainDark, 0, -0.094, 0.022, 0.002, 0.2);
  parts.mag = mag;
  return {
    hold: 'pistol',
    grips: { right: [0, -0.075, 0.062], left: [-0.022, -0.085, 0.06] },
    muzzleZ: -0.18, muzzleY: 0.008, ejector: [0.018, 0.024, -0.02], flashScale: 1.0,
    hands: {
      right: { pose: 'trigger', pos: [0.029, -0.06, 0.118], palm: [-1, 0, 0], fingers: [0, -0.06, -1], elbow: [0.08, -0.2, 0.38] },
      left:  { pose: 'wrap', pos: [-0.042, -0.072, 0.098], palm: [0.97, 0.2, 0.12], fingers: [-0.12, -0.3, -0.95], elbow: [-0.1, -0.22, 0.36] }
    },
    magWell: [0, -0.13, 0.08]
  };
}
