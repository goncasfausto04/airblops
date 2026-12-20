/**
 * MP5K submachine gun.
 *
 * A stamped receiver (arched top, a pressed rib along each side, welded end cap with a sling loop),
 * the cocking tube over the barrel with its handle in the left slot and a hooded front post, a rear drum
 * (or, under an optic, a claw mount with a short rail), the polymer trigger housing with its finger-grooved grip,
 * selector and open trigger guard, the steel magwell with the paddle release, a curved ribbed magazine,
 * the front vertical grip with its hand stop, and a threaded muzzle cap.
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { M } from '../kit.js';
import { Config } from '../../core/config.js';
import { extended, mountSight, sightOf } from '../attachments.js';
import { drumSight, hoodedPost } from '../optics.js';

const loopGeo = () => Assets.getGeo('mp5_loop', () => new THREE.TorusGeometry(0.008, 0.0018, 5, 14));

export function buildMP5(K, R, parts, look = null) {
  const fine = !K.lod;
  // ---- receiver: a stamped tube with an arched top ----
  // The folded shoulders step in under the round spine. The two flats take the optic claws.
  const side = [[0.017, -0.006], [0.0175, 0.013], [0.014, 0.015], [0.014, 0.019],
    [0.015, 0.02], [0.013, 0.024], [0.009, 0.028], [0.0045, 0.0305]];
  const rec = [...side, ...side.slice().reverse().map(([x, y]) => [-x, y])];
  K.section(R, 'mp5_stamping', rec, 0.272, M.steelDark, { z: -0.022, edge: 0.001, seg: 1 });
  K.section(R, 'mp5_cap', [[-0.018, -0.008], [0.018, -0.008], [0.0185, 0.018, 0.004], [0.0115, 0.0318, 0.009], [-0.0115, 0.0318, 0.009], [-0.0185, 0.018, 0.004]], 0.012, M.polymer, { z: 0.118, edge: 0.003, seg: 1 });
  if (fine) {
    for (const sx of [-1, 1]) {
      K.box(R, 0.001, 0.0035, 0.24, M.inset, sx * 0.014, 0.017, -0.021, 0);
      for (const z of [-0.072, 0.03]) {
        K.box(R, 0.004, 0.005, 0.016, M.steelDark, sx * 0.014, 0.022, z, 0.0008);
      }
    }
    for (const z of [0.087, -0.052]) {
      K.cylX(R, 0.004, 0.004, 0.037, M.steel, 0, 0.002, z, 12);
      K.cylX(R, 0.002, 0.002, 0.038, M.inset, 0, 0.002, z, 10);
    }
    K.box(R, 0.0014, 0.011, 0.05, M.inset, 0.0172, 0.006, 0.0, 0.0004);                             // ejection port (right)
    K.add(R, loopGeo(), M.steel, 0, -0.002, 0.13, Math.PI / 2, 0, 0);                                // sling loop on the cap
  }
  // The claw mount replaces the rear drum. The fixed front hood stays below the optics.
  const sight = sightOf('mp5k', look), sy = Config.WEAPONS.mp5k.sightY;
  if (sight === 'iron') drumSight(K, R, sy, 0.029, 0.085);
  else {
    if (fine) [-0.072, 0.03].forEach((z) => [-1, 1].forEach((sx) => K.box(R, 0.004, 0.012, 0.014, M.steelDark, sx * 0.0175, 0.028, z, 0.001)));
    K.rail(R, 0.15, 0, 0.0405, -0.02);
  }

  // ---- cocking tube, handle, front sight; barrel and cap ----
  K.cylZ(R, 0.0108, 0.0108, 0.115, M.steelDark, 0, 0.022, -0.205, 18);
  K.lathe(R, 'mp5_tcap', [[0, 0], [0.0112, 0], [0.0112, 0.006], [0.009, 0.009], [0, 0.009]], M.steelDark, 0, 0.022, -0.262, 18);
  // Short, ribbed cocking paddle angled back toward the shooter, clear of the aperture.
  const handle = parts.charge = K.group(R, 'charge');
  K.shape(handle, 'mp5_paddle', [[-0.184, 0.022], [-0.18, 0.029], [-0.165, 0.028], [-0.165, 0.021]],
    0.021, M.polymer, { x: -0.018, edge: 0.0015, seg: 1 });
  if (fine) {
    K.box(R, 0.0016, 0.004, 0.08, M.inset, -0.0104, 0.024, -0.205, 0);
    for (let i = 0; i < 4; i++) K.box(handle, 0.0015, 0.007, 0.0015, M.inset, -0.028, 0.025, -0.179 + i * 0.0035, 0);
    K.cylZ(R, 0.012, 0.012, 0.008, M.steel, 0, 0.022, -0.16, 20);
  }
  hoodedPost(K, R, sy, -0.25);
  K.cylZ(R, 0.0088, 0.0088, 0.07, M.steel, 0, 0.002, -0.27, 16);
  K.lathe(R, 'mp5_lug2', [[0, 0], [0.0102, 0], [0.0108, 0.002], [0.0108, 0.017], [0.0094, 0.02], [0.0045, 0.02], [0.0045, 0.017], [0, 0.017]], M.steelDark, 0, 0.002, -0.298, 18);

  // ---- front: polymer handguard block, vertical grip with a hand stop ----
  K.shape(R, 'mp5_hg', [[-0.148, 0.012], [-0.25, 0.012, 0.004], [-0.258, -0.004, 0.004], [-0.252, -0.022, 0.006], [-0.17, -0.022, 0.006], [-0.15, -0.012, 0.004]], 0.03, M.polymer, { edge: 0.006, seg: 3 });
  K.lathe(R, 'mp5_vfg', [[0, 0], [0.0128, 0], [0.0142, 0.012], [0.0136, 0.022], [0.0146, 0.034], [0.0138, 0.046], [0.0148, 0.058], [0.014, 0.07], [0.0172, 0.078], [0.0176, 0.086], [0.012, 0.09], [0, 0.09]],
    M.polymer, 0, -0.018, -0.205, 20).rotation.x = -Math.PI / 2;   // the lathe runs along -Z: turn it to hang down

  // ---- trigger housing, grip, guard, trigger, selector ----
  K.shape(R, 'mp5_lower2', [[0.098, -0.003], [0.098, -0.014, 0.004], [0.075, -0.02], [0.034, -0.022], [0.012, -0.026], [-0.03, -0.026], [-0.045, -0.012, 0.006], [-0.048, -0.003]], 0.032, M.polymer, { edge: 0.003 });
  K.shape(R, 'mp5_grip2', [
    [0.03, -0.018], [0.036, -0.036, 0.01], [0.04, -0.05, 0.004], [0.043, -0.06, 0.006], [0.0445, -0.072, 0.004], [0.047, -0.084, 0.006], [0.05, -0.096, 0.004],
    [0.056, -0.115, 0.01], [0.061, -0.127, 0.004], [0.097, -0.123, 0.006], [0.093, -0.1, 0.03], [0.083, -0.05, 0.02], [0.078, -0.025, 0.006], [0.074, -0.016]
  ], 0.03, M.polymer, { edge: 0.0085, seg: 3 });
  K.shape(R, 'mp5_guard', [[-0.032, -0.024], [-0.036, -0.052, 0.006], [0.034, -0.048, 0.008], [0.036, -0.028]], 0.01, M.polymer,
    { edge: 0.0015, holes: [[[-0.027, -0.028], [0.028, -0.028], [0.027, -0.0435, 0.004], [-0.03, -0.046, 0.004]]] });
  K.shape(R, 'mp5_trig', [[-0.002, -0.012], [0.003, -0.012], [0.0042, -0.026, 0.004], [0.0092, -0.0352, 0.002], [0.006, -0.036], [-0.0012, -0.0265, 0.004]], 0.0055, M.steel, { edge: 0.0008 });
  if (fine) {
    K.cylX(R, 0.0062, 0.0062, 0.002, M.steel, -0.0165, -0.008, 0.042, 16);
    K.box(R, 0.0032, 0.0062, 0.022, M.steel, -0.0178, -0.008, 0.034, 0.001, -0.3, 0, 0);
  }

  // ---- magwell and paddle release ----
  K.shape(R, 'mp5_well2', [[-0.046, -0.004], [-0.09, -0.004], [-0.092, -0.048, 0.002], [-0.046, -0.048, 0.002]], 0.027, M.steelDark, { edge: 0.0015, seg: 1 });
  K.shape(R, 'mp5_wlip', [[-0.0455, -0.043], [-0.0925, -0.043], [-0.093, -0.051, 0.0015], [-0.045, -0.051, 0.0015]], 0.029, M.steelDark, { edge: 0.0012, seg: 1 });
  if (fine) K.box(R, 0.016, 0.004, 0.012, M.steel, 0, -0.05, -0.04, 0.001, -0.35, 0, 0);

  // ---- magazine: curved, a pressed rib down each side ----
  // (extended: the same magazine drawn out down its length, 32 -> 45 rounds)
  const ext = extended('mp5k', look), k = ext ? 1.3 : 1, e = ext ? 'x' : '';
  const ky = (pts) => pts.map(([z, y, r]) => (r === undefined ? [z, y < 0 ? y * k : y] : [z, y < 0 ? y * k : y, r]));
  const mag = K.group(R, 'mag', 0, -0.044, -0.068);
  K.shape(mag, `mp5_mag3${e}`, ky([
    [0.016, 0.03], [-0.016, 0.03], [-0.021, -0.05, 0.04], [-0.033, -0.1, 0.05],
    [-0.054, -0.149, 0.003], [-0.025, -0.161, 0.003], [-0.002, -0.11, 0.05], [0.011, -0.054, 0.04]
  ]), 0.02, M.steel, { edge: 0.0016, seg: 1 });
  if (fine) {
    K.shape(mag, `mp5_mrib3${e}`, ky([
      [0.004, -0.012], [-0.006, -0.012], [-0.012, -0.06, 0.04], [-0.023, -0.105, 0.04],
      [-0.039, -0.14, 0.003], [-0.029, -0.144, 0.003], [-0.013, -0.108, 0.04], [-0.002, -0.06, 0.04]
    ]), 0.022, M.steel, { edge: 0.001, seg: 1, curve: 2 });
    // Match the floorplate to the slope of the stretched magazine too.
    K.box(mag, 0.024, 0.006, 0.037, M.polymer, 0, -0.155 * k, -0.0395, 0.0015, Math.atan2(0.012 * k, 0.029));
  }
  mag.userData.extension = [-0.101 * (k - 1), 0];
  parts.mag = mag;
  mountSight(K, R, 'mp5k', sight);
  return {
    grips: { right: [0, -0.066, 0.064], left: [0, -0.06, -0.205] },
    muzzleZ: -0.318, muzzleY: 0.002, ejector: [0.022, 0.008, 0.0], flashScale: 0.85,
    hands: {
      right: { pose: 'mp5R', pos: [0.0353, -0.0495, 0.1328], palm: [-0.998, 0, 0.06], fingers: [-0.06, -0.2, -0.98], elbow: [0.0783, -0.0833, 0.4277] },
      left: { pose: 'mp5L', pos: [-0.0141, -0.058, -0.1415], palm: [0.9553, 0, -0.2955], fingers: [-0.2955, 0, -0.9553], elbow: [-0.1002, -0.1241, 0.1595] }
    },
    magWell: [0, -0.05, -0.068]
  };
}

