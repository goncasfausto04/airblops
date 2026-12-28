/**
 * Zephyr ion pistol: the zombies loot crate's wonder weapon (never on a wall or in a class; only the
 * admin panel's gun spawner hands it out in free-for-all).
 *
 * A 1950s pulp ray gun of our own design, built round a wind turbine (its name): a fat crimson
 * nacelle with a chrome intake and a fan at the back, brass spears and portholes along its flanks and
 * two tail fins; ahead of it an open cage of chrome rods round a glowing glass ampoule with a brass
 * coil; then an enamelled collar, a stack of ceramic insulators and three chrome claws closing round
 * the spark. A curved arm carries the front from the frame. Keep it unlike Call of Duty's ray gun
 * (no dial on the side, long aerial, row of handles at the back, or black rings round the glass). The
 * user asked for its kind of aim, a ring with a cross seen through a hoop: ours are arched and beaded.
 *
 * Under it, the USP's frame, trigger guard, trigger and grip (the same contact surfaces, so the USP's
 * fitted hands, uspR and uspL, hold it as they hold the USP). The magazine is a power cell with a
 * glowing window.
 *
 * Builder signature: (K, R, parts, look) -> info (see weapons/index.js).
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { GUARD_HOLE, USP_GUARD } from './pistol.js';

/** Bore axis height, the nacelle's back, the collar's back, and the claws' tips. */
const YA = 0.042, BACK = 0.086, COLLAR = -0.1, TIP = -0.206;
/** [the glow, its core, the lit glass of the ampoule]: green, and violet once overhauled (as its bolts are, effects.js). */
const lights = (glow, core, deep) => [new THREE.MeshBasicMaterial({ color: glow, side: THREE.DoubleSide }), new THREE.MeshBasicMaterial({ color: core }),
  new THREE.MeshStandardMaterial({ color: deep, emissive: glow, emissiveIntensity: 0.5, metalness: 0, roughness: 0.12 })];
const GREEN = [0x74ff7c, 0xe4ffe6, 0x2fae55], VIOLET = [0xa566ff, 0xf1e6ff, 0x6a3fc0];
/** Steady lights for the soldiers' copies, and a set of their own for the gun in the hands, which player/ion.js dims and flares. */
const STILL = [lights(...GREEN), lights(...VIOLET)], LIVE = [lights(...GREEN), lights(...VIOLET)];
const CELL = new THREE.MeshBasicMaterial(), BLUR = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });

/** The nacelle's outside, [radius, distance ahead of BACK]. */
const NACELLE = [[0.0252, 0.004], [0.028, 0.012], [0.0303, 0.024], [0.0315, 0.038], [0.0318, 0.05], [0.0312, 0.064], [0.0294, 0.078], [0.0268, 0.09], [0.0244, 0.098]];
const radiusAt = (z) => {
  const d = BACK - z, i = Math.max(1, NACELLE.findIndex((p) => p[1] >= d)), [a, b] = [NACELLE[i - 1], NACELLE[i]];
  return a[0] + (b[0] - a[0]) * (d - a[1]) / (b[1] - a[1]);
};
/** A strip lying on the nacelle from z0 to z1, `h` proud of it in the middle and running out at both ends: [z, radius]. */
function strip(z0, z1, h, n = 8) {
  const out = [], under = [];
  for (let i = 0; i <= n; i++) {
    const z = z0 + (z1 - z0) * i / n, r = radiusAt(z);
    out.push([z, r + h * Math.min(1, 3 * Math.min(i, n - i) / n + 0.15)]);
    under.unshift([z, r - 0.003]);
  }
  return [...out, ...under];
}
/** The coil's brass wire: `turns` round the bore between z0 and z1. */
class Helix extends THREE.Curve {
  constructor(r, z0, z1, turns) { super(); Object.assign(this, { r, z0, z1, turns }); }
  getPoint(t, p = new THREE.Vector3()) {
    const a = 2 * Math.PI * this.turns * t;
    return p.set(Math.cos(a) * this.r, Math.sin(a) * this.r, this.z0 + (this.z1 - this.z0) * t);
  }
}

