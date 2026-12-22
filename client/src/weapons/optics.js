/**
 * Optics and iron sights. `sy` is the optical centre height above the bore, which must match the
 * gun's sightY (Config.WEAPONS for its own sight, weapons/attachments.js for one put on) so aiming
 * down sights lines up.
 * Sights never take a weapon skin: each stands in a group marked plain (weapons/skins.js).
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { M, innerDark } from './kit.js';

/** A group a weapon skin leaves alone. */
export function plain(parent) {
  const g = new THREE.Group();
  g.userData.plain = true;
  parent.add(g);
  return g;
}

/**
 * Holographic sight: a battery body on a rail clamp (cross-bolt and lever), a rounded hood round the
 * window, buttons at the back, windage and elevation turrets on the right, glass front and back.
 */
export function holoSight(K, parent, sy, z, railTop) {
  const p = plain(parent);
  const bodyTop = sy - 0.0185, hl = 0.05, hz = z - 0.01;
  // clamp and body (its front stepped down over the battery compartment)
  K.box(p, 0.03, 0.007, 0.07, M.alloy, 0, railTop + 0.0035, z + 0.006, 0.0015);
  const H = +(bodyTop - railTop).toFixed(4);
  K.shape(p, `holo_body_${H}`, [[0.046, 0.004], [-0.044, 0.004], [-0.046, H - 0.006, 0.004], [-0.036, H + 0.002, 0.003], [0.046, H + 0.002, 0.004]],
    0.034, M.polymer, { edge: 0.003, y: railTop, z });
  // hood: a rounded frame round the window
  const top = sy + 0.0245;
  const T = top - bodyTop;
  K.section(p, 'holo_hood', [[-0.0205, -0.002], [0.0205, -0.002], [0.0205, T, 0.006], [-0.0205, T, 0.006]], hl, M.alloy,
    { y: bodyTop, z: hz, edge: 0.0018, holes: [[[-0.0158, 0.0012], [0.0158, 0.0012], [0.0158, T - 0.0042, 0.003], [-0.0158, T - 0.0042, 0.003]]] });
  if (!K.lod) {
    // rear buttons, side turrets, the clamp's lever and cross-bolt
    [-0.009, 0, 0.009].forEach((x, i) => K.box(p, 0.0065, 0.0055, 0.004, i === 1 ? M.polymer : M.rubber, x, bodyTop - 0.006, z + 0.047, 0.0012));
    K.cylX(p, 0.0058, 0.0058, 0.006, M.alloy, 0.0195, bodyTop - 0.008, z + 0.012, 16);
    K.cylY(p, 0.0052, 0.0052, 0.004, M.alloy, 0.006, bodyTop + 0.0035, z + 0.028, 16);
    K.box(p, 0.004, 0.009, 0.026, M.steelDark, -0.0172, railTop + 0.004, z + 0.006, 0.0012);
    K.cylX(p, 0.003, 0.003, 0.04, M.steel, 0, railTop + 0.002, z - 0.016, 10);
    const glass = Assets.getGeo('holo_glass2', () => new THREE.PlaneGeometry(0.0316, top - bodyTop - 0.0054));
    const gy = (bodyTop + 0.0012 + top - 0.0042) / 2;
    K.add(p, glass, M.lens, 0, gy, hz - hl / 2 + 0.003);
    K.add(p, glass, M.lens, 0, gy, hz + hl / 2 - 0.003);
    K.add(p, Assets.getGeo('holo_ring', () => new THREE.RingGeometry(0.0044, 0.0053, 40)), M.reticle, 0, sy, hz - hl / 2 + 0.0045);
    K.add(p, Assets.getGeo('holo_dot', () => new THREE.CircleGeometry(0.00075, 12)), M.reticle, 0, sy, hz - hl / 2 + 0.0045);
    [[0, 0.0062], [0, -0.0062], [0.0062, 0], [-0.0062, 0]].forEach(([dx, dy]) =>
      K.add(p, Assets.getGeo('holo_tick', () => new THREE.PlaneGeometry(0.0006, 0.0006)), M.reticle, dx, sy + dy, hz - hl / 2 + 0.0045));
  }
}

