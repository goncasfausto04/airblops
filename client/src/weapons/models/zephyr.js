/**
 * Zephyr ion pistol: the zombies loot crate's wonder weapon (zombies only, never on a wall).
 *
 * An original design on the USP's lower half: the same frame, trigger guard, trigger and grip
 * (the same outlines and geometry keys, so the USP's fitted hands, uspR and uspL, hold it as they
 * hold the USP). Where the slide was, a pylon carries a small turbofan nacelle: a white cowl with a
 * polished intake lip and a glowing band, a bladed fan silhouetted against the ion glow inside the
 * intake, a spinner, and a glowing exhaust ring round a plug at the back. Behind the nacelle an ion
 * cell glows in three dark bands; the magazine is a power cell with a glowing window.
 *
 * Builder signature: (K, R, parts) -> info (see weapons/index.js).
 */
import * as THREE from 'three';
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { ironSights } from '../optics.js';

/** Bore axis height and the nacelle's rear end; the nacelle runs 0.215 m forward from there. */
const YA = 0.031, Z0 = 0.01, LEN = 0.215;
const paint = new THREE.MeshStandardMaterial({ color: 0xe2e6ea, metalness: 0.12, roughness: 0.38, envMapIntensity: 0.6 });
const glow = new THREE.MeshBasicMaterial({ color: 0x62e6ff, side: THREE.DoubleSide });
const core = new THREE.MeshBasicMaterial({ color: 0x8eeeff });

