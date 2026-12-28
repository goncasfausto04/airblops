/**
 * Zephyr ion pistol: the zombies loot crate's wonder weapon (never on a wall or in a class; only the
 * admin panel's gun spawner hands it out in free-for-all).
 *
 * A pulp-sci-fi ray gun of the 1950s kind (round 41), our own design in candy-apple red enamel and
 * chrome (round 42): a bulbous enamelled body (the frame under it enamelled to match) with a glowing
 * band, two swept fins canted up from its sides, a chrome
 * neck through three cooling rings that shrink toward the front, and a flared emitter bell with a
 * glowing core. Under it, the USP's frame, trigger guard, trigger and grip (the same outlines and
 * geometry keys, so the USP's fitted hands, uspR and uspL, hold it as they hold the USP); a pylon
 * joins the two. The magazine is a power cell with a glowing window.
 *
 * Builder signature: (K, R, parts, look) -> info (see weapons/index.js).
 */
import * as THREE from 'three';
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { ironSights } from '../optics.js';
import { GUARD_HOLE, USP_GUARD } from './pistol.js';

/** Bore axis height; the body's rounded back and the emitter bell's mouth. */
const YA = 0.032, BACK = 0.078, BELL = -0.188;
/** [the glow, its core]: green, and violet once overhauled (as its bolts are, effects.js). */
const lights = (glow, core) => [new THREE.MeshBasicMaterial({ color: glow, side: THREE.DoubleSide }), new THREE.MeshBasicMaterial({ color: core })];
const GREEN = lights(0x74ff7c, 0xe4ffe6), VIOLET = lights(0xa566ff, 0xf1e6ff);