export function redDot(K, parent, sy, z, railTop) {
  const p = plain(parent);
  const r = 0.0158, len = 0.044;
  K.box(p, 0.024, sy - r - railTop + 0.004, 0.034, M.alloy, 0, (railTop + sy - r + 0.004) / 2, z, 0.002);
  K.box(p, 0.032, 0.008, 0.03, M.steel, 0, railTop + 0.004, z, 0.0015);
  K.add(p, Assets.cylGeo(r, r, len, K.lod ? 8 : 28, !K.lod), M.alloy, 0, sy, z, Math.PI / 2, 0, 0);
  if (!K.lod) {
    K.add(p, Assets.cylGeo(r * 0.96, r * 0.96, len, 28, true), innerDark, 0, sy, z, Math.PI / 2, 0, 0);
    const lip = Assets.latheGeo('rd_lip', [[r * 0.84, 0], [r * 1.12, 0], [r * 1.12, 0.007], [r * 0.84, 0.007], [r * 0.84, 0]], 28);
    K.add(p, lip, M.alloy, 0, sy, z + len / 2 + 0.0035);
    K.add(p, lip, M.alloy, 0, sy, z - len / 2 + 0.0035);
    K.cylY(p, 0.0062, 0.0062, 0.009, M.alloy, 0, sy + r + 0.0035, z, 14);
    K.cylX(p, 0.0062, 0.0062, 0.009, M.alloy, r + 0.0035, sy, z, 14);
    K.add(p, Assets.getGeo('rd_lens', () => new THREE.CircleGeometry(r * 0.84, 24)), M.lens, 0, sy, z - len / 2 + 0.002);
    K.add(p, Assets.getGeo('rd_dot', () => new THREE.CircleGeometry(0.00085, 12)), M.reticle, 0, sy, z - len / 2 + 0.0025);
  }
}

/**
 * The AWP's scope: a 30 mm tube in two broad rings (clamp, post, split ring with its cap screws), a turret
 * block with the elevation and windage drums and the focus drum on the left, a flared objective with a
 * recessed glass, the magnification ring with its lever ahead of the eyepiece.
 */
