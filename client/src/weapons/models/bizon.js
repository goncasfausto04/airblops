/**
 * PP-Bizon submachine gun.
 *
 * Its magazine is the gun: a fluted 64-round drum lying along the underside of the barrel, held by a hook at the
 * front and a lug at the back, and it is what the left hand holds (there is no handguard). Above it a slotted barrel
 * shroud, the front sight's tower with its ears and a slotted muzzle device; behind it a short stamped receiver
 * with a ribbed dust cover, the ejection port and the slot of the cocking handle on the right, the long safety
 * lever, rivets, a raked grip, a strip trigger guard and a triangular folding stock. Under an optic, a bracket on
 * the receiver's left side carries a short rail over the cover and the rear leaf goes.
 * The bolt and its handle ride in the `charge` group: the right hand pulls them (player/reload.js).
 *
 * Builder signature: (K, R, parts, look) -> info. K = kit (weapons/kit.js), R = root group, parts = named animated
 * sub-groups. See weapons/index.js for the coordinate system and the info object.
 */
import { M } from '../kit.js';
import { Config } from '../../core/config.js';
import { mountSight, sightOf } from '../attachments.js';
import { earedPost, notchLeaf } from '../optics.js';

const BORE = 0.002;
// The dust cover's right half, bottom to top; whole, and with a channel for the port down its right side.
const COVER = [[0.0158, 0.0035], [0.0158, 0.0125], [0.0148, 0.0175], [0.0124, 0.0222], [0.0085, 0.0257], [0.0042, 0.0273]];
const flip = (pts, by = 0) => pts.map(([x, y]) => [-x - by, y + by * 0.6]).reverse();
const grown = (by) => [...COVER.map(([x, y]) => [x + by, y + by * 0.6]), ...flip(COVER, by)];
const CHANNEL = [[0.002, 0.0035], [0.002, 0.0195], [0.0138, 0.0195], ...COVER.slice(3), ...flip(COVER)];
const FILL = [[0.002, 0.0035], ...COVER.slice(0, 3), [0.0138, 0.0195], [0.002, 0.0195]];
const COVER_Z = [-0.066, 0.112], PORT_Z = [-0.05, 0.014];

/** A circle with notches `deep` cut into it at the given angles (degrees), each `half` degrees either side. */
function notched(r, deep, at, half, step = 9) {
  const pts = [];
  for (let a = 0; a < 360; a += step) if (!at.some((c) => Math.abs(((a - c + 540) % 360) - 180) <= half)) pts.push([a, r]);
  for (const c of at) pts.push([c - half, r], [c - half + 0.5, r - deep], [c, r - deep], [c + half - 0.5, r - deep], [c + half, r]);
  return pts.map(([a, q]) => [(a + 360) % 360, q]).sort((p, q) => p[0] - q[0])
    .map(([a, q]) => [q * Math.cos(a * Math.PI / 180), q * Math.sin(a * Math.PI / 180)]);
}
const SHROUD = 0.0142, SLOTTED = notched(SHROUD, 0.0034, [0, 45, 90, 135, 180], 13);
const DRUM = 0.029, FLUTED = notched(DRUM, 0.0011, Array.from({ length: 18 }, (_, i) => i * 20), 3.4, 10);
// along z: the drum's plain bands and the fluted runs between them
const BANDS = [[-0.0785, -0.071], [-0.15, -0.144], [-0.2225, -0.2165], [-0.2955, -0.289]];

