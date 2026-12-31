/**
 * Kar98k bolt-action rifle.
 *
 * A full-length walnut stock (a wrist with a slight pistol grip, a sling slot and a steel plate at the butt), an upper
 * handguard held by two steel bands, the cap and the cleaning rod's end under the muzzle, a round receiver open on top
 * between its front ring and rear bridge, the bolt (`bolt`: a bright body, its long extractor, shroud and safety, a
 * handle turned down to a round knob), the magazine inside the stock with its floorplate in one piece with the guard,
 * a stepped barrel, a hooded post at the muzzle and, ahead of the receiver, its ACOG on a bracket. The other optics go there
 * too, and so does the tangent rear sight when iron sights are on, so the receiver stays open for loading.
 *
 * `clip` is the five-round stripper clip where it stands on the receiver (hidden; Reload.clip shows it in the left hand),
 * and `rounds` the cartridges that slide down out of it.
 *
 * Builder signature: (K, R, parts, look) -> info. K = kit (weapons/kit.js), R = root group, parts = named animated
 * sub-groups. See weapons/index.js for the coordinate system and the info object.
 */
import { M } from '../kit.js';
import { mountSight, sightOf, sightY } from '../attachments.js';
import { hoodedPost } from '../optics.js';

// The stock from the butt to its cap: [z, bottom, top, half width, squareness].
const STOCK = [
  [0.341, -0.1385, -0.0265, 0.0205, 3], [0.3, -0.1295, -0.0225, 0.0208, 2.8], [0.23, -0.1125, -0.0165, 0.0203, 2.7], [0.17, -0.0965, -0.0115, 0.0192, 2.6],
  [0.145, -0.0905, -0.0115, 0.0182, 2.5], [0.122, -0.084, -0.0145, 0.0172, 2.4], [0.1, -0.0735, -0.0168, 0.0162, 2.3], [0.08, -0.0615, -0.0168, 0.0158, 2.3],
  [0.062, -0.0525, -0.015, 0.0168, 2.5], [0.042, -0.0465, -0.0115, 0.019, 3], [0.015, -0.0445, -0.0085, 0.0212, 3.6], [-0.03, -0.0445, -0.0065, 0.0222, 4],
  [-0.12, -0.0445, -0.0065, 0.0222, 4], [-0.16, -0.0415, -0.004, 0.0212, 3.4], [-0.21, -0.0375, -0.0015, 0.02, 2.9], [-0.34, -0.034, -0.0005, 0.0185, 2.7],
  [-0.5, -0.0295, -0.0005, 0.0168, 2.6], [-0.655, -0.0262, -0.0005, 0.0152, 2.6]
];
const RING = Array.from({ length: 36 }, (_, i) => { const a = (i * Math.PI) / 18; return [0.0168 * Math.cos(a), 0.0168 * Math.sin(a), 0]; });
/** The receiver between its ring and its bridge: a trough, open on top. */
const TROUGH = [[-0.0168, -0.002], [-0.0152, -0.012], [0.0152, -0.012], [0.0168, -0.002], [0.0162, 0.0025], [0.0112, 0.0025], [0.0108, -0.0085], [-0.0108, -0.0085], [-0.0112, 0.0068], [-0.0153, 0.0068]];
/** The bridge behind it, with the slot the clip stands in and the bolt's way through. */
const BRIDGE = [[-0.0168, -0.002], [-0.0152, -0.012], [0.0152, -0.012], [0.0168, -0.002], [0.0155, 0.0085], [0.0122, 0.0165], [0.0082, 0.0185], [0.0078, 0.0112], [-0.0078, 0.0112], [-0.0082, 0.0185], [-0.0122, 0.0165], [-0.0155, 0.0085]];
const CLIP_Z = -0.032, PITCH = 0.0114, FIRST = 0.0235;   // the clip's back, a cartridge's height in it, the lowest one's