export function scope(K, parent, sy, z, railTop) {
  const p = plain(parent), fine = !K.lod;
  // z = centre of the main tube; objective toward -Z, ocular toward +Z
  const r = 0.0152, tz = z - 0.008;
  K.cylZ(p, r, r, 0.17, M.steelDark, 0, sy, z, 28);
  K.lathe(p, 'sc_obj2', !fine ? [[r - 0.001, -0.003], [r, 0.01], [0.0255, 0.05], [0.0255, 0.108], [0.022, 0.108], [0, 0.104]] : [[0, 0], [r * 0.9, 0], [r, 0.001], [r, 0.01], [0.0168, 0.018], [0.0242, 0.046], [0.0255, 0.051], [0.0255, 0.076], [0.0249, 0.0766], [0.0249, 0.0784], [0.0255, 0.079],
    [0.0255, 0.107], [0.0247, 0.1085], [0.0228, 0.1085], [0.0222, 0.1], [0, 0.1]], M.steelDark, 0, sy, z - 0.085, 36);
  K.lathe(p, 'sc_oc2', !fine ? [[0, 0.002], [0.0186, 0], [0.0207, 0.003], [0.0207, 0.036], [0.019, 0.06], [r - 0.001, 0.073]] : [[0, 0.004], [0.0176, 0.004], [0.0186, 0], [0.0202, 0.0004], [0.0207, 0.003], [0.0207, 0.016], [0.02, 0.0168], [0.02, 0.0185], [0.0207, 0.0193], [0.0207, 0.036], [0.0188, 0.045], [0.0188, 0.048],
    [0.0196, 0.0486], [0.0196, 0.0592], [0.0188, 0.0598], [0.0165, 0.064], [r, 0.07], [0, 0.07]], M.steelDark, 0, sy, z + 0.155, 32);
  const drum = !fine ? [[0, -0.013], [0.0112, -0.013], [0.0112, 0.0045], [0, 0.0045]] : [[0, -0.013], [0.0104, -0.013], [0.0112, -0.0122], [0.0112, -0.004], [0.0104, -0.0034], [0.0104, -0.0024], [0.0118, -0.0018], [0.0118, 0.0045], [0, 0.0045]];
  const turret = (dir, dist) => {   // a drum along +X (1), -X (-1) or +Y (0), its foot this far from the tube's axis
    const m = K.lathe(p, 'sc_drum', drum, M.steelDark, dir * dist, sy + (dir ? 0 : dist), tz, 24);
    if (dir) m.rotation.y = dir * Math.PI / 2; else m.rotation.x = -Math.PI / 2;
  };
  turret(0, r + 0.0075); turret(1, r + 0.0075); turret(-1, r + 0.0055);
  K.section(p, 'sc_block', [[-0.0185, -0.0105, 0.005], [0.0185, -0.0105, 0.005], [0.0185, 0.0105, 0.004], [0.0105, 0.0185, 0.004], [-0.0105, 0.0185, 0.004], [-0.0185, 0.0105, 0.004]], 0.031, M.steelDark, { y: sy, z: tz, edge: 0.0025 });
  if (fine) {
    for (let i = 0; i < 20; i++) {   // the drums' fluted caps and the magnification ring's grip
      const a = i * Math.PI / 10, c = Math.cos(a), s = Math.sin(a);
      K.box(p, 0.0014, 0.0066, 0.001, M.steelDark, 0.0113 * s, sy + r + 0.0161, tz + 0.0113 * c, 0, 0, a);
      K.box(p, 0.0066, 0.0014, 0.001, M.steelDark, r + 0.0161, sy + 0.0113 * s, tz + 0.0113 * c, 0, -a);
      K.box(p, 0.0014, 0.0009, 0.0086, M.steelDark, 0.0198 * c, sy + 0.0198 * s, z + 0.1011, 0, 0, 0, a + Math.PI / 2);
    }
    for (let i = -3; i <= 3; i++) {   // the elevation drum's scale, toward the shooter
      const a = i * 0.24;
      K.box(p, 0.0004, i % 3 ? 0.0012 : 0.0022, 0.0002, M.steelBright, 0.0119 * Math.sin(a), sy + r + 0.0068, tz + 0.0119 * Math.cos(a), 0, 0, a);
    }
    K.box(p, 0.0045, 0.0075, 0.006, M.steelDark, 0, sy + 0.0222, z + 0.1011, 0.001);                  // throw lever
    K.add(p, Assets.getGeo('sc_lens_f2', () => new THREE.CircleGeometry(0.0224, 28)), M.lensDark, 0, sy, z - 0.085 - 0.1012, 0, Math.PI, 0);
    K.add(p, Assets.getGeo('sc_lens_r2', () => new THREE.CircleGeometry(0.0178, 28)), M.lensDark, 0, sy, z + 0.1512);
  }
  [z + 0.052, z - 0.062].forEach((zz) => {
    const h = sy - railTop, k = mm(h);
    K.section(p, `sc_ring_${k}`, [[-0.0142, -0.0085], [-0.0112, -0.0085], [-0.0112, -0.0008], [0.0112, -0.0008], [0.0112, -0.0085], [0.0142, -0.0085], [0.0158, -0.004, 0.001], [0.0142, 0.004, 0.002], [0.0122, 0.0075, 0.004],
      [0.0152, h - 0.0095, 0.006], [0.0222, h - 0.0035, 0.001], [0.0222, h + 0.0035, 0.001], [0.016, h + 0.0105, 0.005], [0.0085, h + 0.0186, 0.006], [-0.0085, h + 0.0186, 0.006], [-0.016, h + 0.0105, 0.005],
      [-0.0222, h + 0.0035, 0.001], [-0.0222, h - 0.0035, 0.001], [-0.0152, h - 0.0095, 0.006], [-0.0122, 0.0075, 0.004], [-0.0142, 0.004, 0.002], [-0.0158, -0.004, 0.001]], 0.019, M.steelDark, { y: railTop, z: zz, edge: 0.0011, seg: 1, curve: 3 });
    if (!fine) return;
    [-1, 1].forEach((s) => {
      K.box(p, 0.0066, 0.0005, 0.0192, M.inset, s * 0.0191, sy, zz, 0);                               // where the ring's halves meet
      [-0.005, 0.005].forEach((o) => K.cylY(p, 0.0019, 0.0019, 0.0018, M.steelBright, s * 0.0193, sy + 0.004, zz + o, 10));
    });
    K.cylX(p, 0.0036, 0.0036, 0.0365, M.steelBright, 0, railTop - 0.003, zz, 6);                      // cross bolt
  });
}

