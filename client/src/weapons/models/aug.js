/**
 * AUG-style bullpup rifle.
 *
 * A one-piece moulded stock in olive green running from the trigger guard to the butt, with the
 * magazine behind the pistol grip and the ejection port by the shooter's cheek; the large guard
 * that closes round the whole firing hand; the cross-bolt safety above the grip; an aluminium
 * receiver on top with a short rail carrying the irons (folded under an optic); the charging handle
 * in its slot on the left; the barrel forward of the receiver with its ribbed collar, the gas cylinder
 * on the right and the folding vertical foregrip; a three-prong flash hider; a curved polymer magazine.
 *
 * Its pistol grip and trigger are the M4's outlines and its foregrip the MP5K's (same geometry keys):
 * the hands were fitted to them (fit-hand), so a change there means fitting again.
 *
 * Builder signature: (K, R, parts, look) -> info; look picks the sight and the magazine (weapons/attachments.js).
 * K = kit (weapons/kit.js), R = root group, parts = named animated sub-groups. See weapons/index.js
 * for the coordinate system and the info object.
 */
import { Config } from '../../core/config.js';
import { extended, mountSight, sightOf } from '../attachments.js';
import { M } from '../kit.js';
import { frontPost, peepSight } from '../optics.js';

export function buildAUG(K, R, parts, look = null) {
  const furn = M.odGreen, rec = M.alloy;
  const fine = !K.lod;
  const gun = 'aug', sight = sightOf(gun, look);

  // ---- stock: one moulding from the guard to the butt, slim over the grip (the firing hand's palm
  // rides up its side) with a scoop behind it for the web of the hand, full width from the magazine back ----
  K.shape(R, 'aug_stock', [
    [0.16, 0.008, 0.004], [0.205, 0.008, 0.004], [0.24, 0.03, 0.014], [0.352, 0.033, 0.006], [0.362, 0.027, 0.003],
    [0.364, -0.092, 0.004], [0.352, -0.098, 0.006], [0.3, -0.084, 0.03], [0.2, -0.05, 0.02], [0.166, -0.044, 0.004], [0.16, -0.038, 0.004]
  ], 0.054, furn, { edge: 0.009, seg: 3 });
  K.shape(R, 'aug_front', [
    [-0.08, 0.008, 0.006], [0.168, 0.008], [0.168, -0.038], [0.14, -0.036], [0.138, -0.01, 0.006], [0.094, -0.008, 0.008], [0.082, -0.028, 0.004], [0.03, -0.028, 0.004], [-0.06, -0.03, 0.008], [-0.084, -0.012, 0.008]
  ], 0.032, furn, { edge: 0.006, seg: 3 });
  // the cheek's flats either side of the receiver's back end, and the butt plate
  K.shape(R, 'aug_pad', [[0.362, 0.031], [0.372, 0.03, 0.003], [0.374, -0.094, 0.003], [0.362, -0.097]], 0.056, M.rubber, { edge: 0.005 });
  if (fine) {
    // ejection port on the right, by the cheek, its blanking cover on the left
    K.box(R, 0.0008, 0.014, 0.05, M.inset, 0.0271, -0.006, 0.19, 0);
    K.box(R, 0.0012, 0.016, 0.054, furn, -0.0272, -0.006, 0.19, 0.001);
    // cross-bolt safety through the stock above the grip, the magazine release behind the well
    K.cylX(R, 0.0052, 0.0052, 0.038, M.polymer, 0, -0.012, 0.038, 14);
    K.box(R, 0.014, 0.008, 0.01, M.polymer, 0, -0.047, 0.212, 0.0015, 0.4, 0, 0);
    // sling loops at the butt and at the front of the stock
    K.box(R, 0.058, 0.006, 0.016, M.steelDark, 0, -0.08, 0.33, 0.0015);
    K.box(R, 0.036, 0.006, 0.012, M.steelDark, 0, -0.004, -0.07, 0.0015);
  }

  // ---- the guard round the firing hand, grip and trigger ----
  K.shape(R, 'aug_guard', [
    [-0.074, -0.02], [-0.076, -0.06, 0.02], [-0.064, -0.112, 0.02], [-0.032, -0.138, 0.012], [0.07, -0.138, 0.008], [0.074, -0.124, 0.006],
    [0.056, -0.124], [-0.026, -0.126, 0.012], [-0.05, -0.108, 0.016], [-0.06, -0.06, 0.016], [-0.056, -0.02]
  ], 0.014, furn, { edge: 0.004, seg: 2 });
  K.shape(R, 'm4_grip2', [
    [0.030, -0.018], [0.036, -0.04, 0.01], [0.0405, -0.057, 0.006], [0.0445, -0.069, 0.006], [0.05, -0.09, 0.02], [0.058, -0.118, 0.01],
    [0.064, -0.128, 0.004], [0.1, -0.126, 0.006], [0.096, -0.1, 0.03], [0.086, -0.055, 0.02], [0.08, -0.03, 0.006], [0.088, -0.022, 0.003],
    [0.083, -0.016], [0.074, -0.016]
  ], 0.03, furn, { edge: 0.0085, seg: 3 });
  K.shape(R, 'm4_trig', [[-0.002, -0.012], [0.003, -0.012], [0.0042, -0.027, 0.004], [0.0092, -0.0365, 0.002], [0.006, -0.0372], [-0.0012, -0.0275, 0.004]], 0.0055, M.steel, { edge: 0.0008 });

  // ---- receiver on top, its rail, the charging handle ----
  K.section(R, 'aug_rec', [[-0.021, -0.008], [0.021, -0.008], [0.023, 0.022, 0.004], [0.017, 0.0305, 0.004], [-0.017, 0.0305, 0.004], [-0.023, 0.022, 0.004]],
    0.37, rec, { z: 0.03, edge: 0.0015 });
  K.rail(R, 0.25, 0, 0.0375, -0.02);
  if (fine) K.box(R, 0.0016, 0.004, 0.11, M.inset, -0.0232, 0.012, -0.09, 0);                     // the handle's slot (left)
  const ch = K.group(R, 'charge', -0.024, 0.012, -0.14);
  K.box(ch, 0.006, 0.006, 0.012, rec, -0.002, 0, 0, 0.001);
  K.cylX(ch, 0.0058, 0.0058, 0.012, M.polymer, -0.011, 0, 0, 12);
  parts.charge = ch;
  if (sight === 'iron') {
    peepSight(K, R, Config.WEAPONS[gun].sightY, 0.0375, 0.07);
    frontPost(K, R, Config.WEAPONS[gun].sightY, 0.0375, -0.135);
  } else if (fine) {
    K.box(R, 0.024, 0.008, 0.024, M.polymer, 0, 0.0415, 0.07, 0.0015);
    K.box(R, 0.02, 0.0035, 0.022, M.polymer, 0, 0.047, 0.072, 0.001);
    K.box(R, 0.024, 0.008, 0.022, M.polymer, 0, 0.0415, -0.135, 0.0015);
    K.box(R, 0.02, 0.0035, 0.02, M.polymer, 0, 0.047, -0.136, 0.001);
  }

  // ---- barrel: ribbed collar, gas cylinder, foregrip, flash hider ----
  K.lathe(R, 'aug_collar', [[0, 0], [0.021, 0], [0.0225, 0.003], [0.0225, 0.012], [0.019, 0.016], [0.019, 0.024], [0.0225, 0.026], [0.0225, 0.03], [0.016, 0.034], [0, 0.034]],
    M.steelDark, 0, 0.002, -0.155, 22);
  K.cylZ(R, 0.0105, 0.0105, 0.21, M.steelDark, 0, 0, -0.3, 16);
  K.cylZ(R, 0.0062, 0.0062, 0.09, M.steelDark, 0.011, 0.009, -0.24, 12);                         // gas cylinder (right)
  K.box(R, 0.034, 0.022, 0.026, M.steelDark, 0.002, 0.002, -0.29, 0.003);                       // gas block
  if (fine) K.cylX(R, 0.004, 0.004, 0.02, M.steel, 0.012, 0.012, -0.3, 10);                       // gas regulator
  K.box(R, 0.018, 0.016, 0.03, M.steelDark, 0, -0.013, -0.238, 0.002);                           // the foregrip's hinge
  K.lathe(R, 'mp5_vfg', [[0, 0], [0.0128, 0], [0.0142, 0.012], [0.0136, 0.022], [0.0146, 0.034], [0.0138, 0.046], [0.0148, 0.058], [0.014, 0.07], [0.0172, 0.078], [0.0176, 0.086], [0.012, 0.09], [0, 0.09]],
    furn, 0, -0.018, -0.238, 20).rotation.x = -Math.PI / 2;   // the lathe runs along -Z: turn it to hang down
  K.lathe(R, 'aug_fh', [[0, 0], [0.0122, 0], [0.0126, 0.004], [0.0126, 0.044], [0.0106, 0.048], [0.0064, 0.048], [0.0064, 0.042], [0, 0.042]], M.steelDark, 0, 0, -0.402, 20);
  if (fine) for (let i = 0; i < 3; i++) {
    const a = Math.PI / 2 + i * (Math.PI * 2 / 3);   // three slots between the prongs
    K.box(R, 0.0034, 0.0022, 0.03, M.inset, Math.cos(a) * 0.0122, Math.sin(a) * 0.0122, -0.432, 0, 0, 0, a + Math.PI / 2);
  }
  const muzzleZ = -0.45;

  // ---- magazine behind the grip ----
  // (extended: the same magazine drawn out down its length, 30 -> 42 rounds)
  const ext = extended(gun, look), k = ext ? 1.3 : 1, e = ext ? 'x' : '';
  const ky = (pts) => pts.map(([z, y, r]) => (r === undefined ? [z, y < 0 ? y * k : y] : [z, y < 0 ? y * k : y, r]));
  const mag = K.group(R, 'mag', 0, -0.03, 0.172);
  K.shape(mag, `aug_mag${e}`, ky([
    [0.03, 0.02], [-0.03, 0.02], [-0.033, -0.05, 0.03], [-0.044, -0.11, 0.06], [-0.058, -0.158, 0.004], [-0.01, -0.172, 0.004], [0.004, -0.122, 0.06], [0.019, -0.058, 0.03]
  ]), 0.0225, M.polymer, { edge: 0.0028, seg: 2 });
  K.shape(mag, `aug_floor${e}`, ky([[-0.062, -0.154], [-0.007, -0.168], [-0.004, -0.177, 0.002], [-0.061, -0.164, 0.003]]), 0.026, M.polymer, { edge: 0.002 });
  if (fine) for (let i = 0; i < 3; i++) K.box(mag, 0.0232, 0.0028, 0.04, M.polymer, 0, (-0.08 - i * 0.016) * k, -0.022 - i * 0.006, 0.001, 0.22);
  mag.userData.extension = [-0.17 * (k - 1), 0];
  parts.mag = mag;

  mountSight(K, R, gun, sight);
  return {
    grips: { right: [0, -0.068, 0.066], left: [0, -0.06, -0.238] },
    muzzleZ, ejector: [0.028, -0.004, 0.19], flashScale: 0.95, hold: 'bullpup',
    hands: {
      right: { pose: 'augR', pos: [0.0353, -0.046, 0.1358], palm: [-0.998, 0, 0.06], fingers: [-0.06, -0.2, -0.98], elbow: [0.0783, -0.0798, 0.4307] },
      left: { pose: 'augL', pos: [-0.0132, -0.058, -0.1748], palm: [0.9553, 0, -0.2955], fingers: [-0.2955, 0, -0.9553], elbow: [-0.0993, -0.1241, 0.1342] }
    },
    magWell: [0, -0.05, 0.172]
  };
}