export function buildKar98k(K, R, parts, look = null) {
  const loft = (key, rings, mat, o) => K.loft(R, key, [...rings].reverse(), mat, o);   // (listed from the butt, skinned from the muzzle)
  const fine = !K.lod, bright = fine ? M.steelBright : M.steelDark;
  const plain = () => { const g = K.group(R, ''); g.userData.plain = true; return g; };

  // ---- the wood: stock and upper handguard ----
  loft(fine ? 'kar_stock' : 'kar_stockw', fine ? STOCK : STOCK.filter((_, i) => ![1, 3, 6, 8, 10, 15].includes(i)), M.walnut, { n: fine ? 36 : 12, grain: true });
  loft('kar_upper', [[-0.243, -0.006, 0.0165, 0.0165, 2.2], [-0.25, -0.006, 0.0178, 0.0174, 2.2], [-0.4, -0.006, 0.0158, 0.0162, 2.2], [-0.578, -0.006, 0.0138, 0.0146, 2.2]], M.walnut, { n: fine ? 32 : 10, grain: true });
  // butt plate, the sling's slot through the butt and the washer in it
  loft('kar_plate', [[0.3405, -0.1395, -0.0258, 0.0211, 3], [0.3445, -0.1398, -0.0255, 0.0211, 3], [0.3462, -0.1385, -0.0268, 0.0198, 3]], M.steelDark, { n: fine ? 36 : 12 });
  if (fine) {
    [-1, 1].forEach((s) => {
      K.shape(R, 'kar_slot', [[0.238, -0.044, 0.006], [0.252, -0.044, 0.006], [0.252, -0.082, 0.006], [0.238, -0.082, 0.006]], 0.0012, M.inset, { x: s * 0.0201, edge: 0 });
      K.cylX(R, 0.0082, 0.0082, 0.0016, M.steelDark, s * 0.0202, -0.066, 0.203, 24);
      K.cylX(R, 0.0036, 0.0036, 0.0018, M.inset, s * 0.0203, -0.066, 0.203, 16);
    });
    K.cylX(R, 0.0052, 0.0052, 0.0452, M.steelDark, 0, -0.024, -0.118, 20);                          // recoil lug bolt
    K.cylX(R, 0.0018, 0.0018, 0.0458, M.inset, 0, -0.024, -0.118, 12);
  }
  // bands, the cap, the rod and the lug
  const band = (key, z, len, b, t, w) => loft(key, [[z + len / 2, b, t, w, 2.5], [z - len / 2, b, t, w - 0.0002, 2.5]], M.steelDark, { n: fine ? 32 : 10 });
  band('kar_band1', -0.405, 0.013, -0.0337, 0.0172, 0.0192);
  band('kar_band2', -0.583, 0.026, -0.0292, 0.0152, 0.0172);
  loft('kar_cap', [[-0.648, -0.0274, 0.0006, 0.0161, 2.6], [-0.662, -0.0272, 0.0006, 0.016, 2.6], [-0.666, -0.0258, -0.0004, 0.0146, 2.6]], M.steelDark, { n: fine ? 32 : 10 });
  if (fine) {
    K.box(R, 0.0024, 0.0075, 0.03, M.steelDark, 0.0184, -0.012, -0.425, 0.0008);                    // the bands' springs
    K.box(R, 0.0024, 0.0065, 0.034, M.steelDark, 0.0163, -0.012, -0.613, 0.0008);
    K.shape(R, 'kar_swivel', [[-0.393, -0.032], [-0.417, -0.032], [-0.413, -0.047, 0.003], [-0.397, -0.047, 0.003]], 0.024, M.steelDark, { edge: 0.0008, holes: [[[-0.397, -0.033], [-0.413, -0.033], [-0.4105, -0.0442, 0.002], [-0.3995, -0.0442, 0.002]]] });
    K.lathe(R, 'kar_rod', [[0, 0], [0.0033, 0], [0.0033, 0.062], [0.0041, 0.064], [0.0041, 0.074], [0.003, 0.076], [0, 0.076]], M.steel, 0, -0.0165, -0.65, 14);
  }
  K.section(R, 'kar_lug', [[-0.0035, -0.0265], [0.0035, -0.0265], [0.0035, -0.021], [0.0052, -0.0205], [0.0052, -0.0125], [-0.0052, -0.0125], [-0.0052, -0.0205], [-0.0035, -0.021]], 0.042, M.steelDark, { z: -0.68, edge: 0.0006 });

  // ---- receiver: ring, trough, bridge, tang ----
  K.section(R, 'kar_ring', RING, 0.045, M.steelDark, { z: -0.1375, edge: fine ? 0.0012 : 0, seg: 1 });
  K.section(R, 'kar_trough', TROUGH, 0.0924, M.steelDark, { z: -0.069, edge: 0 });
  K.section(R, 'kar_bridge', BRIDGE, 0.04, M.steelDark, { z: -0.003, edge: fine ? 0.0008 : 0, seg: 1 });
  if (fine) {
    loft('kar_tang', [[0.016, -0.013, -0.006, 0.0122, 3], [0.045, -0.0155, -0.0098, 0.0085, 3], [0.064, -0.0175, -0.0135, 0.006, 2.5]], M.steelDark, { n: 24 });
    K.box(R, 0.0205, 0.0008, 0.094, M.inset, 0, -0.0058, -0.071, 0);                                // the dark of the magazine under the bolt
    K.box(R, 0.0046, 0.0105, 0.03, M.steelDark, -0.0176, 0.0022, -0.004, 0.0012);                   // bolt stop
    K.cylY(R, 0.0022, 0.0022, 0.0125, M.steel, -0.0186, 0.0022, 0.007, 12);
  }

  // ---- bolt: at rest its handle lies in front of the tang ----
  const bolt = K.group(R, 'bolt', 0, 0, 0.024);
  K.lathe(bolt, fine ? 'kar_bolt' : 'kar_boltw', fine ? [[0, 0], [0.0088, 0], [0.0092, 0.0006], [0.0092, 0.128], [0.0084, 0.13], [0, 0.13]] : [[0.0092, 0], [0.0092, 0.13]], bright, 0, 0, 0.004, fine ? 24 : 8);
  K.lathe(bolt, fine ? 'kar_shroud' : 'kar_shroudw', fine ? [[0, 0], [0.0045, 0], [0.0052, 0.0008], [0.0052, 0.011], [0.0098, 0.0125], [0.0112, 0.0165], [0.0116, 0.03], [0.0104, 0.033], [0, 0.033]]
    : [[0, 0], [0.0052, 0.001], [0.0112, 0.0165], [0.0112, 0.033]], M.steelDark, 0, 0, 0.0355, fine ? 24 : 8);
  if (fine) {
    K.box(bolt, 0.0032, 0.0052, 0.098, M.steel, 0.0084, 0.0016, -0.074, 0.001);                    // the long extractor
    K.box(bolt, 0.0038, 0.0095, 0.0052, M.steel, 0, 0.0128, 0.0185, 0.001);                         // safety: stem and wing
    K.shape(bolt, 'kar_wing', [[-0.0034, 0], [0.0034, 0], [0.0042, 0.004, 0.0016], [-0.0042, 0.004, 0.0016]], 0.0092, M.steel, { x: -0.002, y: 0.0132, z: 0.0185, edge: 0.0009 });
  }
  // the handle: a root on the bolt, out, then down to the knob
  const hook = [[0.004, 0, 0.0068], [0.0205, -0.0008, 0.0056], [0.0312, -0.0062, 0.0046], [0.0398, -0.0178, 0.0041], [0.0432, -0.0238, 0.0041]];
  const up = [0, 1, 0];
  for (let i = 0; i < hook.length - 1; i++) {
    const [x0, y0, r0] = hook[i], [x1, y1, r1] = hook[i + 1], dx = x1 - x0, dy = y1 - y0;
    const m = K.cylY(bolt, r1, r0, Math.hypot(dx, dy) + (fine ? 0.0004 : 0), bright, (x0 + x1) / 2, (y0 + y1) / 2, -0.004, fine ? 16 : 6);
    m.rotation.z = Math.atan2(-dx * up[1], dy);
    if (fine && i < 3) K.sph(bolt, r1, bright, x1, y1, -0.004, 16, 12);
  }
  K.sph(bolt, 0.0098, bright, 0.0462, -0.0292, -0.004, fine ? 22 : 8, fine ? 16 : 6);
  parts.bolt = bolt;

  // ---- floorplate, guard and trigger ----
  K.shape(R, 'kar_floor', [[0.066, -0.0505], [0.066, -0.0555, 0.002], [0.04, -0.0495, 0.004], [-0.022, -0.0475], [-0.13, -0.0475, 0.002], [-0.13, -0.043], [0.036, -0.043], [0.05, -0.0455]], 0.0205, M.steelDark, { edge: fine ? 0.0014 : 0, seg: 1 });
  const bow = (z0, z1, deep, n) => Array.from({ length: n + 1 }, (_, i) => { const a = (Math.PI * i) / n; return [(z0 + z1) / 2 - Math.cos(a) * (z1 - z0) / 2, -0.0495 - Math.sin(a) ** 0.72 * deep]; });
  K.shape(R, 'kar_guard', [[-0.0245, -0.046], ...bow(-0.0245, 0.049, 0.0245, fine ? 20 : 6), [0.049, -0.046]], 0.0118, M.steelDark, { edge: fine ? 0.0012 : 0, seg: 1, holes: [bow(-0.0205, 0.0435, 0.0205, fine ? 20 : 6)] });
  K.shape(R, 'kar_trig', [[-0.002, -0.045], [0.0035, -0.045], [0.005, -0.056, 0.003], [0.0092, -0.0655, 0.002], [0.006, -0.0662], [-0.0008, -0.0572, 0.003]], 0.0062, M.steel, { z: 0.012, edge: fine ? 0.0009 : 0 });
  if (fine) {
    K.cylY(R, 0.0033, 0.0033, 0.0012, M.inset, 0, -0.0476, -0.036, 14);                             // the floorplate's catch
    [-0.121, 0.054].forEach((z) => K.cylY(R, 0.0046, 0.0046, 0.0024, M.steel, 0, z > 0 ? -0.0528 : -0.0474, z, 18));   // the action's screws
  }

  // ---- barrel ----
  K.lathe(R, fine ? 'kar_barrel' : 'kar_barrelw', fine ? [[0.0146, 0], [0.0146, 0.014], [0.0136, 0.03], [0.0128, 0.09], [0.0118, 0.098], [0.0108, 0.3], [0.0092, 0.42], [0.0086, 0.5], [0.0084, 0.6035], [0.0078, 0.606], [0.0046, 0.606], [0.0042, 0.602], [0, 0.602]]
    : [[0.0146, 0], [0.0128, 0.09], [0.0086, 0.49], [0.0084, 0.606], [0, 0.606]], M.steelDark, 0, 0, -0.159, fine ? 28 : 8);
  if (fine) K.cylZ(R, 0.0042, 0.0042, 0.0006, M.inset, 0, 0, -0.7613, 16);

  // ---- sights: the tangent and the hooded post, or an optic on a bracket where the tangent stands ----
  const SY = sightY('kar98k', 'iron'), sight = sightOf('kar98k', look);
  const post = plain();
  K.lathe(post, 'kar_fband', [[0.0088, 0], [0.0104, 0.0008], [0.0104, 0.0212], [0.0088, 0.022]], M.steelDark, 0, 0, -0.729, fine ? 24 : 8);
  K.shape(post, 'kar_ramp', [[-0.726, 0.004], [-0.754, 0.004], [-0.75, 0.0196, 0.002], [-0.732, 0.0196, 0.002]], 0.0106, M.steelDark, { edge: fine ? 0.0008 : 0 });
  hoodedPost(K, post, SY, -0.7405);
  K.section(R, 'kar_sbase', [[-0.0142, -0.003], [0.0142, -0.003], [0.0142, 0.009, 0.002], [0.0098, 0.0172, 0.002], [-0.0098, 0.0172, 0.002], [-0.0142, 0.009, 0.002]], 0.078, M.steelDark, { z: -0.2015, edge: fine ? 0.0012 : 0, seg: 1 });
  if (sight === 'iron') {
    const g = plain();
    // the curved ramp's two cheeks, the leaf on them, its slider and the notch
    [-1, 1].forEach((s) => K.shape(g, 'kar_cheek', [[-0.17, 0.0165], [-0.236, 0.0165], [-0.236, 0.0192, 0.002], [-0.212, 0.0232, 0.02], [-0.176, 0.0212, 0.003]], 0.0032, M.steelDark, { x: s * 0.0076, edge: fine ? 0.0005 : 0 }));
    const leaf = K.box(g, 0.0112, 0.0024, 0.066, M.steel, 0, 0.0234, -0.202, fine ? 0.0006 : 0, 0.045);
    leaf.name = 'leaf';
    K.section(g, 'kar_notch', [[-0.0062, 0.0205], [0.0062, 0.0205], [0.0062, SY - 0.0055, 0.001], [0.0047, SY + 0.0004, 0.0008], [0.0027, SY + 0.0004], [0.0008, SY - 0.0038], [-0.0008, SY - 0.0038], [-0.0027, SY + 0.0004], [-0.0047, SY + 0.0004, 0.0008], [-0.0062, SY - 0.0055, 0.001]], 0.003, M.steelDark, { z: -0.1735, edge: 0 });
    if (fine) {
      K.box(g, 0.0186, 0.0052, 0.0105, M.steelDark, 0, 0.0246, -0.208, 0.001);                      // slider and its two buttons
      [-1, 1].forEach((s) => K.cylX(g, 0.0021, 0.0021, 0.0032, M.steel, s * 0.0102, 0.0246, -0.208, 12));
      K.cylX(g, 0.0018, 0.0018, 0.0206, M.steel, 0, 0.0205, -0.232, 12);                            // the leaf's hinge
      for (let i = 0; i < 8; i++) K.box(g, i % 2 ? 0.0034 : 0.0056, 0.0003, 0.0005, M.inset, -0.0024, 0.02475 + (i - 3) * 0.00008, -0.1805 - i * 0.0026, 0, 0.045);
    }
  } else {
    K.section(R, 'kar_mount', [[-0.0118, 0.0135], [0.0118, 0.0135], [0.0095, 0.0215], [-0.0095, 0.0215]], 0.084, M.steelDark, { z: -0.2015, edge: fine ? 0.001 : 0, seg: 1 });
    K.rail(R, 0.086, 0, 0.0265, -0.2015, 0.017);
    mountSight(K, R, 'kar98k', sight);
  }

  // ---- the clip and its cartridges ----
  if (fine) {
    const clip = K.group(R, 'clip', 0, 0.046, -0.07), rounds = K.group(clip, 'rounds', 0, 0, 0);
    clip.userData.plain = true; clip.visible = false;
    const top = FIRST + 4 * PITCH + 0.0075;
    K.section(clip, 'kar_clip', [[-0.0072, 0], [0.0072, 0], [0.0072, 0.0052], [0.0058, 0.0052], [0.0058, 0.0014], [-0.0058, 0.0014], [-0.0058, 0.0052], [-0.0072, 0.0052]], top - 0.0135, M.steel, { y: (top + 0.0135) / 2 - 0.046, z: CLIP_Z + 0.0705, edge: 0 }).rotation.x = Math.PI / 2;
    for (let i = 0; i < 5; i++) {
      const y = FIRST + i * PITCH - 0.046;
      K.lathe(rounds, 'kar_case', [[0, 0], [0.0052, 0], [0.0056, 0.0005], [0.0056, 0.0016], [0.0048, 0.0021], [0.0048, 0.003], [0.0057, 0.004], [0.0054, 0.044], [0.0043, 0.048], [0.0043, 0.0555], [0, 0.0555]], M.brass, 0, y, CLIP_Z + 0.07, 16);
      K.lathe(rounds, 'kar_ball', [[0.004, 0], [0.0039, 0.008], [0.0029, 0.0165], [0.0012, 0.0235], [0, 0.0245]], M.copper, 0, y, CLIP_Z + 0.0145, 14);
    }
    parts.clip = clip; parts.rounds = rounds;
  }
  return {
    grips: { right: [0, -0.066, 0.085], left: [0, -0.042, -0.22] },
    muzzleZ: -0.766, ejector: [0.014, 0.012, -0.05], flashScale: 1.2,
    hands: {
      right: { pose: 'kar98kR', pos: [0.0428, -0.0462, 0.165], palm: [-0.998, 0, -0.06], fingers: [0.05, -0.36, -0.93], elbow: [0.082, -0.0814, 0.4603] },
      left: { pose: 'kar98kL', pos: [-0.0441, -0.0511, -0.2302], palm: [0.48, 0.85, 0.25], fingers: [0.66, -0.1, -0.74], elbow: [-0.2384, -0.1965, -0.0216] }
    },
    magWell: [0, 0.03, -0.07]
  };
}