export function buildBizon(K, R, parts, look = null) {
  const fine = !K.lod;
  const sight = sightOf('bizon', look), sy = Config.WEAPONS.bizon.sightY;

  // ---- receiver: a stamping, cut up at the front over the magazine; the dust cover with its port ----
  K.shape(R, 'bizon_rec', [[0.122, 0.0035], [0.124, -0.0165, 0.003], [0.116, -0.0195, 0.003], [0.084, -0.0198, 0.003], [0.0775, -0.0235, 0.003], [-0.043, -0.0235, 0.002], [-0.046, -0.0125, 0.002], [-0.083, -0.0125, 0.002], [-0.083, 0.0035]],
    0.033, M.steelDark, { edge: 0.0014 });
  const [c0, c1] = COVER_Z, [p0, p1] = PORT_Z, run = (key, pts, a, b, edge = 0) => K.section(R, key, pts, b - a, M.steelDark, { z: (a + b) / 2, edge });
  if (fine) {
    run('bizon_cover', CHANNEL, c0, c1);
    run('bizon_fill_f', FILL, c0, p0);
    run('bizon_fill_r', FILL, p1, c1);
    const pm = (p0 + p1) / 2, pl = p1 - p0 - 0.001;
    K.box(R, 0.0006, 0.0155, pl, M.inset, 0.0024, 0.0117, pm, 0);                                     // the dark inside the port
    K.box(R, 0.0125, 0.0006, pl, M.inset, 0.0086, 0.004, pm, 0);
    K.box(R, 0.0008, 0.0062, 0.036, M.inset, 0.0158, 0.0068, p1 + 0.0178, 0);                         // the handle's slot, on behind it
    [0.026, 0.042, 0.058, 0.074, 0.09].forEach((z) => K.section(R, 'bizon_rib', grown(0.0007).map(([x, y]) => [x, Math.max(y, 0.0115)]), 0.0052, M.steelDark, { z, edge: 0.0005, seg: 1 }));
    K.section(R, 'bizon_lip', grown(0.0009), 0.004, M.steelDark, { z: c1 - 0.001, edge: 0.0008 });
    K.box(R, 0.0088, 0.0058, 0.006, M.steel, 0, 0.0155, 0.1145, 0.0012);                               // the cover's catch
    // folded lower edge, pins and rivets
    for (const s of [-1, 1]) {
      K.shape(R, 'bizon_bead', [[-0.034, -0.0195, 0.0014], [0.076, -0.0195, 0.0014], [0.076, -0.0165, 0.0014], [-0.034, -0.0165, 0.0014]], 0.0016, M.steelDark, { x: s * 0.0162, edge: 0.0006 });
      for (const [z, y] of [[-0.074, -0.0045], [-0.056, -0.0045], [0.104, -0.0005], [0.114, -0.012]]) K.sph(R, 0.0024, M.steel, s * 0.0157, y, z, 12, 8);
      for (const z of [-0.0045, 0.0185]) {
        K.cylX(R, 0.0031, 0.0031, 0.0006, M.inset, s * 0.0166, -0.0115, z, 16);
        K.cylX(R, 0.0023, 0.0023, 0.0012, M.steel, s * 0.0166, -0.0115, z, 16);
      }
    }
  } else {
    run('bizon_cover', grown(0), c0, c1);
    K.box(R, 0.002, 0.012, 0.062, M.inset, 0.0154, 0.0105, -0.018);
  }
  // the safety lever, down on automatic
  K.shape(R, 'bizon_safety', [[0.066, -0.0055, 0.004], [0.056, 0.0012, 0.004], [0.03, -0.0014], [-0.0245, -0.0058, 0.002], [-0.0245, -0.0098, 0.002], [0.03, -0.0085], [0.056, -0.0105, 0.004]],
    0.0014, M.steel, { x: 0.0179, edge: 0.0004, seg: 1 });
  if (fine) {
    K.cylX(R, 0.0036, 0.0036, 0.0026, M.steel, 0.0182, -0.0046, 0.0565, 18);
    K.box(R, 0.0042, 0.0034, 0.006, M.steel, 0.0204, -0.0077, -0.0205, 0.0008);                       // its thumb tab
  }

  // ---- bolt and cocking handle ----
  const charge = parts.charge = K.group(R, 'charge');
  if (fine) {
    K.lathe(charge, 'bizon_bolt', [[0, 0], [0.0062, 0], [0.007, 0.0009], [0.007, 0.0595], [0, 0.0595]], M.steelBright, 0.0076, 0.0118, 0.0122, 26);
    K.box(charge, 0.0018, 0.003, 0.022, M.steel, 0.0144, 0.0124, -0.036, 0.0005);                       // extractor
  }
  K.box(charge, 0.0125, 0.0052, 0.0085, M.steel, 0.0195, 0.0068, -0.0405, 0.001);
  K.cylX(charge, 0.0042, 0.0052, 0.014, M.steel, 0.0322, 0.0068, -0.0405, 20);
  if (fine) K.sph(charge, 0.0049, M.steel, 0.0385, 0.0068, -0.0405, 18, 12);

  // ---- barrel, slotted shroud, front sight tower, muzzle ----
  K.cylZ(R, 0.0079, 0.0079, 0.272, M.steel, 0, BORE, -0.2, 20);
  if (fine) {
    K.cylZ(R, 0.0109, 0.0109, 0.2, M.inset, 0, BORE, -0.182, 28);                                     // the dark behind the slots
    const n = 5, ring = 0.0076, slot = (0.205 - ring * (n + 1)) / n;
    for (let i = 0; i <= n; i++) {
      const z = -0.081 - i * (ring + slot);
      K.cylZ(R, SHROUD, SHROUD, ring, M.steelDark, 0, BORE, z - ring / 2, 40);
      if (i < n) K.section(R, 'bizon_shroud', SLOTTED, slot, M.steelDark, { y: BORE, z: z - ring - slot / 2, edge: 0 });
    }
    K.lathe(R, 'bizon_collar', [[0.0079, 0], [0.0156, 0], [0.0162, 0.0008], [0.0162, 0.0062], [0.0156, 0.007], [0.0079, 0.007]], M.steelDark, 0, BORE, -0.0805, 36);
  } else K.cylZ(R, SHROUD, SHROUD, 0.205, M.steelDark, 0, BORE, -0.1835, 8);
  // the tower: a clamp round the barrel, running down to the socket of the magazine's hook
  K.shape(R, 'bizon_tower', [[-0.288, 0.0135], [-0.292, 0.026, 0.004], [-0.296, 0.031], [-0.311, 0.031], [-0.314, 0.026, 0.004], [-0.316, -0.009, 0.003], [-0.311, -0.03, 0.002], [-0.302, -0.03, 0.002], [-0.3, -0.0125, 0.002], [-0.288, -0.0105]],
    0.0175, M.steelDark, { edge: 0.0018 });
  if (fine) {
    K.lathe(R, 'bizon_clamp', [[0.0079, 0], [0.0122, 0], [0.013, 0.0009], [0.013, 0.0151], [0.0122, 0.016], [0.0079, 0.016]], M.steelDark, 0, BORE, -0.294, 32);
    for (const z of [-0.298, -0.3065]) K.cylX(R, 0.0016, 0.0016, 0.0182, M.steel, 0, -0.0065, z, 12);
  }
  K.lathe(R, 'bizon_muzzle', [[0, 0], [0.0098, 0], [0.0108, 0.0012], [0.0108, 0.006], [0.0099, 0.0068], [0.0099, 0.0275], [0.0108, 0.0283], [0.0108, 0.0325], [0.0096, 0.034], [0.0056, 0.034], [0.005, 0.0275], [0, 0.0275]],
    M.steelDark, 0, BORE, -0.324, 28);
  if (fine) {
    K.lathe(R, 'bizon_bore', [[0, 0], [0.0049, 0], [0.0049, 0.0003], [0, 0.0003]], M.inset, 0, BORE, -0.3516, 20);
    for (let i = 0; i < 6; i++) {   // the slots down its sides
      const a = (i + 0.5) * Math.PI / 3;
      K.box(R, 0.0028, 0.0008, 0.0165, M.inset, 0.0097 * Math.cos(a), BORE + 0.0097 * Math.sin(a), -0.341, 0, 0, 0, a + Math.PI / 2);
    }
  }
  earedPost(K, R, sy, 0.031, -0.3035);

  // ---- rear sight on its block over the chamber, or the side bracket with its rail ----
  K.shape(R, 'bizon_block', [[-0.067, 0.002], [-0.067, 0.0285, 0.002], [-0.094, 0.0285, 0.003], [-0.1, 0.0135], [-0.1, 0.002]], 0.0225, M.steelDark, { edge: 0.0014 });
  if (sight === 'iron') {
    notchLeaf(K, R, sy, 0.0285, -0.0785);
    if (fine) K.box(R, 0.0042, 0.016, 0.034, M.steelDark, -0.0182, -0.004, 0.028, 0.0012);              // the bracket's dovetail, bare
  } else {
    K.section(R, 'bizon_bracket', [[-0.0235, -0.0125, 0.001], [-0.0168, -0.0125, 0.001], [-0.0168, 0.0185], [-0.0118, 0.0288], [0.0095, 0.0288, 0.001], [0.0095, 0.0325, 0.001], [-0.0138, 0.0325, 0.003], [-0.0215, 0.0215, 0.003], [-0.0235, 0.0165, 0.002]],
      0.058, M.steelDark, { z: 0.012, edge: 0.0012 });
    if (fine) {
      K.cylX(R, 0.0058, 0.0058, 0.0026, M.steel, -0.0244, -0.0045, 0.029, 20);                         // clamp lever
      K.box(R, 0.0022, 0.0048, 0.026, M.steel, -0.0256, -0.0045, 0.0165, 0.0008);
      for (const z of [-0.008, 0.032]) K.cylX(R, 0.0024, 0.0024, 0.0008, M.inset, -0.0236, 0.0105, z, 14);
    }
    K.rail(R, 0.12, 0, 0.0405, -0.012);
  }

  // ---- grip, trigger guard, trigger, magazine lever ----
  K.shape(R, 'bizon_grip', [[0.028, -0.02], [0.0335, -0.037, 0.01], [0.0385, -0.054, 0.02], [0.0465, -0.083, 0.03], [0.0545, -0.113, 0.006], [0.063, -0.1205, 0.005], [0.0925, -0.1135, 0.007], [0.0905, -0.099, 0.02],
    [0.0795, -0.062, 0.03], [0.0725, -0.036, 0.012], [0.0765, -0.0255, 0.005], [0.0765, -0.02]], 0.029, M.polymer, { edge: 0.0085, seg: 3 });
  K.shape(R, 'bizon_guard', [[-0.0405, -0.0225], [-0.0405, -0.0255], [-0.033, -0.0275], [-0.0325, -0.0505, 0.007], [0.0385, -0.0485, 0.003], [0.038, -0.0225]], 0.0125, M.steelDark,
    { edge: 0.0007, seg: 1, holes: [[[-0.0305, -0.0245], [0.0305, -0.0245], [0.034, -0.0465, 0.002], [-0.03, -0.0482, 0.005]]] });
  K.shape(R, 'bizon_trig', [[-0.004, -0.014], [0.0035, -0.014], [0.0036, -0.026, 0.006], [0.0085, -0.0362, 0.002], [0.0052, -0.0375, 0.001], [-0.0022, -0.0275, 0.006]], 0.0064, M.steel, { edge: 0.0012 });
  if (fine) {
    K.shape(R, 'bizon_lever', [[-0.0365, -0.025], [-0.0425, -0.025], [-0.0445, -0.041, 0.002], [-0.0405, -0.043, 0.0015], [-0.0375, -0.036]], 0.0095, M.steel, { edge: 0.0009 });
    // moulded lines down both sides of the grip, and its screw
    for (let i = 0; i < 6; i++) K.shape(R, `bizon_line${i}`, [[0.0435 + i * 0.0054, -0.053], [0.0453 + i * 0.0054, -0.053], [0.0593 + i * 0.0054, -0.1035], [0.0575 + i * 0.0054, -0.1035]], 0.0302, M.polymer, { edge: 0.0005, seg: 1 });
    K.cylY(R, 0.0042, 0.0042, 0.0012, M.steel, 0, -0.1172, 0.0768, 16, 0.24);
  }

  // ---- magazine ----
  const mag = K.group(R, 'mag', 0, -0.043, -0.0585);
  const at = (z) => z - mag.position.z;
  if (fine) {
    for (let i = 0; i < BANDS.length; i++) {
      const [a, b] = BANDS[i];
      K.lathe(mag, `bizon_band${i}`, [[0, 0], [DRUM - 0.0006, 0], [DRUM, 0.0006], [DRUM, b - a - 0.0006], [DRUM - 0.0006, b - a], [0, b - a]], M.polymer, 0, 0, at(b), 48);
      if (i) K.section(mag, 'bizon_flutes', FLUTED, BANDS[i - 1][0] - b, M.polymer, { z: at((BANDS[i - 1][0] + b) / 2), edge: 0 });
      if (i && i < 3) for (const s of [-1, 1]) K.cylX(mag, 0.0021, 0.0021, 0.0008, M.inset, s * 0.0288, 0, at((a + b) / 2), 14);   // windows onto the rounds left
    }
    // the front cap with its hook's root, the rear cap with the follower's winding cross
    K.lathe(mag, 'bizon_capf', [[0, 0], [0.0272, 0], [0.0282, 0.001], [0.0282, 0.0045], [0.0262, 0.0068], [0.0105, 0.0078], [0.0095, 0.0095], [0, 0.0095]], M.polymer, 0, 0, at(-0.2955), 48);
    K.lathe(mag, 'bizon_capr', [[0, 0], [0.0105, 0], [0.0105, 0.0022], [0.0245, 0.0032], [0.0276, 0.0062], [0.0276, 0.0135], [0, 0.0135]], M.polymer, 0, 0, at(-0.0575), 48);
    K.box(mag, 0.0142, 0.003, 0.0012, M.steel, 0, 0, at(-0.0569), 0.0004);
    K.box(mag, 0.003, 0.0142, 0.0012, M.steel, 0, 0, at(-0.0567), 0.0004);
    // moulded keel under it, for the palm's grip
    K.shape(mag, 'bizon_top', [[at(-0.286), 0.0268], [at(-0.12), 0.0268], [at(-0.12), 0.0304, 0.002], [at(-0.286), 0.0304, 0.002]], 0.009, M.polymer, { edge: 0.0008 });
  } else K.cylZ(mag, DRUM, DRUM, 0.238, M.polymer, 0, 0, at(-0.1765), 8);
  // the feed tower up into the receiver, and the hook at the front
  K.shape(mag, 'bizon_feed', [[at(-0.049), 0.012], [at(-0.049), 0.034], [at(-0.0815), 0.034], [at(-0.0875), 0.0255, 0.003], [at(-0.0875), 0.012]], 0.0225, M.polymer, { edge: 0.0015 });
  K.shape(mag, 'bizon_hook', [[at(-0.299), 0.0055], [at(-0.299), 0.0165], [at(-0.3075), 0.0182], [at(-0.3085), 0.0095, 0.002], [at(-0.304), 0.0055]], 0.011, M.steel, { edge: 0.0012 });
  parts.mag = mag;

  // ---- folding stock: a pressed triangle on its hinge ----
  K.box(R, 0.0225, 0.0265, 0.013, M.steelDark, 0, -0.0065, 0.1285, 0.0025);
  if (fine) K.cylY(R, 0.0052, 0.0052, 0.031, M.steel, -0.0118, -0.0065, 0.1325, 20);
  K.shape(R, 'bizon_stock', [[0.13, 0.006, 0.002], [0.32, 0.0085, 0.006], [0.329, 0.002, 0.004], [0.33, -0.101, 0.006], [0.319, -0.105, 0.005], [0.308, -0.0985, 0.006], [0.13, -0.0195, 0.002]],
    0.0145, M.steelDark, { edge: 0.0026, seg: 2, holes: [[[0.166, -0.006, 0.003], [0.311, -0.0035, 0.005], [0.314, -0.0855, 0.006]]] });
  K.shape(R, 'bizon_butt', [[0.327, 0.0115, 0.003], [0.3355, 0.0105, 0.003], [0.3375, -0.107, 0.004], [0.327, -0.108, 0.003]], 0.0265, M.rubber, { edge: 0.0022 });
  if (fine) for (const s of [-1, 1]) K.shape(R, 'bizon_press', [[0.148, -0.0008, 0.0014], [0.314, 0.0014, 0.0014], [0.314, 0.0046, 0.0014], [0.148, 0.0026, 0.0014]], 0.0016, M.steelDark, { x: s * 0.0068, edge: 0.0006 });

  mountSight(K, R, 'bizon', sight);
  return {
    grips: { right: [0, -0.066, 0.062], left: [0, -0.072, -0.19] },
    muzzleZ: -0.359, muzzleY: BORE, ejector: [0.022, 0.012, -0.018], flashScale: 0.8,
    hands: {
      right: { pose: 'bizonR', pos: [0.0352, -0.0555, 0.1302], palm: [-0.998, 0, 0.06], fingers: [-0.06, -0.2, -0.98], elbow: [0.0782, -0.0893, 0.4252] },
      left: { pose: 'bizonL', pos: [-0.046, -0.087, -0.1551], palm: [0.48, 0.85, 0.25], fingers: [0.66, -0.1, -0.74], elbow: [-0.2403, -0.2324, 0.0535] }
    },
    magWell: [0, -0.043, -0.18]
  };
}