export function buildZephyr(K, R, parts, look = null) {
  const fine = !K.lod, enamel = M.enamelRed, [glow, core] = look?.mk2 ? VIOLET : GREEN;

  // ---- the USP's lower half: frame, guard, trigger, grip (same keys as weapons/models/pistol.js) ----
  K.shape(R, 'usp_frame2', [[0.08, -0.0035], [-0.12, -0.0035], [-0.123, -0.019, 0.003], [-0.116, -0.0235, 0.003], [-0.03, -0.0235], [0.03, -0.022], [0.078, -0.022]], 0.027, enamel, { edge: 0.0025 });
  K.shape(R, 'usp_guard4', [...USP_GUARD, [-0.026, -0.054, 0.003], [0.034, -0.051, 0.007], [0.036, -0.018]], 0.0105, M.stainless, { edge: 0.002, holes: [GUARD_HOLE] });
  K.shape(R, 'usp_trig', [[-0.002, -0.012], [0.003, -0.012], [0.0038, -0.027, 0.004], [0.009, -0.0365, 0.002], [0.0058, -0.037], [-0.0012, -0.0275, 0.004]], 0.0058, M.steelBright, { edge: 0.0009 });
  K.cylX(R, 0.0028, 0.0028, 0.03, M.steelBright, 0, -0.012, -0.014, 10);
  K.shape(R, 'usp_grip2', [
    [0.031, -0.021], [0.041, -0.06, 0.02], [0.049, -0.1, 0.02], [0.054, -0.124, 0.004], [0.058, -0.13, 0.003],
    [0.093, -0.125, 0.004], [0.096, -0.119, 0.003], [0.087, -0.08, 0.03], [0.076, -0.036, 0.02], [0.08, -0.019, 0.004], [0.09, -0.01, 0.004], [0.086, -0.0035], [0.07, -0.0035]
  ], 0.0285, M.polymer, { edge: 0.0075, seg: 3 });
  if (fine) K.shape(R, 'usp_gtex2', [[0.046, -0.05], [0.078, -0.045, 0.004], [0.088, -0.1, 0.006], [0.09, -0.112, 0.004], [0.061, -0.117, 0.004], [0.054, -0.1, 0.01]], 0.0296, M.rubber, { edge: 0.0018 });

  // ---- pylon: where the USP's slide was, no wider, its top inside the body and the neck ----
  K.shape(R, 'zep_pylon2', [[0.078, -0.004], [0.078, 0.014, 0.004], [0.05, 0.02, 0.01], [-0.116, 0.025], [-0.124, 0.012, 0.004], [-0.118, -0.004]], 0.02, enamel, { edge: 0.002 });

  // ---- body: a rounded back swelling to the glowing band, narrowing into the neck ----
  K.lathe(R, 'zep_body', [[0, 0], [0.01, 0.004], [0.017, 0.012], [0.022, 0.024], [0.025, 0.04], [0.026, 0.06], [0.025, 0.08], [0.021, 0.098], [0.0145, 0.11], [0.0104, 0.118]], enamel, 0, YA, BACK, 28);
  K.lathe(R, 'zep_band2', [[0.0255, 0.05], [0.0266, 0.052], [0.0268, 0.064], [0.0257, 0.066]], glow, 0, YA, BACK, 28);
  if (fine) K.lathe(R, 'zep_cap', [[0, -0.0012], [0.006, 0.0004], [0.0092, 0.0036]], M.stainless, 0, YA, BACK, 16);   // chrome cap on the back

  // ---- fins: swept back, canted up and out from the body's sides ----
  [-1, 1].forEach((s) => {
    const g = K.group(R, '', s * 0.019, YA + 0.01, 0);
    g.rotation.z = -s * 1.07;
    K.shape(g, 'zep_fin', [[0.074, 0], [0.026, 0], [0.05, 0.026, 0.003], [0.078, 0.03, 0.003]], 0.0022, M.stainless, { edge: 0.0006 });
  });

  // ---- neck, cooling rings, emitter bell with its glowing core ----
  K.cylZ(R, 0.0104, 0.0104, 0.155, M.stainless, 0, YA, -0.1125, 20);
  [[-0.068, 0.025], [-0.1, 0.022], [-0.132, 0.019]].forEach(([z, r]) => K.cylZ(R, r, r, 0.006, M.steelBright, 0, YA, z, 28));
  K.lathe(R, 'zep_bell', [[0.0104, 0], [0.013, 0.01], [0.018, 0.022], [0.0225, 0.03], [0.0215, 0.033], [0.017, 0.031], [0.0125, 0.024], [0.0105, 0.018]], M.steelBright, 0, YA, BELL, 28);
  K.cylZ(R, 0.0108, 0.0108, 0.002, glow, 0, YA, BELL - 0.019, 20);
  K.sph(R, 0.0072, core, 0, YA, BELL - 0.026, 14, 10);

  // ---- sights: a notch on the body's crown, a post on the bell ----
  ironSights(K, R, Config.WEAPONS.zephyr.sightY, 0.055, 0.02, BELL - 0.028, true);

  // ---- magazine: a power cell, a glowing window on each side ----
  const mag = K.group(R, 'mag', 0, -0.038, 0.055);
  K.box(mag, 0.019, 0.095, 0.03, M.steelDark, 0, -0.04, 0.012, 0.002, -0.2);
  if (fine) [-1, 1].forEach((s) => K.box(mag, 0.001, 0.05, 0.012, glow, s * 0.0096, -0.035, 0.01, 0, -0.2));
  K.shape(mag, 'usp_mbase', [[0.002, -0.088], [0.04, -0.081], [0.043, -0.088, 0.003], [0.04, -0.094, 0.003], [0.004, -0.1, 0.003], [0, -0.094]], 0.026, M.polymer, { edge: 0.003 });
  parts.mag = mag;

  return {
    hold: 'pistol',
    grips: { right: [0, -0.072, 0.058], left: [-0.02, -0.082, 0.056] },
    muzzleZ: BELL - 0.034, muzzleY: YA, ejector: [0.016, 0.02, -0.026], flashScale: 0,
    hands: {
      right: { pose: 'uspR', pos: [0.0261, -0.0462, 0.1334], palm: [-0.995, 0, -0.1], fingers: [0.1, -0.196, -0.97], elbow: [0.0203, -0.0911, 0.4299] },
      left: { pose: 'uspL', pos: [-0.0571, -0.0603, 0.1066], palm: [0.81, 0.583, -0.064], fingers: [0.235, -0.423, -0.875], elbow: [-0.1944, -0.1502, 0.3578] }
    },
    magWell: [0, -0.12, 0.075]
  };
}