// ---- iron sights: one sight picture per family (round 80) ----
// Each is a K.section cut across the bore (holes are apertures), so what the eye sees from behind is the
// part's real outline. Keys carry every height that changes the outline.

/** A circle as an outline for K.section holes: n corners, no fillets. */
const circle = (r, cx, cy, n = 18) => Array.from({ length: n }, (_, i) =>
  [cx + r * Math.cos((2 * Math.PI * i) / n), cy + r * Math.sin((2 * Math.PI * i) / n), 0]);
const mm = (v) => (v * 1000).toFixed(1);

/**
 * A pistol's rear sight: a block about half the slide's width with sloped shoulders and rounded top corners,
 * so the target's body shows either side of it, a square notch and a small tritium dot either side.
 * Its top is at sy, its foot at baseTop.
 */
export function notchSight(K, p, sy, baseTop, z) {
  const h = sy - baseTop, g = 0.0019, nb = h - 0.0032;   // notch half-width, notch bottom
  K.section(p, `notch_${mm(h)}`, [[-0.0076, 0], [0.0076, 0], [0.0074, h * 0.36, 0.0012], [0.0056, h, 0.0014], [g, h, 0.0002], [g, nb, 0.0004],
    [-g, nb, 0.0004], [-g, h, 0.0002], [-0.0056, h, 0.0014], [-0.0074, h * 0.36, 0.0012]], 0.009, M.steelDark, { y: baseTop, z, edge: 0.0005 });
  if (!K.lod) [-1, 1].forEach((s) => K.sph(p, 0.0006, M.tritium, s * 0.0038, sy - 0.0021, z + 0.0045, 10, 8));
}

/**
 * Pistols (and the Zephyr): the notch above, its top level with the post's tip (the aim point, sy), and a
 * thin post on the slide with a dot (fibre: orange). Like a real 3-dot sight, the post fills a little over
 * half the notch from ironZ, a bar of light either side.
 * rearZ or frontZ null: no rear (a red dot stands there) or no front sight.
 */
export function ironSights(K, parent, sy, slideTop, rearZ, frontZ, fiber = false) {
  const p = plain(parent), h = sy - slideTop;
  if (rearZ != null) notchSight(K, p, sy, slideTop, rearZ);
  if (frontZ != null) {
    K.section(p, `irs_post3_${mm(h)}`, [[-0.0023, 0], [0.0023, 0], [0.0022, h, 0.0003], [-0.0022, h, 0.0003]], 0.009, M.steelDark,
      { y: slideTop, z: frontZ, edge: 0.0004 });
    if (!K.lod) K.sph(p, 0.0011, fiber ? M.fiber : M.tritium, 0, sy - 0.0021, frontZ + 0.0043, 10, 8);
  }
}

/** The rear sights' foot: a clamp block across the rail or receiver, top at baseTop + 0.005. */
const foot = (K, p, baseTop, z, w = 0.024, d = 0.02) => K.box(p, w, 0.005, d, M.steelDark, 0, baseTop + 0.0025, z, 0.001);

