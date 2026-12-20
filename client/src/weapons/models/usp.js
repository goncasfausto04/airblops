/**
 * USP pistol.
 *
 * The slide (rounded edges, a bevelled nose, rear serrations, the ejection port with the barrel hood
 * showing, the extractor, tall suppressor sights) recoils as `slide`. On the frame: the dust cover with
 * its rail grooves, the squared trigger guard, a curved trigger, the slide stop and its pin, the control
 * lever, an external hammer, and the grip with a beavertail and stippled panels. A threaded barrel
 * takes optional muzzle devices.
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { mountSight, sightOf } from '../attachments.js';
import { ironSights } from '../optics.js';
import { pistolFrame } from './pistol.js';

export function buildUSP(K, R, parts, look = null) {
  const fine = !K.lod;
  // ---- slide ----
  const slide = K.group(R, 'slide', 0, 0, 0);
  K.shape(slide, 'usp_slide2', [[0.074, -0.004], [0.075, 0.021, 0.002], [0.07, 0.027, 0.003], [-0.117, 0.027, 0.003], [-0.124, 0.02, 0.003], [-0.124, 0.005, 0.002], [-0.118, -0.004]], 0.029, M.steel, { edge: 0.0035, seg: 3 });
  if (fine) {
    for (let i = 0; i < 9; i++) [-1, 1].forEach((s) => K.box(slide, 0.0008, 0.016, 0.0016, M.inset, s * 0.0143, 0.012, 0.066 - i * 0.0036, 0));
    K.box(slide, 0.0042, 0.0098, 0.034, M.inset, 0.0128, 0.0174, -0.026, 0.0004);                // ejection port (right)
    K.box(slide, 0.0104, 0.0024, 0.034, M.inset, 0.0058, 0.0262, -0.026, 0.0004);
    K.box(slide, 0.0098, 0.007, 0.03, M.steelDark, 0.0058, 0.0212, -0.026, 0.0008);              // barrel hood in the port
    K.box(slide, 0.0012, 0.0034, 0.016, M.steelDark, 0.0146, 0.0152, -0.002, 0.0004);           // extractor
    K.box(slide, 0.0008, 0.0018, 0.07, M.inset, -0.0142, 0.004, -0.05, 0);                     // slide/frame parting line
  }
  const sight = sightOf('usp', look);
  ironSights(K, slide, Config.WEAPONS.usp.sightY, 0.027, sight === 'iron' ? 0.06 : null, -0.112, false);
  if (sight !== 'iron') mountSight(K, slide, 'usp', sight);
  parts.slide = slide;

  K.cylX(R, 0.0028, 0.0028, 0.03, M.steelDark, 0, -0.012, -0.014, 10);                              // slide stop pin
  if (fine) {
    K.shape(R, 'usp_stop', [[-0.03, -0.006], [0.012, -0.006, 0.002], [0.016, -0.011, 0.002], [0.004, -0.016, 0.003], [-0.03, -0.012]], 0.002, M.steelDark, { x: -0.0144, edge: 0.0004 });
    [-1, 1].forEach((s) => K.shape(R, `usp_lever${s}`, [[0.058, -0.006], [0.074, -0.006, 0.002], [0.078, -0.012, 0.002], [0.066, -0.0145, 0.002]], 0.0024, M.steelDark, { x: s * 0.0143, edge: 0.0005 }));
  }
  K.shape(R, 'usp_hammer', [[0.072, -0.004], [0.083, -0.004], [0.091, 0.011, 0.003], [0.088, 0.017, 0.002], [0.081, 0.012, 0.002], [0.076, 0.004]], 0.0085, M.steelDark, { edge: 0.0012 });

  return pistolFrame(K, R, parts, 'usp', look, { tip: -0.134, bore: 0.007, flash: 0.65, extra: 0.024 });
}
