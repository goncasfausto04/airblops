/**
 * The café on the north platform, "Café do Cais" (made up): the room of room.js with blue and white tiles, a striped
 * awning, a shuttered front and its name over it; inside, a counter with a lit cake cabinet and a coffee machine,
 * shelves, the menu, a bench and a table, and a panel of painted tiles of the river. Looks only: layout.js has the
 * colliders. The left half of the back wall stays clear for the zombies' overhaul machine.
 *
 * API: cafe(B) (a generator)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { bar, kitMats } from '../../world/vehicle-kit.js';
import { PLAT } from './layout.js';
import { INN, OUT, ROOM, blind, clock, rear, sheet, shell, wall } from './room.js';
import { sign, signMat } from './signs.js';

const c0 = { cast: false }, c1 = { cast: false, ao: false };
const GREEN = 0x1f4a3a, CREAM = 0xf0e4c8, OAK = 0xa9743f, MARBLE = 0xe9e7e2, GOLD = 0xc79a4a, RED = 0xa52a22;
const LAMP = { tint: 0xfff3e0, lampColor: 0xfff0dc };      // (warmer than this, the walls turn mustard)

export function* cafe(B) {
  const F = ROOM.at(B, 1), M = B.mats;
  shell(F, M, { dado: 1.02, plaster: 0xf3e9d2, lining: 0xf4efe4, trim: GREEN, frame: GREEN, fascia: GREEN, ceiling: [M.wood, 0xd9c7a6] }); yield;
  front(F, M); yield;
  counter(F, M); yield;
  shelves(F, M); yield;
  corner(F, M); lamps(F, M); yield;
}

function front(F, M) {
  const { paint } = kitMats(), text = signMat(), face = wall(F, ...OUT.front), left = wall(F, ...OUT.left), right = wall(F, ...OUT.right);
  const look = { tint: GREEN, shutter: 0xb9bcb8 }, up = { keepUV: true };
  blind(face, M, 0.55, 3.7, 1.56, 2.62, { ...look, shut: 0.3, panes: 3, tape: true });
  blind(face, M, -3.7, -1.75, 1.56, 2.62, { ...look, shut: 1 });
  face(sign('NATA', 0.52), text, -3.2, 2.07, 0.052, up); face(sign('AVISO', 0.5), text, -2.45, 2.03, 0.052, { ...up, rz: 0.03 });
  face(sign('CAFE', 4.3), text, 0, 3.09, 0.056, up);
  left(sign('CAFE', 3.4), text, 0, 3.09, 0.056, up); right(sign('CAFE', 3.4), text, 0, 3.09, 0.056, up);
  blind(right, M, -1.5, 1.5, 1.56, 2.62, { ...look, shut: 0.55, panes: 2, tape: true });
  rear(F, M);
  // the awning, over the door and the big window: stripes from the wall down to a bar, with a short edge hanging from it
  const n = 20, w = 0.28, u0 = -1.72, y0 = 2.76, y1 = 2.52, deep = 0.95, slope = Math.atan2(y0 - y1, deep), long = +Math.hypot(deep, y0 - y1).toFixed(3);
  for (let i = 0; i < n; i++) {
    const tint = i % 2 ? CREAM : GREEN, u = u0 + (i + 0.5) * w;
    face(Assets.boxGeo(w, 0.012, long), M.fabric, u, (y0 + y1) / 2, 0.05 + deep / 2, { cast: true, rx: slope, tint });
    face(Assets.boxGeo(w, 0.15, 0.012), M.fabric, u, y1 - 0.08, 0.05 + deep, { cast: true, tint });
  }
  const O = OUT.front[1] + 0.05, u1 = u0 + n * w;
  bar(F, [u0, y1 - 0.02, O + deep - 0.03], [u1, y1 - 0.02, O + deep - 0.03], 0.035, paint, { ...c1, tint: 0xd5d6d2 });
  for (const u of [u0 + 0.04, u1 - 0.04]) bar(F, [u, 2.42, O], [u, y1 - 0.03, O + deep - 0.04], 0.025, paint, { ...c1, tint: 0xd5d6d2 });
}

/** The counter (2.3 m; its machine's box is on its right-hand end): wooden slats, a marble top and a glass cabinet. */
function counter(F, M) {
  const { paint, gloss } = kitMats(), x0 = 0.6, x1 = 2.9, z = -0.75, zf = z + 0.3, zb = z - 0.3, mid = (x0 + x1) / 2, oak = { tint: OAK, ao: false };
  const box = (a, b, y0, y1, p, q, mat, o) => F.vis(Assets.boxGeo(+(b - a).toFixed(3), +(y1 - y0).toFixed(3), +(q - p).toFixed(3)), mat, (a + b) / 2, (y0 + y1) / 2, (p + q) / 2, { ao: false, ...o });
  F.vis(Assets.chamferBox(x1 - x0 + 0.06, 0.05, 0.66, 0.008), gloss, mid, 1.475, z, { ao: false, tint: MARBLE });
  box(x0 + 0.05, x1 - 0.05, PLAT, 0.54, zb + 0.05, zf - 0.06, M.dark, c0);
  box(x0, x1, 0.54, 0.98, zb, zf - 0.02, M.wood, { tint: 0x7a4e2a }); box(x0, x1, 0.98, 1.45, zb, zb + 0.05, M.wood, oak);
  const [g0, g1] = [x0 + 0.05, 2.06];      // the cabinet, from g0 to g1
  box(x0, g0, 0.98, 1.45, zb + 0.05, zf - 0.005, M.wood, oak); box(g1, x1, 0.98, 1.45, zb + 0.05, zf - 0.02, M.wood, { tint: 0x7a4e2a });
  for (let x = x0 + 0.03; x < x1; x += 0.075) { const tall = x > g1; box(x - 0.022, x + 0.022, 0.56, tall ? 1.44 : 0.96, zf - 0.02, zf, paint, { ...oak, ...c0 }); }
  box(g0, g1, 0.965, 0.985, zb + 0.05, zf, gloss, { ...c0, tint: MARBLE }); box(g0, g1, 1.2, 1.212, zb + 0.06, zf - 0.13, gloss, { ...c0, tint: 0xcfd8d8 });
  F.vis(sheet(g1 - g0, 0.455), M.glass, (g0 + g1) / 2, 1.215, zf - 0.003, c1);
  for (const x of [g0, (g0 + g1) / 2, g1]) box(x - 0.01, x + 0.01, 0.985, 1.45, zf - 0.02, zf + 0.002, M.chrome, c0);
  F.vis(Assets.boxGeo(+(g1 - g0 - 0.1).toFixed(3), 0.014, 0.04), M.lightPanel, (g0 + g1) / 2, 1.44, zf - 0.07, { ...c1, ...LAMP, lamp: 0.35, lampSize: 0.8 });
  // custard tarts below, croissants, cakes and rolls above
  const tart = Assets.cylGeo(0.042, 0.03, 0.028, 12), top = Assets.cylGeo(0.034, 0.034, 0.006, 12), roll = Assets.getGeo('or-roll', () => new THREE.SphereGeometry(0.05, 10, 7).scale(1.35, 0.7, 0.85));
  for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) {
    if (Assets.hash(i, j, 41) > 0.84) continue;
    const x = g0 + 0.1 + i * 0.112, q = zf - 0.1 - j * 0.11;
    F.vis(tart, paint, x, 1.0, q, { ...c1, tint: 0xc98a3e }); F.vis(top, gloss, x, 1.0135, q, { ...c1, tint: Assets.hash(j, i, 42) > 0.4 ? 0xe9b13a : 0x9c5a1e });
  }
  for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) if (Assets.hash(i, j, 43) < 0.8) F.vis(roll, paint, g0 + 0.12 + i * 0.15, 1.246, zf - 0.21 - j * 0.12, { ...c1, ry: 0.6 + Assets.hash(i, j, 44) * 0.5, tint: i < 5 ? 0xb8702c : 0xd9b27a });
  machine(F, M, 2.5, z);
  // left on the marble: a tray of cups, sugar, a coffee nobody finished
  F.vis(Assets.cylGeo(0.15, 0.15, 0.012, 20), M.steel, 0.95, 1.507, z - 0.04, { ...c1, tint: 0xb9bec2 });
  for (const [x, q] of [[0.9, -0.08], [1.0, -0.06], [0.95, 0.03]]) cup(F, x, 1.513, z + q);
  F.vis(Assets.cylGeo(0.07, 0.07, 0.01, 16), gloss, 1.62, 1.506, z + 0.12, { ...c1, tint: 0xf4f2ec }); cup(F, 1.62, 1.511, z + 0.12);
  F.vis(Assets.cylGeo(0.04, 0.045, 0.12, 12), gloss, 1.4, 1.56, z - 0.02, { ...c1, tint: 0xf0ede4 }); F.vis(Assets.cylGeo(0.02, 0.043, 0.03, 12), M.chrome, 1.4, 1.635, z - 0.02, c1);
}
const cup = (F, x, y, z, tint = 0xf4f2ec) => {
  F.vis(Assets.cylGeo(0.036, 0.024, 0.055, 12), kitMats().gloss, x, y + 0.0275, z, { ...c1, tint }); F.vis(Assets.cylGeo(0.03, 0.03, 0.002, 12), kitMats().gloss, x, y + 0.0555, z, { ...c1, tint: 0x3a2012 });
};
/** The coffee machine: red enamel towards the customers, its two spouts towards whoever works it, cups warming on top. */
function machine(F, M, x, z) {
  const { gloss } = kitMats();
  F.vis(Assets.chamferBox(0.68, 0.26, 0.4, 0.03), gloss, x, 1.72, z + 0.01, { ao: false, tint: RED }); F.vis(Assets.boxGeo(0.6, 0.09, 0.36), M.chrome, x, 1.55, z, c1);
  F.vis(Assets.boxGeo(0.7, 0.025, 0.42), M.chrome, x, 1.76, z + 0.01, c1); F.vis(Assets.boxGeo(0.36, 0.05, 0.012), M.chrome, x, 1.69, z + 0.215, c1);
  for (const s of [-1, 1]) {
    F.vis(Assets.cylGeo(0.04, 0.045, 0.07, 12), M.chrome, x + s * 0.17, 1.63, z - 0.2, c1); F.vis(Assets.boxGeo(0.025, 0.025, 0.14), M.dark, x + s * 0.17, 1.61, z - 0.26, c1);
    F.vis(Assets.boxGeo(0.64, 0.012, 0.012), M.chrome, x, 1.91, z + s * 0.17, c1); for (const e of [-1, 1]) F.vis(Assets.boxGeo(0.012, 0.06, 0.012), M.chrome, x + e * 0.31, 1.88, z + s * 0.17, c1);
  }
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) if (Assets.hash(i, s + 2, 45) < 0.8) F.vis(Assets.cylGeo(0.024, 0.036, 0.055, 12), gloss, x - 0.24 + i * 0.12, 1.878, z + s * 0.08, { ...c1, tint: 0xf4f2ec });
}