/**
 * A rifle's rear sight (the flip-up kind, up): a round-topped plate with the large (close-range) aperture,
 * 5.6 mm, centred at sy, between two guard ears up to just under the aperture, a windage knob on the right. baseTop: the
 * top of what it stands on. With the eye at a cheek weld (ironZ) it rings the front sight with clear view.
 */
export function peepSight(K, parent, sy, baseTop, z) {
  const p = plain(parent), b = baseTop + 0.005, h = sy - b, W = 0.0052, top = h + 0.005;
  foot(K, p, baseTop, z, 0.028);
  K.section(p, `peep3_${mm(h)}`, [[-W, 0], [W, 0], [W, top, 0.0048], [-W, top, 0.0048]], 0.0025, M.steelDark,
    { y: b, z, edge: 0.0004, curve: 10, holes: [circle(0.0028, 0, h, 28)] });
  [-1, 1].forEach((s) => K.section(p, `peep3_ear${s}_${mm(h)}`, [[s * 0.0068, 0], [s * 0.0098, 0], [s * 0.009, h - 0.0034, 0.0009], [s * 0.0071, h - 0.0034, 0.0007]],
    0.007, M.steelDark, { y: b, z, edge: 0.0005 }));
  K.cylX(p, 0.0028, 0.0028, 0.003, M.steelDark, 0.0132, b + 0.003, z, 12);   // windage knob
}

/**
 * A rifle's front sight: a square-topped post whose tip is at sy (w wide: wider on the long guns, so it
 * still shows at their sight radius) rising out of a U of protecting wings a little taller than it, a
 * tritium insert just under the tip so it still shows against the dark.
 */
export function frontPost(K, parent, sy, baseTop, z, w = 0.0034) {
  const p = plain(parent), b = baseTop + 0.005, h = sy - b, H = h + 0.003, f = Math.min(0.006, h * 0.4);
  K.box(p, 0.02, 0.005, 0.016, M.steelDark, 0, baseTop + 0.0025, z, 0.001);
  K.section(p, `fp_post_${mm(h)}_${mm(w)}`, [[-w / 2, 0], [w / 2, 0], [w * 0.45, h], [-w * 0.45, h]], 0.003, M.steelDark, { y: b, z, edge: 0 });
  if (!K.lod) K.cylZ(p, w * 0.26, w * 0.26, 0.0008, M.tritium, 0, sy - w * 0.55, z + 0.0015, 10);
  K.section(p, `fp_wings_${mm(h)}`, [[-0.0092, 0], [0.0092, 0], [0.0092, f, 0.002], [0.0084, H, 0.0007], [0.0064, H, 0.0007], [0.0056, f + 0.002, 0.0025],
    [-0.0056, f + 0.002, 0.0025], [-0.0064, H, 0.0007], [-0.0084, H, 0.0007], [-0.0092, f, 0.002]], 0.008, M.steelDark, { y: b, z, edge: 0.0005 });
}

/** MP5K: keep the adjustment drum below the line of sight. Only the thin aperture rises above it. */
export function drumSight(K, parent, sy, baseTop, z) {
  const p = plain(parent), b = baseTop + 0.004;
  K.section(p, 'mp5_saddle', [[-0.013, 0], [0.013, 0], [0.01, 0.004], [-0.01, 0.004]],
    0.021, M.steelDark, { y: baseTop, z, edge: 0.0006, seg: 1 });
  K.cylY(p, 0.0085, 0.0095, 0.006, M.steelDark, 0, b + 0.0025, z, 32);
  if (!K.lod) {
    // Flutes on the near half of the dial, visible both at the hip and through the sights.
    for (let i = -6; i <= 6; i++) {
      const a = i * Math.PI / 13;
      K.box(p, 0.0009, 0.004, 0.0015, M.steel, 0.009 * Math.sin(a), b + 0.0025, z + 0.009 * Math.cos(a), 0, 0, a);
    }
  }
  K.section(p, 'mp5_neck', [[-0.005, -0.009], [0.005, -0.009], [0.003, -0.005], [-0.003, -0.005]],
    0.004, M.steelDark, { y: sy, z, edge: 0.0004, seg: 1 });
  const n = K.lod ? 16 : 40;
  K.section(p, 'mp5_aperture', circle(0.0062, 0, 0, n), 0.0026, M.steelDark,
    { y: sy, z, edge: 0.00025, seg: 1, holes: [circle(0.0048, 0, 0, n)] });
}

