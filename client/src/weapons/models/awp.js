/**
 * AWP bolt-action sniper rifle.
 *
 * A green thumbhole stock in two halves held by screws (the grip joined to the butt by a lower bar, a hook
 * under the butt for the free hand, a wider forend over the bedding), a black cheek piece on its posts and
 * wheel, spacers and a grooved rubber pad, a bipod folded forward under the barrel, a flat-sided phosphated
 * receiver with a round top and an open ejection port on the right, the bolt (`bolt`: a bright body that
 * runs through the port, shroud, a swept handle with its black knob), the alloy trigger guard, a ribbed
 * steel magazine with its release, the fluted barrel and a ported muzzle brake, the rail and the scope (or,
 * as attachments, iron sights or another optic).
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { extended, mountSight, sightOf, sightY } from '../attachments.js';
import { frontPost, peepSight, scope } from '../optics.js';

// The receiver's section (the right half, bottom to top), and the same with the ejection port cut into it.
const SIDE = [[0.0165, -0.017], [0.0165, 0.003], [0.016, 0.0075], [0.0143, 0.0115], [0.0115, 0.0146], [0.0078, 0.0165], [0.004, 0.0172]];
const LEFT = SIDE.map(([x, y]) => [-x, y]).reverse();
const RECEIVER = [...SIDE, ...LEFT];
const PORT = [[0.0165, -0.017], [0.0165, -0.0075], [0.002, -0.0075], [0.002, 0.0128], [0.0132, 0.0128], ...SIDE.slice(4), ...LEFT];
/** The barrel's fluted length: a circle with six shallow scallops. */
const FLUTED = Array.from({ length: 60 }, (_, i) => {
  const a = (i * Math.PI) / 30, r = 0.012 - 0.0021 * Math.sqrt(Math.max(0, Math.cos(6 * a) * 1.25 - 0.25));
  return [r * Math.cos(a), r * Math.sin(a), 0];
});

