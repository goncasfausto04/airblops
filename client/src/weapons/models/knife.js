/**
 * M9-style bayonet (the melee weapon; config id 'm9'): a clip-point blade with a sawback and the
 * wire-cutter slot, a steel crossguard whose top is the muzzle ring, a black checkered grip with a
 * gentle palm swell, and a steel pommel with its locking slot and release button. A generic design
 * after the US M9, not a copy of a maker's knife.
 *
 * Coordinates: the guard's face at z = 0, the blade along -Z (edge down, -Y; spine up), the grip
 * along +Z, x across the blade. knifeRoot holds everything, so the hand follows it (Viewmodel).
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root group, parts = named
 * animated sub-groups. See weapons/index.js for the info object.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { M } from '../kit.js';

/** The blade's spine, with the sawback's teeth between z -0.036 and -0.106 (pairs of [z, y]). */
function spine() {
  const pts = [[0.002, 0.0085]];
  for (let z = -0.036; z > -0.104; z -= 0.0052) pts.push([z, 0.0085], [z - 0.0022, 0.0101], [z - 0.0034, 0.0101]);
  pts.push([-0.108, 0.0085], [-0.118, 0.0085]);
  return pts;
}
// The edge, from the tip back to the ricasso (a long belly sweeping up to the point)
const EDGE = [[-0.178, 0.0012], [-0.172, -0.0035, 0.004], [-0.158, -0.0105, 0.012], [-0.13, -0.0175, 0.02], [-0.09, -0.0205, 0.02], [-0.03, -0.0212], [-0.012, -0.0212]];
const GRIND = -0.0075;   // where the flat meets the edge bevel

export function buildKnife(K, R, parts) {
  const fine = !K.lod;
  const root = K.group(R, 'knifeRoot', 0, 0, 0);
  // Blade: the flat (spine to the grind line, the clip running down to the tip) and a thinner, brighter
  // bevel from the grind line to the edge; the ricasso is full thickness down to the edge and runs
  // into the guard (ending short of it left the blade floating)
  const flat = [[0.002, -0.0212], ...(fine ? spine() : [[0.002, 0.0085], [-0.118, 0.0085]]),
    [-0.134, 0.0072, 0.01], [-0.16, 0.0042, 0.02], [-0.178, 0.0012], [-0.166, GRIND + 0.003, 0.01], [-0.13, GRIND, 0.02], [-0.016, GRIND], [-0.012, -0.0212]];
  const slot = [[-0.116, 0.0005, 0.0022], [-0.132, 0.0005, 0.0022], [-0.132, 0.0042, 0.0022], [-0.116, 0.0042, 0.0022]];
  K.shape(root, fine ? 'm9_flat' : 'm9_flat_l', flat, 0.0048, M.blade, { edge: 0.0008, seg: 1, holes: fine ? [slot] : null });
  K.shape(root, 'm9_bevel', [[-0.177, 0.0006], ...EDGE.slice(1), [-0.0125, GRIND + 0.0015], [-0.13, GRIND + 0.0015, 0.02], [-0.165, GRIND + 0.004, 0.01]],
    0.0026, M.stainless, { edge: 0.0011, seg: 1 });
  // Crossguard: a steel plate (lower quillon under the edge), the muzzle ring on top over the spine
  const plate = [[-0.0062, -0.034, 0.005], [0.0062, -0.034, 0.005], [0.0078, -0.018, 0.004], [0.0108, 0.008, 0.004], [0.0092, 0.0175, 0.003],
    [-0.0092, 0.0175, 0.003], [-0.0108, 0.008, 0.004], [-0.0078, -0.018, 0.004]];
  K.section(root, 'm9_guard', plate, 0.0055, M.steel, { z: 0.0028, edge: 0.0011 });
  K.add(root, Assets.getGeo(`m9_ring${K.lod ? '_l' : ''}`, () => new THREE.TorusGeometry(0.0102, 0.0024, K.lod ? 5 : 10, K.lod ? 12 : 28)), M.steel, 0, 0.0255, 0.0028);
  // Grip: moulded, oval in section (the side profile rounded across its width), swelling under the
  // palm and narrowing to the pommel
  const grip = [[0.0055, 0.0138], [0.03, 0.0148, 0.03], [0.07, 0.0158, 0.04], [0.108, 0.0146, 0.03], [0.124, 0.0134],
    [0.124, -0.0134], [0.108, -0.0146, 0.03], [0.07, -0.0158, 0.04], [0.03, -0.0148, 0.03], [0.0055, -0.0138]];
  K.shape(root, 'm9_grip', grip, 0.0232, M.gripChecker, { edge: 0.0085, seg: fine ? 5 : 1 });
  // Pommel: a steel cap with the bayonet's locking slot underneath and the release button on its side
  K.shape(root, 'm9_pommel', [[0.1225, 0.0136, 0.002], [0.137, 0.0136, 0.004], [0.1435, 0.009, 0.003], [0.1435, -0.0115, 0.003], [0.137, -0.0145, 0.003], [0.1225, -0.0145, 0.002]],
    0.0222, M.steel, { edge: 0.004, seg: fine ? 3 : 1 });
  if (fine) {
    K.box(root, 0.0065, 0.004, 0.017, M.inset, 0, -0.0138, 0.133, 0.0006);          // the slot for the rifle's bayonet lug
    K.cylX(root, 0.0034, 0.0034, 0.0234, M.steelDark, 0, 0.003, 0.133, 14);          // release button through the pommel
  }
  parts.knifeRoot = root;
  return {
    hold: 'knife',
    grips: { right: [0, 0, 0.06], left: null },
    muzzleZ: -0.178, ejector: [0, 0, 0], flashScale: 0,
    hands: {
      // a hammer grip fitted by tools/fit/close-hand.mjs (spec fit/specs/m9.json): the palm on the handle's
      // +X side, fingers round it under the edge, the index behind the guard, the thumb over it
      right: { pose: 'knifeR', pos: [0.0289, 0.0611, 0.0759], palm: [-1, 0, 0], fingers: [0, -0.9553, -0.2955], elbow: [0.0762, 0.2806, 0.2749] }
    }
  };
}