/** Hood and blade share the rear aperture's centre. Keep both unpainted, even with bright skins. */
export function hoodedPost(K, parent, sy, z) {
  const p = plain(parent), n = K.lod ? 12 : 32;
  K.section(p, 'mp5_hood', circle(0.0105, 0, 0, n), 0.004, M.steelDark,
    { y: sy, z, edge: 0, holes: [circle(0.0093, 0, 0, n)] });
  K.section(p, 'mp5_pedestal', [[-0.006, -0.016], [0.006, -0.016], [0.003, -0.0095], [-0.003, -0.0095]],
    0.01, M.steelDark, { y: sy, z, edge: 0.0006, seg: 1 });
  K.section(p, 'mp5_blade', [[-0.0013, -0.01], [0.0013, -0.01], [0.0008, 0], [-0.0008, 0]],
    0.002, M.inset, { y: sy, z, edge: 0 });
  if (!K.lod) K.cylZ(p, 0.00055, 0.00055, 0.0006, M.tritium, 0, sy - 0.0012, z + 0.001, 10);
}

/**
 * The machine gun's rear: a tall leaf hinged on the feed cover, its aperture at sy, the range knob on its
 * right. No ears: it folds forward.
 */
export function leafSight(K, parent, sy, baseTop, z) {
  const p = plain(parent), b = baseTop + 0.003, h = sy - b, top = h + 0.0052;
  K.cylX(p, 0.0022, 0.0022, 0.016, M.steelDark, 0, b, z, 12);   // hinge
  K.section(p, `leaf2_${mm(h)}`, [[-0.0068, 0], [0.0068, 0], [0.006, top, 0.0026], [-0.006, top, 0.0026]], 0.0022, M.steelDark,
    { y: b, z, edge: 0.0004, holes: [circle(0.0027, 0, h, 24)] });
  K.cylX(p, 0.003, 0.003, 0.004, M.steelDark, 0.0088, b + 0.003, z, 14);   // range knob
  if (!K.lod) K.cylX(p, 0.0031, 0.0031, 0.0008, M.inset, 0.0104, b + 0.003, z, 14);
}

/**
 * The shotgun's ghost ring: a slim ring with a wide opening (the eye centres it without trying) standing on
 * a neck out of a saddle that follows the receiver's rounded top (its flat at baseTop), between two ears
 * that end under the opening's middle. Windage screw on the right. Its front is frontBlade.
 */