export function buildAWP(K, R, parts, look = null) {
  const fine = !K.lod, frame = fine ? M.phosphate : M.steelDark;
  // ---- stock: thumbhole butt and grip, forend, cheek piece, pad ----
  K.shape(R, 'awp_stock3', [
    [0.396, 0.021, 0.005], [0.212, 0.0255, 0.02], [0.132, -0.004, 0.03], [0.112, -0.0155, 0.006], [-0.28, -0.016, 0.004],
    [-0.28, -0.05, 0.004], [-0.01, -0.056, 0.006], [0.028, -0.056, 0.004], [0.042, -0.064, 0.012], [0.056, -0.126, 0.008], [0.066, -0.134, 0.006],
    [0.12, -0.13, 0.014], [0.205, -0.1215, 0.012], [0.228, -0.1, 0.014], [0.322, -0.094, 0.014], [0.338, -0.1115, 0.008], [0.396, -0.112]
  ], 0.042, M.odGreen, { edge: 0.0095, seg: 3, holes: [[[0.102, -0.03, 0.01], [0.16, -0.032, 0.03], [0.21, -0.056, 0.016], [0.206, -0.0925, 0.012], [0.122, -0.112, 0.012], [0.1, -0.1, 0.01]]] });
  K.shape(R, 'awp_fe3', [[0.02, -0.0145], [-0.29, -0.0145, 0.004], [-0.304, -0.028, 0.014], [-0.29, -0.0552, 0.012], [0.02, -0.0575]], 0.05, M.odGreen, { edge: 0.012, seg: 4 });
  K.loft(R, 'awp_cheek3', [[0.206, 0.034, 0.044, 0.0125, 2.4], [0.214, 0.0305, 0.0492, 0.0165, 2.6], [0.245, 0.0288, 0.0528, 0.0186, 2.7], [0.345, 0.0282, 0.0506, 0.0186, 2.7], [0.372, 0.0292, 0.0476, 0.0168, 2.6], [0.38, 0.033, 0.0432, 0.0125, 2.4]],
    M.polymer, { n: 28 });
  if (!fine) [0.243, 0.343].forEach((z) => K.cylY(R, 0.0042, 0.0042, 0.016, M.steelDark, 0, 0.0265, z));   // cheek piece posts
  K.loft(R, 'awp_spacer3', [[0.3945, -0.1115, 0.0205, 0.0215, 5], [0.4005, -0.1115, 0.0205, 0.0215, 5]], M.polymer, { n: 36 });
  if (fine) K.loft(R, 'awp_spacer4', [[0.3995, -0.1105, 0.0195, 0.0205, 5], [0.4035, -0.1105, 0.0195, 0.0205, 5]], M.alloy, { n: 36 });
  K.loft(R, 'awp_pad3', [[0.4025, -0.1118, 0.0208, 0.0218, 5], [0.414, -0.1122, 0.0208, 0.0218, 5], [0.419, -0.1108, 0.0194, 0.0206, 4.5], [0.4215, -0.107, 0.0158, 0.017, 4]], M.rubber, { n: 36 });
  if (fine) {
    for (let i = 0; i < 2; i++) K.loft(R, `awp_padrib${i}`, [[0.4055 + i * 0.0044, -0.1126, 0.0216, 0.0226, 5], [0.4077 + i * 0.0044, -0.1126, 0.0216, 0.0226, 5]], M.rubber, { n: 36 });
    [0.243, 0.343].forEach((z) => K.cylY(R, 0.0036, 0.0036, 0.016, M.steel, 0, 0.0265, z, 14));        // cheek piece posts
    K.lathe(R, 'awp_wheel', [[0, 0], [0.0092, 0], [0.0098, 0.0006], [0.0098, 0.0034], [0.0092, 0.004], [0, 0.004]], M.steel, 0, 0.0278, 0.243, 18).rotation.x = -Math.PI / 2;   // and the wheel that sets them
    [-1, 1].forEach((s) => {
      K.box(R, 0.0012, 0.0014, 0.292, M.inset, s * 0.0247, -0.036, -0.135, 0);                        // the seam along the forend
      // the screws through the stock's halves: a dished head with a hex socket
      [[0.0212, -0.0345, 0.045], [0.0212, -0.012, 0.152], [0.0212, -0.02, 0.236], [0.0212, -0.004, 0.37], [0.0212, -0.085, 0.37], [0.0252, -0.028, -0.012], [0.0252, -0.028, -0.262]].forEach(([x, y, z]) => {
        K.cylX(R, 0.0046, 0.0046, 0.0008, M.steelDark, s * (x - 0.0003), y, z, 14);
        K.cylX(R, 0.0022, 0.0022, 0.0008, M.inset, s * (x - 0.0001), y, z, 6);
      });
      K.shape(R, 'awp_panel', [[0.236, -0.04, 0.006], [0.352, -0.034, 0.006], [0.352, -0.066, 0.006], [0.244, -0.07, 0.008]], 0.0008, M.rubber, { x: s * 0.0211, edge: 0 });   // grip panel on the butt
      K.cylX(R, 0.0064, 0.0064, 0.0014, M.steelDark, s * 0.0209, 0.004, 0.268, 18);                   // sling cup
      K.cylX(R, 0.0044, 0.0044, 0.0016, M.inset, s * 0.0209, 0.004, 0.268, 16);
    });
  }
  // the bipod on its block under the forend's front, legs folded forward
  K.section(R, 'awp_spig2', [[-0.0115, -0.064, 0.003], [0.0115, -0.064, 0.003], [0.0135, -0.048], [-0.0135, -0.048]], 0.026, M.steelDark, { z: -0.279, edge: 0.001 });
  K.box(R, 0.042, 0.012, 0.014, M.steelDark, 0, -0.053, -0.301, 0.0025);
  [-1, 1].forEach((s) => {
    const leg = (key, pts, mat, z, seg) => { const m = K.lathe(R, key, pts, mat, s * 0.0165, -0.0475 - (z + 0.301) * 0.04, z, seg); m.rotation.x = 0.04; };
    if (!fine) { leg('awp_legw', [[0, 0], [0.006, 0], [0.005, 0.118], [0.005, 0.178], [0, 0.178]], M.steelDark, -0.302, 8); return; }
    leg('awp_leg', [[0, 0], [0.0062, 0], [0.0068, 0.002], [0.0068, 0.016], [0.0054, 0.019], [0.0054, 0.104], [0.0064, 0.106], [0.0064, 0.116], [0.0054, 0.118], [0, 0.118]], M.steelDark, -0.302, 12);
    leg('awp_leg2', [[0.0038, 0], [0.0038, 0.052]], M.steelBright, -0.418, 12);
    leg('awp_foot', [[0, 0], [0.0046, 0], [0.0066, 0.003], [0.0066, 0.013], [0.0045, 0.016], [0, 0.016]], M.rubber, -0.466, 14);
  });

  // ---- receiver, bolt ----
  if (fine) {
    K.section(R, 'awp_rec_f', RECEIVER, 0.094, frame, { z: -0.1155, edge: 0.0015 });
    K.section(R, 'awp_rec_p', PORT, 0.083, frame, { z: -0.031, edge: 0 });
    K.section(R, 'awp_rec_r', RECEIVER, 0.05, frame, { z: 0.0335, edge: 0.0015 });
    K.section(R, 'awp_tang', [[-0.0165, -0.017], [0.0165, -0.017], [0.0165, -0.0125, 0.001], [-0.0165, -0.0125, 0.001]], 0.06, frame, { z: 0.066, edge: 0.0012 });
    K.box(R, 0.0006, 0.0198, 0.077, M.inset, 0.0022, 0.0026, -0.031, 0);                             // the dark inside the port
    K.box(R, 0.0135, 0.0006, 0.077, M.inset, 0.0088, -0.0073, -0.031, 0);
    K.shape(R, 'awp_safety', [[0.034, -0.001], [0.05, 0.0005, 0.002], [0.05, 0.0055, 0.002], [0.036, 0.0035, 0.002]], 0.0026, M.steel, { x: -0.0172, edge: 0.0005 });
    K.box(R, 0.0022, 0.012, 0.007, M.steelDark, -0.017, -0.006, 0.018, 0.0008);                       // bolt stop
    [-0.135, -0.09].forEach((z) => { K.cylX(R, 0.0032, 0.0032, 0.0333, M.steelDark, 0, -0.008, z, 16); K.cylX(R, 0.0016, 0.0016, 0.0336, M.inset, 0, -0.008, z, 6); });
  } else K.section(R, 'awp_rec_w', RECEIVER, 0.221, frame, { z: -0.052 });
  const bolt = K.group(R, 'bolt', 0, 0, 0.04), bright = fine ? M.steelBright : M.steelDark;
  K.lathe(bolt, 'awp_bolt', fine ? [[0, 0], [0.0122, 0], [0.0128, 0.0008], [0.0128, 0.032], [0.0112, 0.0335], [0.0112, 0.136], [0.0104, 0.137], [0.0104, 0.14], [0.0114, 0.141], [0.0114, 0.147], [0.0108, 0.148], [0, 0.148]]
    : [[0, 0], [0.0128, 0], [0.0128, 0.034]], bright, 0, 0.001, 0.045, 24);
  K.lathe(bolt, 'awp_shroud2', !fine ? [[0, 0], [0.0138, 0.004], [0.0138, 0.021]] : [[0, 0], [0.0052, 0], [0.0052, 0.0016], [0.0108, 0.0016], [0.0132, 0.0046], [0.0138, 0.017], [0.0128, 0.021], [0, 0.021]], M.steelDark, 0, 0.001, 0.0655, 24);
  if (fine) {
    K.cylZ(bolt, 0.0034, 0.0034, 0.002, M.shellRed, 0, 0.001, 0.0652, 12);                            // cocking indicator
    K.box(bolt, 0.0022, 0.0034, 0.03, M.steelDark, 0.0108, 0.0035, -0.082, 0.0006);                   // extractor
    K.lathe(bolt, 'awp_collar', [[0, 0], [0.0064, 0], [0.0064, 0.004], [0, 0.004]], bright, 0.0395, -0.0095, 0.0265, 14).rotation.set(0.25, -Math.PI / 2 - 0.38, 0);
  }
  const arm = K.cylX(bolt, 0.0046, 0.0036, 0.036, bright, 0.031, -0.006, 0.026, 16);
  arm.rotation.z = -Math.PI / 2 - 0.38;
  K.sph(bolt, 0.0098, M.polymer, 0.049, -0.014, 0.027, 18, 14).scale.set(1, 1.05, 1.15);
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
  if (fine) [-1, 1].forEach((s) => [-0.024, 0, 0.024].forEach((z) => K.box(mag, 0.0014, 0.027 + drop, 0.011, M.steelDark, s * 0.0149, -0.0215 - drop / 2, z, 0.0006)));   // pressed ribs
  parts.mag = mag;

  // ---- barrel and muzzle brake ----
  K.lathe(R, 'awp_barrel2', !fine ? [[0.0158, 0], [0.0158, 0.012], [0.0142, 0.02], [0.0117, 0.5]] : [[0, 0], [0.0158, 0], [0.0158, 0.012], [0.0142, 0.02], [0.0132, 0.09], [0.0122, 0.15], [0.0122, 0.158], [0.0098, 0.16]], M.steelDark, 0, 0, -0.16, 24);
  if (fine) {
    K.section(R, 'awp_flutes', FLUTED, 0.262, M.steelDark, { z: -0.448, edge: 0 });
    K.lathe(R, 'awp_barrel3', [[0, 0], [0.0121, 0], [0.0117, 0.085], [0, 0.085]], M.steelDark, 0, 0, -0.578, 24);
  }
  K.lathe(R, 'awp_brake4', !fine ? [[0.0112, -0.006], [0.0152, 0.01], [0.0152, 0.0605], [0, 0.0605]] : [[0, 0], [0.0135, 0], [0.0141, 0.001], [0.0141, 0.007], [0.0128, 0.0078], [0.0128, 0.009], [0.0146, 0.01], [0.0152, 0.012], [0.0152, 0.0575], [0.0136, 0.0605], [0.0062, 0.0605], [0.0062, 0.0575], [0, 0.0575]], M.steelDark, 0, 0, -0.6625, 24);
  if (fine) {
    for (let i = 0; i < 3; i++) [-1, 1].forEach((s) => {
      K.shape(R, 'awp_vent', [[-0.0046, -0.0085, 0.002], [0.0024, -0.0085, 0.002], [0.0046, 0.0085, 0.002], [-0.0024, 0.0085, 0.002]], 0.006, M.inset, { x: s * 0.0126, z: -0.682 - i * 0.0132, edge: 0 });
      K.cylY(R, 0.0018, 0.0018, 0.002, M.inset, s * 0.0045, 0.0142, -0.682 - i * 0.0132, 10);
    });
  }

  K.rail(R, 0.24, 0, 0.0255, -0.045);
  // its scope, or (attachments) iron sights, a peep on the rail and a post on a band round the barrel,
  // or one of the rifles' optics on the rail
  const sight = sightOf('awp', look);
  if (sight === 'scope') scope(K, R, Config.WEAPONS.awp.sightY, -0.055, 0.0255);
  else if (sight !== 'iron') mountSight(K, R, 'awp', sight);
  else {
    const sy = sightY('awp', sight);
    peepSight(K, R, sy, 0.0255, 0.06);
    K.cylZ(R, 0.0132, 0.0132, 0.016, M.steelDark, 0, 0, -0.625, 20);
    frontPost(K, R, sy, 0.011, -0.625, 0.0038);
  }
  return {
    grips: { right: [0, -0.094, 0.076], left: [0, -0.062, -0.17] },
    muzzleZ: -0.725, ejector: [0.02, 0.006, -0.03], flashScale: 1.3,
    hands: {
      right: { pose: 'awpR', pos: [0.0413, -0.074, 0.1538], palm: [-0.998, 0, 0.06], fingers: [-0.06, -0.2, -0.98], elbow: [0.0843, -0.1078, 0.4487] },
      left: { pose: 'awpL', pos: [-0.0457, -0.0779, -0.136], palm: [0.48, 0.85, 0.25], fingers: [0.66, -0.1, -0.74], elbow: [-0.2399, -0.2233, 0.0726] }
    },
    magWell: [0, -0.05, -0.07]
  };
}
