/**
 * The goods and works wagons that carry on the trains' rows and stand on the free tracks: open ones with a load of
 * gravel or old sleepers, containers on flat ones, two vans of the works on the outer track. Looks only: layout.js has
 * their colliders ('wagon'), and each wagon here fills its own.
 *
 * API: wagons(B) (a generator), frame(F, M, L, half, short) (a wagon's frame and wheels alone; its floor is at y = 1)
 */
import { Assets } from '../../assets/index.js';
import { bar, kitMats } from '../../world/vehicle-kit.js';
import { both } from './car.js';
import { HZ, boxes } from './layout.js';
import { board, textMat } from './texts.js';
import { gravelMat } from './track.js';
import { sheet, skin } from './train-kit.js';

const c0 = { cast: false }, c1 = { cast: false, ao: false };
const BED = 1;                            // the height of a wagon's floor: its frame ends there
const GREY = 0x4a4e52, RUST = 0x6b5444;
const { hash } = Assets;

export function* wagons(B) {
  const M = B.mats;
  for (const b of boxes.filter((w) => w.kind === 'wagon')) {
    const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, L = b.x1 - b.x0, half = (b.z1 - b.z0) / 2, s = Math.sign(z), left = Math.abs(x) < 15;
    const F = B.frame(x, z, s > 0 ? Math.PI : 0);
    if (z < 5 - HZ) { frame(F, M, L, half); van(F, M, L, half, b.y1, x < 0 ? { tint: 0xc99a2a, text: 'OBRAS', w: 1.9 } : { tint: 0x7a4a36, text: 'TARA', w: 1.1 }); }
    else if (L < 6) { frame(F, M, L, half, true); open(F, M, L, half, 2.1, s > 0 ? 0x5d6f66 : 0x7c4436); sleepers(F, M, L, half, b.y1); }
    else if (b.y1 < 3) { frame(F, M, L, half); open(F, M, L, half, b.y1 - 0.04, left ? 0x7c4436 : 0x6c6f70); heap(F, L, half, b.y1); }
    else {
      frame(F, M, L, half);
      const [one, two] = left ? [[0x2f5f8c, 'PLACA1'], [0xb1552c, 'PLACA2']] : [[0x47705a, 'PLACA2'], [0xc4c6c1, 'PLACA1']];
      container(F, M, -L / 4 - 0.02, L / 2 - 0.12, half, b.y1, ...one, -1); yield;
      container(F, M, L / 4 + 0.02, L / 2 - 0.12, half, b.y1, ...two, 1);
    }
    yield;
  }
}

