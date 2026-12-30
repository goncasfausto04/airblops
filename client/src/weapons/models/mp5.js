/**
 * MP5K submachine gun.
 *
 * A stamped receiver (a rolled rib and pressed beads along each side, spot welds, a welded foot under the rear
 * drum, an end cap with a sling loop) with an open ejection port on the right, the slotted cocking tube over the
 * barrel with its handle on the left and a hooded front post, a rear drum (or, under an optic, a claw mount with a
 * short rail), the polymer trigger housing with its stippled grip, selector and open trigger guard, the steel
 * magwell with its release, a curved ribbed magazine, a grooved handguard with a vertical grip, and a muzzle cap.
 * The bolt rides in the `charge` group: the port opens as the handle comes back (player/reload.js).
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

const loopGeo = () => Assets.getGeo('mp5_loop', () => new THREE.TorusGeometry(0.008, 0.0018, 8, 24));
const boreGeo = () => Assets.getGeo('mp5_bore', () => new THREE.CircleGeometry(0.0045, 16));

// The receiver's section (the right half, bottom to top): a flat flank, the rolled rib, a groove, the round spine.
const SIDE = [[0.0168, -0.006], [0.017, 0.0072], [0.0181, 0.0088], [0.0181, 0.0112], [0.0168, 0.0128], [0.0142, 0.0142], [0.0138, 0.0166],
  [0.0149, 0.0182], [0.015, 0.0202], [0.0143, 0.0228], [0.0126, 0.0256], [0.0098, 0.0281], [0.006, 0.0298], [0.002, 0.0305]];
const LEFT = SIDE.map(([x, y]) => [-x, y]).reverse();
const RECEIVER = [...SIDE, ...LEFT];
// the same with a channel for the ejection port down its right side, and what fills it before and behind the port
const CHANNEL = [[0.0168, -0.006], [0.0169, 0.0015], [0.003, 0.0015], [0.003, 0.0228], ...SIDE.slice(9), ...LEFT];
const FILL = [[0.003, 0.0015], [0.0169, 0.0015], ...SIDE.slice(1, 10), [0.003, 0.0228]];
const PORT_Z = [-0.046, 0.01];

/** A weld bead's profile: ripples along a thin rod. */
const WELD = [[0, 0]];
for (let i = 0; i < 12; i++) WELD.push([0.0009, i * 0.0019 + 0.0002], [0.0013, i * 0.0019 + 0.001]);
WELD.push([0.0009, 0.023], [0, 0.0232]);

// The cocking tube's section with the handle's slot in its left side.
const TUBE = 0.0108;
const SLOTTED = [];
for (let i = 0, a0 = Math.PI, a1 = 3 * Math.PI - Math.asin(0.0058 / TUBE); i <= 24; i++) {
  const a = a0 + (a1 - a0) * i / 24;
  SLOTTED.push([TUBE * Math.cos(a), TUBE * Math.sin(a)]);
}
SLOTTED.push([-0.004, 0.0058], [-0.004, 0]);

/** One ring of the handguard: rounded corners and three grooves (depth g) down each side. */
function guardRing(z, w, lo, hi, g) {
  const half = [];
  for (let i = 0; i <= 4; i++) { const a = -Math.PI / 2 + i * Math.PI / 8; half.push([0.009 + 0.006 * Math.cos(a), -0.016 + 0.006 * Math.sin(a)]); }
  for (const y of [-0.0095, -0.0035, 0.0025]) half.push([0.015, y - 0.0013], [0.015 - g, y - 0.0007], [0.015 - g, y + 0.0007], [0.015, y + 0.0013]);
  for (let i = 0; i <= 3; i++) { const a = i * Math.PI / 6; half.push([0.011 + 0.004 * Math.cos(a), 0.008 + 0.004 * Math.sin(a)]); }
  const fit = half.map(([x, y]) => [x * w / 0.015, lo + (y + 0.022) * (hi - lo) / 0.034]);
  return { z, pts: [...fit, ...fit.map(([x, y]) => [-x, y]).reverse()] };
}
const HANDGUARD = [
  [-0.258, 0.0108, -0.011, 0.005, 0], [-0.2568, 0.0128, -0.0165, 0.0085, 0], [-0.254, 0.0144, -0.0202, 0.011, 0], [-0.25, 0.015, -0.022, 0.012, 0],
  [-0.246, 0.015, -0.022, 0.012, 0], [-0.2445, 0.015, -0.022, 0.012, 0.0011], [-0.1755, 0.015, -0.022, 0.012, 0.0011], [-0.174, 0.015, -0.022, 0.012, 0],
  [-0.17, 0.015, -0.0215, 0.012, 0], [-0.152, 0.015, -0.013, 0.012, 0], [-0.148, 0.0145, -0.0122, 0.012, 0]
];

