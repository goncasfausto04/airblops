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

export function scope(K, parent, sy, z, railTop) {
  const p = plain(parent);
  // z = centre of the main tube; objective toward -Z, ocular toward +Z
  const r = 0.0152;
  K.cylZ(p, r, r, 0.17, M.steelDark, 0, sy, z, 24);
  K.lathe(p, 'sc_obj', [[0, 0], [r * 0.9, 0], [r, 0.001], [r, 0.012], [0.0245, 0.048], [0.0255, 0.05], [0.0255, 0.105], [0.0235, 0.108], [0.0215, 0.108], [0.0215, 0.104], [0, 0.104]], M.steelDark, 0, sy, z - 0.085, 26);
  K.lathe(p, 'sc_oc', [[0, 0], [0.0195, 0], [0.0205, 0.004], [0.0205, 0.04], [0.0175, 0.052], [r, 0.07], [0, 0.07]], M.steelDark, 0, sy, z + 0.155, 26);
  K.cylY(p, 0.0115, 0.0115, 0.022, M.steelDark, 0, sy + r + 0.009, z - 0.01, 18);
  K.cylX(p, 0.0105, 0.0105, 0.02, M.steelDark, r + 0.008, sy, z - 0.01, 18);
  if (!K.lod) {
    K.cylY(p, 0.0118, 0.0118, 0.005, M.steel, 0, sy + r + 0.021, z - 0.01, 18);
    K.cylX(p, 0.007, 0.007, 0.012, M.steelDark, -r - 0.004, sy, z - 0.01, 14);
    K.add(p, Assets.getGeo('sc_lens_f', () => new THREE.CircleGeometry(0.0215, 24)), M.lensDark, 0, sy, z - 0.085 - 0.1, 0, Math.PI, 0);
    K.add(p, Assets.getGeo('sc_lens_r', () => new THREE.CircleGeometry(0.0195, 24)), M.lensDark, 0, sy, z + 0.156);
  }
  // rings: a clamp on the rail, a narrow neck, the ring round the tube and its cross bolt
  [z + 0.045, z - 0.06].forEach(zz => {
    const neck = sy - r - railTop;
    K.box(p, 0.03, 0.008, 0.018, M.steelDark, 0, railTop + 0.004, zz, 0.0015);
    K.box(p, 0.013, neck, 0.014, M.steelDark, 0, railTop + neck / 2, zz, 0.0015);
    K.cylZ(p, r + 0.003, r + 0.003, 0.016, M.steelDark, 0, sy, zz, 22);
    if (!K.lod) K.cylX(p, 0.0032, 0.0032, 0.035, M.steel, 0, railTop + 0.004, zz, 8);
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
 * Pistols (and the Zephyr): a one-piece rear with a square notch, its top level with the post's tip (the
 * aim point, sy), a tritium dot either side; a post on the slide with a bigger dot (fibre: orange). Like a
 * real 3-dot sight, the post fills a little over half the notch at this eye distance, a bar of light either side.
 * rearZ or frontZ null: no rear (a red dot stands there) or no front sight.
 */
export function ironSights(K, parent, sy, slideTop, rearZ, frontZ, fiber = false) {
  const p = plain(parent), h = sy - slideTop;
  if (rearZ != null) {
    const g = 0.0033, nb = h - 0.0042;   // notch half-width, notch bottom
    K.section(p, `irs_rear2_${mm(h)}`, [[-0.0112, 0], [0.0112, 0], [0.0112, h, 0.0009], [g, h, 0.0003], [g, nb, 0.0005],
      [-g, nb, 0.0005], [-g, h, 0.0003], [-0.0112, h, 0.0009]], 0.009, M.steelDark, { y: slideTop, z: rearZ, edge: 0.0006 });
    if (!K.lod) [-1, 1].forEach((s) => K.sph(p, 0.0010, M.tritium, s * 0.0072, sy - 0.0022, rearZ + 0.0045, 10, 8));
  }
  if (frontZ != null) {
    K.section(p, `irs_post2_${mm(h)}`, [[-0.0026, 0], [0.0026, 0], [0.0025, h, 0.0004], [-0.0025, h, 0.0004]], 0.009, M.steelDark,
      { y: slideTop, z: frontZ, edge: 0.0005 });
    if (!K.lod) K.sph(p, 0.0017, fiber ? M.fiber : M.tritium, 0, sy - 0.0022, frontZ + 0.0043, 10, 8);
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
 * The shotgun's ghost ring: a thick ring with a wide opening (the eye centres it without trying) on a
 * block, between tall ears. Its front is frontBlade.
 */
export function ghostRing(K, parent, sy, baseTop, z) {
  const p = plain(parent), b = baseTop + 0.004, h = sy - b, top = h + 0.0082;
  K.box(p, 0.03, 0.004, 0.018, M.steelDark, 0, baseTop + 0.002, z, 0.001);
  K.section(p, `ghost2_${mm(h)}`, [[-0.0086, 0], [0.0086, 0], [0.0086, top, 0.0075], [-0.0086, top, 0.0075]], 0.004, M.steelDark,
    { y: b, z, edge: 0.0006, curve: 10, holes: [circle(0.0044, 0, h, 24)] });
  [-1, 1].forEach((s) => K.section(p, `ghost2_ear${s}_${mm(top)}`, [[s * 0.0098, 0], [s * 0.0138, 0], [s * 0.0122, top + 0.001, 0.001], [s * 0.01, top + 0.001, 0.0008]],
    0.012, M.steelDark, { y: b, z, edge: 0.0005 }));
}

/** The shotgun's front: a ramped blade on the barrel, its top (sy) a glowing fibre rod. */
export function frontBlade(K, parent, sy, baseTop, z) {
  const p = plain(parent), r = 0.002;
  K.shape(p, `blade2_${mm(sy - baseTop)}`, [[-0.008, 0], [0.008, 0], [0.004, sy - r - baseTop, 0.001], [-0.004, sy - r - baseTop, 0.0015]],
    0.0034, M.steelDark, { y: baseTop, z, edge: 0.0005 });
  K.cylZ(p, r, r, 0.009, M.fiber, 0, sy - r, z, 8);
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
