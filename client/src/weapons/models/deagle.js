/**
 * Desert Eagle heavy pistol.
 *
 * As on the real gun the barrel is fixed to the frame: a heavy flat-sided block with a slotted rib, the
 * front sight, a wide bore and a recessed crown. Only the slide behind it recoils (`slide`: ridged
 * serrations, an open ejection port with the bolt in it, arms running forward under the barrel, the
 * ambidextrous safety and the rear sight). Slide and barrel share one section, and the barrel's chamber end
 * (`de_hood`) reaches into the slide, so it shows in the port and in the gap when the slide runs back. The
 * frame carries the dust cover with the takedown lever, the squared trigger guard, a wide trigger, the slide
 * stop, the magazine release and the spurred hammer; the grip has metal straps and checkered panels.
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
import { plain } from '../optics.js';

const boreGeo = () => Assets.getGeo('de_bore2', () => new THREE.CircleGeometry(0.0066, 16));

/** The slide's section, flat-sided below and sloping in to a flat top; the barrel's is the same, a little smaller. */
const SIDE = [[0.0172, -0.004], [0.0176, 0.0118, 0.003], [0.0128, 0.0272, 0.003], [0.0105, 0.031, 0.0012]];
const mirror = (half) => [...half, ...half.slice().reverse().map(([x, y, r]) => [-x, y, r])];
const SLIDE = mirror(SIDE), BAR = mirror([[0.0164, -0.004], [0.0168, 0.0115, 0.0025], [0.0117, 0.0268, 0.0025], [0.009, 0.029, 0.001]]);
/** The same with the ejection port cut out of its top right. */
const PORTED = [SIDE[0], [0.0175, 0.0085], [-0.0045, 0.0085], [-0.0045, 0.031], ...SLIDE.slice(4)];
const BORE = 0.0085, PORT = [-0.054, -0.014];

