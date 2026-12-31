/**
 * What the USP, Glock 17 and Five-seveN share: the contact surfaces fitted to uspR and uspL (frame sides, guard,
 * trigger, grip), the magazine lean, the two-hand hold, and the way a slide is put together. Each gun's
 * outlines, rail and controls live in its own builder.
 *
 *   pistolSlide(K, slide, id, spec)   the slide's body with a real ejection port and cut serrations, and the
 *                                     barrel's chamber end (fixed to R, so it stays when the slide runs back)
 *   pistolFrame(K, R, parts, id, look, spec)   everything under the slide; returns the hold and muzzle data
 *   half(pts), mirror(half)           a section's right side, bottom to top, [x, y, r?], and the whole of it
 */
import { M } from '../kit.js';
import { extended } from '../attachments.js';

/** Fillets written out as points, so a K.section and a K.loft made from the same side meet exactly. */
export const half = (pts) => pts.flatMap(([x, y, r], i) => {
  const a = pts[i - 1], b = pts[i + 1];
  if (!r || !a || !b) return [[x, y]];
  const to = (q) => { const l = Math.hypot(q[0] - x, q[1] - y), t = Math.min(r, l / 2) / l; return [x + (q[0] - x) * t, y + (q[1] - y) * t]; };
  const p = to(a), q = to(b);
  return [p, [(p[0] + q[0]) / 4 + x / 2, (p[1] + q[1]) / 4 + y / 2], q];
});
export const mirror = (side) => [...side.slice().reverse().map(([x, y]) => [-x, y]), ...side];

/**
 * side: the section's right half, its first two points the flat flank. nose: K.loft rings ([z, half]) from the
 * muzzle to where the plain section starts. rear: the back end. port: { z: [front, back], rim (the opening's lower
 * edge on the right), wall (inside of the right wall), floor, left (the opening's far edge on top), hood (the
 * chamber's section) }. cuts: [z0, z1, grooves, land] per serrated patch, `land` the share of the pitch left
 * standing; cutY: their bottom and top.
 */
export function pistolSlide(K, R, slide, id, { side, nose, rear, port, cuts, cutY, depth = 0.0008, mat, hoodMat }) {
  const X = side[0][0], whole = mirror(side), top = side[side.length - 1][1], [p0, p1] = port.z;
  // Lofts: their texture follows z and runs round from the top left, and flat facets shade alike, so no joint shows.
  const cut = (z0, z1, key, pts) => K.loft(slide, `${id}_${key}`, [{ z: z0, pts }, { z: z1, pts }], mat, { crease: 4 });
  K.loft(slide, `${id}_nose`, nose.map(([z, h]) => ({ z, pts: mirror(h) })), mat, { crease: 4 });

  // the plain lengths between the nose, the port and the back, narrowed where the serrations stand
  const deep = X - depth - 0.0003, i = side.findIndex(([x]) => x < deep), [a, b] = [side[i - 1], side[i]];
  const thin = mirror([[deep, side[0][1]], [deep, a[1] + (b[1] - a[1]) * (a[0] - deep) / (a[0] - b[0])], ...side.slice(i)]);
  const run = (z0, z1, name) => {
    let z = z0, n = 0;
    for (const [a, b, grooves, land] of K.lod ? [] : cuts.filter((c) => c[0] >= z0 && c[1] <= z1)) {
      cut(z, a, `${name}${n}`, whole);
      cut(a, b, `${name}cut${n++}`, thin);
      comb(a, b, grooves, land);
      z = b;
    }
    cut(z, z1, `${name}${n}`, whole);
  };
  // a patch's lands: its plan outline (x, z) stood up along Y
  const comb = (a, b, n, land) => {
    const pitch = (b - a) / n, w = pitch * (1 - land), s = Math.min(depth * 0.7, w * 0.45), right = [[X, a]];
    for (let i = 0; i < n; i++) {
      const g = a + pitch * (i + 0.5) - w / 2;
      right.push([X, g], [X - depth, g + s], [X - depth, g + w - s], [X, g + w]);
    }
    right.push([X, b]);
    const m = K.section(slide, `${id}_comb${a}`, mirror(right), cutY[1] - cutY[0], mat, { y: (cutY[0] + cutY[1]) / 2, edge: 0 });
    m.rotation.x = Math.PI / 2;
  };
  run(nose[nose.length - 1][0], p0, 'ring');
  cut(p0, p1, 'ported', [...whole.slice(0, side.length), [X, side[0][1]], [X, port.rim], [port.wall, port.rim], [port.wall, port.floor],
    [port.left, port.floor], [port.left, top]]);
  run(p1, rear - 0.0012, 'breech');
  K.loft(slide, `${id}_back`, [{ z: rear - 0.0012, pts: whole }, { z: rear, pts: mirror(side.map(([x, y]) => [Math.min(x, X - 0.001), y > 0.012 ? y - 0.001 : y])) }], mat, { crease: 4 });

  // the chamber end of the barrel, a little below the slide's surface, reaching 1 mm into the breech
  K.section(R, `${id}_hood`, port.hood, p1 - p0 + 0.003, hoodMat, { z: (p0 + p1) / 2 - 0.0005, edge: 0.0006 });
  if (!K.lod) {
    K.box(slide, port.wall - port.left, 0.0006, p1 - p0, M.inset, (port.wall + port.left) / 2, port.floor + 0.0001, (p0 + p1) / 2, 0);   // the dark well under it
    K.cylZ(slide, 0.0045, 0.0045, 0.0006, M.stainDark, 0.002, port.floor + 0.0075, p1 - 0.0002, 18);   // bolt face
  }
}