/** Behind the counter, on the back wall: the menu, bottles and glasses on shelves, cupboards below (all flat enough to pass by). */
function shelves(F, M) {
  const { paint, gloss } = kitMats(), back = wall(F, ...INN.back), x0 = 1.98, x1 = 3.7, mid = (x0 + x1) / 2, L = x1 - x0;
  back(Assets.boxGeo(1.44, 1.09, 0.03), M.wood, 1.12, 2.42, 0.015, { tint: OAK }); back(sign('MENU', 1.36), signMat(), 1.12, 2.42, 0.033, { keepUV: true });
  back(Assets.boxGeo(L + 0.08, 1.5, 0.03), M.wood, mid, 2.42, 0.015, { tint: 0x7a4e2a });
  for (const [k, y] of [1.76, 2.2, 2.64].entries()) {
    back(Assets.boxGeo(L, 0.03, 0.17), M.wood, mid, y, 0.1, { tint: OAK });
    for (let i = 0; i < 15; i++) {
      const r = (q) => Assets.hash(i, k, q), x = x0 + 0.09 + i * 0.11; if (r(51) > 0.86) continue;
      if (k === 0) { back(Assets.cylGeo(0.036, 0.026, 0.09, 10), gloss, x, y + 0.06, 0.1, { tint: 0xf4f2ec }); continue; }
      const h = 0.17 + r(52) * 0.05, tint = [0x2c4a2a, 0x5a2f16, 0x8a5a1c, 0x233329, 0xb9b28a, 0x6d1f1c][Math.floor(r(53) * 6)];
      back(Assets.cylGeo(0.034, 0.034, +h.toFixed(2), 10), gloss, x, y + 0.015 + h / 2, 0.1, { tint }); back(Assets.cylGeo(0.012, 0.03, 0.09, 8), gloss, x, y + 0.055 + h, 0.1, { tint });
      back(Assets.cylGeo(0.0355, 0.0355, 0.07, 10), paint, x, y + 0.09, 0.1, { tint: r(54) > 0.5 ? 0xe9e2cc : GOLD });
    }
  }
  for (let i = 0; i < 4; i++) { const x = 0.72 + i * 0.86; back(Assets.boxGeo(0.83, 0.84, 0.05), M.steel, x, PLAT + 0.5, 0.025, { tint: 0xc5cacc }); back(Assets.boxGeo(0.5, 0.025, 0.03), M.dark, x, PLAT + 0.84, 0.055); }
  back(Assets.boxGeo(3.5, 0.04, 0.12), gloss, 2.01, PLAT + 0.95, 0.06, { tint: MARBLE });
}

