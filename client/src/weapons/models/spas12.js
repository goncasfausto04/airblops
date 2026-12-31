/**
 * SPAS-12 semi-automatic shotgun (a simplified approximation of the real one).
 *
 * A boxy steel receiver with a chamfered top, an open ejection port on the right with the bolt and its cocking
 * handle in it, the loading port underneath, a barrel inside a vented heat shield over a magazine tube of nearly
 * its length, a deep ribbed forend that stays still (the gun cycles itself), a pistol grip, and a skeleton folding
 * stock: two pierced arms from the receiver's sides to a stamped butt plate with its carrying hook.
 * The bolt is the `slide` part: it runs back with each shot and stays open on an empty gun
 * (`boltTravel` in core/config.js is how far; it must end inside the port).
 *
 * The grip, guard and trigger are the M4's (same outlines and keys), so its fitted right hand holds this one too:
 * change them there and refit both. The loading port sits where the M870's does, for the same loading hand.
 *
 * Builder signature: (K, R, parts, look) -> info. See weapons/index.js for the coordinate system and the info object.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { Config } from '../../core/config.js';
import { mountSight, sightOf } from '../attachments.js';
import { M } from '../kit.js';
import { frontBlade, ghostRing } from '../optics.js';

const BORE = 0.007, TUBE = -0.0185;
// The receiver's section, and the same with the ejection port cut into its right side.
const TOP = [[0.015, 0.0185], [0.0085, 0.0262], [-0.0085, 0.0262], [-0.015, 0.0185], [-0.015, -0.01]];
const RECEIVER = [[0.015, -0.01], ...TOP];
const PORT = [[0.015, -0.01], [0.015, -0.0015], [0.002, -0.0015], [0.002, 0.0165], [0.015, 0.0165], ...TOP];
const SLOTS = 8, PITCH = 0.0385, FIRST = -0.176;   // the heat shield's vents, front to back

/** The forend's rings: a deep rounded box with ribs right round it. */
function forend(fine) {
  const lo = -0.0452, w = 0.0212, end = (z) => [z, lo + 0.004, -0.004, w - 0.004, 3.6];
  if (!fine) return [end(-0.41), [-0.4, lo - 0.002, 0, w + 0.0015, 3.6], [-0.215, lo - 0.002, 0, w + 0.0015, 3.6], end(-0.205)];
  const rings = [end(-0.41), [-0.405, lo - 0.001, -0.0005, w + 0.001, 3.6]];
  for (let i = 0; i < 9; i++) {
    const z = -0.392 + i * 0.02;
    rings.push([z - 0.0062, lo - 0.0024, 0, w + 0.002, 3.6], [z + 0.0052, lo - 0.0024, 0, w + 0.002, 3.6], [z + 0.0066, lo, -0.0012, w, 3.6], [z + 0.0124, lo, -0.0012, w, 3.6]);
  }
  rings.push([-0.2125, lo - 0.0024, 0, w + 0.002, 3.6], [-0.208, lo - 0.001, -0.0005, w + 0.001, 3.6], end(-0.205));
  return rings;
}

