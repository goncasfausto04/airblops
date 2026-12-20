/**
 * M4A1 carbine.
 *
 * A flat-top upper (ejection port with its cover swung open, brass deflector, forward assist, charging
 * handle), a lower with a flared magwell, pins, bolt catch, selector and magazine release, a moulded
 * pistol grip, a slim free-float M-LOK handguard with a full-length top rail, the buffer tube with its
 * castle nut, a carbine stock, back-up sights (up as its iron sights, folded under an optic), an A2 birdcage and a polymer
 * magazine.
 *
 * Builder signature: (K, R, parts, look) -> info; look picks the sight and the magazine (weapons/attachments.js). K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import { Config } from '../../core/config.js';
import { extended, mountForegrip, mountSight, sightOf } from '../attachments.js';
import { M } from '../kit.js';
import { frontPost, peepSight } from '../optics.js';

const SUPPORT = {
  grip: { pose: 'm4GripL', pos: [-0.0139, -0.081, -0.1886], palm: [0.9553, 0, -0.2955], fingers: [-0.2955, 0, -0.9553], elbow: [-0.0831, -0.1533, 0.1154] },
  left: { pose: 'm4L', pos: [-0.0435, -0.0376, -0.2349], palm: [0.48, 0.85, 0.25], fingers: [0.66, -0.1, -0.74], elbow: [-0.2378, -0.183, -0.0263] }
};

export function buildM4(K, R, parts, look = null) {
  const rec = M.alloy, furn = M.polymerTan;
  const fine = !K.lod;

  // ---- upper receiver ----
  K.shape(R, 'm4_upper', [[0.088, -0.003], [0.088, 0.022, 0.003], [0.082, 0.029, 0.002], [-0.128, 0.029, 0.002], [-0.128, -0.003]], 0.0295, rec, { edge: 0.002 });
  K.rail(R, 0.205, 0, 0.0375, -0.022);
  if (fine) {
    // ejection port: the bolt carrier behind it, the cover hanging open below
    K.box(R, 0.0008, 0.0185, 0.058, M.inset, 0.0149, 0.0085, -0.042, 0);
    K.box(R, 0.0008, 0.011, 0.036, M.steel, 0.0152, 0.0095, -0.04, 0.0003);
    K.box(R, 0.0012, 0.0165, 0.058, rec, 0.0178, -0.0095, -0.042, 0.0004, 0, 0, 0.35);
    K.cylZ(R, 0.0016, 0.0016, 0.062, M.steel, 0.0158, -0.0015, -0.042, 8);
    // brass deflector and forward assist
    K.shape(R, 'm4_defl', [[0.002, 0.004], [0.026, 0.004], [0.026, 0.026, 0.003], [0.014, 0.027, 0.006]], 0.008, rec, { x: 0.0162, edge: 0.0018 });
    K.cylZ(R, 0.0078, 0.0078, 0.03, rec, 0.0158, 0.0105, 0.047, 16);
    K.lathe(R, 'm4_fa', [[0, 0], [0.0062, 0], [0.0064, 0.002], [0.0064, 0.009], [0.0052, 0.011], [0, 0.011]], M.steel, 0.0158, 0.0105, 0.072, 14);
    // takedown pins (the rear one in the upper's lug, the front pivot by the magwell)
    [[0.077, -0.009], [-0.106, -0.01]].forEach(([z, y]) => K.cylX(R, 0.0034, 0.0034, 0.0312, M.steel, 0, y, z, 12));
  }
  // charging handle
  const ch = K.group(R, 'charge', 0, 0.025, 0.094);
  K.box(ch, 0.034, 0.0075, 0.011, rec, 0, 0, 0, 0.0015);
  K.box(ch, 0.008, 0.006, 0.03, rec, 0, -0.001, -0.016, 0.001);
  parts.charge = ch;

  // ---- lower receiver ----
  K.shape(R, 'm4_lower', [
    [0.085, -0.003], [0.085, -0.019, 0.004], [0.074, -0.021], [0.034, -0.024], [-0.027, -0.024], [-0.029, -0.026, 0.002],
    [-0.031, -0.058, 0.002], [-0.096, -0.058, 0.002], [-0.094, -0.024, 0.006], [-0.112, -0.016, 0.005], [-0.114, -0.003, 0.002]
  ], 0.0285, rec, { edge: 0.0018 });
  K.shape(R, 'm4_flare', [[-0.0285, -0.051], [-0.0985, -0.051], [-0.1, -0.0615, 0.002], [-0.0275, -0.0615, 0.002]], 0.0315, rec, { edge: 0.0018 });
  K.shape(R, 'm4_guard', [[-0.021, -0.022], [-0.0275, -0.0485, 0.004], [0.036, -0.046, 0.006], [0.036, -0.03], [0.03, -0.024]], 0.011, rec,
    { edge: 0.0015, holes: [[[-0.019, -0.026], [0.029, -0.026], [0.029, -0.0415, 0.003], [-0.022, -0.0435, 0.002]]] });
  K.shape(R, 'm4_trig', [[-0.002, -0.012], [0.003, -0.012], [0.0042, -0.027, 0.004], [0.0092, -0.0365, 0.002], [0.006, -0.0372], [-0.0012, -0.0275, 0.004]], 0.0055, M.steel, { edge: 0.0008 });
  if (fine) {
    K.cylX(R, 0.0055, 0.0055, 0.0315, M.steel, 0, -0.033, -0.022, 14);                       // magazine release (right)
    K.box(R, 0.0032, 0.017, 0.009, M.steel, -0.0156, -0.013, -0.03, 0.0008, 0, 0, 0);      // bolt catch (left)
    K.cylX(R, 0.0052, 0.0052, 0.0018, M.steel, -0.0151, -0.012, 0.049, 14);                 // selector hub and lever (left)
    K.box(R, 0.003, 0.0062, 0.019, M.steel, -0.0163, -0.012, 0.042, 0.001, 0.35, 0, 0);
  }

  // ---- pistol grip ----
  K.shape(R, 'm4_grip2', [
    [0.030, -0.018], [0.036, -0.04, 0.01], [0.0405, -0.057, 0.006], [0.0445, -0.069, 0.006], [0.05, -0.09, 0.02], [0.058, -0.118, 0.01],
    [0.064, -0.128, 0.004], [0.1, -0.126, 0.006], [0.096, -0.1, 0.03], [0.086, -0.055, 0.02], [0.08, -0.03, 0.006], [0.088, -0.022, 0.003],
    [0.083, -0.016], [0.074, -0.016]
  ], 0.03, M.rubber, { edge: 0.0085, seg: 3 });

  // ---- buffer tube and stock ----
  K.cylZ(R, 0.0148, 0.0148, 0.204, M.alloy, 0, 0.006, 0.188, 22);
  if (fine) {
    K.lathe(R, 'm4_nut', [[0, 0], [0.0172, 0], [0.0178, 0.001], [0.0178, 0.0055], [0.0172, 0.0065], [0, 0.0065]], M.steel, 0, 0.006, 0.0975, 22);
    K.box(R, 0.031, 0.034, 0.003, M.steelDark, 0, -0.002, 0.0898, 0.001);                    // end plate
    K.box(R, 0.006, 0.004, 0.15, M.alloy, 0, -0.0098, 0.2, 0.001);                          // the position rib under the tube
  }
  // a collapsible stock slid to its middle notch: a sleeve over the tube (5 cm of tube showing), a cheek
  // riser over it, a diagonal brace down to the toe with a lightening cut, storage tubes along both sides
  K.lathe(R, 'm4_sleeve', [[0, 0], [0.0195, 0], [0.0195, 0.137], [0.0172, 0.142], [0, 0.142]], furn, 0, 0.006, 0.294, 22);
  K.shape(R, 'm4_stock3', [
    [0.168, 0.021, 0.006], [0.235, 0.03, 0.03], [0.294, 0.0365, 0.006], [0.312, 0.0365, 0.004], [0.314, -0.073, 0.006],
    [0.298, -0.08, 0.004], [0.284, -0.07, 0.006], [0.212, -0.018, 0.02], [0.172, -0.01, 0.006]
  ], 0.034, furn, { edge: 0.005, seg: 3, holes: fine ? [[[0.252, -0.019], [0.293, -0.019], [0.293, -0.062], [0.285, -0.062]]] : null });
  [-1, 1].forEach((sx) => K.lathe(R, 'm4_cell', [[0, 0], [0.0092, 0], [0.0092, 0.088], [0.0062, 0.094], [0, 0.095]], furn, sx * 0.0205, 0.0005, 0.298, 14));
  K.shape(R, 'm4_pad2', [[0.311, 0.038], [0.327, 0.037, 0.005], [0.3285, -0.075, 0.005], [0.312, -0.077]], 0.046, M.rubber, { edge: 0.006 });
  if (fine) {
    K.box(R, 0.009, 0.006, 0.026, M.polymer, 0, -0.0145, 0.172, 0.0015, 0.18, 0, 0);       // adjustment lever under the sleeve
    K.cylX(R, 0.0042, 0.0042, 0.04, M.steel, 0, -0.066, 0.303, 10);                          // sling pin
    for (let i = 0; i < 6; i++) K.box(R, 0.0462, 0.0012, 0.0035, M.rubber, 0, 0.026 - i * 0.019, 0.3284, 0);     // pad's ribs
  }

  // ---- free-float handguard with M-LOK slots, top rail ----
  const HG = [[-0.022, 0.023, 0.003], [-0.016, 0.029, 0.002], [0.016, 0.029, 0.002], [0.022, 0.023, 0.003], [0.022, -0.009, 0.005], [0.011, -0.021, 0.004], [-0.011, -0.021, 0.004], [-0.022, -0.009, 0.005]];
  K.section(R, 'm4_hg', HG, 0.275, M.alloy, { z: -0.2675, edge: 0.0015 });
  K.rail(R, 0.272, 0, 0.0375, -0.266);
  if (fine) {
    for (let i = 0; i < 5; i++) {
      const z = -0.165 - i * 0.047;
      [-1, 1].forEach((sx) => {
        K.box(R, 0.0008, 0.0072, 0.032, M.inset, sx * 0.0222, 0.007, z, 0);
        K.box(R, 0.0008, 0.0068, 0.03, M.inset, sx * 0.0166, -0.0152, z, 0, 0, 0, sx * -0.83);
      });
      if (i % 2 === 0) K.box(R, 0.0072, 0.0008, 0.03, M.inset, 0, -0.0212, z, 0);
    }
    K.cylX(R, 0.0055, 0.0055, 0.046, M.steel, 0, 0.004, -0.392, 14);                         // QD sling cup
  }
  // back-up sights, front and rear: up when they are the sight, folded under an optic
  const gun = 'm4a1', sight = sightOf(gun, look);
  if (sight === 'iron') {
    peepSight(K, R, Config.WEAPONS[gun].sightY, 0.0375, 0.06);
    frontPost(K, R, Config.WEAPONS[gun].sightY, 0.0375, -0.385);
  } else if (fine) {
    K.box(R, 0.024, 0.008, 0.024, M.polymer, 0, 0.0415, 0.06, 0.0015);
    K.box(R, 0.02, 0.0035, 0.022, M.polymer, 0, 0.047, 0.062, 0.001);
    K.box(R, 0.024, 0.008, 0.022, M.polymer, 0, 0.0415, -0.385, 0.0015);
    K.box(R, 0.02, 0.0035, 0.02, M.polymer, 0, 0.047, -0.386, 0.001);
  }

  // ---- barrel and muzzle ----
  K.cylZ(R, 0.0088, 0.0088, 0.1, M.steelDark, 0, 0, -0.44, 16);
  K.lathe(R, 'm4_fh2', [[0, 0], [0.0108, 0], [0.0112, 0.003], [0.0112, 0.049], [0.0098, 0.052], [0.0062, 0.052], [0.0062, 0.046], [0, 0.046]], M.steelDark, 0, 0, -0.488, 20);
  if (fine) for (let i = 0; i < 5; i++) {
    const a = Math.PI / 2 + (i - 2) * 0.62;   // the A2's ports, closed underneath
    K.box(R, 0.0026, 0.0018, 0.03, M.inset, Math.cos(a) * 0.0106, Math.sin(a) * 0.0106, -0.522, 0, 0, 0, a + Math.PI / 2);
  }
  const muzzleZ = -0.54;

  // ---- magazine ----
  // (extended: the same magazine drawn out down its length, 30 -> 45 rounds)
  const ext = extended(gun, look), k = ext ? 1.38 : 1, e = ext ? 'x' : '';
  const ky = (pts) => pts.map(([z, y, r]) => (r === undefined ? [z, y < 0 ? y * k : y] : [z, y < 0 ? y * k : y, r]));
  const mag = K.group(R, 'mag', 0, -0.042, -0.059);
  K.shape(mag, `m4_mag2${e}`, ky([
    [0.027, 0.016], [-0.027, 0.016], [-0.03, -0.05, 0.03], [-0.04, -0.11, 0.06], [-0.053, -0.163, 0.004], [-0.008, -0.176, 0.004], [0.004, -0.125, 0.06], [0.017, -0.06, 0.03]
  ]), 0.0225, furn, { edge: 0.0028, seg: 2 });
  K.shape(mag, `m4_floor${e}`, ky([[-0.057, -0.159], [-0.005, -0.172], [-0.002, -0.181, 0.002], [-0.056, -0.169, 0.003]]), 0.0262, furn, { edge: 0.002 });
  if (fine) for (let i = 0; i < 4; i++) K.box(mag, 0.0232, 0.0028, 0.042, furn, 0, (-0.118 - i * 0.012) * k, -0.024 - i * 0.004, 0.001, 0.22);
  mag.userData.extension = [-0.106 * (k - 1), 0];
  parts.mag = mag;

  mountSight(K, R, gun, sight);
  const grip = look?.grip === 'foregrip';
  if (grip) mountForegrip(K, R, -0.021, -0.252);
  return {
    foregrip: SUPPORT.grip,
    grips: { right: [0, -0.068, 0.066], left: grip ? [0, -0.075, -0.252] : [-0.004, -0.03, -0.235] },
    muzzleZ, ejector: [0.018, 0.012, -0.03], flashScale: 1,
    hands: {
      right: { pose: 'm4R', pos: [0.0353, -0.046, 0.1358], palm: [-0.998, 0, 0.06], fingers: [-0.06, -0.2, -0.98], elbow: [0.0783, -0.0798, 0.4307] },
      left: grip ? SUPPORT.grip : SUPPORT.left
    },
    magWell: [0, -0.06, -0.059]
  };
}