/** The far corner: the painted tiles over a bench along the front wall, a small marble table; notices by the door. */
function corner(F, M) {
  const { paint, gloss } = kitMats(), end = wall(F, ...INN.right), near = wall(F, ...INN.front), text = signMat(), up = { keepUV: true };
  end(Assets.boxGeo(3.12, 1.62, 0.02), paint, 0, 2.42, 0.01, { tint: 0x2a4f86 }); end(sign('MURAL', 3.04), text, 0, 2.42, 0.023, up);
  end(Assets.boxGeo(1.6, 0.03, 0.05), M.steel, 0, 3.27, 0.14, { tint: GOLD }); end(Assets.boxGeo(1.5, 0.014, 0.035), M.lightPanel, 0, 3.25, 0.14, { ...LAMP, lamp: 0.8, lampSize: 1 });
  for (const s of [-1, 1]) end(Assets.boxGeo(0.02, 0.02, 0.14), M.steel, s * 0.6, 3.275, 0.07, { tint: GOLD });
  const x0 = 1.2, x1 = 3.85, mid = (x0 + x1) / 2, L = x1 - x0;
  F.vis(Assets.boxGeo(L, 0.33, 0.41), M.wood, mid, PLAT + 0.165, 1.9, { ao: false, tint: 0x7a4e2a }); F.vis(Assets.chamferBox(L, 0.12, 0.45, 0.03), M.fabric, mid, PLAT + 0.39, 1.875, { ao: false, tint: 0x2f6b52 });
  for (let i = 0; i < 4; i++) near(Assets.chamferBox(L / 4 - 0.015, 0.44, 0.08, 0.025), M.fabric, -(x0 + (i + 0.5) * L / 4), PLAT + 0.72, 0.04, { tint: 0x2f6b52 });
  const [tx, tz] = [3.25, 1.25];
  F.vis(Assets.cylGeo(0.34, 0.34, 0.03, 28), gloss, tx, PLAT + 0.735, tz, { ao: false, tint: MARBLE }); F.vis(Assets.cylGeo(0.03, 0.03, 0.7, 10), M.dark, tx, PLAT + 0.37, tz, c1); F.vis(Assets.cylGeo(0.05, 0.22, 0.05, 18), M.dark, tx, PLAT + 0.03, tz, c1);
  F.vis(Assets.cylGeo(0.07, 0.07, 0.01, 16), gloss, tx - 0.1, PLAT + 0.756, tz + 0.08, { ...c1, tint: 0xf4f2ec }); cup(F, tx - 0.1, PLAT + 0.761, tz + 0.08);
  F.vis(Assets.boxGeo(0.3, 0.004, 0.22), paint, tx + 0.1, PLAT + 0.753, tz - 0.1, { ...c1, ry: 0.4, tint: 0xd9d5c8 });
  near(sign('AVISO', 0.42), text, 1.95, 2.0, 0.006, { ...up, rz: -0.03 }); near(sign('NATA', 0.5), text, 3.0, 2.08, 0.006, up);
  clock(F, M);
}

function lamps(F, M) {
  const { paint } = kitMats(), top = ROOM.ceil;
  for (const x of [0.95, 1.75, 2.55]) {      // three shades over the counter
    F.vis(Assets.boxGeo(0.012, +(top - 2.72).toFixed(3), 0.012), M.dark, x, (top + 2.72) / 2, -0.75, c1);
    F.vis(Assets.cylGeo(0.045, 0.19, 0.17, 20), paint, x, 2.64, -0.75, { ...c1, tint: GREEN }); F.vis(Assets.cylGeo(0.15, 0.15, 0.02, 18), M.lightPanel, x, 2.563, -0.75, { ...c1, ...LAMP, lamp: 1.1, halo: 0.6 });
  }
  for (const [x, z] of [[-2.5, 0], [0.1, 0.9], [2.6, 0.9]]) {      // and round ones on the ceiling
    F.vis(Assets.cylGeo(0.2, 0.2, 0.05, 24), paint, x, top - 0.025, z, { ...c1, tint: GOLD }); F.vis(Assets.cylGeo(0.17, 0.15, 0.05, 24), M.lightPanel, x, top - 0.06, z, { ...c1, ...LAMP, lamp: 1.9, lampDrop: 0.3, lampSize: 1.4 });
  }
}