export function ghostRing(K, parent, sy, baseTop, z) {
  const p = plain(parent), b = baseTop + 0.0035, h = sy - b, n = K.lod ? 12 : 32;
  K.section(p, 'ghost3_saddle', [[-0.0128, -0.006], [-0.0085, -0.0015], [0.0085, -0.0015], [0.0128, -0.006], [0.0138, -0.0055, 0.0006], [0.0118, 0.0022, 0.002], [0.0098, 0.0035, 0.0012],
    [-0.0098, 0.0035, 0.0012], [-0.0118, 0.0022, 0.002], [-0.0138, -0.0055, 0.0006]], 0.024, M.steelDark, { y: baseTop, z, edge: 0.0007 });
  K.section(p, `ghost3_ring_${mm(h)}`, circle(0.0066, 0, h, n), 0.0032, M.steelDark, { y: b, z, edge: 0.0004, seg: 1, holes: [circle(0.0051, 0, h, n)] });
  K.section(p, `ghost3_neck_${mm(h)}`, [[-0.0048, -0.001], [0.0048, -0.001], [0.003, h - 0.0052], [-0.003, h - 0.0052]], 0.005, M.steelDark, { y: b, z, edge: 0.0005 });
  [-1, 1].forEach((s) => K.shape(p, `ghost3_ear_${mm(h)}`, [[-0.0085, -0.001], [0.0085, -0.001], [0.0045, h - 0.0012, 0.0018], [-0.0025, h - 0.0012, 0.0018]], 0.0018, M.steelDark,
    { x: s * 0.0092, y: b, z, edge: 0.0004 }));
  if (K.lod) return;
  K.cylX(p, 0.0021, 0.0021, 0.0015, M.steelDark, 0.0106, b + 0.0032, z, 14);
  K.box(p, 0.0004, 0.0007, 0.0034, M.inset, 0.0113, b + 0.0032, z, 0, 0.5);
}

/** The shotgun's front: a ramped blade on the barrel, a glowing fibre rod (its top at sy) held between two posts. */
export function frontBlade(K, parent, sy, baseTop, z) {
  const p = plain(parent), r = 0.0023, h = sy - baseTop, c = 0.0029;
  K.shape(p, `blade4_${mm(h)}`, [[-0.011, -0.001], [0.012, -0.001], [0.0065, h - 2 * r, 0.001], [-0.0065, h - 2 * r, 0.001]],
    0.0046, M.steelDark, { y: baseTop, z, edge: 0.0005 });
  K.cylZ(p, r, r, 0.012, M.fiber, 0, sy - r, z, 12);
  if (!K.lod) [-0.0045, 0.0015].forEach((o) => K.section(p, 'blade4_clip', [[-c, -0.003], [c, -0.003], [c, 0], [r, 0], [r, -0.0024], [-r, -0.0024], [-r, 0], [-c, 0]],
    0.0016, M.steelDark, { y: sy - r, z: z + o, edge: 0 }));
}

/**
 * ACOG-style prism sight: a squared body on a flat base with a cross-bolt clamp, a flared objective
 * bell forward, a short eyepiece behind, the fibre-optic strip along the top, turrets top and right,
 * dark glass front and back. Fully aimed, the view is the overlay in player.js (scope: 'acog').
 */