/** What every wagon stands on: a steel frame with buffers at its ends, and two bogies, or two axles under a short one. */
export function frame(F, M, L, half, short = false) {
  const { paint } = kitMats(), end = L / 2, v = half - 0.16, wheel = 0.44;
  F.vis(Assets.boxGeo(L - 0.1, 0.05, half * 2 - 0.04), M.steel, 0, BED - 0.025, 0, { tint: GREY });
  F.vis(Assets.boxGeo(L - 0.6, 0.72, half * 1.1), M.dark, 0, 0.44, 0, c0);         // (nobody sees or shoots through underneath)
  both((s) => {
    // the long beam: a channel, so its edges stand out
    F.vis(Assets.boxGeo(L - 0.1, 0.27, 0.06), M.steel, 0, BED - 0.185, s * (v - 0.05), { tint: GREY });
    for (const y of [BED - 0.07, BED - 0.31]) F.vis(Assets.boxGeo(L - 0.1, 0.035, 0.12), M.steel, 0, y, s * v, { ...c0, tint: GREY });
    const axles = short ? [1 - end, end - 1] : [-1, 1].flatMap((e) => [e * (end - 1.75) - 0.8, e * (end - 1.75) + 0.8]);
    for (const u of axles) {
      F.vis(Assets.cylGeo(wheel, wheel, 0.12, 22), M.steel, u, wheel + 0.05, s * 0.86, { ...c0, rx: Math.PI / 2, tint: RUST });
      F.vis(Assets.cylGeo(wheel - 0.09, wheel - 0.09, 0.14, 22), M.steel, u, wheel + 0.05, s * 0.86, { ...c0, rx: Math.PI / 2, tint: 0x3a3532 });
      F.vis(Assets.chamferBox(0.26, 0.24, 0.16, 0.03), M.steel, u, wheel + 0.05, s * (v - 0.12), { ...c0, tint: 0x35383b });
      F.vis(Assets.cylGeo(0.08, 0.08, 0.04, 10), M.steel, u, wheel + 0.05, s * (v - 0.03), { ...c0, rx: Math.PI / 2, tint: 0x6d6a63 });
      if (short) for (let k = 0; k < 4; k++) F.vis(Assets.boxGeo(1.1 - k * 0.24, 0.022, 0.09), M.steel, u, wheel + 0.24 - k * 0.024 + 0.02, s * (v - 0.1), { ...c0, tint: 0x3d3a37 });       // leaf springs
    }
    if (!short) for (const e of [-1, 1]) {      // a bogie's side: a beam that dips to its spring
      const u = e * (end - 1.75), at = s * (v - 0.12);
      F.vis(Assets.boxGeo(1.1, 0.2, 0.1), M.steel, u, 0.36, at, { ...c0, tint: 0x3d4144 });
      for (const d of [-1, 1]) bar(F, [u + d * 0.5, 0.38, at], [u + d * 0.86, 0.6, at], 0.1, M.steel, { ...c0, tint: 0x3d4144 });
      for (const d of [-0.16, 0, 0.16]) F.vis(Assets.cylGeo(0.06, 0.06, 0.22, 8), M.steel, u + d, 0.56, at, { ...c0, tint: 0x5c5046 });
    }
    // steps at one corner, the brake's lever, and what it weighs
    const c = s * (end - 0.35);
    for (const y of [0.34, 0.62]) F.vis(Assets.boxGeo(0.42, 0.03, 0.16), M.steel, c, y, s * (v + 0.02), { ...c0, tint: 0x6b6f72 });
    for (const d of [-0.2, 0.2]) F.vis(Assets.boxGeo(0.03, 0.42, 0.03), M.steel, c + d, 0.54, s * (v + 0.02), { ...c0, tint: 0x6b6f72 });
    bar(F, [c - s * 0.75, 0.78, s * (v + 0.05)], [c - s * 0.55, 0.42, s * (v + 0.05)], 0.035, paint, { ...c0, tint: 0xd0a020 });
    F.vis(board('TARA', 0.78), textMat(), -c + s * 0.9, BED - 0.2, s * (v + 0.062), { ...c1, ry: s > 0 ? 0 : Math.PI, keepUV: true });
  });
  for (const e of [-1, 1]) {
    F.vis(Assets.boxGeo(0.08, 0.36, half * 2 - 0.1), M.steel, e * (end - 0.06), BED - 0.22, 0, { tint: GREY });
    F.vis(Assets.chamferBox(0.2, 0.14, 0.12, 0.02), M.steel, e * (end + 0.04), BED - 0.24, 0, { ...c0, tint: 0x2f3134 });
    for (const w of [-0.88, 0.88]) {
      F.vis(Assets.cylGeo(0.09, 0.1, 0.16, 12), M.steel, e * (end + 0.06), BED - 0.24, w, { ...c0, rz: Math.PI / 2, tint: 0x35363a });
      F.vis(Assets.cylGeo(0.19, 0.19, 0.03, 16), M.steel, e * (end + 0.15), BED - 0.24, w, { ...c0, rz: Math.PI / 2, tint: 0x6a5c50 });
    }
  }
}

