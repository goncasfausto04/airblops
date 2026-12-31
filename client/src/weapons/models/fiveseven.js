/**
 * Five-seveN, all black. A long, slim slide under a polymer cover: low upright flanks, a sharp chamfer over
 * them, wide sloping shoulders and a rounded crown, a nose cut back on all sides, upright serrations at the
 * rear and a short patch at the front. No hammer shows. The frame has a flat dust cover with two cross slots,
 * a big square trigger guard hooked at its lower front corner, the safety lever above the trigger on both
 * sides, the takedown lever ahead of it, and a stippled grip. It takes the shared hold from pistol.js, where
 * the frame and the slide's assembly are too.
 */
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { mountSight, sightOf } from '../attachments.js';
import { ironSights } from '../optics.js';
import { half, pistolFrame, pistolSlide, slideFace } from './pistol.js';

const BORE = 0.008, NOSE = -0.131, REAR = 0.08, PORT = [-0.043, -0.009], TOP = 0.0245;
const SIDE = half([[0.0134, -0.004], [0.0134, 0.0105, 0.0004], [0.0116, 0.0123, 0.0006], [0.0098, 0.0197, 0.002], [0.0068, 0.0235, 0.001], [0.003, TOP]]);
/** The section drawn in by dx on the sides and dy on top. */
const drawn = (dx, dy) => SIDE.map(([x, y]) => [Math.min(x, 0.0134 - dx), y > 0.013 ? y - dy : y]);

export function buildFiveSeven(K, R, parts, look = null) {
  const fine = !K.lod;
  const slide = K.group(R, 'slide');
  parts.slide = slide;
  pistolSlide(K, R, slide, 'fiveseven', {
    side: SIDE, rear: REAR, mat: M.polymer, hoodMat: M.stainDark,
    nose: [[NOSE, drawn(0.0036, 0.004)], [NOSE + 0.003, drawn(0.0022, 0.0022)], [NOSE + 0.019, SIDE]],
    port: { z: PORT, rim: 0.0085, wall: 0.0118, floor: 0.0035, left: -0.0045,
      hood: [[-0.009, 0.002], [0.0114, 0.002], [0.0114, 0.0102, 0.001], [0.0088, 0.0186, 0.002], [0.0056, 0.0226, 0.001], [-0.009, 0.0226]] },
    cuts: [[-0.106, -0.09, 5, 0.5], [0.045, 0.074, 8, 0.5]], cutY: [-0.0016, 0.0104], depth: 0.0012
  });
  slideFace(K, slide, 'fiveseven', { z: NOSE, bore: BORE, back: -0.108, rod: -0.0046, w: 0.0086 });
  if (fine) {
    K.box(slide, 0.0008, 0.005, 0.0225, M.inset, 0.0132, 0.0058, 0.0045, 0);                      // extractor in its slot
    K.box(slide, 0.0014, 0.0036, 0.0212, M.steel, 0.0132, 0.0058, 0.0043, 0.0004);
    K.box(slide, 0.0128, 0.015, 0.0008, M.inset, 0, 0.0075, REAR, 0);                             // back plate's seam
    K.box(slide, 0.0116, 0.0138, 0.0018, M.steelDark, 0, 0.0075, REAR, 0.0005);
  }

  // ---- controls (the thumbs rest on the left ones: nothing beyond x -0.0156) ----
  K.cylX(R, 0.0021, 0.0021, 0.0276, M.steelDark, 0, -0.0165, 0.0125, 12);                         // trigger pin
  if (fine) {
    [-1, 1].forEach((s) => {   // safety: a drum over the trigger and a short ribbed arm
      K.cylX(R, 0.0042, 0.0042, 0.0016, M.steelDark, s * 0.0141, -0.0102, -0.0015, 20);
      K.shape(R, 'fiveseven_safety', [[-0.0045, -0.0074, 0.0014], [0.0125, -0.0066, 0.0014], [0.0135, -0.0104, 0.0014], [0.001, -0.0142, 0.002], [-0.0045, -0.0132, 0.002]], 0.0018, M.steelDark, { x: s * 0.0143, edge: 0.0004 });
      for (let i = 0; i < 3; i++) K.box(R, 0.0005, 0.0024, 0.0008, M.inset, s * 0.0152, -0.0087, 0.011 - i * 0.002, 0);
    });
    K.shape(R, 'fiveseven_takedown', [[-0.0335, -0.0074, 0.0014], [-0.0185, -0.0074, 0.002], [-0.0185, -0.0116, 0.002], [-0.029, -0.0132, 0.003], [-0.0335, -0.0124, 0.0014]], 0.0018, M.steelDark, { x: -0.0138, edge: 0.0004 });
    K.shape(R, 'fiveseven_stop', [[0.0205, -0.0072, 0.001], [0.0425, -0.0056, 0.0014], [0.0435, -0.0094, 0.0014], [0.0205, -0.0112, 0.0014]], 0.0018, M.steelDark, { x: -0.0138, edge: 0.0004 });   // slide stop
    for (let i = 0; i < 4; i++) K.box(R, 0.0005, 0.0026, 0.0008, M.inset, -0.0146, -0.0077, 0.0412 - i * 0.0019, 0);
    K.cylX(R, 0.0015, 0.0015, 0.0274, M.steelDark, 0, -0.0168, 0.05, 12);                         // frame pin
    K.box(R, 0.0008, 0.0074, 0.006, M.steelDark, -0.0142, -0.0345, 0.0425, 0.0003, -0.2);           // magazine release
  }
  const sight = sightOf('fiveseven', look);
  ironSights(K, slide, Config.WEAPONS.fiveseven.sightY, TOP, sight === 'iron' ? 0.064 : null, -0.106, false);
  if (sight !== 'iron') mountSight(K, slide, 'fiveseven', sight);
  return pistolFrame(K, R, parts, 'fiveseven', look, {
    tip: -0.139, bore: BORE, flash: 0.75, extra: 0.04, texture: M.rubber,
    guard: [[-0.024, -0.018], [-0.0325, -0.03, 0.008], [-0.0345, -0.044, 0.006], [-0.0395, -0.0515, 0.0015], [-0.0365, -0.0545, 0.002]],
    panel: [[0.046, -0.053, 0.006], [0.075, -0.05, 0.008], [0.085, -0.085, 0.02], [0.0895, -0.112, 0.004], [0.061, -0.117, 0.004], [0.053, -0.096, 0.01]],
    rail: {
      z: [-0.12, -0.04], slot: [-0.099, -0.0935],
      side: half([[0.0135, -0.0035], [0.0135, -0.0088], [0.0112, -0.0104], [0.0112, -0.0134], [0.0126, -0.0146], [0.0126, -0.0192, 0.001], [0.0106, -0.0214, 0.0008], [0.004, -0.0214]]),
      cut: [[0.0135, -0.0035], [0.0135, -0.0088], [0.0112, -0.0104], [0.0112, -0.017]]
    }
  });
}
