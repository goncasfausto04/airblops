/**
 * Butterfly knife.
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import { M } from '../kit.js';

export function buildKnife(K, R, parts) {
  const fine = !K.lod;
  const root = K.group(R, 'knifeRoot', 0, 0, 0);
  // blade: the flat (spine to the grind line, with the tang and kicker) and a thinner, brighter bevel
  K.shape(root, 'bf_flat', [[0.008, 0.008, 0.004], [-0.07, 0.0105], [-0.095, 0.0095, 0.004], [-0.142, -0.001], [-0.128, -0.0016], [-0.01, -0.0034], [-0.004, -0.0095, 0.002], [0.0, -0.0125, 0.003], [0.008, -0.009, 0.004]],
    0.0042, M.blade, { edge: 0.0009, seg: 1 });
  K.shape(root, 'bf_bevel', [[-0.128, -0.0011], [-0.1415, -0.001], [-0.125, -0.0075, 0.02], [-0.06, -0.0098], [-0.0125, -0.0095], [-0.0095, -0.0029]], 0.0024, M.steelBright, { edge: 0.0006, seg: 1 });
  if (fine) {
    K.shape(root, 'bf_swedge', [[-0.096, 0.0092], [-0.1405, -0.0006], [-0.13, -0.0002], [-0.094, 0.0072]], 0.0046, M.steelBright, { edge: 0.0011, seg: 1 });
    [0.0058, -0.0058].forEach((y) => K.cylX(root, 0.0014, 0.0014, 0.012, M.steelBright, 0, y, 0.006, 8));   // tang pins
  }
  // channel handles: skeletonised, pivot screws, the latch on the bite handle
  const H = [[0.0, 0.0078, 0.004], [0.06, 0.0084, 0.03], [0.118, 0.0094, 0.006], [0.1265, 0.0, 0.006], [0.118, -0.0094, 0.006], [0.06, -0.0084, 0.03], [0.0, -0.0078, 0.004]];
  const holes = fine ? [[[0.018, 0.0032, 0.003], [0.052, 0.0036, 0.003], [0.052, -0.0036, 0.003], [0.018, -0.0032, 0.003]], [[0.062, 0.0038, 0.003], [0.104, 0.0044, 0.003], [0.104, -0.0044, 0.003], [0.062, -0.0038, 0.003]]] : null;
  const makeHandle = (side, name, latch) => {
    const pivot = K.group(root, name, side * 0.0075, 0, 0.004);
    K.shape(pivot, 'bf_handle2', H, 0.0105, M.cerakote, { edge: 0.0022, seg: 2, holes });
    K.cylX(pivot, 0.0032, 0.0032, 0.0128, M.steelBright, 0, 0, 0, 12);
    if (fine) [-1, 1].forEach((s) => K.cylX(pivot, 0.0024, 0.0024, 0.001, M.steelDark, s * 0.0064, 0, 0.0, 6));   // screw heads
    if (latch && fine) {
      K.shape(pivot, 'bf_latch', [[0.104, 0.002], [0.128, 0.003, 0.002], [0.136, 0.0, 0.003], [0.128, -0.003, 0.002], [0.104, -0.002]], 0.0112, M.steelBright, { edge: 0.0008 });
      K.cylX(pivot, 0.0016, 0.0016, 0.0125, M.steelBright, 0, 0, 0.108, 8);
    }
    return pivot;
  };
  parts.safeHandle = makeHandle(1, 'safeHandle', false);
  parts.biteHandle = makeHandle(-1, 'biteHandle', true);
  parts.knifeRoot = root;
  return {
    hold: 'knife',
    grips: { right: [0, 0, 0.06], left: null },
    muzzleZ: -0.14, ejector: [0, 0, 0], flashScale: 0,
    hands: {
      // Hammer grip round the closed handles, fitted (poses.js knifeR): the palm on the +X side, the
      // fingers wrapping under the edge, the index by the blade, the thumb over the index on the far
      // side; the wrist over the spine with the forearm leaving up and back from it (10 degrees of
      // extension, 30 of ulnar deviation). The viewmodel turns the knife so that the back of the hand
      // faces out and the forearm comes from the lower right. (The hand follows the safe handle
      // through flips, see Viewmodel.)
      right: { pose: 'knifeR', pos: [0.0296, 0.0457, 0.0616], palm: [-1, 0, 0], fingers: [0, -0.9119, -0.4104], elbow: [0.0749, 0.219, 0.3022] }
    }
  };
}