/** The slide's front face: the barrel's hole, and a lug below it, inside the frame's channel, with the guide rod. */
export function slideFace(K, slide, id, { z, bore, back, rod, w }) {
  K.section(slide, `${id}_lug`, [[-w, rod - 0.0055, 0.0025], [w, rod - 0.0055, 0.0025], [w, 0], [-w, 0]], back - z, slide.children[0].material, { z: (z + back) / 2 + 0.0004, edge: 0.0008 });
  if (K.lod) return;
  K.cylZ(slide, 0.0078, 0.0078, 0.0006, M.inset, 0, bore, z + 0.0002, 24);
  K.cylZ(slide, 0.0033, 0.0033, 0.002, M.stainDark, 0, rod, z + 0.0004, 18);
  K.cylZ(slide, 0.0014, 0.0014, 0.0006, M.inset, 0, rod, z - 0.0005, 12);
}

/**
 * tip, bore, flash, extra: the muzzle and the extended magazine's length. rail: { z: [front, back], side (the dust
 * cover's right half, bottom last), slot: [z0, z1], cut (the same half inside the cross slot) }. guard: the front of
 * the guard's outline, down to its lower corner. panel: the grip texture's outline; texture: its material.
 */
export function pistolFrame(K, R, parts, id, look, { tip, bore, flash, extra, rail, guard, panel, texture }) {
  const fine = !K.lod;
  // ---- frame over the guard and grip (the thumbs lie on its sides), dust cover with its rail ahead of it ----
  const low = rail.side[rail.side.length - 1][1];
  // (its lower rear corner stops inside the grip: further back it shows through the grip's rounded edge)
  K.shape(R, `${id}_frame5`, [[0.08, -0.0035], [-0.047, -0.0035], [-0.047, low], [-0.036, -0.0235], [-0.03, -0.0235], [0.03, -0.022], [0.066, -0.022]], 0.027, M.polymer, { edge: 0.0025 });
  const dust = (z0, z1, key, side, edge) => K.section(R, `${id}_${key}`, mirror(side), z1 - z0, M.polymer, { z: (z0 + z1) / 2, edge });
  const [f, b] = rail.z, [s0, s1] = rail.slot;
  if (fine) {
    dust(f, s0, 'dust1', rail.side, 0.0008);
    dust(s0 - 0.002, s1 + 0.002, 'slot', rail.cut, 0);
    dust(s1, b, 'dust2', rail.side, 0);
  } else dust(f, b, 'dust', rail.side, 0);
  // The guard's top runs up inside the frame: an outline that stops at the opening's top edge folds over it.
  K.shape(R, `${id}_guard4`, [...guard, [-0.026, -0.054, 0.003], [0.034, -0.051, 0.007], [0.036, -0.018]], 0.0105, M.polymer, { edge: 0.002, holes: [GUARD_HOLE] });
  K.shape(R, 'usp_trig', [[-0.002, -0.012], [0.003, -0.012], [0.0038, -0.027, 0.004], [0.009, -0.0365, 0.002], [0.0058, -0.037], [-0.0012, -0.0275, 0.004]], 0.0058, M.polymer, { edge: 0.0009 });
  // ---- grip: beavertail, stippled side panels ----
  pistolGrip(K, R, M.polymer);
  if (fine) K.shape(R, `${id}_panel`, panel, 0.0296, texture, { edge: 0.0018 });

  // The barrel stays back when the slide cycles. Recess the bore inside the crown.
  K.lathe(R, 'pistol_barrel', [[0, 0], [0.0068, 0], [0.0068, 0.044], [0.006, 0.045],
    [0.0045, 0.045], [0.0045, 0.04], [0, 0.04]], M.steelDark, 0, bore, tip + 0.045, 18);
  if (fine) K.cylZ(R, 0.0044, 0.0044, 0.002, M.inset, 0, bore, tip + 0.003, 18);

  // ---- magazine: the base plate shows under the grip ----
  const mag = K.group(R, 'mag', 0, -0.038, 0.055);
  K.box(mag, 0.019, 0.095, 0.03, M.steel, 0, -0.04, 0.012, 0.002, -0.2);
  const [dy, dz] = extended(id, look) ? extension(K, mag, [-0.0865, 0.0215], 0.022, 0.033, extra, M.polymer) : [0, 0];
  K.shape(mag, 'usp_mbase', [[0.002, -0.088], [0.04, -0.081], [0.043, -0.088, 0.003], [0.04, -0.094, 0.003], [0.004, -0.1, 0.003], [0, -0.094]], 0.026, M.polymer, { y: dy, z: dz, edge: 0.003 });
  mag.userData.extension = [dy, dz];
  parts.mag = mag;
  return {
    hold: 'pistol',
    grips: { right: [0, -0.072, 0.058], left: [-0.02, -0.082, 0.056] },
    muzzleZ: tip - 0.001, muzzleY: bore, flashScale: flash, ejector: [0.016, bore + 0.011, -0.026],
    hands: {
      right: { pose: 'uspR', pos: [0.0261, -0.0462, 0.1334], palm: [-0.995, 0, -0.1], fingers: [0.1, -0.196, -0.97], elbow: [0.0203, -0.0911, 0.4299] },
      left: { pose: 'uspL', pos: [-0.0571, -0.0603, 0.1066], palm: [0.81, 0.583, -0.064], fingers: [0.235, -0.423, -0.875], elbow: [-0.1944, -0.1502, 0.3578] }
    },
    magWell: [0, -0.12, 0.075]
  };
}

