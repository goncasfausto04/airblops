/**
 * M870 pump-action shotgun.
 *
 * A steel receiver with a rounded top (the ejection port with the bolt on the right, the loading port
 * and carrier underneath), the trigger group with its guard, crossbolt safety and action release, a
 * polymer stock with a pistol-grip wrist and a rubber pad, a side saddle of four shells on the left,
 * the barrel with a ghost-ring rear and a fibre front sight, the magazine tube with its clamp and cap,
 * and a ribbed pump on twin action bars (`pump`).
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { Config } from '../../core/config.js';
import { M } from '../kit.js';
import { mountSight, sightOf } from '../attachments.js';
import { frontBlade, ghostRing } from '../optics.js';

const boreGeo = () => Assets.getGeo('sg_bore', () => new THREE.CircleGeometry(0.0092, 16));

/** The pump's profile (radius, distance back from its front face): six grooves round a rounded tube. */
function pumpProfile() {
  const pts = [[0, 0], [0.0165, 0], [0.0205, 0.004], [0.0216, 0.012]];
  for (let i = 0; i < 6; i++) {
    const z = 0.03 + i * 0.022;
    pts.push([0.0216, z - 0.006], [0.0196, z - 0.003], [0.0196, z + 0.003], [0.0216, z + 0.006]);
  }
  pts.push([0.0216, 0.158], [0.0205, 0.166], [0.0165, 0.17], [0, 0.17]);
  return pts;
}

