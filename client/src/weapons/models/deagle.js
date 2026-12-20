/**
 * Desert Eagle heavy pistol.
 *
 * As on the real gun the barrel is fixed to the frame: a heavy polygonal block with a top rib, the front
 * sight, a wide bore and a recessed crown. Only the slide behind it recoils (`slide`: rear serrations,
 * the ejection port with the bolt face, the ambidextrous safety and the rear sight); a bolt block fills
 * the gap it leaves when it runs back. The frame carries the dust cover with the takedown lever, the
 * squared trigger guard, a wide trigger, the slide stop and the spurred hammer; the grip has a metal
 * front and back strap with rubber panels.
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { extended, mountSight, sightOf } from '../attachments.js';
import { ironSights, plain } from '../optics.js';

const boreGeo = () => Assets.getGeo('de_bore2', () => new THREE.CircleGeometry(0.0066, 16));

export function buildDeagle(K, R, parts, look = null) {
  const fine = !K.lod;
  const sy = Config.WEAPONS.deagle.sightY;
  // ---- slide (recoils) ----
  const slide = K.group(R, 'slide', 0, 0, 0);
  K.shape(slide, 'de_slide2', [[0.08, -0.004], [0.081, 0.024, 0.002], [0.074, 0.031, 0.004], [-0.066, 0.031], [-0.066, -0.004]], 0.034, M.stainless, { edge: 0.0025 });
  if (fine) {
    for (let i = 0; i < 8; i++) [-1, 1].forEach((s) => K.box(slide, 0.0008, 0.019, 0.0018, M.inset, s * 0.0168, 0.012, 0.071 - i * 0.0042, 0));
    K.box(slide, 0.0046, 0.013, 0.04, M.inset, 0.0151, 0.017, -0.034, 0.0005);                   // ejection port (right)
    K.box(slide, 0.0082, 0.009, 0.036, M.stainDark, 0.0118, 0.017, -0.034, 0.0008);              // bolt face in the port
    [-1, 1].forEach((s) => {
      K.shape(slide, `de_safe${s}`, [[0.05, 0.016], [0.068, 0.016, 0.002], [0.074, 0.024, 0.003], [0.066, 0.027, 0.002], [0.05, 0.022, 0.002]], 0.003, M.stainDark, { x: s * 0.0178, edge: 0.0006 });
    });
  }
  const sight = sightOf('deagle', look);
  ironSights(K, slide, sy, 0.031, sight === 'iron' ? 0.067 : null, null);   // the front sight sits on the barrel
  if (sight !== 'iron') mountSight(K, slide, 'deagle', sight);
  parts.slide = slide;
  K.box(R, 0.024, 0.024, 0.04, M.stainDark, 0, 0.011, -0.05, 0.001);                               // bolt block (shows when the slide runs back)

  // ---- fixed barrel: polygonal block, top rib, front sight, bore ----
  const BAR = [[-0.0165, -0.004], [0.0165, -0.004], [0.017, 0.012, 0.0025], [0.0115, 0.0265, 0.0025], [0.0075, 0.029], [-0.0075, 0.029], [-0.0115, 0.0265, 0.0025], [-0.017, 0.012, 0.0025]];
  K.section(R, 'de_barrel', BAR, 0.108, M.stainless, { z: -0.1195, edge: 0.0018 });
  K.section(R, 'de_rib', [[-0.0055, 0], [0.0055, 0], [0.0048, 0.0032, 0.0008], [-0.0048, 0.0032, 0.0008]], 0.104, M.stainDark, { y: 0.0288, z: -0.1195, edge: 0.0005 });
  const fh = sy - 0.032;
  const fp = plain(R);   // (a sight: no skin)
  K.section(fp, `de_post2_${fh.toFixed(4)}`, [[-0.0026, 0], [0.0026, 0], [0.0025, fh, 0.0004], [-0.0025, fh, 0.0004]], 0.01, M.stainDark,
    { y: 0.032, z: -0.158, edge: 0.0005 });
  if (fine) {
    K.sph(fp, 0.0017, M.tritium, 0, sy - 0.0022, -0.1532, 10, 8);
    K.lathe(R, 'de_crown', [[0.0066, 0], [0.0118, 0], [0.0118, 0.0006], [0.0072, 0.0026], [0.0066, 0.0026]], M.stainDark, 0, 0.0085, -0.1735, 18);
  }
  K.add(R, boreGeo(), M.inset, 0, 0.0085, -0.1757, 0, Math.PI, 0);

  // ---- frame: dust cover, guard, trigger, controls, hammer ----
  K.shape(R, 'de_frame2', [[0.082, -0.0035], [-0.152, -0.0035], [-0.155, -0.02, 0.003], [-0.146, -0.0255, 0.003], [-0.03, -0.0265], [0.03, -0.023], [0.08, -0.023]], 0.03, M.stainDark, { edge: 0.0022 });
  K.shape(R, 'de_guard2', [[-0.025, -0.024], [-0.037, -0.05, 0.004], [-0.036, -0.0575, 0.003], [-0.028, -0.058, 0.003], [0.035, -0.055, 0.007], [0.038, -0.027]], 0.012, M.stainDark,
    { edge: 0.002, holes: [[[-0.023, -0.027], [0.03, -0.027], [0.03, -0.049, 0.006], [-0.03, -0.051, 0.003]]] });
  K.shape(R, 'de_trig', [[-0.003, -0.014], [0.004, -0.014], [0.0048, -0.03, 0.005], [0.01, -0.04, 0.002], [0.006, -0.0405], [-0.002, -0.031, 0.005]], 0.0075, M.steel, { edge: 0.0012 });
  if (fine) {
    K.shape(R, 'de_stop', [[-0.03, -0.007], [0.01, -0.007, 0.002], [0.016, -0.013, 0.002], [0.002, -0.0185, 0.003], [-0.03, -0.013]], 0.0022, M.stainDark, { x: -0.0158, edge: 0.0005 });
    K.shape(R, 'de_tdl', [[-0.128, -0.006], [-0.106, -0.006, 0.002], [-0.104, -0.012, 0.002], [-0.13, -0.0135, 0.002]], 0.0022, M.stainDark, { x: -0.0158, edge: 0.0005 });
    K.cylX(R, 0.0028, 0.0028, 0.0325, M.steel, 0, -0.0125, -0.118, 10);
  }
  K.shape(R, 'de_hammer', [[0.078, -0.004], [0.09, -0.004], [0.1, 0.016, 0.004], [0.096, 0.022, 0.002], [0.088, 0.016, 0.002], [0.082, 0.004]], 0.009, M.stainDark, { edge: 0.0013 });

  // ---- grip: metal straps, rubber panels ----
  K.shape(R, 'de_grip2', [
    [0.032, -0.022], [0.043, -0.065, 0.02], [0.053, -0.11, 0.02], [0.058, -0.131, 0.004], [0.062, -0.137, 0.003],
    [0.098, -0.132, 0.004], [0.102, -0.126, 0.003], [0.093, -0.085, 0.03], [0.082, -0.04, 0.02], [0.086, -0.02, 0.004], [0.095, -0.011, 0.004], [0.091, -0.0035], [0.072, -0.0035]
  ], 0.028, M.stainDark, { edge: 0.006, seg: 3 });
  K.shape(R, 'de_panel', [[0.042, -0.03], [0.078, -0.028, 0.004], [0.091, -0.09, 0.02], [0.094, -0.122, 0.004], [0.063, -0.127, 0.004], [0.052, -0.1, 0.02]], 0.0335, M.rubber, { edge: 0.004, seg: 2 });

  // ---- magazine: base plate under the grip ----
  const mag = K.group(R, 'mag', 0, -0.04, 0.06);
  K.box(mag, 0.021, 0.1, 0.033, M.steel, 0, -0.042, 0.012, 0.002, -0.2);
  const [dy, dz] = extended('deagle', look) ? extension(K, mag, [-0.091, 0.022], 0.024, 0.036, 0.022, M.stainDark) : [0, 0];   // 7 -> 10 rounds
  K.shape(mag, 'de_mbase', [[0.0, -0.095], [0.04, -0.088], [0.044, -0.095, 0.003], [0.04, -0.102, 0.003], [0.002, -0.108, 0.003], [-0.002, -0.101]], 0.03, M.stainDark, { y: dy, z: dz, edge: 0.003 });
  mag.userData.extension = [dy, dz];
  parts.mag = mag;
  return {
    hold: 'pistol',
    grips: { right: [0, -0.075, 0.062], left: [-0.022, -0.085, 0.06] },
    muzzleZ: -0.178, muzzleY: 0.0085, ejector: [0.018, 0.024, -0.034], flashScale: 1.0,
    hands: {
      right: { pose: 'deagleR', pos: [0.0266, -0.0512, 0.1432], palm: [-0.995, 0, -0.1], fingers: [0.1, -0.196, -0.97], elbow: [0.0208, -0.0961, 0.4398] },
      left: { pose: 'deagleL', pos: [-0.0588, -0.0651, 0.1065], palm: [0.81, 0.583, -0.064], fingers: [0.235, -0.423, -0.875], elbow: [-0.196, -0.1549, 0.3577] }
    },
    magWell: [0, -0.13, 0.08]
  };
}

/** Extended magazine: the base plate further down the magazine's lean, a sleeve filling the gap. */
function extension(K, mag, bottom, w, d, len, mat) {
  const c = Math.cos(0.2), s = Math.sin(0.2);
  K.box(mag, w, len + 0.01, d, mat, 0, bottom[0] - c * len / 2, bottom[1] + s * len / 2, 0.002, -0.2);
  return [-c * len, s * len];
}