// The magazine's front and back edges [z, y], top to bottom, and a band between them (0 the front, 1 the back).
const MAG_F = [[-0.016, 0.03], [-0.021, -0.05], [-0.033, -0.1], [-0.054, -0.149]];
const MAG_B = [[0.016, 0.03], [0.011, -0.054], [-0.002, -0.11], [-0.025, -0.161]];
function magBand(f0, f1, t0, t1, n = 14) {
  const curve = (e) => new THREE.CatmullRomCurve3(e.map(([z, y]) => new THREE.Vector3(z, y, 0)));
  const F = curve(MAG_F), B = curve(MAG_B), edge = (f, t) => { const p = F.getPoint(t).lerp(B.getPoint(t), f); return [p.x, p.y]; };
  const at = (i) => t0 + (t1 - t0) * i / n, a = [], b = [];
  for (let i = 0; i <= n; i++) { a.push(edge(f0, at(i))); b.unshift(edge(f1, at(i))); }
  return [...a, ...b];
}

export function buildMP5(K, R, parts, look = null) {
  const fine = !K.lod;
  // ---- receiver: the stamping with its port, the end cap ----
  if (fine) {
    const [p0, p1] = PORT_Z, pm = (p0 + p1) / 2, pl = p1 - p0;
    K.section(R, 'mp5_rec', CHANNEL, 0.272, M.steelDark, { z: -0.022, edge: 0 });                    // one piece, so the spine has no seams
    K.section(R, 'mp5_fill_f', FILL, p0 + 0.158, M.steelDark, { z: (p0 - 0.158) / 2, edge: 0 });
    K.section(R, 'mp5_fill_r', FILL, 0.114 - p1, M.steelDark, { z: (0.114 + p1) / 2, edge: 0 });
    K.box(R, 0.0006, 0.0205, pl - 0.001, M.inset, 0.0034, 0.0121, pm, 0);                            // the dark inside the port
    K.box(R, 0.0125, 0.0006, pl - 0.001, M.inset, 0.0096, 0.0019, pm, 0);
    K.lathe(R, 'mp5_chamber', [[0, 0], [0.0088, 0], [0.0088, 0.0014], [0.0052, 0.0014], [0.0052, 0.0006], [0, 0.0006]], M.steel, 0.005, 0.012, p0 + 0.0013, 20).rotation.y = Math.PI;
  } else {
    K.section(R, 'mp5_stamping', RECEIVER, 0.272, M.steelDark, { z: -0.022 });
    K.box(R, 0.002, 0.019, 0.056, M.inset, 0.0176, 0.012, -0.018);
    K.box(R, 0.002, 0.012, 0.05, M.steelBright, 0.018, 0.012, -0.016);
  }
  K.section(R, 'mp5_cap', [[-0.018, -0.008], [0.018, -0.008], [0.0185, 0.018, 0.004], [0.0115, 0.0318, 0.009], [-0.0115, 0.0318, 0.009], [-0.0185, 0.018, 0.004]], 0.012, M.polymer, { z: 0.118, edge: 0.003, seg: 2 });
  if (fine) {
    const bead = (key, z0, z1, s) => K.shape(R, key, [[z0, 0.0005, 0.0024], [z1, 0.0005, 0.0024], [z1, 0.0055, 0.0024], [z0, 0.0055, 0.0024]],
      0.0026, M.steelDark, { x: s * 0.0165, edge: 0.0008 });
    for (const s of [-1, 1]) {
      bead('mp5_bead_f', -0.146, -0.098, s);                                                        // pressed beads
      if (s < 0) bead('mp5_bead_l', -0.036, 0.07, s); else bead('mp5_bead_r', 0.022, 0.07, s);
      for (let i = 0; i < 4; i++) K.cylX(R, 0.0017, 0.0019, 0.0006, M.steel, s * 0.0169, -0.0032, -0.086 + i * 0.0113, 12);   // the magwell's spot welds
      for (const z of [-0.072, 0.03]) K.box(R, 0.004, 0.005, 0.016, M.steelDark, s * 0.014, 0.022, z, 0.0008);   // claw lugs
    }
    for (const z of [0.087, -0.052]) {
      K.cylX(R, 0.0044, 0.0044, 0.0352, M.inset, 0, 0.002, z, 16);
      K.cylX(R, 0.0036, 0.0036, 0.037, M.steel, 0, 0.002, z, 16);
      K.cylX(R, 0.0018, 0.0018, 0.0376, M.inset, 0, 0.002, z, 10);
    }
    // the cap's raised plate, its cross pin and the sling loop on a bracket
    K.section(R, 'mp5_capplate', [[-0.0125, 0.005, 0.002], [0.0125, 0.005, 0.002], [0.0125, 0.0175, 0.003], [0.008, 0.025, 0.004], [-0.008, 0.025, 0.004], [-0.0125, 0.0175, 0.003]], 0.004, M.polymer, { z: 0.1236, edge: 0.0008 });
    for (let i = 0; i < 4; i++) K.box(R, 0.017, 0.0011, 0.0008, M.inset, 0, 0.0085 + i * 0.0034, 0.1256, 0);
    K.cylX(R, 0.0032, 0.0032, 0.0376, M.steel, 0, 0.0015, 0.1175, 14);
    K.box(R, 0.013, 0.0062, 0.006, M.steel, 0, -0.002, 0.1255, 0.0012);
    K.add(R, loopGeo(), M.steel, 0, -0.002, 0.132, Math.PI / 2, 0, 0);
  }
  // The claw mount replaces the rear drum. The fixed front hood stays below the optics.
  const sight = sightOf('mp5k', look), sy = Config.WEAPONS.mp5k.sightY;
  if (sight === 'iron') {
    drumSight(K, R, sy, 0.029, 0.085);
    if (fine) {   // its foot, welded down each side
      K.section(R, 'mp5_foot', [[-0.0138, 0.021], [0.0138, 0.021], [0.0126, 0.0294], [-0.0126, 0.0294]], 0.024, M.steelDark, { z: 0.085, edge: 0.0005, seg: 1 });
      for (const s of [-1, 1]) K.lathe(R, 'mp5_weld', WELD, M.steelDark, s * 0.0139, 0.0231, 0.0966, 8);
    }
  } else {
    if (fine) [-0.072, 0.03].forEach((z) => [-1, 1].forEach((sx) => K.box(R, 0.004, 0.012, 0.014, M.steelDark, sx * 0.0175, 0.028, z, 0.001)));
    K.rail(R, 0.15, 0, 0.0405, -0.02);
  }

  // ---- cocking tube, handle, front sight; barrel and cap ----
  if (fine) {
    K.cylZ(R, TUBE, TUBE, 0.0165, M.steelDark, 0, 0.022, -0.25425, 24);
    K.section(R, 'mp5_tube', SLOTTED, 0.081, M.steelDark, { y: 0.022, z: -0.2055, edge: 0 });
    K.cylZ(R, TUBE, TUBE, 0.0175, M.steelDark, 0, 0.022, -0.15625, 24);
    K.box(R, 0.0006, 0.0056, 0.0808, M.inset, -0.0044, 0.0249, -0.2055, 0);                          // the dark in the slot
    K.box(R, 0.005, 0.0006, 0.0808, M.inset, -0.0068, 0.0223, -0.2055, 0);
  } else K.cylZ(R, TUBE, TUBE, 0.115, M.steelDark, 0, 0.022, -0.205, 18);
  K.lathe(R, 'mp5_tcap', [[0, 0], [0.0112, 0], [0.0112, 0.006], [0.009, 0.009], [0, 0.009]], M.steelDark, 0, 0.022, -0.262, 18);
  // Short, ribbed cocking paddle angled back toward the shooter, clear of the aperture. It lies outside the tube, on a
  // stem in the slot, and rests at the slot's front: the open slot runs from the band (z -0.243) to the collar (-0.167),
  // and the 55 mm pull (PULL in player/reload.js) has to end inside it.
  const handle = parts.charge = K.group(R, 'charge');
  K.shape(handle, 'mp5_paddle2', [[-0.242, 0.022], [-0.238, 0.029], [-0.223, 0.028], [-0.223, 0.021]],
    0.0173, M.polymer, { x: -0.01985, edge: 0.0015, seg: 1 });
  if (fine) {
    K.box(handle, 0.0085, 0.0044, 0.011, M.steel, -0.009, 0.0251, -0.231, 0.0004);                    // the stem
    for (let i = 0; i < 4; i++) K.box(handle, 0.0015, 0.007, 0.0015, M.inset, -0.028, 0.025, -0.237 + i * 0.0035, 0);
    // the bolt, closed behind the port, with its extractor
    K.lathe(handle, 'mp5_bolt', [[0, 0], [0.0084, 0], [0.0092, 0.001], [0.0092, 0.017], [0.0084, 0.0178], [0.0084, 0.0198], [0.0092, 0.0206], [0.0092, 0.061], [0, 0.061]], M.steelBright, 0.005, 0.0121, 0.0165, 26);
    K.box(handle, 0.0022, 0.0036, 0.024, M.steel, 0.0134, 0.0135, -0.032, 0.0006);
    // the tube's welded collar, and the front sight's band
    K.lathe(R, 'mp5_collar', [[0.0106, 0], [0.0117, 0.0004], [0.0121, 0.0013], [0.0117, 0.0022], [0.0114, 0.0024], [0.0122, 0.0032], [0.0122, 0.0095], [0.0116, 0.0105], [0.0106, 0.0105]], M.steelDark, 0, 0.022, -0.1565, 28);
    K.lathe(R, 'mp5_band', [[0.0106, 0], [0.0116, 0.0008], [0.0116, 0.0132], [0.0106, 0.014]], M.steelDark, 0, 0.022, -0.243, 28);
  }
  hoodedPost(K, R, sy, -0.25);
  K.cylZ(R, 0.0088, 0.0088, 0.07, M.steel, 0, 0.002, -0.27, 16);
  K.lathe(R, 'mp5_lug2', [[0, 0], [0.0102, 0], [0.0108, 0.002], [0.0108, 0.017], [0.0094, 0.02], [0.0045, 0.02], [0.0045, 0.017], [0, 0.017]], M.steelDark, 0, 0.002, -0.298, 18);

  if (fine) {
    K.add(R, boreGeo(), M.inset, 0, 0.002, -0.3158, 0, Math.PI, 0);
    for (let i = 0; i < 16; i++) {   // the cap's flutes
      const a = i * Math.PI / 8;
      K.box(R, 0.0016, 0.0008, 0.011, M.inset, 0.0106 * Math.cos(a), 0.002 + 0.0106 * Math.sin(a), -0.3075, 0, 0, 0, a + Math.PI / 2);
    }
    K.lathe(R, 'mp5_ferrule', [[0.0086, 0], [0.0102, 0], [0.0102, 0.004], [0.0094, 0.0052], [0.0086, 0.0052]], M.steelDark, 0, 0.002, -0.2565, 24);
  }

  // ---- front: polymer handguard (its grooves cut inward, so the glove's surface stays put), vertical grip ----
  if (fine) {
    K.loft(R, 'mp5_hg2', HANDGUARD.map((r) => guardRing(...r)), M.polymer, { crease: 35 });
    K.cylX(R, 0.0032, 0.0032, 0.0304, M.inset, 0, 0.0075, -0.2495, 14);                              // retaining pin, in its hole
    K.cylX(R, 0.0024, 0.0024, 0.0312, M.steel, 0, 0.0075, -0.2495, 14);
    // the outline of 'mp5_vfg' (which the AUG shares) in three: collar, stippled sleeve, foot
    const down = (m) => { m.rotation.x = -Math.PI / 2; };
    down(K.lathe(R, 'mp5_vfg_top', [[0, 0], [0.0128, 0], [0.0139, 0.0095], [0.0132, 0.0102], [0.0132, 0.013], [0, 0.013]], M.polymer, 0, -0.018, -0.205, 28));
    down(K.loft(R, 'mp5_vfg_mid', [[-0.0705, 0.0134], [-0.07, 0.014], [-0.064, 0.0145], [-0.058, 0.0148], [-0.052, 0.0144], [-0.046, 0.0138], [-0.04, 0.0142], [-0.034, 0.0146], [-0.028, 0.0141], [-0.022, 0.0136], [-0.016, 0.0139], [-0.0118, 0.0141], [-0.0112, 0.0134]]
      .map(([z, r]) => [z, -r, r, r, 2]), M.rubber, { y: -0.018, z: -0.205, n: 28 }));
    down(K.lathe(R, 'mp5_vfg_foot', [[0, 0.069], [0.0132, 0.069], [0.0132, 0.0716], [0.0149, 0.0724], [0.0172, 0.078], [0.0176, 0.086], [0.0165, 0.0885], [0.012, 0.09], [0, 0.09]], M.polymer, 0, -0.018, -0.205, 28));
  } else {
    K.shape(R, 'mp5_hg', [[-0.148, 0.012], [-0.25, 0.012, 0.004], [-0.258, -0.004, 0.004], [-0.252, -0.022, 0.006], [-0.17, -0.022, 0.006], [-0.15, -0.012, 0.004]], 0.03, M.polymer, { edge: 0.006, seg: 3 });
    K.lathe(R, 'mp5_vfg', [[0, 0], [0.0128, 0], [0.0142, 0.012], [0.0136, 0.022], [0.0146, 0.034], [0.0138, 0.046], [0.0148, 0.058], [0.014, 0.07], [0.0172, 0.078], [0.0176, 0.086], [0.012, 0.09], [0, 0.09]],
      M.polymer, 0, -0.018, -0.205, 20).rotation.x = -Math.PI / 2;   // the lathe runs along -Z: turn it to hang down
  }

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
    K.cylX(R, 0.0062, 0.0062, 0.0014, M.steel, 0.0165, -0.008, 0.042, 20);                            // its axle on the right
    K.box(R, 0.0008, 0.0012, 0.0088, M.inset, 0.0171, -0.008, 0.042, 0, 0.5, 0, 0);
    for (const s of [-1, 1]) {
      [[-0.0078, M.steelBright], [-0.0128, M.shellRed], [-0.0178, M.shellRed]].forEach(([y, mat]) => K.cylX(R, 0.0008, 0.0008, 0.0006, mat, s * 0.0161, y, 0.0185, 12));   // safe, single, auto
      for (const z of [0.082, -0.026]) {                                                              // the housing's pins, in their holes
        K.cylX(R, 0.0034, 0.0034, 0.0008, M.inset, s * 0.0159, -0.0105, z, 14);
        K.cylX(R, 0.0025, 0.0025, 0.0014, M.steel, s * 0.0159, -0.0105, z, 14);
      }
    }
    K.cylX(R, 0.0036, 0.0036, 0.004, M.steel, 0.0162, -0.0105, -0.037, 16);                           // magazine release button
    // stippled panels down the grip's sides, and its base plate
    K.shape(R, 'mp5_panel', [[0.0465, -0.04, 0.004], [0.072, -0.035, 0.004], [0.0755, -0.06], [0.0835, -0.1], [0.086, -0.1135, 0.004], [0.0675, -0.116, 0.004], [0.061, -0.1], [0.0535, -0.076]],
      0.0308, M.rubber, { edge: 0.0004, seg: 1 });
    K.shape(R, 'mp5_gripbase', [[0.062, -0.1225, 0.001], [0.0955, -0.1188, 0.001], [0.0968, -0.1236, 0.002], [0.0618, -0.128, 0.002]], 0.0252, M.polymer, { edge: 0.0015 });
  }

  // ---- magwell and paddle release ----
  K.shape(R, 'mp5_well2', [[-0.046, -0.004], [-0.09, -0.004], [-0.092, -0.048, 0.002], [-0.046, -0.048, 0.002]], 0.027, M.steelDark, { edge: 0.0015, seg: 1 });
  K.shape(R, 'mp5_wlip', [[-0.0455, -0.043], [-0.0925, -0.043], [-0.093, -0.051, 0.0015], [-0.045, -0.051, 0.0015]], 0.029, M.steelDark, { edge: 0.0012, seg: 1 });
  if (fine) {
    K.box(R, 0.016, 0.004, 0.012, M.steel, 0, -0.05, -0.04, 0.001, -0.35, 0, 0);
    [-0.08, -0.0685, -0.057].forEach((z) => K.shape(R, 'mp5_wellrib', [[-0.0028, -0.0105, 0.0026], [0.0028, -0.0105, 0.0026], [0.0028, -0.0385, 0.0026], [-0.0028, -0.0385, 0.0026]],
      0.0288, M.steelDark, { z, edge: 0.0008 }));                                                    // pressed ribs
  }

  // ---- magazine: curved, two pressed ribs down each side ----
  // (extended: the same magazine drawn out down its length, 32 -> 45 rounds)
  const ext = extended('mp5k', look), k = ext ? 1.3 : 1, e = ext ? 'x' : '';
  const ky = (pts) => pts.map(([z, y, r]) => (r === undefined ? [z, y < 0 ? y * k : y] : [z, y < 0 ? y * k : y, r]));
  const mag = K.group(R, 'mag', 0, -0.044, -0.068);
  if (fine) K.shape(mag, `mp5_mag4${e}`, ky(magBand(0, 1, 0, 1)), 0.02, M.steel, { edge: 0.0016, seg: 2 });
  else K.shape(mag, `mp5_mag3${e}`, ky([
    [0.016, 0.03], [-0.016, 0.03], [-0.021, -0.05, 0.04], [-0.033, -0.1, 0.05],
    [-0.054, -0.149, 0.003], [-0.025, -0.161, 0.003], [-0.002, -0.11, 0.05], [0.011, -0.054, 0.04]
  ]), 0.02, M.steel, { edge: 0.0016, seg: 1 });
  if (fine) {
    [[0.2, 0.36], [0.56, 0.72]].forEach(([a, b], i) => K.shape(mag, `mp5_mrib4${i}${e}`, ky(magBand(a, b, 0.3, 0.93)), 0.0216, M.steel, { edge: 0.0007, seg: 1 }));
    K.shape(mag, `mp5_mspine${e}`, ky(magBand(0.93, 1.03, 0.3, 0.96)), 0.0075, M.steel, { edge: 0.0006, seg: 1 });   // the folded seam down its back
    // Match the floorplate to the slope of the stretched magazine too.
    K.box(mag, 0.024, 0.006, 0.037, M.polymer, 0, -0.155 * k, -0.0395, 0.0015, Math.atan2(0.012 * k, 0.029));
  }
  mag.userData.extension = [-0.101 * (k - 1), 0];
  parts.mag = mag;
  mountSight(K, R, 'mp5k', sight);
  return {
    grips: { right: [0, -0.066, 0.064], left: [0, -0.06, -0.205] },
    muzzleZ: -0.318, muzzleY: 0.002, ejector: [0.022, 0.012, -0.018], flashScale: 0.85,
    hands: {
      right: { pose: 'mp5R', pos: [0.0353, -0.0495, 0.1328], palm: [-0.998, 0, 0.06], fingers: [-0.06, -0.2, -0.98], elbow: [0.0783, -0.0833, 0.4277] },
      left: { pose: 'mp5L', pos: [-0.0141, -0.058, -0.1415], palm: [0.9553, 0, -0.2955], fingers: [-0.2955, 0, -0.9553], elbow: [-0.1002, -0.1241, 0.1595] }
    },
    magWell: [0, -0.05, -0.068]
  };
}