export function buildM870(K, R, parts, look = null) {
  const fine = !K.lod;
  // ---- receiver and trigger group ----
  K.section(R, 'sg_rec2', [[-0.0155, -0.03], [0.0155, -0.03], [0.0155, 0.013, 0.004], [0.009, 0.026, 0.01], [-0.009, 0.026, 0.01], [-0.0155, 0.013, 0.004]], 0.212, M.steelDark, { z: -0.03, edge: 0.0018 });
  K.shape(R, 'sg_tg', [[0.064, -0.028], [0.064, -0.035, 0.003], [0.05, -0.038, 0.003], [-0.034, -0.038, 0.003], [-0.04, -0.028]], 0.025, M.alloy, { edge: 0.0018 });
  K.shape(R, 'sg_guard', [[-0.03, -0.036], [-0.036, -0.055, 0.006], [0.044, -0.059, 0.008], [0.06, -0.037, 0.006]], 0.011, M.alloy,
    { edge: 0.002, holes: [[[-0.024, -0.0385], [0.052, -0.0385], [0.046, -0.0515, 0.006], [-0.028, -0.0505, 0.004]]] });
  K.shape(R, 'sg_trig', [[-0.002, -0.034], [0.003, -0.034], [0.0042, -0.045, 0.003], [0.0085, -0.0525, 0.002], [0.0055, -0.053], [-0.0012, -0.0455, 0.003]], 0.006, M.steel, { z: 0.02, edge: 0.0008 });
  K.cylX(R, 0.0034, 0.0034, 0.027, M.steel, 0, -0.033, 0.048, 12);                                  // crossbolt safety
  if (fine) {
    K.box(R, 0.0028, 0.03, 0.075, M.inset, 0.0152, 0.0, -0.035, 0.0006);                            // ejection port
    K.box(R, 0.0036, 0.016, 0.05, M.steel, 0.0142, 0.004, -0.026, 0.0008);                          // bolt in the port
    K.box(R, 0.022, 0.0028, 0.08, M.inset, 0, -0.0298, -0.08, 0.0006);                              // loading port
    K.box(R, 0.016, 0.003, 0.05, M.steel, 0, -0.027, -0.072, 0.0006);                               // carrier
    K.box(R, 0.0024, 0.012, 0.006, M.steel, -0.0166, -0.034, -0.026, 0.0006, 0, 0, 0.2);            // action release
    [0.03, -0.018].forEach((z) => K.cylX(R, 0.0026, 0.0026, 0.0318, M.steel, 0, -0.022, z, 10)); // trigger plate pins
  }

  // ---- stock with a pistol-grip wrist, recoil pad ----
  K.shape(R, 'sg_stock2', [
    [0.068, 0.021], [0.1, 0.019, 0.01], [0.16, 0.0, 0.04], [0.388, 0.008, 0.006], [0.39, -0.1, 0.006], [0.2, -0.058, 0.05],
    [0.14, -0.056, 0.016], [0.114, -0.11, 0.012], [0.077, -0.121, 0.008], [0.057, -0.062, 0.03], [0.058, -0.03, 0.006]
  ], 0.039, M.polymer, { edge: 0.011, seg: 3 });
  K.shape(R, 'sg_pad', [[0.388, 0.009], [0.404, 0.0095, 0.005], [0.406, -0.102, 0.005], [0.39, -0.101]], 0.041, M.rubber, { edge: 0.005, seg: 2 });
  if (fine) {
    K.cylX(R, 0.005, 0.005, 0.041, M.steelDark, 0, -0.077, 0.34, 12);                                // sling swivel stud
  }

  // ---- side saddle: four shells on the left ----
  K.shape(R, 'sg_saddle', [[-0.087, 0.018], [-0.003, 0.018, 0.003], [-0.003, -0.026, 0.003], [-0.087, -0.026, 0.003]], 0.004, M.polymer, { x: -0.0175, edge: 0.0012 });
  if (fine) {
    for (let i = 0; i < 4; i++) {
      const z = -0.077 + i * 0.0225;
      K.lathe(R, 'sg_hull', [[0, 0], [0.0088, 0], [0.0096, 0.002], [0.0096, 0.038], [0, 0.038]], M.shellRed, -0.0285, 0.014, z, 14).rotation.x = -Math.PI / 2;
      K.lathe(R, 'sg_head', [[0, 0.038], [0.0099, 0.038], [0.0099, 0.0475], [0.0108, 0.0478], [0.0108, 0.0505], [0, 0.0505]], M.brass, -0.0285, 0.014, z, 14).rotation.x = -Math.PI / 2;
    }
  }

  // ---- barrel, sights, magazine tube, clamp ----
  K.cylZ(R, 0.0106, 0.0106, 0.472, M.steelDark, 0, 0.007, -0.371, 20);
  K.lathe(R, 'sg_crown', [[0.0092, 0], [0.0112, 0], [0.0112, 0.006], [0.0104, 0.0072], [0.0092, 0.0072]], M.steelDark, 0, 0.007, -0.599, 20);
  K.add(R, boreGeo(), M.inset, 0, 0.007, -0.603, 0, Math.PI, 0);
  // the ghost ring on the receiver, or an optic on a short rail there; the fibre blade stays on the barrel
  const sight = sightOf('m870', look);
  if (sight === 'iron') ghostRing(K, R, Config.WEAPONS.m870.sightY, 0.026, 0.055);
  frontBlade(K, R, Config.WEAPONS.m870.sightY, 0.0268, -0.565);
  if (sight !== 'iron') { K.rail(R, 0.13, 0, 0.0345, -0.03, 0.017); mountSight(K, R, 'm870', sight); }
  K.box(R, 0.01, 0.0105, 0.016, M.steelDark, 0, 0.0218, -0.565, 0.0012);                         // front sight base on the barrel
  K.cylZ(R, 0.0115, 0.0115, 0.42, M.steelDark, 0, -0.018, -0.345, 18);
  K.lathe(R, 'sg_cap', [[0, 0], [0.0122, 0], [0.0132, 0.003], [0.0132, 0.018], [0.0112, 0.024], [0.004, 0.026], [0, 0.026]], M.steelDark, 0, -0.018, -0.554, 18);
  K.section(R, 'sg_clamp', [[-0.0138, -0.031, 0.009], [0.0138, -0.031, 0.009], [0.0138, 0.019, 0.009], [-0.0138, 0.019, 0.009]], 0.016, M.steelDark, { z: -0.54, edge: 0.0015 });
  if (fine) K.cylX(R, 0.0042, 0.0042, 0.03, M.steel, 0, -0.006, -0.54, 10);

  // ---- pump on its action bars ----
  const pump = K.group(R, 'pump', 0, -0.018, -0.27);
  K.lathe(pump, 'sg_pump2', pumpProfile(), M.polymer, 0, -0.002, 0.085, 22);
  [-1, 1].forEach((s) => K.box(pump, 0.0026, 0.0055, 0.13, M.steel, s * 0.0118, 0.0105, 0.13, 0.0006));
  parts.pump = pump;
  parts.mag = null;
  return {
    grips: { right: [0, -0.08, 0.085], left: [0, -0.042, -0.27] },
    muzzleZ: -0.606, muzzleY: 0.007, ejector: [0.02, 0.005, -0.03], flashScale: 1.35,
    hands: {
      right: { pose: 'm870R', pos: [0.0489, -0.0565, 0.1442], palm: [-0.998, 0, 0.06], fingers: [-0.06, -0.2, -0.98], elbow: [0.0919, -0.0903, 0.4392] },
      left: { pose: 'm870L', pos: [-0.0431, -0.0564, -0.2147], palm: [0.48, 0.85, 0.25], fingers: [0.66, -0.1, -0.74], elbow: [-0.2374, -0.2018, -0.006] }
    },
    magWell: [0, -0.034, -0.065]
  };
}