export function buildZephyr(K, R, parts, look = null) {
  const fine = !K.lod, enamel = M.enamelRed, chrome = M.steelBright, up = look?.mk2 ? 1 : 0, [glow, core, lit] = (fine ? LIVE : STILL)[up];
  /** A soldier's copy keeps only the outline points at `keep`. */
  const some = (pts, keep) => (fine ? pts : keep.map((i) => pts[i]));
  /** A frame standing on the bore, its Y pointing out at `deg` from straight up (toward +X). */
  const spoke = (deg) => { const g = K.group(R, '', 0, YA, 0); g.rotation.z = -deg * Math.PI / 180; return g; };

  // ---- the USP's lower half: frame, guard, trigger, grip (contact surfaces as in weapons/models/pistol.js);
  // ---- ahead of the guard the frame sweeps up into an arm that carries the collar ----
  K.shape(R, 'zep_frame3', [[0.08, -0.0035], [0.078, 0.014, 0.004], [-0.018, 0.016, 0.004], [-0.034, 0.0065, 0.014], [-0.088, 0.0085, 0.012], [-0.1, 0.0195, 0.003],
    [-0.123, 0.0195, 0.002], [-0.119, 0.007, 0.008], [-0.082, -0.01, 0.03], [-0.03, -0.0235, 0.012], [0.03, -0.022], [0.078, -0.022]], 0.02, enamel, { edge: 0.003 });
  K.shape(R, 'zep_cheek', [[0.08, -0.0035], [-0.034, -0.0035, 0.004], [-0.046, -0.012, 0.004], [-0.03, -0.0235], [0.03, -0.022], [0.078, -0.022]], 0.027, M.steelDark, { edge: 0.0025 });
  if (fine) [[0.02, 0.0026], [-0.034, 0.0026]].forEach(([z, r]) => K.cylX(R, r, r, 0.0278, M.brass, 0, -0.0125, z, 16));
  K.shape(R, 'usp_guard4', [...USP_GUARD, [-0.026, -0.054, 0.003], [0.034, -0.051, 0.007], [0.036, -0.018]], 0.0105, chrome, { edge: 0.002, holes: [GUARD_HOLE] });
  K.shape(R, 'usp_trig', [[-0.002, -0.012], [0.003, -0.012], [0.0038, -0.027, 0.004], [0.009, -0.0365, 0.002], [0.0058, -0.037], [-0.0012, -0.0275, 0.004]], 0.0058, M.brass, { edge: 0.0009 });
  K.shape(R, 'usp_grip2', [
    [0.031, -0.021], [0.041, -0.06, 0.02], [0.049, -0.1, 0.02], [0.054, -0.124, 0.004], [0.058, -0.13, 0.003],
    [0.093, -0.125, 0.004], [0.096, -0.119, 0.003], [0.087, -0.08, 0.03], [0.076, -0.036, 0.02], [0.08, -0.019, 0.004], [0.09, -0.01, 0.004], [0.086, -0.0035], [0.07, -0.0035]
  ], 0.0285, enamel, { edge: 0.0075, seg: 3 });
  // dark grip panels, ribbed across
  K.shape(R, 'zep_panel', [[0.044, -0.047, 0.003], [0.077, -0.041, 0.004], [0.0875, -0.1, 0.006], [0.0895, -0.114, 0.004], [0.06, -0.1195, 0.004], [0.053, -0.1, 0.01]], 0.0291, M.rubber, { edge: 0.0014 });
  if (fine) for (let i = 0; i < 9; i++) {
    const y = -0.05 - i * 0.0074, lean = (-y - 0.047) * 0.17;
    K.box(R, 0.0297, 0.0034, 0.027, M.polymer, 0, y, 0.0625 + lean, 0.0008, -0.17);
  }

  // ---- nacelle: chrome intake lip, the enamelled body, a brass ring where the cage starts ----
  K.lathe(R, 'zep_nac3', some(NACELLE, [0, 2, 4, 6, 8]), enamel, 0, YA, BACK, 36);
  K.lathe(R, 'zep_lip3', some([[0.0195, 0.014], [0.0205, 0.004], [0.0218, 0.0004], [0.0236, -0.0008], [0.0254, 0.0012], [0.026, 0.0045], [0.0254, 0.008]], [0, 3, 5, 6]), chrome, 0, YA, BACK, 36);
  K.lathe(R, 'zep_front3', [[0.0252, 0.0955], [0.0262, 0.0965], [0.0262, 0.1], [0.025, 0.1012], [0.0105, 0.1012]], M.brass, 0, YA, BACK, 36);
  // the fan in the intake: a dark well, a ring of light behind the blades, the hub
  K.cylZ(R, 0.0205, 0.0205, 0.001, M.inset, 0, YA, BACK - 0.0125, 28);
  K.lathe(R, 'zep_ring3', [[0.0125, 0], [0.0088, 0]], glow, 0, YA, BACK - 0.0112, 28);
  const blades = fine ? 11 : 6, fan = K.group(R, 'fan', 0, YA, BACK - 0.0068);   // turned by player/ion.js
  for (let i = 0; i < blades; i++) {
    const g = K.group(fan, ''); g.rotation.z = i * 2 * Math.PI / blades;
    K.box(g, 0.0062, 0.0145, 0.0009, chrome, 0, 0.0122, 0, 0.0003, 0, 0.62);
  }
  K.lathe(fan, 'zep_hub3', [[0, -0.0068], [0.003, -0.0058], [0.0054, -0.003], [0.0064, 0.001], [0.0064, 0.006]], M.brass, 0, 0, -0.0002, 20);

  // ---- brass spears and chrome portholes along the flanks, tail fins above them ----
  for (const s of [-1, 1]) {
    K.shape(spoke(s * 72), 'zep_spear', strip(-0.006, 0.076, 0.0016, fine ? 8 : 3), 0.0026, M.brass, { edge: 0.0006 });
    if (fine) K.shape(spoke(s * 113), 'zep_spear', strip(-0.006, 0.076, 0.0016), 0.0026, M.brass, { edge: 0.0006 });
    if (fine) [0, 1, 2].forEach((i) => {
      const z = 0.018 - i * 0.0115, r = radiusAt(z) - 0.0006, k = 0.0042 - i * 0.0005;
      K.cylX(R, k, k, 0.003, chrome, s * r, YA, z, 20);
      K.cylX(R, k * 0.62, k * 0.62, 0.0032, glow, s * r, YA, z, 16);
    });
    const fin = spoke(s * 52);
    K.shape(fin, 'zep_fin3', [[0.018, 0.029], [0.052, 0.0338, 0.02], [0.094, 0.0405, 0.002], [0.089, 0.032, 0.008], [0.076, 0.024]], 0.0034, enamel, { edge: 0.0012 });
    if (fine) K.shape(fin, 'zep_finlip', [[0.0195, 0.0298], [0.052, 0.0344, 0.02], [0.095, 0.0414, 0.001], [0.0945, 0.0397], [0.052, 0.0327, 0.02]], 0.0042, chrome, { edge: 0.0006 });
  }

  // ---- the cage: glowing ampoule, brass coil, glass, four chrome rods ----
  const c0 = BACK - 0.101, cz = (c0 + COLLAR) / 2, len = c0 - COLLAR;
  K.lathe(R, 'zep_amp', [[0.004, 0], [0.0088, 0.006], [0.0112, 0.018], [0.0118, len / 2], [0.0112, len - 0.018], [0.0088, len - 0.006], [0.004, len]], lit, 0, YA, c0, 24);
  K.add(R, Assets.getGeo(`zep_coil${fine ? '' : '_l'}`, () => new THREE.TubeGeometry(new Helix(0.0148, c0 + 0.001, COLLAR - 0.001, 6), fine ? 110 : 30, 0.0014, fine ? 6 : 3)), M.brass, 0, YA, 0);
  if (fine) K.lathe(R, 'zep_glass', [[0.0196, 0], [0.0204, 0.004], [0.0204, len - 0.004], [0.0196, len]], M.lens, 0, YA, c0, 32);
  for (const a of [45, 135, 225, 315]) K.cylZ(spoke(a), 0.0019, 0.0019, len + 0.004, chrome, 0, 0.0232, cz, fine ? 10 : 4);

  // ---- collar, insulators, the claws round the spark ----
  K.lathe(R, 'zep_collar', [[0.0105, -0.0012], [0.025, -0.0012], [0.0262, 0], [0.0262, 0.0035], [0.025, 0.0048]], M.brass, 0, YA, COLLAR, 32);
  K.lathe(R, 'zep_nose', [[0.025, 0.004], [0.0254, 0.01], [0.0246, 0.018], [0.0222, 0.027], [0.0186, 0.034], [0.0165, 0.0365], [0.006, 0.0385]], enamel, 0, YA, COLLAR, 32);
  if (fine) K.lathe(R, 'zep_nosering', [[0.017, 0.0352], [0.0182, 0.0364], [0.0178, 0.0392], [0.0155, 0.0402], [0.006, 0.0402]], chrome, 0, YA, COLLAR, 32);
  K.lathe(R, 'zep_ceramic', some([0.0118, 0.0106, 0.0094].flatMap((r, i) => [[0.0066, i * 0.0072], [r, i * 0.0072 + 0.0018], [r, i * 0.0072 + 0.0042], [0.0066, i * 0.0072 + 0.0066]]), [1, 10, 11]), M.ceramic, 0, YA, COLLAR - 0.04, 24);
  K.lathe(R, 'zep_spike', [[0.0052, 0], [0.0052, 0.007], [0.0022, 0.013], [0.0022, 0.02]], M.brass, 0, YA, COLLAR - 0.061, 14);
  const spark = K.group(R, 'spark', 0, YA, -0.185);
  K.sph(spark, 0.0058, core, 0, 0, 0, 16, 12);
  for (const a of [60, 180, 300]) {
    K.shape(spoke(a), 'zep_claw', [[-0.128, 0.0125], [-0.128, 0.0195, 0.002], [-0.158, 0.0235, 0.02], [-0.186, 0.018, 0.02], [TIP, 0.0062, 0.0008], [-0.1995, 0.006, 0.002], [-0.183, 0.0135, 0.02], [-0.158, 0.0188, 0.02], [-0.14, 0.0125, 0.004]],
      0.0042, chrome, { edge: 0.0012 });
  }

  // ---- sights (plain, so no paint covers them): an arched chrome hoop on the nacelle frames a brass ring on the collar,
  // ---- whose cross meets at a glowing bead on the line of sight ----
  const sy = Config.WEAPONS.zephyr.sightY, sights = K.group(R, ''), fz = COLLAR - 0.011, ring = 0.0074;
  sights.userData.plain = true;
  K.section(sights, 'zep_hoop', [[-0.0148, 0], [0.0148, 0], [0.0132, 0.0245, 0.007], [-0.0132, 0.0245, 0.007]], 0.0034, chrome,
    { y: sy - 0.0145, z: 0.03, edge: 0.0011, holes: [[[-0.0118, 0.0005], [0.0118, 0.0005], [0.0104, 0.0215, 0.0048], [-0.0104, 0.0215, 0.0048]]] });
  K.shape(R, 'zep_sightfin2', [[COLLAR + 0.001, YA + 0.0245], [COLLAR - 0.007, sy - ring - 0.0004, 0.001], [COLLAR - 0.015, sy - ring - 0.0004, 0.002], [COLLAR - 0.034, YA + 0.0175]], 0.0034, enamel, { edge: 0.0008 });
  K.add(sights, Assets.getGeo(`zep_sightring${fine ? '' : '_l'}`, () => new THREE.TorusGeometry(ring, 0.0009, fine ? 8 : 3, fine ? 36 : 8)), M.brass, 0, sy, fz);
  if (fine) {
    K.box(sights, ring * 2, 0.0007, 0.0007, M.brass, 0, sy, fz, 0);
    K.box(sights, 0.0007, ring * 2, 0.0007, M.brass, 0, sy, fz, 0);
    K.sph(sights, 0.0012, M.fiber, 0, sy, fz + 0.0004, 12, 10);
  }

  // ---- magazine: a power cell, a glowing window on each side ----
  const mag = K.group(R, 'mag', 0, -0.038, 0.055);
  K.box(mag, 0.019, 0.095, 0.03, M.steelDark, 0, -0.04, 0.012, 0.002, -0.2);
  if (fine) [-1, 1].forEach((s) => K.box(mag, 0.001, 0.05, 0.012, CELL, s * 0.0096, -0.035, 0.01, 0, -0.2));
  K.shape(mag, 'usp_mbase', [[0.002, -0.088], [0.04, -0.081], [0.043, -0.088, 0.003], [0.04, -0.094, 0.003], [0.004, -0.1, 0.003], [0, -0.094]], 0.026, M.brass, { edge: 0.003 });
  parts.mag = mag;
  if (fine) {
    const blur = K.lathe(R, 'zep_blur', [[0.0195, 0], [0.0068, 0]], BLUR, 0, YA, BACK - 0.0024, 28);   // the blades at speed
    BLUR.color.setHex(up ? 0x5b4a80 : 0x3f7049);
    CELL.color.setHex((up ? VIOLET : GREEN)[0]);
    parts.fan = fan; parts.spark = spark;
    parts.ion = { fan, blades, blur, spark, glow, lit, cell: CELL, glowColor: new THREE.Color((up ? VIOLET : GREEN)[0]) };
  }

  return {
    hold: 'pistol',
    grips: { right: [0, -0.072, 0.058], left: [-0.02, -0.082, 0.056] },
    muzzleZ: TIP - 0.004, muzzleY: YA, ejector: [0.016, 0.02, -0.026], flashScale: 0.62, flash: 'ion',
    hands: {
      right: { pose: 'uspR', pos: [0.0261, -0.0462, 0.1334], palm: [-0.995, 0, -0.1], fingers: [0.1, -0.196, -0.97], elbow: [0.0203, -0.0911, 0.4299] },
      left: { pose: 'uspL', pos: [-0.0571, -0.0603, 0.1066], palm: [0.81, 0.583, -0.064], fingers: [0.235, -0.423, -0.875], elbow: [-0.1944, -0.1502, 0.3578] }
    },
    magWell: [0, -0.12, 0.075]
  };
}
