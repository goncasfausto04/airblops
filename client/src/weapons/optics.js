/**
 * Optics and iron sights. `sy` is the optical centre height above the bore,
 * which must match Config.WEAPONS[id].sightY so aiming down sights lines up.
 * Sights never take a weapon skin: each stands in a group marked plain (weapons/skins.js).
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { M, innerDark } from './kit.js';

/** A group a weapon skin leaves alone. */
function plain(parent) {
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

export function ironSights(K, parent, sy, slideTop, rearZ, frontZ, fiber = false) {
  const p = plain(parent);
  const rb = (sy - 0.004) - slideTop;
  if (rb > 0.0005) K.box(p, 0.022, rb, 0.009, M.steelDark, 0, slideTop + rb / 2, rearZ, 0.0008);
  K.box(p, 0.0074, 0.0062, 0.009, M.steelDark, -0.0073, sy - 0.0009, rearZ, 0.0008);
  K.box(p, 0.0074, 0.0062, 0.009, M.steelDark, 0.0073, sy - 0.0009, rearZ, 0.0008);
  const fh = sy - slideTop;
  if (frontZ != null) K.box(p, 0.0034, fh, 0.009, M.steelDark, 0, slideTop + fh / 2, frontZ, 0.0006);
  if (!K.lod) {
    K.sph(p, 0.0011, M.tritium, -0.0073, sy - 0.0012, rearZ + 0.0046, 8, 6);
    K.sph(p, 0.0011, M.tritium, 0.0073, sy - 0.0012, rearZ + 0.0046, 8, 6);
    if (frontZ != null) K.sph(p, 0.0013, fiber ? M.fiber : M.tritium, 0, sy - 0.0013, frontZ + 0.0046, 8, 6);
  }
}
