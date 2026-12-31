/**
 * UMP45 submachine gun.
 *
 * A square polymer receiver in one piece (a groove along each flank, a sloped nose) with a flat-top rail, an open
 * ejection port on the right and the charging handle in a slot on the left, over the barrel; a raked magwell with a
 * straight, ribbed .45 magazine and its witness slots; a short handguard with side ribs and a rail underneath that
 * carries the vertical grip; a skeleton stock on a hinge; a plain barrel with three lugs; its own iron sights (a
 * peep and a hooded post, folded under an optic).
 * The bolt rides in the `charge` group: the port opens as the handle comes back (player/reload.js).
 *
 * The grip, guard, trigger and foregrip are the MP5K's outlines (its geometry keys), so the fitted hands are too:
 * moving one here needs a refit, and a change to those outlines in mp5.js reaches this gun.
 *
 * Builder signature: (K, R, parts, look) -> info. See weapons/index.js for the coordinate system and the info object.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { M } from '../kit.js';
import { Config } from '../../core/config.js';
import { extended, mountSight, sightOf } from '../attachments.js';
import { hoodedPost, peepSight } from '../optics.js';

const boreGeo = () => Assets.getGeo('ump_bore', () => new THREE.CircleGeometry(0.0058, 18));

// The receiver's section, the right half from the bottom up: a flank with a groove along it, a sloped shoulder, a flat top.
const W = 0.018, TOP = 0.0325;
const SIDE = [[W, -0.0045], [W, 0.0015], [0.0168, 0.0023], [0.0168, 0.0043], [W, 0.0051], [W, 0.0212], [0.0174, 0.0227], [0.0134, 0.0307], [0.0125, 0.0319], [0.0112, TOP]];
const LEFT = SIDE.map(([x, y]) => [-x, y]).reverse();
const RECEIVER = [...SIDE, ...LEFT];
// the same with the ejection port cut into its right side, and with the charging handle's slot in its left
const PORT_Z = [-0.056, 0.004], PORT_Y = [0.0065, 0.0205], PORT_X = 0.003;
const PORTED = [...SIDE.slice(0, 5), [W, PORT_Y[0]], [PORT_X, PORT_Y[0]], [PORT_X, PORT_Y[1]], [W, PORT_Y[1]], ...SIDE.slice(5), ...LEFT];
const SLOT_Z = [-0.236, -0.158], SLOT_Y = [0.0125, 0.0185], SLOT_X = -0.0085;
const SLOTTED = [...SIDE, ...LEFT.slice(0, 5), [-W, SLOT_Y[1]], [SLOT_X, SLOT_Y[1]], [SLOT_X, SLOT_Y[0]], [-W, SLOT_Y[0]], ...LEFT.slice(5)];

const mid = ([a, b]) => (a + b) / 2, len = ([a, b]) => b - a;

// The magazine leans forward: its foot is this much further to the front per metre down.
const LEAN = 0.1, MAG_LEN = 0.146;

export function buildUMP(K, R, parts, look = null) {
  const fine = !K.lod;
  // flat-shaded: smoothed over its shoulder, each length would shade by its own cut-outs and show a step at the joints
  const run = (key, pts, z0, z1) => K.section(R, key, pts, z1 - z0, M.polymer, { z: (z0 + z1) / 2, edge: 0 }).geometry.computeVertexNormals();

  // ---- receiver ----
  if (fine) {
    run('ump_rec_r', RECEIVER, PORT_Z[1], 0.106);
    run('ump_rec_p', PORTED, ...PORT_Z);
    run('ump_rec_m', RECEIVER, SLOT_Z[1], PORT_Z[0]);
    run('ump_rec_s', SLOTTED, ...SLOT_Z);
    // the dark at the back of the port and of the slot, and the chamber's mouth
    K.box(R, 0.0006, len(PORT_Y), len(PORT_Z) - 0.001, M.inset, PORT_X + 0.0004, mid(PORT_Y), mid(PORT_Z), 0);
    K.box(R, W - PORT_X - 0.002, 0.0006, len(PORT_Z) - 0.001, M.inset, (W + PORT_X) / 2 - 0.0005, PORT_Y[0] + 0.0004, mid(PORT_Z), 0);
    K.box(R, 0.0006, len(SLOT_Y), len(SLOT_Z) - 0.001, M.inset, SLOT_X - 0.0004, mid(SLOT_Y), mid(SLOT_Z), 0);
    K.box(R, -W - SLOT_X + 0.0194, 0.0006, len(SLOT_Z) - 0.001, M.inset, (SLOT_X - W) / 2 + 0.0004, SLOT_Y[0] + 0.0004, mid(SLOT_Z), 0);
    K.lathe(R, 'ump_chamber', [[0, 0], [0.0072, 0], [0.0072, 0.0014], [0.0052, 0.0014], [0.0052, 0.0006], [0, 0.0006]], M.steel, 0.0095, mid(PORT_Y), PORT_Z[0] + 0.0013, 20).rotation.y = Math.PI;
  } else {
    run('ump_rec_w', [[W, -0.0045], [W, 0.0215], [0.0115, TOP], [-0.0115, TOP], [-W, 0.0215], [-W, -0.0045]], SLOT_Z[0], 0.106);
    K.box(R, 0.002, len(PORT_Y), len(PORT_Z), M.inset, W - 0.0004, mid(PORT_Y), mid(PORT_Z));
    K.box(R, 0.002, 0.009, 0.05, M.steelBright, W, mid(PORT_Y), mid(PORT_Z));
  }
  // the nose slopes down to the barrel; the end cap carries the stock's hinge
  K.shape(R, 'ump_nose', [[-0.235, -0.0045], [-0.235, TOP], [-0.243, TOP - 0.0005, 0.004], [-0.257, 0.0165, 0.005], [-0.257, -0.0045]], 0.0352, M.polymer, { edge: 0.004, seg: 2 });
  K.section(R, 'ump_cap', [[-0.0186, -0.0075, 0.002], [0.0186, -0.0075, 0.002], [0.0186, 0.022, 0.003], [0.0122, 0.0334, 0.003], [-0.0122, 0.0334, 0.003], [-0.0186, 0.022, 0.003]],
    0.015, M.polymer, { z: 0.1125, edge: 0.0022, seg: 2 });
  if (fine) {
    for (const s of [-1, 1]) {
      // a raised panel behind the port and the slot, two receiver pins in their holes
      K.shape(R, 'ump_panel', [[0.018, 0.0085, 0.002], [0.09, 0.0085, 0.002], [0.09, 0.0185, 0.002], [0.028, 0.0185, 0.002]], 0.0012, M.polymer, { x: s * (W + 0.0002), edge: 0.0005, seg: 1 });
      for (const z of [0.098, -0.108]) {
        K.cylX(R, 0.0042, 0.0042, 0.0008, M.inset, s * (W + 0.0001), 0.0125, z, 18);
        K.cylX(R, 0.0033, 0.0033, 0.0016, M.steel, s * (W + 0.0001), 0.0125, z, 16);
      }
      for (let i = 0; i < 3; i++) K.box(R, 0.0016, 0.0125, 0.0045, M.polymer, s * W, 0.0128, -0.121 - i * 0.0085, 0.0006);   // grip ribs ahead of the pin
    }
    K.shape(R, 'ump_deflect', [[0.0062, 0.0075], [0.0145, 0.0095, 0.002], [0.0145, 0.0185, 0.002], [0.0062, 0.0205]], 0.006, M.polymer, { x: W, edge: 0.0016 });   // brass deflector
  }

  // ---- the rail on top and the sights ----
  const sight = sightOf('ump45', look), sy = Config.WEAPONS.ump45.sightY, railTop = 0.0385;
  K.rail(R, 0.292, 0, railTop, -0.084);
  if (sight === 'iron') {
    peepSight(K, R, sy, railTop, 0.045);
    hoodedPost(K, R, sy, -0.216);
    K.box(R, 0.017, 0.0055, 0.02, M.steelDark, 0, sy - 0.0172, -0.216, 0.001);
  } else {   // both folded flat
    for (const z of [0.049, -0.216]) {
      K.box(R, 0.022, 0.006, 0.022, M.polymer, 0, railTop + 0.002, z, 0.0012);
      K.box(R, 0.017, 0.003, 0.018, M.steelDark, 0, railTop + 0.0058, z, 0.0008);
    }
  }

  // ---- barrel: a collar at the nose, three lugs, the muzzle ----
  K.cylZ(R, 0.0088, 0.0088, 0.062, M.steel, 0, 0, -0.279, fine ? 24 : 12);
  K.lathe(R, 'ump_collar', [[0, 0], [0.0124, 0], [0.0124, 0.004], [0.0112, 0.0058], [0, 0.0058]], M.steelDark, 0, 0, -0.2555, fine ? 28 : 12);
  K.lathe(R, 'ump_muzzle', [[0, 0], [0.0098, 0], [0.0104, 0.0008], [0.0104, 0.0092], [0.0092, 0.011], [0.006, 0.011], [0.006, 0.008], [0, 0.008]], M.steelDark, 0, 0, -0.304, fine ? 28 : 12);
  if (fine) {
    K.add(R, boreGeo(), M.inset, 0, 0, -0.3122, 0, Math.PI, 0);
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + i * Math.PI * 2 / 3;
      K.box(R, 0.0055, 0.004, 0.008, M.steelDark, Math.cos(a) * 0.0098, Math.sin(a) * 0.0098, -0.288, 0.0008, 0, 0, a - Math.PI / 2);
    }
  }

  // ---- charging handle and bolt ----
  // The handle lies outside the receiver on a stem in the slot, at the slot's front; the pull (PULL in
  // player/reload.js) has to end inside the slot. The paddle is the MP5K's, 8 mm further out and 7 mm lower.
  const handle = parts.charge = K.group(R, 'charge');
  K.shape(handle, 'mp5_paddle2', [[-0.242, 0.022], [-0.238, 0.029], [-0.223, 0.028], [-0.223, 0.021]],
    0.0173, M.polymer, { x: -0.02785, y: -0.0095, edge: 0.0015, seg: 1 });
  if (fine) {
    K.box(handle, 0.013, 0.0044, 0.0095, M.steel, -0.0146, mid(SLOT_Y), -0.2302, 0.0004);
    for (let i = 0; i < 4; i++) K.box(handle, 0.0015, 0.007, 0.0015, M.inset, -0.036, 0.0155, -0.237 + i * 0.0035, 0);
    K.lathe(handle, 'ump_bolt', [[0, 0], [0.0062, 0], [0.007, 0.0008], [0.007, 0.018], [0.0062, 0.0188], [0.0062, 0.021], [0.007, 0.0218], [0.007, 0.0655], [0, 0.0655]], M.steelBright, 0.0102, mid(PORT_Y), 0.0108, 26);
    K.box(handle, 0.0022, 0.0034, 0.025, M.steel, 0.0168, 0.0148, -0.041, 0.0006);                     // extractor
  }

  // ---- lower: trigger housing, grip, guard, trigger, selector ----
  K.shape(R, 'ump_lower', [[0.106, -0.0035], [0.106, -0.013, 0.004], [0.075, -0.02], [0.034, -0.022], [0.012, -0.026], [-0.03, -0.026], [-0.05, -0.03, 0.004], [-0.052, -0.0035]], 0.032, M.polymer, { edge: 0.003 });
  K.shape(R, 'mp5_grip2', [
    [0.03, -0.018], [0.036, -0.036, 0.01], [0.04, -0.05, 0.004], [0.043, -0.06, 0.006], [0.0445, -0.072, 0.004], [0.047, -0.084, 0.006], [0.05, -0.096, 0.004],
    [0.056, -0.115, 0.01], [0.061, -0.127, 0.004], [0.097, -0.123, 0.006], [0.093, -0.1, 0.03], [0.083, -0.05, 0.02], [0.078, -0.025, 0.006], [0.074, -0.016]
  ], 0.03, M.polymer, { edge: 0.0085, seg: 3 });
  K.shape(R, 'mp5_guard', [[-0.032, -0.024], [-0.036, -0.052, 0.006], [0.034, -0.048, 0.008], [0.036, -0.028]], 0.01, M.polymer,
    { edge: 0.0015, holes: [[[-0.027, -0.028], [0.028, -0.028], [0.027, -0.0435, 0.004], [-0.03, -0.046, 0.004]]] });
  K.shape(R, 'mp5_trig', [[-0.002, -0.012], [0.003, -0.012], [0.0042, -0.026, 0.004], [0.0092, -0.0352, 0.002], [0.006, -0.036], [-0.0012, -0.0265, 0.004]], 0.0055, M.steel, { edge: 0.0008 });
  if (fine) {
    K.cylX(R, 0.0062, 0.0062, 0.002, M.steel, -0.0165, -0.0105, 0.042, 16);                           // selector, its axle on the right
    K.box(R, 0.0032, 0.0062, 0.022, M.steel, -0.0178, -0.0105, 0.034, 0.001, -0.3, 0, 0);
    K.cylX(R, 0.0062, 0.0062, 0.0014, M.steel, 0.0165, -0.0105, 0.042, 20);
    K.box(R, 0.0008, 0.0012, 0.0088, M.inset, 0.0171, -0.0105, 0.042, 0, 0.5, 0, 0);
    for (const s of [-1, 1]) [[-0.0092, M.steelBright], [-0.0137, M.shellRed], [-0.0182, M.shellRed]].forEach(([y, mat]) => K.cylX(R, 0.0008, 0.0008, 0.0006, mat, s * 0.0161, y, 0.0185, 12));
    // a stippled panel down the grip's sides, and its base plate
    K.shape(R, 'mp5_panel', [[0.0465, -0.04, 0.004], [0.072, -0.035, 0.004], [0.0755, -0.06], [0.0835, -0.1], [0.086, -0.1135, 0.004], [0.0675, -0.116, 0.004], [0.061, -0.1], [0.0535, -0.076]],
      0.0308, M.rubber, { edge: 0.0004, seg: 1 });
    K.shape(R, 'mp5_gripbase', [[0.062, -0.1225, 0.001], [0.0955, -0.1188, 0.001], [0.0968, -0.1236, 0.002], [0.0618, -0.128, 0.002]], 0.0252, M.polymer, { edge: 0.0015 });
  }

  // ---- magwell, leaning with the magazine, and the paddle release behind it ----
  K.shape(R, 'ump_well', [[-0.05, -0.0035], [-0.1, -0.0035], [-0.1055, -0.053, 0.002], [-0.055, -0.053, 0.002]], 0.0335, M.polymer, { edge: 0.0025, seg: 2 });
  K.shape(R, 'ump_wlip', [[-0.0535, -0.0465], [-0.1062, -0.0465], [-0.1076, -0.0555, 0.0025], [-0.0545, -0.0555, 0.0025]], 0.0362, M.polymer, { edge: 0.0018, seg: 1 });
  if (fine) {
    K.shape(R, 'ump_paddle', [[-0.0455, -0.026], [-0.05, -0.026], [-0.0525, -0.05, 0.001], [-0.0465, -0.056, 0.001], [-0.044, -0.052, 0.002]], 0.015, M.steel, { edge: 0.0008, seg: 1 });
    [-0.0905, -0.078, -0.0655].forEach((z, i) => K.shape(R, `ump_wrib${i}`, [[z, -0.01, 0.0015], [z + 0.0045, -0.01, 0.0015], [z + 0.0015, -0.042, 0.0015], [z - 0.003, -0.042, 0.0015]],
      0.0349, M.polymer, { edge: 0.0007, seg: 1 }));
  }

  // ---- magazine: straight, ribbed, three witness slots a side (extended: drawn out down its length, 25 -> 40) ----
  const ext = extended('ump45', look), k = ext ? 1.36 : 1, e = ext ? 'x' : '', bottom = -MAG_LEN * k;
  const at = (z, y) => [z + LEAN * y, y];                                                              // a point of the leaning magazine
  const mag = K.group(R, 'mag', 0, -0.044, -0.0765);
  K.shape(mag, `ump_mag${e}`, [at(0.0185, 0.034), at(-0.0185, 0.034), at(-0.0185, bottom), at(0.0185, bottom)], 0.0236, M.polymer, { edge: 0.0025, seg: fine ? 2 : 1 });
  K.shape(mag, `ump_magbase${e}`, [at(0.0205, bottom + 0.001), at(-0.0215, bottom + 0.001), [...at(-0.0225, bottom - 0.0085), 0.002], [...at(0.0205, bottom - 0.0085), 0.002]], 0.0272, M.polymer, { edge: 0.0018, seg: 1 });
  if (fine) {
    K.shape(mag, `ump_mspine${e}`, [at(0.0178, -0.02), at(0.0202, -0.02), at(0.0202, bottom + 0.006), at(0.0178, bottom + 0.006)], 0.009, M.polymer, { edge: 0.0006, seg: 1 });
    for (const [i, z] of [-0.0115, 0.0085].entries()) K.shape(mag, `ump_mrib${i}${e}`, [at(z, -0.02), at(z + 0.004, -0.02), at(z + 0.004, bottom + 0.007), at(z, bottom + 0.007)], 0.0248, M.polymer, { edge: 0.0005, seg: 1 });
    for (let i = 0; i < 3; i++) {
      const y = (-0.045 - i * 0.031) * k;
      K.shape(mag, `ump_mslot${i}${e}`, [[...at(-0.0032, y), 0.0012], [...at(0.0042, y), 0.0012], [...at(0.0042, y - 0.013), 0.0012], [...at(-0.0032, y - 0.013), 0.0012]], 0.0241, M.inset, { edge: 0, seg: 1 });
    }
  }
  mag.userData.extension = [bottom + MAG_LEN, LEAN * (bottom + MAG_LEN)];
  parts.mag = mag;

  // ---- handguard and the vertical grip on the rail under it ----
  K.shape(R, 'ump_hg', [[-0.099, -0.0035], [-0.2555, -0.0035], [-0.2555, -0.011, 0.003], [-0.247, -0.0205, 0.004], [-0.108, -0.0205, 0.003], [-0.099, -0.026]], 0.031, M.polymer, { edge: 0.0035, seg: 2 });
  if (fine) {
    for (const s of [-1, 1]) {
      K.box(R, 0.0014, 0.0068, 0.118, M.inset, s * 0.0152, -0.0095, -0.179, 0);                       // a dark channel with ribs across it
      for (let i = 0; i < 9; i++) K.box(R, 0.003, 0.0078, 0.0062, M.polymer, s * 0.0152, -0.0095, -0.1265 - i * 0.0131, 0.0007);
    }
    K.box(R, 0.0205, 0.0035, 0.112, M.steelDark, 0, -0.0215, -0.187, 0.0008);                          // the rail
    for (let i = 0; i < 4; i++) K.box(R, 0.0209, 0.003, 0.005, M.steelDark, 0, -0.0242, -0.139 - i * 0.0095, 0.0006);
    K.box(R, 0.026, 0.0075, 0.031, M.polymer, 0, -0.0233, -0.215, 0.0015);                             // the grip's clamp and its screw
    K.cylX(R, 0.0032, 0.0032, 0.0285, M.steel, 0, -0.0233, -0.215, 14);
  }
  // the outline of 'mp5_vfg' (which the AUG and the MP5K share): collar, stippled sleeve, foot
  const down = (m) => { m.rotation.x = -Math.PI / 2; };
  if (fine) {
    down(K.lathe(R, 'mp5_vfg_top', [[0, 0], [0.0128, 0], [0.0139, 0.0095], [0.0132, 0.0102], [0.0132, 0.013], [0, 0.013]], M.polymer, 0, -0.022, -0.215, 28));
    down(K.loft(R, 'mp5_vfg_mid', [[-0.0705, 0.0134], [-0.07, 0.014], [-0.064, 0.0145], [-0.058, 0.0148], [-0.052, 0.0144], [-0.046, 0.0138], [-0.04, 0.0142], [-0.034, 0.0146], [-0.028, 0.0141], [-0.022, 0.0136], [-0.016, 0.0139], [-0.0118, 0.0141], [-0.0112, 0.0134]]
      .map(([z, r]) => [z, -r, r, r, 2]), M.rubber, { y: -0.022, z: -0.215, n: 28 }));
    down(K.lathe(R, 'mp5_vfg_foot', [[0, 0.069], [0.0132, 0.069], [0.0132, 0.0716], [0.0149, 0.0724], [0.0172, 0.078], [0.0176, 0.086], [0.0165, 0.0885], [0.012, 0.09], [0, 0.09]], M.polymer, 0, -0.022, -0.215, 28));
  } else {
    down(K.lathe(R, 'mp5_vfg', [[0, 0], [0.0128, 0], [0.0142, 0.012], [0.0136, 0.022], [0.0146, 0.034], [0.0138, 0.046], [0.0148, 0.058], [0.014, 0.07], [0.0172, 0.078], [0.0176, 0.086], [0.012, 0.09], [0, 0.09]],
      M.polymer, 0, -0.022, -0.215, 20));
  }

  // ---- skeleton stock on its hinge ----
  K.shape(R, 'ump_stock', [[0.128, 0.0215, 0.003], [0.128, -0.007, 0.003], [0.15, -0.0125, 0.012], [0.262, -0.082, 0.01], [0.312, -0.09, 0.004], [0.312, 0.0205, 0.004]], 0.019, M.polymer,
    { edge: 0.004, seg: 2, holes: [[[0.166, 0.0065, 0.005], [0.288, 0.0045, 0.005], [0.288, -0.064, 0.007], [0.266, -0.063, 0.007], [0.166, -0.004, 0.004]]] });
  K.shape(R, 'ump_butt', [[0.3105, 0.0235, 0.004], [0.3105, -0.0935, 0.004], [0.3225, -0.0905, 0.004], [0.3225, 0.0205, 0.005]], 0.026, M.rubber, { edge: 0.004, seg: 2 });
  if (fine) {
    K.cylY(R, 0.0058, 0.0058, 0.031, M.steel, -0.0105, 0.0075, 0.1235, 20);                            // the hinge, its pin and its knuckles
    for (const y of [-0.0035, 0.0185]) K.cylY(R, 0.0068, 0.0068, 0.0075, M.polymer, -0.0105, y, 0.1235, 20);
    K.box(R, 0.016, 0.023, 0.012, M.polymer, 0.003, 0.0075, 0.1235, 0.0015);
    K.box(R, 0.0035, 0.009, 0.011, M.steel, 0.0118, 0.0075, 0.1245, 0.001);                            // the lock's button
    for (let i = 0; i < 6; i++) K.box(R, 0.0165, 0.0022, 0.0012, M.inset, 0, 0.006 - i * 0.0165, 0.3226, 0);
    for (const s of [-1, 1]) K.shape(R, 'ump_stockrib', [[0.158, 0.0118, 0.0015], [0.3, 0.0105, 0.0015], [0.3, 0.0145, 0.0015], [0.158, 0.0158, 0.0015]], 0.0012, M.polymer, { x: s * 0.0096, edge: 0.0004, seg: 1 });
  } else K.box(R, 0.024, 0.024, 0.012, M.polymer, 0, 0.0075, 0.1235, 0.0015);

  mountSight(K, R, 'ump45', sight);
  return {
    grips: { right: [0, -0.066, 0.064], left: [0, -0.064, -0.215] },
    muzzleZ: -0.315, ejector: [0.022, 0.0138, -0.026], flashScale: 0.95,
    hands: {
      right: { pose: 'mp5R', pos: [0.0353, -0.0495, 0.1328], palm: [-0.998, 0, 0.06], fingers: [-0.06, -0.2, -0.98], elbow: [0.0783, -0.0833, 0.4277] },
      left: { pose: 'mp5L', pos: [-0.0141, -0.062, -0.1515], palm: [0.9553, 0, -0.2955], fingers: [-0.2955, 0, -0.9553], elbow: [-0.1002, -0.1281, 0.1495] }
    },
    magWell: [0, -0.055, -0.08]
  };
}
