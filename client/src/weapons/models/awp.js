/**
 * AWP bolt-action sniper rifle.
 *
 * A green thumbhole stock (the grip joined to the butt by a lower bar, a wider forend over the
 * bedding, an adjustable black cheek piece, spacer and rubber pad, sling studs, the bipod spigot), a
 * flat-sided receiver with a round top and the ejection port on the right, the bolt (`bolt`: body,
 * shroud, a swept handle with its black knob), the alloy trigger guard, a flush steel magazine with
 * its release, the tapered heavy barrel and a ported muzzle brake, the rail and the scope (or, as attachments, iron sights or
 * another optic).
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { extended, mountSight, sightOf, sightY } from '../attachments.js';
import { frontPost, peepSight, scope } from '../optics.js';

export function buildAWP(K, R, parts, look = null) {
  const fine = !K.lod;
  // ---- stock: thumbhole butt and grip, forend, cheek piece, pad ----
  K.shape(R, 'awp_stock2', [
    [0.398, 0.03, 0.005], [0.205, 0.034, 0.02], [0.132, -0.004, 0.02], [0.112, -0.0155, 0.006], [-0.25, -0.016, 0.004],
    [-0.25, -0.054, 0.004], [-0.01, -0.056, 0.006], [0.028, -0.056, 0.004], [0.042, -0.064, 0.012], [0.056, -0.126, 0.008], [0.066, -0.134, 0.006],
    [0.12, -0.13, 0.014], [0.385, -0.108, 0.006], [0.398, -0.106]
  ], 0.042, M.odGreen, { edge: 0.0095, seg: 3, holes: [[[0.102, -0.03, 0.01], [0.16, -0.032, 0.03], [0.245, -0.07, 0.012], [0.25, -0.088, 0.008], [0.122, -0.112, 0.012], [0.1, -0.1, 0.01]]] });
  K.shape(R, 'awp_fe', [[0.02, -0.0145], [-0.255, -0.0145, 0.004], [-0.266, -0.03, 0.012], [-0.256, -0.0555, 0.006], [0.02, -0.0575]], 0.05, M.odGreen, { edge: 0.012, seg: 3 });
  K.shape(R, 'awp_cheek2', [[0.205, 0.036], [0.382, 0.032], [0.386, 0.046, 0.005], [0.226, 0.053, 0.01], [0.2, 0.044, 0.006]], 0.036, M.polymer, { edge: 0.007, seg: 2 });
  K.shape(R, 'awp_spacer', [[0.397, 0.031], [0.405, 0.031], [0.405, -0.107], [0.397, -0.107]], 0.043, M.polymer, { edge: 0.003 });
  K.shape(R, 'awp_pad', [[0.404, 0.031], [0.416, 0.031, 0.004], [0.419, -0.108, 0.004], [0.404, -0.108]], 0.044, M.rubber, { edge: 0.005 });
  if (fine) {
    [0.24, 0.35].forEach((z) => K.cylY(R, 0.003, 0.003, 0.012, M.steel, 0, 0.032, z, 8));             // cheek piece posts
    [-1, 1].forEach((s) => K.box(R, 0.0012, 0.004, 0.25, M.inset, s * 0.025, -0.036, -0.12, 0));      // forend bedding seam
    K.cylY(R, 0.0045, 0.0045, 0.008, M.steelDark, 0, -0.06, -0.2, 10);                               // sling studs
    K.cylX(R, 0.0042, 0.0042, 0.044, M.steelDark, 0, -0.1, 0.34, 10);
  }
  K.section(R, 'awp_spig', [[-0.01, -0.06, 0.003], [0.01, -0.06, 0.003], [0.01, -0.05], [-0.01, -0.05]], 0.03, M.steelDark, { z: -0.232, edge: 0.001 });   // bipod spigot

  // ---- receiver, bolt ----
  K.section(R, 'awp_rec', [[-0.0165, -0.017], [0.0165, -0.017], [0.0165, 0.004], [0.0165, 0.0172, 0.0155], [-0.0165, 0.0172, 0.0155], [-0.0165, 0.004]], 0.235, M.steelDark, { z: -0.045, edge: 0.0015 });
  if (fine) {
    K.box(R, 0.002, 0.014, 0.062, M.inset, 0.0157, 0.004, -0.035, 0.0005);                            // ejection port
    K.box(R, 0.0022, 0.0055, 0.012, M.steel, -0.0166, 0.0, 0.058, 0.0008);                           // safety
  }
  const bolt = K.group(R, 'bolt', 0, 0, 0.04);
  K.cylZ(bolt, 0.0128, 0.0128, 0.05, M.steelBright, 0, 0.001, 0.02, 18);
  K.lathe(bolt, 'awp_shroud', [[0, 0], [0.0118, 0], [0.0136, 0.003], [0.0138, 0.016], [0.0128, 0.02], [0, 0.02]], M.steelDark, 0, 0.001, 0.064, 18);
  const arm = K.cylX(bolt, 0.0044, 0.0036, 0.036, M.steelBright, 0.031, -0.006, 0.026, 12);
  arm.rotation.z = -Math.PI / 2 - 0.38;
  K.sph(bolt, 0.0098, M.polymer, 0.049, -0.014, 0.027, 14, 12).scale.set(1, 1.05, 1.15);
  parts.bolt = bolt;

  // ---- trigger guard, trigger, magazine ----
  K.shape(R, 'awp_guard', [[-0.02, -0.054], [-0.026, -0.076, 0.006], [0.03, -0.08, 0.008], [0.044, -0.062, 0.004]], 0.013, M.alloy,
    { edge: 0.002, holes: [[[-0.016, -0.057], [0.036, -0.057], [0.032, -0.0725, 0.005], [-0.02, -0.0725, 0.004]]] });
  K.shape(R, 'awp_trig', [[-0.002, -0.052], [0.003, -0.052], [0.004, -0.064, 0.003], [0.0085, -0.0715, 0.002], [0.0055, -0.072], [-0.0012, -0.065, 0.003]], 0.006, M.steel, { z: 0.014, edge: 0.0008 });
  if (fine) K.box(R, 0.012, 0.004, 0.01, M.alloy, 0, -0.059, -0.024, 0.0012, 0.3);                     // magazine release
  const drop = extended('awp', look) ? 0.026 : 0;   // extended: 5 -> 8 rounds, the box longer down
  const mag = K.group(R, 'mag', 0, -0.05, -0.07);
  K.box(mag, 0.03, 0.062 + drop, 0.084, M.steelDark, 0, -0.022 - drop / 2, 0, 0.003);
  K.shape(mag, 'awp_mbase', [[0.044, -0.05], [-0.044, -0.05], [-0.046, -0.058, 0.003], [0.046, -0.058, 0.003]], 0.034, M.polymer, { y: -drop, edge: 0.002 });
  mag.userData.extension = [-drop, 0];
  parts.mag = mag;

  // ---- barrel and muzzle brake ----
  K.cylZ(R, 0.0135, 0.0112, 0.5, M.steelDark, 0, 0, -0.413, 20);
  K.lathe(R, 'awp_brake2', [[0, 0], [0.0145, 0], [0.0152, 0.004], [0.0152, 0.056], [0.0138, 0.06], [0.0062, 0.06], [0.0062, 0.057], [0, 0.057]], M.steelDark, 0, 0, -0.663, 20);
  if (fine) for (let i = 0; i < 3; i++) [-1, 1].forEach((s) => K.box(R, 0.0036, 0.016, 0.0085, M.inset, s * 0.0138, 0, -0.677 - i * 0.0145, 0.0008));

  K.rail(R, 0.24, 0, 0.0255, -0.045);
  // its scope, or (attachments) iron sights, a peep on the rail and a post on a band round the barrel,
  // or one of the rifles' optics on the rail
  const sight = sightOf('awp', look);
  if (sight === 'scope') scope(K, R, Config.WEAPONS.awp.sightY, -0.055, 0.0255);
  else if (sight !== 'iron') mountSight(K, R, 'awp', sight);
  else {
    const sy = sightY('awp', sight);
    peepSight(K, R, sy, 0.0255, 0.06);
    K.cylZ(R, 0.0128, 0.0128, 0.016, M.steelDark, 0, 0, -0.625, 18);
    frontPost(K, R, sy, 0.011, -0.625, 0.0038);
  }
  return {
    grips: { right: [0, -0.094, 0.076], left: [0, -0.062, -0.17] },
    muzzleZ: -0.725, ejector: [0.02, 0.012, 0.02], flashScale: 1.3,
    hands: {
      right: { pose: 'awpR', pos: [0.0413, -0.074, 0.1538], palm: [-0.998, 0, 0.06], fingers: [-0.06, -0.2, -0.98], elbow: [0.0843, -0.1078, 0.4487] },
      left: { pose: 'awpL', pos: [-0.0457, -0.0779, -0.136], palm: [0.48, 0.85, 0.25], fingers: [0.66, -0.1, -0.74], elbow: [-0.2399, -0.2233, 0.0726] }
    },
    magWell: [0, -0.05, -0.07]
  };
}