/** An open wagon's box up to `top`: steel sides with posts and a rim, a pair of doors in the middle of each. */
function open(F, M, L, half, top, tint) {
  const { paint } = kitMats(), l = L - 0.14, w = half - 0.09, h = top - BED, mid = BED + h / 2, dark = { tint: 0x35302c };
  const n = Math.round(l / 1.15), step = l / n;
  both((s, ry) => {
    F.vis(Assets.boxGeo(l, h, 0.05), M.paint, 0, mid, s * w, { tint });
    F.vis(Assets.boxGeo(l + 0.06, 0.1, 0.13), M.paint, 0, top - 0.05, s * (w + 0.02), { tint });
    F.vis(Assets.boxGeo(l, 0.07, 0.09), M.paint, 0, BED + 0.035, s * (w + 0.03), { ...c0, tint });
    for (let i = 0; i <= n; i++) F.vis(Assets.boxGeo(0.1, h - 0.12, 0.07), M.paint, (i - n / 2) * step * (1 - 0.1 / l), mid - 0.03, s * (w + 0.045), { ...c0, tint });
    // the doors: a darker joint, hinges, the bar that locks them
    const d = n % 2 ? step / 2 : step, y = [BED + 0.32, top - 0.32];
    F.vis(Assets.boxGeo(0.025, h - 0.2, 0.03), M.dark, 0.002, mid, s * (w + (n % 2 ? 0.02 : 0.075)), c0);
    for (const q of y) both((e) => F.vis(Assets.boxGeo(0.34, 0.06, 0.03), M.steel, e * (d - 0.24), q, s * (w + 0.035), { ...c0, ...dark }));
    F.vis(Assets.cylGeo(0.022, 0.022, h - 0.2, 8), M.steel, 0.1, mid, s * (w + 0.09), { ...c0, tint: 0x8c867c });
    bar(F, [0.1, BED + 0.3, s * (w + 0.1)], [0.42, BED + 0.36, s * (w + 0.1)], 0.03, paint, { ...c0, tint: 0xd8d4c8 });
    if (l > 8) F.vis(board('TARA', 0.9), textMat(), -step * 1.5 * (n % 2 ? 2 / 1.5 : 1), top - 0.42, s * (w + 0.027), { ...c1, ry, keepUV: true });
  });
  for (const e of [-1, 1]) {
    F.vis(Assets.boxGeo(0.05, h, w * 2), M.paint, e * (l / 2 - 0.02), mid, 0, { tint });
    F.vis(Assets.boxGeo(0.12, 0.1, w * 2 + 0.1), M.paint, e * (l / 2 - 0.02), top - 0.052, 0, { tint });
    for (const v of [-0.62, 0, 0.62]) F.vis(Assets.boxGeo(0.06, h - 0.12, 0.09), M.paint, e * (l / 2 + 0.03), mid - 0.03, v, { ...c0, tint });
  }
}

/** Gravel heaped in an open wagon, a little over its rim in the middle. */
function heap(F, L, half, top) {
  const w = half - 0.12, l = L / 2 - 0.12, cols = 11, rows = 33;
  F.vis(skin(`wagon-heap${top}`, cols, rows, (i, j) => {
    const a = 1 - (2 * i) / (cols - 1), b = (2 * j) / (rows - 1) - 1, in_ = (1 - a ** 4) * (1 - b ** 8);
    return [b * l, top - 0.2 + in_ * (0.17 + 0.1 * Math.cos(b * 9.4) + (hash(i, j, 81) - 0.5) * 0.1), a * w];
  }, null, 60), gravelMat(), 0, 0, 0, { ...c0, tint: 0xd9d3c6 });
}

/** Old wooden sleepers piled over the sides of a short wagon, in two stacks. */
function sleepers(F, M, L, half, top) {
  const l = L / 2 - 0.22, wide = 0.27, tall = 0.16, n = Math.floor((half * 2 - 0.5) / wide);
  for (const e of [-1, 1]) for (let k = 0; k < 5; k++) {
    const y = top - tall * (k + 0.5) - 0.01, count = n - (k === 0 ? 3 : k === 1 ? 1 : 0);
    for (let i = 0; i < count; i++) {
      if (k > 2 && i && i < count - 1) continue;         // (inside the pile)
      const j = hash(i, k + e * 3, 83);
      F.vis(Assets.chamferBox(l, tall - 0.008, wide - 0.02, 0.015), M.wood, e * (l / 2 + 0.06) + (j - 0.5) * 0.12, y, (i - (count - 1) / 2) * wide, { cast: k < 2, ry: k ? 0 : (j - 0.5) * 0.05, tint: [0x5b4636, 0x6b5645, 0x4b3b30][Math.floor(j * 3)] });
    }
  }
}

/** A container's ribbed wall as an outline: how far along, how far in, over a length l. */
function ribs(l) {
  const n = Math.round(l / 0.28), p = l / n, out = [];
  for (let i = 0; i < n; i++) for (const [k, d] of [[0, 0], [0.32, 0], [0.5, 1], [0.82, 1]]) out.push([(i + k) * p - l / 2, d * 0.036]);
  return [...out, [l / 2, 0]];
}

