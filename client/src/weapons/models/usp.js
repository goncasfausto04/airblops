/**
 * USP pistol.
 *
 * A tall slide with sloping shoulders, its lower flanks cut back toward the muzzle, coarse serrations at
 * the rear only, a long extractor and an external hammer in a notch. It recoils as `slide` over the fixed
 * barrel, whose rounded chamber shows in the ejection port. On the frame: a deep dust cover with a grooved
 * rail, the long ridged slide release with its pin, the control lever on its drum, and checkered panels.
 * A threaded barrel takes optional muzzle devices. The frame, hold and slide assembly are in pistol.js.
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { mountSight, sightOf } from '../attachments.js';
import { ironSights } from '../optics.js';
import { half, pistolFrame, pistolSlide, slideFace, USP_GUARD } from './pistol.js';

const BORE = 0.007, NOSE = -0.124, PORT = [-0.047, -0.01];
/** The slide's right side; the two points at mid height are where the nose's relief starts. */
const SIDE = half([[0.0145, -0.004], [0.0145, 0.004], [0.0145, 0.0058], [0.0145, 0.0145, 0.0014], [0.0096, 0.027, 0.0012], [0.004, 0.027]]);
const RELIEF = SIDE.map(([x, y], i) => [i < 2 ? 0.0124 : x, y]);
const CROWN = SIDE.map(([x, y]) => [Math.min(x, 0.0116), y > 0.02 ? y - 0.0026 : y]);

export function buildUSP(K, R, parts, look = null) {
  const fine = !K.lod;
  // ---- slide ----
  const slide = K.group(R, 'slide', 0, 0, 0);
  pistolSlide(K, R, slide, 'usp', {
    side: SIDE, rear: 0.075, mat: M.steel, hoodMat: M.stainDark,
    nose: [[NOSE, CROWN], [NOSE + 0.004, RELIEF], [-0.09, RELIEF], [-0.086, SIDE]],
    port: { z: PORT, rim: 0.0118, wall: 0.0126, floor: 0.004, left: -0.0035,
      hood: [[-0.009, 0.002], [0.0122, 0.002], [0.0122, 0.0145, 0.003], [0.0078, 0.0262, 0.004], [-0.009, 0.0262]] },
    cuts: [[0.037, 0.069, 7, 0.4]], cutY: [-0.0015, 0.0142], depth: 0.0014
  });
  slideFace(K, slide, 'usp', { z: NOSE, bore: BORE, back: -0.094, rod: -0.0054, w: 0.0098 });
  if (fine) {
    K.box(slide, 0.001, 0.0052, 0.0265, M.inset, 0.0142, 0.0092, 0.0045, 0);                      // extractor in its slot
    K.shape(slide, 'usp_extr', [[-0.0085, 0.0072, 0.0006], [0.0172, 0.0072, 0.001], [0.0172, 0.0112, 0.001], [-0.0085, 0.0112, 0.0006]], 0.0016, M.steelDark, { x: 0.0142, edge: 0.0003 });
    K.box(slide, 0.0098, 0.018, 0.001, M.inset, 0, 0.007, 0.0748, 0);                             // the hammer's notch
    K.cylZ(slide, 0.002, 0.002, 0.0008, M.steelBright, 0, 0.0105, 0.0752, 12);                    // firing pin
  }
  const sight = sightOf('usp', look);
  ironSights(K, slide, Config.WEAPONS.usp.sightY, 0.027, sight === 'iron' ? 0.06 : null, -0.112, false);
  if (sight !== 'iron') mountSight(K, slide, 'usp', sight);
  parts.slide = slide;

  // ---- controls (the thumbs rest on the left ones: nothing beyond x -0.0156) ----
  K.cylX(R, 0.0028, 0.0028, 0.03, M.steelDark, 0, -0.012, -0.014, 16);                            // slide release pin
  if (fine) {
    K.shape(R, 'usp_stop3', [[-0.0195, -0.0085, 0.003], [-0.012, -0.0066, 0.003], [0.008, -0.0066, 0.002], [0.0185, -0.0048, 0.0015], [0.0205, -0.0095, 0.0015], [0.008, -0.0122, 0.004], [-0.008, -0.0142, 0.004], [-0.0165, -0.0164, 0.003]],
      0.0022, M.steelDark, { x: -0.0143, edge: 0.0005 });
    for (let i = 0; i < 5; i++) K.box(R, 0.0006, 0.0036, 0.0009, M.inset, -0.0153, -0.0078, 0.0178 - i * 0.002, 0);   // its thumb pad's grooves
    [-1, 1].forEach((s) => {
      K.cylX(R, 0.0042, 0.0042, 0.002, M.steelDark, s * 0.0141, -0.0102, 0.0715, 20);             // control lever: drum and arm
      K.shape(R, 'usp_lever3', [[0.053, -0.0076, 0.0012], [0.071, -0.0064, 0.002], [0.0755, -0.0102, 0.003], [0.071, -0.0142, 0.002], [0.0545, -0.0118, 0.0014]], 0.0022, M.steelDark, { x: s * 0.0143, edge: 0.0005 });
    });
    K.cylX(R, 0.0016, 0.0016, 0.0274, M.steelDark, 0, -0.0175, 0.044, 12);                        // frame pin
    K.shape(R, 'usp_magrel', [[0.0325, -0.034, 0.0015], [0.0375, -0.034, 0.0015], [0.0395, -0.0425, 0.0015], [0.0345, -0.0425, 0.0015]], 0.0288, M.steelDark, { edge: 0.0005 });   // magazine release, both sides
  }
  K.shape(R, 'usp_hammer3', [[0.071, -0.006], [0.082, -0.006], [0.0852, 0.0035, 0.004], [0.0925, 0.0122, 0.0015], [0.0905, 0.0166, 0.0015], [0.0835, 0.0148, 0.003], [0.0785, 0.0098, 0.002], [0.0765, 0.003]], 0.0082, M.steelDark, { edge: 0.0011 });
  if (fine) for (let i = 0; i < 3; i++) K.box(R, 0.0064, 0.0008, 0.0009, M.inset, 0, 0.0161 - i * 0.0004, 0.0888 - i * 0.0018, 0, 0.22);   // spur grooves

  return pistolFrame(K, R, parts, 'usp', look, {
    tip: -0.134, bore: BORE, flash: 0.65, extra: 0.024, guard: USP_GUARD, texture: M.gripChecker,
    panel: [[0.046, -0.05], [0.078, -0.045, 0.004], [0.088, -0.1, 0.006], [0.09, -0.112, 0.004], [0.061, -0.117, 0.004], [0.054, -0.1, 0.01]],
    rail: {
      z: [-0.106, -0.04], slot: [-0.088, -0.083],
      side: half([[0.0135, -0.0035], [0.0135, -0.0112], [0.0114, -0.0126], [0.0114, -0.0152], [0.0135, -0.0166], [0.0135, -0.0236, 0.003], [0.006, -0.0236]]),
      cut: [[0.0135, -0.0035], [0.0135, -0.0112], [0.0114, -0.0126], [0.0114, -0.0196]]
    }
  });
}
