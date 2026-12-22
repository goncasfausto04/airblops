/**
 * Glock 17. A low, square striker-fired slide: upright flanks, a narrow bevel along the top, a nose that
 * tapers in, fine serrations front and rear and a polymer back plate. The barrel's chamber is a squared
 * block that fills the wide ejection port. The frame has a stepped rail, a takedown catch, a small tabbed
 * slide stop, the trigger's safety blade and a stippled grip. It takes the shared hold from pistol.js,
 * where the frame and the slide's assembly are too.
 */
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { mountSight, sightOf } from '../attachments.js';
import { ironSights } from '../optics.js';
import { half, pistolFrame, pistolSlide, slideFace } from './pistol.js';

const BORE = 0.009, NOSE = -0.121, PORT = [-0.045, -0.0085];
const SIDE = half([[0.0127, -0.004], [0.0127, 0.0182, 0.001], [0.0106, 0.022, 0.0008], [0.004, 0.022]]);
/** The section drawn in by dx on the sides and dy on top. */
const drawn = (dx, dy) => SIDE.map(([x, y]) => [Math.min(x, 0.0127 - dx), y > 0.012 ? y - dy : y]);

export function buildGlock(K, R, parts, look = null) {
  const fine = !K.lod;
  const slide = K.group(R, 'slide');
  parts.slide = slide;
  pistolSlide(K, R, slide, 'glock', {
    side: SIDE, rear: 0.079, mat: M.steelDark, hoodMat: M.stainDark,
    nose: [[NOSE, drawn(0.0026, 0.0022)], [NOSE + 0.0016, drawn(0.0017, 0.0012)], [NOSE + 0.012, SIDE]],
    port: { z: PORT, rim: 0.0092, wall: 0.0112, floor: 0.0035, left: -0.0062,
      hood: [[-0.009, 0.002], [0.0108, 0.002], [0.0108, 0.0176, 0.0008], [0.0094, 0.0214, 0.0008], [-0.009, 0.0214]] },
    cuts: [[-0.1, -0.0792, 6, 0.42], [0.0415, 0.0725, 9, 0.42]], cutY: [-0.002, 0.0172], depth: 0.0011
  });
  slideFace(K, slide, 'glock', { z: NOSE, bore: BORE, back: -0.098, rod: -0.0044, w: 0.0088 });
  K.box(slide, 0.0186, 0.0205, 0.003, M.polymer, 0, 0.0075, 0.0791, 0.001);                       // back plate
  K.cylX(R, 0.002, 0.002, 0.0276, M.steelDark, 0, -0.012, 0.0125, 12);                            // trigger pin
  if (fine) {
    K.box(slide, 0.0008, 0.0056, 0.0175, M.inset, 0.0125, 0.0122, 0.0005, 0);                     // extractor in its slot
    K.box(slide, 0.0014, 0.0042, 0.0162, M.steel, 0.0125, 0.0122, 0.0003, 0.0004);
    K.box(slide, 0.0124, 0.0012, 0.0004, M.inset, 0, 0.0012, 0.0806, 0);                          // the plate's seam
    // takedown catch: a ribbed tab in a recess on both sides
    [-1, 1].forEach((s) => {
      K.box(R, 0.0006, 0.0062, 0.0085, M.inset, s * 0.0134, -0.0092, -0.0155, 0);
      K.box(R, 0.0014, 0.0032, 0.0072, M.steelDark, s * 0.0134, -0.0088, -0.0155, 0.0004);
    });
    // slide stop: a thin plate in the frame, its tab standing up at the rear
    K.shape(R, 'glock_stop', [[0.0085, -0.0086, 0.001], [0.0225, -0.0076, 0.002], [0.026, -0.0048, 0.001], [0.0355, -0.0048, 0.0014], [0.0365, -0.009, 0.0014], [0.026, -0.0112, 0.002], [0.0085, -0.0112, 0.001]], 0.0018, M.steelDark, { x: -0.0138, edge: 0.0004 });
    for (let i = 0; i < 4; i++) K.box(R, 0.0005, 0.0028, 0.0008, M.inset, -0.0146, -0.0068, 0.0342 - i * 0.0019, 0);
    K.cylX(R, 0.0015, 0.0015, 0.0274, M.steelDark, 0, -0.0072, 0.0035, 12);                       // locking block pin
    K.shape(R, 'glock_blade', [[-0.0012, -0.0205], [0.002, -0.0205], [0.0062, -0.034], [0.0045, -0.0345], [-0.0015, -0.0272, 0.004]], 0.0022, M.steelDark, { edge: 0.0003 });   // trigger safety
    K.box(R, 0.0008, 0.0068, 0.0062, M.polymer, -0.0142, -0.0345, 0.0425, 0.0003, -0.2);          // magazine release
  }
  const sight = sightOf('glock', look);
  ironSights(K, slide, Config.WEAPONS.glock.sightY, 0.022, sight === 'iron' ? 0.063 : null, -0.108, true);
  if (sight !== 'iron') mountSight(K, slide, 'glock', sight);
  return pistolFrame(K, R, parts, 'glock', look, {
    tip: -0.127, bore: BORE, flash: 0.55, extra: 0.078, texture: M.rubber,
    guard: [[-0.022, -0.018], [-0.0285, -0.034, 0.006], [-0.0345, -0.0475, 0.002], [-0.0345, -0.0535, 0.002]],
    panel: [[0.044, -0.043, 0.004], [0.072, -0.047, 0.012], [0.082, -0.066, 0.02], [0.09, -0.112, 0.004], [0.061, -0.117, 0.004], [0.054, -0.1, 0.01]],
    rail: {
      z: [-0.111, -0.04], slot: [-0.093, -0.0875],
      side: half([[0.0135, -0.0035], [0.0135, -0.0096, 0.001], [0.0104, -0.0108], [0.0104, -0.0136], [0.0123, -0.0148], [0.0123, -0.0182], [0.0098, -0.0212, 0.001], [0.004, -0.0212]]),
      cut: [[0.0135, -0.0035], [0.0135, -0.0096], [0.0104, -0.0108], [0.0104, -0.0168]]
    }
  });
}