export function acog(K, parent, sy, z, railTop) {
  const p = plain(parent);
  const r = 0.0165, bodyLen = 0.084;
  // base: a clamp on the rail and a block up to the body
  K.box(p, 0.03, 0.008, 0.06, M.alloy, 0, railTop + 0.004, z + 0.004, 0.0015);
  const neck = sy - r - railTop - 0.004;
  K.section(p, 'acog_neck', [[-0.012, 0], [0.012, 0], [0.0095, neck + 0.004, 0.002], [-0.0095, neck + 0.004, 0.002]], 0.052, M.alloy, { y: railTop + 0.006, z: z + 0.004, edge: 0.0015 });
  // body: a rounded square tube
  K.section(p, 'acog_body', [[-r, -r, 0.006], [r, -r, 0.006], [r, r * 0.8, 0.008], [r * 0.55, r + 0.002, 0.006], [-r * 0.55, r + 0.002, 0.006], [-r, r * 0.8, 0.008]], bodyLen, M.alloy, { y: sy, z, edge: 0.002 });
  // objective bell (toward -Z) and eyepiece (toward +Z)
  K.lathe(p, 'acog_obj', [[0, 0], [0.0155, 0], [0.0165, 0.004], [0.0215, 0.026], [0.0222, 0.03], [0.0222, 0.044], [0.0205, 0.047], [0.0185, 0.047], [0.0185, 0.043], [0, 0.043]],
    M.alloy, 0, sy, z - bodyLen / 2 + 0.002, K.lod ? 10 : 28);
  const eye = z + bodyLen / 2 + 0.028;   // the eyepiece's back face (a lathe runs toward -Z)
  K.lathe(p, 'acog_eye', [[0, 0.003], [0.013, 0.003], [0.0135, 0], [0.0175, 0], [0.0185, 0.004], [0.0185, 0.022], [0.0175, 0.026], [0.015, 0.03], [0, 0.03]],
    M.rubber, 0, sy, eye, K.lod ? 10 : 24);
  if (!K.lod) {
    // fibre strip on top, turrets, the clamp's cross-bolt and its nut
    K.box(p, 0.009, 0.004, 0.062, M.polymer, 0, sy + r + 0.004, z - 0.004, 0.0012);
    K.box(p, 0.0034, 0.0012, 0.056, M.fiber, 0, sy + r + 0.0062, z - 0.004, 0.0004);
    K.cylY(p, 0.0072, 0.0072, 0.007, M.alloy, 0, sy + r + 0.0045, z + 0.031, 16);
    K.cylX(p, 0.0072, 0.0072, 0.007, M.alloy, r + 0.0035, sy, z + 0.012, 16);
    K.cylX(p, 0.0032, 0.0032, 0.038, M.steel, 0, railTop + 0.003, z - 0.012, 10);
    K.cylX(p, 0.0058, 0.0058, 0.005, M.steelDark, 0.0172, railTop + 0.003, z - 0.012, 6);
    K.add(p, Assets.getGeo('acog_lens_f', () => new THREE.CircleGeometry(0.0185, 24)), M.lensDark, 0, sy, z - bodyLen / 2 - 0.0415, 0, Math.PI, 0);
    K.add(p, Assets.getGeo('acog_lens_r', () => new THREE.CircleGeometry(0.0145, 24)), M.lensDark, 0, sy, eye - 0.0028);
    // the amber chevron seen in the eyepiece (1 mm off the glass), so it reads as a sight and not a hole
    K.add(p, Assets.getGeo('acog_chev', () => new THREE.CircleGeometry(0.0014, 3, Math.PI / 2)), M.fiber, 0, sy, eye - 0.0018);
  }
}

/**
 * A small open red dot on a pistol's slide, where the rear sight was: a low body on a plate, the
 * window's hood (one extruded frame), the lens and its dot. `slideTop` is the top of the slide.
 */
export function miniDot(K, parent, sy, z, slideTop) {
  const p = plain(parent);
  const len = 0.03, base = slideTop + 0.0005;
  K.box(p, 0.021, 0.004, len + 0.002, M.steelDark, 0, base + 0.002, z, 0.0008);
  // the emitter body behind the window, down low
  K.shape(p, 'md_body', [[len / 2, 0.003], [-len * 0.1, 0.003], [-len * 0.1, 0.0075, 0.002], [len / 2, 0.0085, 0.002]], 0.022, M.polymer, { y: base, z, edge: 0.0012 });
  const w = 0.0115, top = sy + 0.0085 - base, bottom = sy - 0.0075 - base;
  K.section(p, 'md_hood', [[-w, 0.003], [w, 0.003], [w, top - 0.002, 0.003], [w * 0.7, top, 0.003], [-w * 0.7, top, 0.003], [-w, top - 0.002, 0.003]], 0.012, M.polymer,
    { y: base, z: z - len / 2 + 0.006, edge: 0.0012, holes: [[[-w + 0.0022, bottom], [w - 0.0022, bottom], [w - 0.0022, top - 0.0035, 0.002], [-w + 0.0022, top - 0.0035, 0.002]]] });
  if (!K.lod) {
    K.add(p, Assets.getGeo('md_lens', () => new THREE.PlaneGeometry(2 * (w - 0.0022), top - 0.0035 - bottom)), M.lens, 0, base + (top - 0.0035 + bottom) / 2, z - len / 2 + 0.006);
    K.add(p, Assets.getGeo('md_dot', () => new THREE.CircleGeometry(0.0007, 12)), M.reticle, 0, sy, z - len / 2 + 0.0063);
  }
}
