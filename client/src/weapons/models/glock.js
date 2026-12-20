/**
 * Glock 17. A low, flat-topped striker slide with a recessed back plate, paired
 * serration panels and a squared barrel hood. buildGlock returns the pistol hold.
 */
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { mountSight, sightOf } from '../attachments.js';
import { ironSights } from '../optics.js';
import { pistolFrame } from './pistol.js';

export function buildGlock(K, R, parts, look = null) {
  const slide = K.group(R, 'slide');
  parts.slide = slide;
  K.shape(slide, 'glock_slide', [
    [0.079, -0.004], [0.079, 0.019, 0.001], [0.076, 0.022], [-0.116, 0.022, 0.002],
    [-0.121, 0.017, 0.002], [-0.121, -0.002], [-0.118, -0.004]
  ], 0.026, M.steelDark, { edge: 0.0015, seg: 2 });
  K.box(slide, 0.019, 0.018, 0.003, M.polymer, 0, 0.009, 0.079, 0.001);
  K.cylX(R, 0.002, 0.002, 0.028, M.steel, 0, -0.012, 0.015, 12);
  if (!K.lod) {
    for (const side of [-1, 1]) {
      for (const start of [0.068, -0.083]) {
        for (let i = 0; i < 7; i++) K.box(slide, 0.001, 0.019, 0.0018, M.inset, side * 0.013, 0.008, start - i * 0.004, 0);
      }
      K.box(R, 0.003, 0.005, 0.006, M.inset, side * 0.013, -0.011, -0.014, 0.0006);
    }
    for (let i = 0; i < 6; i++) K.box(slide, 0.015, 0.0009, 0.001, M.inset, 0, 0.004 + i * 0.002, 0.0805, 0);
    K.box(slide, 0.019, 0.003, 0.035, M.inset, 0.003, 0.021, -0.026, 0.0006);
    K.box(slide, 0.017, 0.003, 0.032, M.steel, 0.003, 0.0214, -0.026, 0.0006);
    K.box(slide, 0.002, 0.009, 0.035, M.inset, 0.0125, 0.016, -0.026, 0.0004);
    K.box(slide, 0.002, 0.005, 0.016, M.steel, 0.013, 0.013, 0, 0.0005);
    K.box(R, 0.002, 0.005, 0.014, M.steelDark, -0.014, -0.008, 0.032, 0.001);
  }
  const sight = sightOf('glock', look);
  ironSights(K, slide, Config.WEAPONS.glock.sightY, 0.022, sight === 'iron' ? 0.063 : null, -0.108, true);
  if (sight !== 'iron') mountSight(K, slide, 'glock', sight);
  return pistolFrame(K, R, parts, 'glock', look, { tip: -0.127, bore: 0.009, flash: 0.55, extra: 0.078 });
}
