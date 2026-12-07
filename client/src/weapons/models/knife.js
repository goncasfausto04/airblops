/**
 * Butterfly knife.
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import { Assets } from '../../assets/index.js';
import { M } from '../kit.js';

export function buildKnife(K, R, parts) {
  const root = K.group(R, 'knifeRoot', 0, 0, 0);
  K.prof(root, 'bf_blade', [[0.0, 0.009], [-0.07, 0.011], [-0.105, 0.009], [-0.128, 0.004], [-0.142, -0.002], [-0.118, -0.009], [-0.06, -0.010], [0.0, -0.009]], 0.0042, M.blade, 0, 0.0012);
  if (!K.lod) {
    K.box(root, 0.0048, 0.003, 0.09, M.steelDark, 0, 0.004, -0.06, 0.0005);
    K.box(root, 0.0046, 0.0022, 0.06, M.steelBright, 0, -0.006, -0.08, 0.0004);
  }
  const hGeo = Assets.profileGeo('bf_handle' + (K.lod ? '_l' : ''), [[0.0, 0.0075], [0.118, 0.0092], [0.126, 0.0], [0.118, -0.0092], [0.0, -0.0075]], 0.0105, K.lod ? 0 : 0.0018,
    K.lod ? null : [[[0.02, 0.003], [0.1, 0.004], [0.1, -0.004], [0.02, -0.003]]]);
  const makeHandle = (side, name, latch) => {
    const pivot = K.group(root, name, side * 0.0075, 0, 0.004);
    K.add(pivot, hGeo, M.cerakote);
    K.cylX(pivot, 0.003, 0.003, 0.013, M.steelBright, 0, 0, 0, 10);
    if (latch && !K.lod) K.box(pivot, 0.006, 0.004, 0.02, M.steelBright, 0, 0.0, 0.124, 0.001, 0, 0, 0.3);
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
      // Hammer grip round the closed handles, index finger by the blade: the hand on the -X side, palm
      // toward the handles, fingers rising from the wrist and curling over and down the +X side, the
      // thumb across them; the wrist under the handle, the forearm down and back from it. (The hand
      // follows the safe handle through flips, see Viewmodel.)
      right: { pose: 'fist', pos: [-0.031, -0.077, 0.055], palm: [1, 0, 0], fingers: [0, 1, 0], elbow: [-0.01, -0.34, 0.2] }
    }
  };
}