/** A container on its wagon round u: ribbed walls and roof in a frame, its doors at one end (way). */
function container(F, M, u, L, half, top, tint, code, way) {
  const { paint } = kitMats(), w = half - 0.02, y0 = BED + 0.02, H = top - y0, mid = y0 + H / 2, o = { tint }, p = 0.12, text = textMat();
  const long = ribs(+(L - p * 2).toFixed(2)), across = ribs(+((w - p) * 2).toFixed(2)), a = y0 + 0.14, b = top - 0.1, in_ = 0.02;
  const side = skin(`box-side${L}-${H.toFixed(2)}`, long.length, 2, (i, j) => { const [q, d] = long[long.length - 1 - i]; return [q, j ? b : a, w - in_ - d]; }, null, 20);
  const end = skin(`box-end${H.toFixed(2)}`, across.length, 2, (i, j) => { const [q, d] = across[across.length - 1 - i]; return [in_ + d - L / 2, j ? b : a, q]; }, null, 20);
  const lid = skin(`box-lid${L}`, 2, long.length, (i, j) => [long[j][0], top - 0.025 - long[j][1] * 0.6, i ? p - w : w - p], null, 20);
  both((s, ry) => {
    F.vis(side, M.paint, u, 0, 0, { ...o, ry });
    for (const [y, h] of [[y0 + 0.07, 0.14], [top - 0.05, 0.1]]) F.vis(Assets.boxGeo(+(L - 0.2).toFixed(2), h, p), M.paint, u, y, s * (w - p / 2), o);
    for (const e of [-1, 1]) {
      F.vis(Assets.boxGeo(p, +(H - 0.2).toFixed(2), p), M.paint, u + e * (L / 2 - p / 2), mid, s * (w - p / 2), o);
      for (const y of [y0 + 0.06, top - 0.06]) F.vis(Assets.chamferBox(0.18, 0.124, 0.17, 0.015), M.steel, u + e * (L / 2 - 0.085), y, s * (w - 0.08), { ...c0, tint: 0x5a5550 });
    }
    F.vis(board(code, 1.35), text, u + s * (L / 2 - 1.05), top - 0.34, s * (w - in_ + 0.006), { ...c1, ry, keepUV: true });
  });
  F.vis(lid, M.paint, u, 0, 0, o);
  F.vis(end, M.paint, u, 0, 0, { ...o, ry: way > 0 ? 0 : Math.PI });      // (the plain end)
  const e = way, at = u + e * (L / 2 - 0.03), out = at + e * 0.03, face = { ry: (e * Math.PI) / 2 };
  for (const q of [-1, 1]) {
    for (const y of [y0 + 0.07, top - 0.05]) F.vis(Assets.boxGeo(p, 0.12, w * 2 - 0.2), M.paint, u + q * (L / 2 - p / 2), y, 0, o);
  }
  for (const s of [-1, 1]) {
    F.vis(Assets.boxGeo(0.05, +(b - a).toFixed(2), w - p - 0.01), M.paint, at - e * 0.02, (a + b) / 2, (s * (w - p)) / 2, o);
    for (const v of [0.24, 0.92]) {      // the bars that lock a door, their handles and brackets
      F.vis(Assets.cylGeo(0.02, 0.02, b - a, 8), M.steel, out, (a + b) / 2, s * v, { ...c0, tint: 0xa9aaa6 });
      for (const y of [a + 0.12, mid - 0.2, b - 0.12]) F.vis(Assets.boxGeo(0.05, 0.07, 0.12), M.steel, out, y, s * v, { ...c0, tint: 0x8d8e8a });
      F.vis(Assets.boxGeo(0.025, 0.04, 0.44), M.steel, out + e * 0.025, mid - 0.32, s * (v + (v < 0.5 ? 0.2 : -0.2)), { ...c0, tint: 0x9d9e9a });
    }
    for (const k of [0.12, 0.38, 0.62, 0.88]) F.vis(Assets.boxGeo(0.05, 0.12, 0.1), M.steel, out - e * 0.012, a + (b - a) * k, s * (w - p), { ...c0, tint: 0x5a5550 });
  }
  F.vis(Assets.boxGeo(0.02, b - a, 0.03), M.rubber, at + e * 0.012, (a + b) / 2, 0, c0);
  F.vis(board(code, 0.6), text, at + e * 0.012, top - 0.36, -0.58, { ...c1, ...face, keepUV: true });
  F.vis(board('TARA', 0.6), text, at + e * 0.012, top - 0.56, -0.58, { ...c1, ...face, keepUV: true });
  F.vis(Assets.boxGeo(L - 0.3, H - 0.3, w * 1.7), paint, u, mid - 0.04, 0, { ...c0, tint: 0x26282a });      // (nothing shows through the joints)
}