export function buildZephyr(K, R, parts) {
  const fine = !K.lod;

  // ---- the USP's lower half: frame, guard, trigger, grip (same keys as weapons/models/usp.js) ----
  K.shape(R, 'usp_frame2', [[0.08, -0.0035], [-0.12, -0.0035], [-0.123, -0.019, 0.003], [-0.116, -0.0235, 0.003], [-0.03, -0.0235], [0.03, -0.022], [0.078, -0.022]], 0.027, M.cerakote, { edge: 0.0025 });
  K.shape(R, 'usp_guard2', [[-0.024, -0.022], [-0.034, -0.047, 0.004], [-0.033, -0.0535, 0.003], [-0.026, -0.054, 0.003], [0.034, -0.051, 0.007], [0.036, -0.026]], 0.0105, M.cerakote,
    { edge: 0.002, holes: [[[-0.022, -0.0245], [0.029, -0.0245], [0.029, -0.0455, 0.006], [-0.027, -0.0475, 0.003]]] });
  K.shape(R, 'usp_trig', [[-0.002, -0.012], [0.003, -0.012], [0.0038, -0.027, 0.004], [0.009, -0.0365, 0.002], [0.0058, -0.037], [-0.0012, -0.0275, 0.004]], 0.0058, M.steelBright, { edge: 0.0009 });
  K.cylX(R, 0.0028, 0.0028, 0.03, M.steelDark, 0, -0.012, -0.014, 10);
  K.shape(R, 'usp_grip2', [
    [0.031, -0.021], [0.041, -0.06, 0.02], [0.049, -0.1, 0.02], [0.054, -0.124, 0.004], [0.058, -0.13, 0.003],
    [0.093, -0.125, 0.004], [0.096, -0.119, 0.003], [0.087, -0.08, 0.03], [0.076, -0.036, 0.02], [0.08, -0.019, 0.004], [0.09, -0.01, 0.004], [0.086, -0.0035], [0.07, -0.0035]
  ], 0.0285, M.polymer, { edge: 0.0075, seg: 3 });
  if (fine) K.shape(R, 'usp_gtex2', [[0.046, -0.05], [0.078, -0.045, 0.004], [0.088, -0.1, 0.006], [0.09, -0.112, 0.004], [0.061, -0.117, 0.004], [0.054, -0.1, 0.01]], 0.0296, M.rubber, { edge: 0.0018 });

  // ---- pylon: where the USP's slide was, no wider, so the thumbs along the frame stay clear ----
  K.shape(R, 'zep_pylon', [[0.078, -0.004], [0.078, 0.013, 0.004], [0.05, 0.019, 0.01], [-0.116, 0.019], [-0.124, 0.006, 0.004], [-0.118, -0.004]], 0.022, M.alloy, { edge: 0.002 });

  // ---- nacelle: cowl, intake lip, glowing band; fan, spinner and ion glow in the intake ----
  K.lathe(R, 'zep_cowl', [[0.0125, 0], [0.0175, 0.006], [0.0225, 0.02], [0.0262, 0.05], [0.0278, 0.1], [0.0275, 0.15], [0.0262, 0.19]], paint, 0, YA, Z0, 28);
  K.lathe(R, 'zep_lip', [[0.0262, 0.19], [0.024, 0.208], [0.0215, LEN], [0.0192, 0.211], [0.0186, 0.2], [0.0186, 0.16]], M.stainless, 0, YA, Z0, 28);
  K.lathe(R, 'zep_band', [[0.0268, 0.056], [0.0279, 0.058], [0.0283, 0.066], [0.0281, 0.072], [0.027, 0.074]], glow, 0, YA, Z0, 28);
  K.cylZ(R, 0.0186, 0.0186, 0.002, glow, 0, YA, Z0 - 0.163, 20);
  if (fine) {
    K.lathe(R, 'zep_spin', [[0.0062, 0.166], [0.0056, 0.172], [0.0036, 0.178], [0.0012, 0.1815], [0, 0.182]], M.steelBright, 0, YA, Z0, 16);
    for (let i = 0; i < 12; i++) {
      const hub = K.group(R, '', 0, YA, Z0 - 0.169);
      hub.rotation.z = (i / 12) * Math.PI * 2;
      K.box(hub, 0.0014, 0.0124, 0.0056, M.steelDark, 0, 0.0123, 0, 0.0003, 0, 0.62, 0);
    }
  }
  // the exhaust: a glowing ring round a short plug
  K.lathe(R, 'zep_ring', [[0.0125, 0], [0.0094, 0]], glow, 0, YA, Z0, 24);
  K.lathe(R, 'zep_plug', [[0, -0.011], [0.0032, -0.009], [0.0072, -0.003], [0.0096, 0.004], [0.0096, 0.008]], M.steelDark, 0, YA, Z0, 20);

  // ---- ion cell behind the nacelle: a glowing core in three dark bands, capped at the back ----
  K.cylZ(R, 0.0068, 0.0068, 0.05, core, 0, 0.0255, 0.046, 16);
  [0.026, 0.046, 0.066].forEach((z) => K.cylZ(R, 0.0082, 0.0082, 0.005, M.steelDark, 0, 0.0255, z, 16));
  K.cylZ(R, 0.0082, 0.0074, 0.006, M.steel, 0, 0.0255, 0.0735, 16);

  // ---- sights on the cowl's crown ----
  ironSights(K, R, Config.WEAPONS.zephyr.sightY, 0.0545, -0.03, -0.178, true);

  // ---- magazine: a power cell, a glowing window on each side ----
  const mag = K.group(R, 'mag', 0, -0.038, 0.055);
  K.box(mag, 0.019, 0.095, 0.03, M.steelDark, 0, -0.04, 0.012, 0.002, -0.2);
  if (fine) [-1, 1].forEach((s) => K.box(mag, 0.001, 0.05, 0.012, glow, s * 0.0096, -0.035, 0.01, 0, -0.2));
  K.shape(mag, 'usp_mbase', [[0.002, -0.088], [0.04, -0.081], [0.043, -0.088, 0.003], [0.04, -0.094, 0.003], [0.004, -0.1, 0.003], [0, -0.094]], 0.026, M.polymer, { edge: 0.003 });
  parts.mag = mag;

  return {
    hold: 'pistol',
    grips: { right: [0, -0.072, 0.058], left: [-0.02, -0.082, 0.056] },
    muzzleZ: Z0 - LEN - 0.002, muzzleY: YA, ejector: [0.016, 0.02, -0.026], flashScale: 0,
    hands: {
      right: { pose: 'uspR', pos: [0.0452, -0.0462, 0.1273], palm: [-0.985, 0, 0.174], fingers: [-0.17, -0.196, -0.965], elbow: [0.1201, -0.1017, 0.4125] },
      left: { pose: 'uspL', pos: [-0.065, -0.066, 0.1072], palm: [0.81, 0.583, -0.064], fingers: [0.235, -0.423, -0.875], elbow: [-0.2023, -0.1558, 0.3584] }
    },
    magWell: [0, -0.12, 0.075]
  };
}