export function buildSPAS12(K, R, parts, look = null) {
  const fine = !K.lod, body = M.steelDark;

  // ---- receiver, its ejection port; the loading housing under its front ----
  if (fine) {
    // (one piece from end to end, or the light would break at each joint; the port's notch is filled fore and aft)
    K.section(R, 'sp_rec', PORT, 0.22, body, { z: -0.026, edge: 0 });
    K.box(R, 0.013, 0.018, 0.056, body, 0.0085, 0.0075, -0.108, 0);
    K.box(R, 0.013, 0.018, 0.088, body, 0.0085, 0.0075, 0.04, 0);
    K.box(R, 0.0006, 0.0176, 0.0756, M.inset, 0.0023, 0.0075, -0.042, 0);                          // the dark inside the port
    K.box(R, 0.0124, 0.0006, 0.0756, M.inset, 0.0082, -0.0013, -0.042, 0);
  } else K.section(R, 'sp_rec_w', RECEIVER, 0.22, body, { z: -0.026 });
  K.shape(R, 'sp_load', [[-0.028, -0.006], [-0.028, -0.024], [-0.036, -0.03, 0.003], [-0.128, -0.03, 0.003], [-0.134, -0.024, 0.003], [-0.134, -0.006]], 0.0294, body, { edge: 0.0016 });
  // the trigger housing, its guard, the trigger and the grip
  K.shape(R, 'sp_lower', [[0.085, -0.004], [0.085, -0.019, 0.004], [0.074, -0.021], [0.034, -0.024], [-0.026, -0.024], [-0.026, -0.004]], 0.0284, M.polymer, { edge: 0.0016 });
  K.shape(R, 'm4_guard', [[-0.021, -0.022], [-0.0275, -0.0485, 0.004], [0.036, -0.046, 0.006], [0.036, -0.03], [0.03, -0.024]], 0.011, M.polymer,
    { edge: 0.0015, holes: [[[-0.019, -0.026], [0.029, -0.026], [0.029, -0.0415, 0.003], [-0.022, -0.0435, 0.002]]] });
  K.shape(R, 'm4_trig', [[-0.002, -0.012], [0.003, -0.012], [0.0042, -0.027, 0.004], [0.0092, -0.0365, 0.002], [0.006, -0.0372], [-0.0012, -0.0275, 0.004]], 0.0055, M.steel, { edge: 0.0008 });
  K.shape(R, 'm4_grip2', [
    [0.030, -0.018], [0.036, -0.04, 0.01], [0.0405, -0.057, 0.006], [0.0445, -0.069, 0.006], [0.05, -0.09, 0.02], [0.058, -0.118, 0.01],
    [0.064, -0.128, 0.004], [0.1, -0.126, 0.006], [0.096, -0.1, 0.03], [0.086, -0.055, 0.02], [0.08, -0.03, 0.006], [0.088, -0.022, 0.003],
    [0.083, -0.016], [0.074, -0.016]
  ], 0.03, M.polymer, { edge: 0.0085, seg: 3 });
  if (fine) {
    K.box(R, 0.021, 0.0028, 0.076, M.inset, 0, -0.0298, -0.081, 0.0006);                            // loading port
    K.box(R, 0.0155, 0.003, 0.05, M.steel, 0, -0.027, -0.074, 0.0006);                              // carrier
    [[0.012, -0.0145], [-0.018, -0.0145]].forEach(([z, y]) => {                                     // housing pins
      K.cylX(R, 0.0036, 0.0036, 0.0292, M.inset, 0, y, z, 14);
      K.cylX(R, 0.0027, 0.0027, 0.0298, M.steel, 0, y, z, 14);
    });
    K.cylX(R, 0.0048, 0.0048, 0.0018, M.steel, 0.0148, -0.0125, 0.045, 14);                         // safety lever (right)
    K.box(R, 0.0024, 0.0052, 0.018, M.steel, 0.0158, -0.0125, 0.039, 0.0008, 0.35);
    K.box(R, 0.0026, 0.01, 0.014, M.steel, -0.0153, -0.0195, -0.05, 0.0008);                        // bolt release (left)
    K.shape(R, 'sp_rib', [[0.07, 0.002, 0.002], [0.07, 0.0125, 0.002], [-0.122, 0.0125, 0.002], [-0.122, 0.002, 0.002]], 0.0012, body, { x: -0.0152, edge: 0.0005, seg: 1 });   // pressed panel (left)
  }

  // ---- the bolt and its cocking handle ----
  const bolt = K.group(R, 'slide', 0.0085, 0.0075, -0.043);
  K.box(bolt, 0.0095, 0.0142, 0.07, fine ? M.steelBright : M.steel, 0, 0, 0, 0.0012);
  K.cylX(bolt, 0.0033, 0.0033, 0.022, M.steel, 0.0125, 0, -0.021, 14);
  K.cylX(bolt, 0.0052, 0.0044, 0.012, M.steel, 0.0245, 0, -0.021, 16);
  if (fine) {
    K.box(bolt, 0.0008, 0.0032, 0.03, M.steel, 0.0049, 0.0035, 0.014, 0.0003);                      // extractor
    K.box(bolt, 0.0004, 0.0012, 0.026, M.inset, 0.0047, -0.0035, 0.016, 0);
  }
  parts.slide = bolt;

  // ---- folding stock: a hinge block, two pierced arms, a stamped butt with its hook ----
  K.box(R, 0.0262, 0.03, 0.013, M.steel, 0, 0.006, 0.0895, 0.002);
  K.cylX(R, 0.0062, 0.0062, 0.041, M.steel, 0, 0.0125, 0.091, 18);
  const arm = [[0.08, 0.0215, 0.007], [0.12, 0.0205, 0.02], [0.322, 0.0125, 0.003], [0.322, -0.0055, 0.003], [0.12, 0.003, 0.02], [0.08, 0.0035, 0.007]];
  const pierced = [0, 1, 2, 3].map((i) => { const z = 0.125 + i * 0.047, y = 0.0118 - i * 0.0019; return [[z, y - 0.0036, 0.0035], [z, y + 0.0036, 0.0035], [z + 0.033, y + 0.0023, 0.0035], [z + 0.033, y - 0.0049, 0.0035]]; });
  [-1, 1].forEach((s) => K.shape(R, 'sp_arm', arm, 0.0032, M.steel, { x: s * 0.0178, edge: 0.0009, holes: fine ? pierced : null }));
  K.shape(R, 'sp_butt', [[0.316, 0.027, 0.004], [0.324, 0.028, 0.003], [0.327, -0.03, 0.03], [0.336, -0.103, 0.004], [0.327, -0.104, 0.003], [0.3165, -0.03, 0.03]], 0.041, M.steel, { edge: 0.0022 });
  K.shape(R, 'sp_buttpad', [[0.3232, 0.024, 0.002], [0.33, 0.0235, 0.004], [0.333, -0.03, 0.03], [0.341, -0.0985, 0.004], [0.3335, -0.1, 0.002], [0.3262, -0.03, 0.03]], 0.035, M.rubber, { edge: 0.0025 });
  K.shape(R, 'sp_brace', [[0.262, 0.0045], [0.272, 0.005], [0.323, -0.062, 0.003], [0.323, -0.077, 0.003]], 0.006, M.steel, { edge: 0.0014 });
  K.cylX(R, 0.0042, 0.0042, 0.036, M.steel, 0, 0.0045, 0.268, 12);
  // the hook that goes round the forearm, folded in below the brace
  K.shape(R, 'sp_hook', [[0.322, -0.084, 0.003], [0.29, -0.085, 0.012], [0.2745, -0.069, 0.012], [0.2765, -0.05, 0.006], [0.2815, -0.05, 0.002], [0.2805, -0.067, 0.01], [0.292, -0.079, 0.01], [0.322, -0.078, 0.002]],
    0.012, M.steel, { edge: 0.0012 });

  // ---- barrel, magazine tube and what joins them ----
  K.lathe(R, 'sp_barrel', [[0, 0], [0.0108, 0], [0.0108, 0.486], [0.0100, 0.488], [0.0092, 0.488], [0.0092, 0.483], [0, 0.483]], M.steelDark, 0, BORE, -0.134, 22);
  K.add(R, Assets.getGeo('sp_bore', () => new THREE.CircleGeometry(0.0091, 16)), M.inset, 0, BORE, -0.6175, 0, Math.PI, 0);
  K.cylZ(R, 0.0122, 0.0122, 0.416, M.steelDark, 0, TUBE, -0.342, 20);
  K.lathe(R, 'sp_cap', [[0, 0], [0.013, 0], [0.0138, 0.002], [0.0138, 0.02], [0.012, 0.025], [0.005, 0.027], [0, 0.027]], M.steel, 0, TUBE, -0.546, 20);
  const band = [[-0.0145, -0.032, 0.011], [0.0145, -0.032, 0.011], [0.0145, 0.0135, 0.009], [0.008, 0.0215, 0.004], [-0.008, 0.0215, 0.004], [-0.0145, 0.0135, 0.009]];
  K.section(R, 'sp_band', band, 0.016, M.steelDark, { z: -0.523, edge: 0.0014 });
  if (fine) {
    K.cylX(R, 0.0034, 0.0034, 0.0312, M.steel, 0, -0.0055, -0.523, 14);
    K.cylX(R, 0.0018, 0.0018, 0.0318, M.inset, 0, -0.0055, -0.523, 6);
    for (let i = 0; i < 12; i++) {                                                                  // the cap's grip flutes
      const a = i * Math.PI / 6;
      K.box(R, 0.0026, 0.0012, 0.014, M.inset, 0.0136 * Math.cos(a), TUBE + 0.0136 * Math.sin(a), -0.557, 0, 0, 0, a + Math.PI / 2);
    }
  }

  // ---- heat shield: pierced sides and top round the barrel, plain between them ----
  const z0 = -0.136, z1 = -0.482, mid = (z0 + z1) / 2, len = z0 - z1;
  const vent = (i, half) => { const z = FIRST - i * PITCH; return [[z - 0.0125, -half, 0.0036], [z + 0.0125, -half, 0.0036], [z + 0.0125, half, 0.0036], [z - 0.0125, half, 0.0036]]; };
  const vents = (half, y) => (fine ? Array.from({ length: SLOTS }, (_, i) => vent(i, half).map(([z, v, r]) => [z, v + y, r])) : null);
  [-1, 1].forEach((s) => {
    K.shape(R, 'sp_shield_s', [[z0, -0.004], [z0, 0.0152], [z1, 0.0152], [z1, -0.004]], 0.0016, M.phosphate, { x: s * 0.0152, edge: 0, holes: vents(0.0042, 0.0076) });
    K.box(R, 0.0116, 0.0015, len, M.phosphate, s * 0.0113, 0.0192, mid, 0, 0, 0, s * -0.853);
  });
  K.shape(R, 'sp_shield_t', [[z0, -0.0078], [z0, 0.0078], [z1, 0.0078], [z1, -0.0078]], 0.0016, M.phosphate, { y: 0.0231, rot: [0, 0, Math.PI / 2], edge: 0, holes: vents(0.0038, 0) });
  if (!fine) for (let i = 0; i < SLOTS; i++) {
    const z = FIRST - i * PITCH;
    [-1, 1].forEach((s) => K.box(R, 0.0008, 0.008, 0.025, M.inset, s * 0.0163, 0.0076, z, 0));
    K.box(R, 0.0074, 0.0008, 0.025, M.inset, 0, 0.0242, z, 0);
  }
  // its collars, front and back
  const collar = [[0.0162, -0.005], [0.0162, 0.0158, 0.001], [0.0083, 0.025, 0.001], [-0.0083, 0.025, 0.001], [-0.0162, 0.0158, 0.001], [-0.0162, -0.005]];
  K.section(R, 'sp_collar', collar, 0.009, M.steelDark, { z: z1, edge: 0.0012 });
  if (fine) K.section(R, 'sp_collar', collar, 0.009, M.steelDark, { z: z0 - 0.004, edge: 0.0012 });

  // ---- the ribbed forend ----
  K.loft(R, 'sp_forend', forend(fine), M.polymer, { n: 36, crease: 35 });

  // ---- sights: the ghost ring on the receiver (or an optic on a short rail there), a fibre blade on a tall ramp ----
  const sight = sightOf('spas12', look), SY = Config.WEAPONS.spas12.sightY;
  if (sight === 'iron') ghostRing(K, R, SY, 0.0262, 0.036);
  else { K.rail(R, 0.13, 0, 0.0345, -0.03, 0.017); mountSight(K, R, 'spas12', sight); }
  frontBlade(K, R, SY, 0.0268, -0.585);
  K.shape(R, 'sp_ramp', [[-0.605, 0.0155], [-0.599, 0.027, 0.002], [-0.571, 0.027, 0.002], [-0.545, 0.0155]], 0.0092, M.steelDark, { edge: 0.0012 });

  parts.mag = null;
  return {
    grips: { right: [0, -0.068, 0.066], left: [0, -0.046, -0.29] },
    muzzleZ: -0.622, muzzleY: BORE, ejector: [0.022, 0.008, -0.03], flashScale: 1.35,
    hands: {
      right: { pose: 'm4R', pos: [0.0353, -0.046, 0.1358], palm: [-0.998, 0, 0.06], fingers: [-0.06, -0.2, -0.98], elbow: [0.0783, -0.0798, 0.4307] },
      left: { pose: 'spas12L', pos: [-0.045, -0.0669, -0.2357], palm: [0.48, 0.85, 0.25], fingers: [0.66, -0.1, -0.74], elbow: [-0.2393, -0.2123, -0.0271] }
    },
    magWell: [0, -0.034, -0.065]
  };
}