export function buildDeagle(K, R, parts, look = null) {
  const fine = !K.lod;
  const sy = Config.WEAPONS.deagle.sightY, sight = sightOf('deagle', look);

  // ---- slide (recoils): front ring, the port's length (it runs 2 mm into both, so no seam shows), breech ----
  const slide = K.group(R, 'slide', 0, 0, 0);
  const length = (key, pts, z0, z1, edge) => K.section(slide, key, pts, z1 - z0, M.brushed, { z: (z0 + z1) / 2, edge });
  length('de_ring', SLIDE, -0.066, PORT[0], 0.0014);
  length('de_ported', PORTED, PORT[0] - 0.002, PORT[1] + 0.002, 0);
  length('de_breech', SLIDE, PORT[1], 0.081, 0.0018);
  K.lathe(slide, 'de_bolt', fine ? [[0, 0], [0.0098, 0], [0.0098, 0.018], [0.0086, 0.019], [0.0086, 0.021], [0.0094, 0.022], [0.0094, 0.0275], [0, 0.0275]] : [[0, 0], [0.0098, 0], [0.0098, 0.0275], [0, 0.0275]],
    M.stainDark, 0, 0.0108, PORT[1] + 0.001, 20);
  if (fine) {
    K.box(slide, 0.0016, 0.0032, 0.02, M.inset, 0.0091, 0.0135, -0.026, 0);                       // extractor
    [-1, 1].forEach((s) => {
      for (let i = 0; i < 10; i++) K.box(slide, 0.0019, 0.0125, 0.0019, M.brushed, s * 0.0167, 0.0035, 0.0735 - i * 0.0029, 0, 0, Math.PI / 4);   // serrations: ridges
      K.box(slide, 0.0032, 0.0036, 0.084, M.brushed, s * 0.0149, -0.0066, -0.103, 0.0008);         // the arms that run forward under the barrel
      K.cylX(slide, 0.0056, 0.0056, 0.005, M.stainDark, s * 0.0162, 0.0182, 0.067, 20);            // safety: drum and lever
      K.shape(slide, 'de_safe3', [[0.043, 0.0158, 0.0012], [0.068, 0.0135, 0.002], [0.0715, 0.0195, 0.002], [0.064, 0.0228, 0.003], [0.0445, 0.0198, 0.0015]], 0.0026, M.stainDark, { x: s * 0.0186, edge: 0.0007 });
    });
    K.section(slide, 'de_plate', [[-0.0085, 0.001], [0.0085, 0.001], [0.0085, 0.0255, 0.002], [-0.0085, 0.0255, 0.002]], 0.006, M.stainDark, { z: 0.0802, edge: 0.0006 });
    K.cylZ(slide, 0.0024, 0.0024, 0.001, M.inset, 0, 0.0195, 0.0833, 12);                          // firing pin
  }
  if (sight === 'iron') rearSight(K, slide, sy);
  else mountSight(K, slide, 'deagle', sight);
  parts.slide = slide;

  // ---- fixed barrel: polygonal block, slotted rib, front sight, bore; its chamber end reaches into the slide ----
  K.section(R, 'de_barrel3', BAR, 0.108, M.brushed, { z: -0.1195, edge: 0.0016 });
  K.section(R, 'de_hood', mirror([[0.0112, 0.0005], [0.0118, 0.0165, 0.003], [0.0085, 0.0243, 0.003]]), 0.034, M.stainDark, { z: -0.053, edge: 0.0012 });
  const rib = [[-0.0665, 0.028], [-0.0665, 0.0322]];
  if (fine) for (let i = 0; i < 7; i++) { const z = -0.0735 - i * 0.0098; rib.push([z, 0.0322], [z - 0.0006, 0.0302], [z - 0.0044, 0.0302], [z - 0.005, 0.0322]); }
  rib.push([-0.1705, 0.0322], [-0.1722, 0.0305], [-0.1722, 0.028]);
  K.shape(R, 'de_rib2', rib, 0.0128, M.brushed, { edge: 0.0005, seg: 1, r: 0 });
  frontSight(K, R, sy);
  if (fine) K.lathe(R, 'de_crown', [[0.0066, 0], [0.0118, 0], [0.0118, 0.0006], [0.0072, 0.0026], [0.0066, 0.0026]], M.stainDark, 0, BORE, -0.1735, 24);
  K.add(R, boreGeo(), M.inset, 0, BORE, -0.1757, 0, Math.PI, 0);

  // ---- frame: dust cover, guard, trigger, controls, hammer ----
  K.shape(R, 'de_frame2', [[0.082, -0.0035], [-0.152, -0.0035], [-0.155, -0.02, 0.003], [-0.146, -0.0255, 0.003], [-0.03, -0.0265], [0.03, -0.023], [0.08, -0.023]], 0.03, M.stainDark, { edge: 0.0022 });
  K.shape(R, 'de_guard3', [[-0.02, -0.022], [-0.041, -0.022], [-0.0375, -0.034, 0.012], [-0.042, -0.0545, 0.0015], [-0.0385, -0.0588, 0.002], [-0.028, -0.058, 0.004], [0.035, -0.055, 0.007], [0.038, -0.027]], 0.0125, M.stainDark,
    { edge: 0.0026, seg: 3, holes: [[[-0.023, -0.027, 0.004], [0.03, -0.027, 0.002], [0.03, -0.049, 0.006], [-0.03, -0.051, 0.005]]] });
  K.shape(R, 'de_trig', [[-0.003, -0.014], [0.004, -0.014], [0.0048, -0.03, 0.005], [0.01, -0.04, 0.002], [0.006, -0.0405], [-0.002, -0.031, 0.005]], 0.0075, M.steel, { edge: 0.0012 });
  if (fine) {
    K.shape(R, 'de_side', [[-0.066, -0.0096], [0.03, -0.0096, 0.002], [0.036, -0.0165, 0.004], [0.026, -0.0212, 0.002], [-0.058, -0.0236, 0.003]], 0.0312, M.stainDark, { edge: 0.0006, seg: 1 });   // raised flats over the trigger
    K.shape(R, 'de_stop2', [[-0.036, -0.0108, 0.001], [0.006, -0.0108, 0.002], [0.015, -0.0128, 0.0015], [0.0135, -0.0172, 0.0015], [0.0, -0.0172, 0.004], [-0.012, -0.0152, 0.004], [-0.036, -0.0152, 0.002]], 0.0026, M.stainDark, { x: -0.0164, edge: 0.0006 });
    for (let i = 0; i < 4; i++) K.box(R, 0.0008, 0.0044, 0.0009, M.inset, -0.0176, -0.0148, 0.0125 - i * 0.0022, 0);   // its thumb pad's grooves
    K.shape(R, 'de_tdl2', [[-0.131, -0.0106, 0.002], [-0.109, -0.0106, 0.003], [-0.107, -0.0152, 0.002], [-0.112, -0.0178, 0.002], [-0.13, -0.0172, 0.002]], 0.0026, M.stainDark, { x: -0.0158, edge: 0.0006 });
    K.cylX(R, 0.0034, 0.0034, 0.032, M.steel, 0, -0.0141, -0.1245, 16);                            // takedown pin
    [[0.0022, -0.0135, 0.027], [0.0016, -0.0188, -0.0505]].forEach(([r, y, z]) => K.cylX(R, r, r, 0.0318, M.steel, 0, y, z, 12));
    K.cylX(R, 0.0042, 0.0042, 0.003, M.steel, -0.0131, -0.0335, 0.0405, 16);                       // magazine release
  }
  K.shape(R, 'de_hammer2', [[0.076, -0.004], [0.0895, -0.006], [0.0935, 0.005, 0.006], [0.104, 0.0152, 0.0015], [0.1022, 0.0188, 0.0012], [0.0925, 0.017, 0.004], [0.086, 0.0125, 0.002], [0.082, 0.004]], 0.0088, M.stainDark, { edge: 0.0012 });
  if (fine) for (let i = 0; i < 3; i++) K.box(R, 0.0068, 0.0008, 0.0009, M.inset, 0, 0.0179 - i * 0.0006, 0.0986 - i * 0.0021, 0, 0.25);   // spur grooves

  // ---- grip: metal straps, checkered panels with a plain medallion ----
  K.shape(R, 'de_grip2', [
    [0.032, -0.022], [0.043, -0.065, 0.02], [0.053, -0.11, 0.02], [0.058, -0.131, 0.004], [0.062, -0.137, 0.003],
    [0.098, -0.132, 0.004], [0.102, -0.126, 0.003], [0.093, -0.085, 0.03], [0.082, -0.04, 0.02], [0.086, -0.02, 0.004], [0.095, -0.011, 0.004], [0.091, -0.0035], [0.072, -0.0035]
  ], 0.028, M.stainDark, { edge: 0.006, seg: 3 });
  K.shape(R, 'de_panel', [[0.042, -0.03], [0.078, -0.028, 0.004], [0.091, -0.09, 0.02], [0.094, -0.122, 0.004], [0.063, -0.127, 0.004], [0.052, -0.1, 0.02]], 0.0335, M.gripChecker, { edge: 0.004, seg: 2 });
  if (fine) {
    K.cylX(R, 0.0058, 0.0058, 0.0341, M.stainDark, 0, -0.0425, 0.0625, 24);
    K.cylX(R, 0.0024, 0.0024, 0.0339, M.steel, 0, -0.114, 0.0775, 12);                             // panel screw
  }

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

/**
 * Rear sight: a block in a dovetail across the slide, its notch narrower than the other pistols' (the front
 * sight is twice as far off), a dot each side and the windage screw on the right.
 */
function rearSight(K, slide, sy) {
  const p = plain(slide), h = sy - 0.031, g = 0.0028, nb = h - 0.0045;
  K.section(p, `de_rear_${h.toFixed(4)}`, [[-0.0122, 0], [0.0122, 0], [0.0118, h, 0.001], [g, h, 0.0002], [g, nb, 0.0004], [-g, nb, 0.0004], [-g, h, 0.0002], [-0.0118, h, 0.001]],
    0.008, M.steelDark, { y: 0.031, z: 0.067, edge: 0.0006 });
  K.shape(p, 'de_rearFoot', [[0.077, 0.0305], [0.077, 0.0335, 0.001], [0.069, 0.036, 0.001], [0.058, 0.0345, 0.001], [0.053, 0.0305]], 0.0178, M.steelDark, { edge: 0.0006 });
  if (K.lod) return;
  [-1, 1].forEach((s) => K.cylZ(p, 0.0012, 0.0012, 0.0008, M.tritium, s * 0.0071, sy - 0.0027, 0.071, 12));
  K.cylX(p, 0.002, 0.002, 0.0012, M.steelDark, 0.0124, 0.0358, 0.067, 10);
}

/** Front sight on the rib: a ramp rising to a square post, a little over half as wide as the rear notch looks. */
function frontSight(K, R, sy) {
  const p = plain(R);
  K.shape(p, `de_ramp_${sy.toFixed(4)}`, [[-0.1465, 0.0318], [-0.1465, 0.0338, 0.0004], [-0.1515, 0.0342, 0.0006], [-0.1525, sy, 0.0003], [-0.1575, sy, 0.0006], [-0.1695, 0.0338, 0.002], [-0.1695, 0.0318]],
    0.0074, M.steelDark, { edge: 0.0004, seg: 1 });
  if (!K.lod) K.cylZ(p, 0.0016, 0.0016, 0.0008, M.tritium, 0, sy - 0.0027, -0.1521, 14);
}

/** Extended magazine: the base plate further down the magazine's lean, a sleeve filling the gap. */
function extension(K, mag, bottom, w, d, len, mat) {
  const c = Math.cos(0.2), s = Math.sin(0.2);
  K.box(mag, w, len + 0.01, d, mat, 0, bottom[0] - c * len / 2, bottom[1] + s * len / 2, 0.002, -0.2);
  return [-c * len, s * len];
}