/** The grip and its beavertail (the Zephyr's too). The tail is only 10 mm thick, so its edge is rounded by less. */
export const pistolGrip = (K, R, mat) => K.shape(R, 'usp_grip3', [
  [0.031, -0.021], [0.041, -0.06, 0.02], [0.049, -0.1, 0.02], [0.054, -0.124, 0.004], [0.058, -0.13, 0.003],
  [0.093, -0.125, 0.004], [0.096, -0.119, 0.003], [0.087, -0.08, 0.03], [0.076, -0.036, 0.02], [0.08, -0.019, 0.004], [0.09, -0.01, 0.004], [0.086, -0.0035], [0.07, -0.0035]
], 0.0285, mat, { edge: 0.0075, seg: 3, slim: [0.089, -0.007, 0.024, 0.0033] });

/** The opening of the trigger guard, and the USP's front of it (the Zephyr has the same guard). */
export const GUARD_HOLE = [[-0.022, -0.0245], [0.029, -0.0245], [0.029, -0.0455, 0.006], [-0.027, -0.0475, 0.003]];
export const USP_GUARD = [[-0.024, -0.018], [-0.034, -0.047, 0.004], [-0.033, -0.0535, 0.003]];

/** Extended magazine: the base plate further down the magazine's lean, a sleeve filling the gap. */
function extension(K, mag, bottom, w, d, len, mat) {
  const c = Math.cos(0.2), s = Math.sin(0.2);
  K.box(mag, w, len + 0.01, d, mat, 0, bottom[0] - c * len / 2, bottom[1] + s * len / 2, 0.002, -0.2);
  return [-c * len, s * len];
}