/** A closed van with a round roof and a sliding door on each side. */
function van(F, M, L, half, top, { tint, text, w: wide }) {
  const w = half - 0.08, l = L - 0.14, eaves = top - 0.36, h = eaves - BED, mid = BED + h / 2, n = 8, step = l / n;
  const arch = Array.from({ length: 13 }, (_, i) => { const a = 1 - i / 6; return [a * (w + 0.04), eaves + 0.36 * Math.sqrt(1 - Math.abs(a) ** 2.6)]; });
  F.vis(skin(`van-roof${L}`, arch.length, 2, (i, j) => [(j - 0.5) * (l + 0.1), arch[i][1], arch[i][0]], null, 50), M.paint, 0, 0, 0, { tint: 0x8b9094 });
  for (let i = 1; i < n; i++) F.vis(skin('van-seam', arch.length, 2, (k, j) => [(j - 0.5) * 0.05, arch[k][1] + 0.012, arch[k][0] * 1.006], null, 50), M.paint, (i - n / 2) * step, 0, 0, { ...c0, tint: 0x6f7478 });
  both((s, ry) => {
    F.vis(Assets.boxGeo(l, h, 0.05), M.paint, 0, mid, s * w, { tint });
    F.vis(Assets.boxGeo(l, 0.07, 0.1), M.paint, 0, eaves - 0.035, s * (w + 0.02), { ...c0, tint });
    F.vis(Assets.boxGeo(l, 0.08, 0.09), M.paint, 0, BED + 0.04, s * (w + 0.03), { ...c0, tint });
    for (let i = 0; i <= n; i++) if (Math.abs(i - n / 2) > 1) F.vis(Assets.boxGeo(0.08, h - 0.16, 0.06), M.paint, (i - n / 2) * step * (1 - 0.08 / l), mid, s * (w + 0.04), { ...c0, tint });
    // the door on its rails, with a handle and a bar across
    F.vis(Assets.boxGeo(step * 2 - 0.1, h - 0.22, 0.05), M.paint, 0, mid - 0.01, s * (w + 0.05), { ...c0, tint });
    for (const y of [eaves - 0.09, BED + 0.11]) F.vis(Assets.boxGeo(step * 4 - 0.3, 0.04, 0.05), M.steel, s * step, y, s * (w + 0.09), { ...c0, tint: 0x6d6a64 });
    for (const e of [-0.33, 0, 0.33]) F.vis(Assets.boxGeo(0.05, h - 0.3, 0.03), M.paint, e * step * 2, mid - 0.01, s * (w + 0.085), { ...c0, tint });
    F.vis(Assets.boxGeo(0.04, 0.3, 0.05), M.steel, step - 0.24, mid - 0.1, s * (w + 0.1), { ...c0, tint: 0xb9bab6 });
    for (const e of [-1, 1]) for (let k = 0; k < 5; k++) F.vis(Assets.boxGeo(0.62, 0.03, 0.03), M.paint, e * step * 3.5, eaves - 0.24 - k * 0.055, s * (w + 0.034), { ...c0, rx: s * 0.5, tint: 0x4a4d50 });
    F.vis(board(text, wide), textMat(), -s * step * 2.5, mid + 0.16, s * (w + 0.075), { ...c1, ry, keepUV: true });
  });
  for (const e of [-1, 1]) {
    F.vis(sheet(`van-end${L}`, [[w, BED], ...arch.map(([v, y]) => [v, y]), [-w, BED]]), M.paint, e * (l / 2), 0, 0, { ry: (e * Math.PI) / 2, tint });
    for (const v of [-0.6, 0.6]) F.vis(Assets.boxGeo(0.06, h + 0.1, 0.08), M.paint, e * (l / 2 + 0.02), mid + 0.05, v, { ...c0, tint });
  }
}
