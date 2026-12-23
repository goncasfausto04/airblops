/**
 * The office's furniture, which is also its cover: few, large, plain pieces in line with the walls (bookcases, the bar,
 * settles, round planters with a tree, hedges, desk pods, acoustic screens), the focus rooms, the meeting table, the
 * kitchen, the archive, and the aircraft models. Each piece has a collider per part, as it looks. half() and loft() are laid out for the west and built twice (placed.js).
 *
 * API: furniture(B, M)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { print } from './building.js';
import { C, CEILING, HX, HZ, LOFT, ROOM, SLAB } from './layout.js';
import { face, officeMats, sign } from './materials.js';
import { placed } from './placed.js';

const c = { cast: false };
const wood = { surface: 'wood' }, metal = { surface: 'metal' }, cloth = { surface: 'fabric' };

export function furniture(B, M) {
  const O = officeMats(), west = placed(B), east = placed(B, { turn: true });
  [west, east].forEach((P, i) => half(P, M, O, i * 20));
  [placed(B, { y: LOFT }), placed(B, { turn: true, y: LOFT })].forEach((P, i) => loft(P, M, O, 10 + i * 20));
  meeting(B, M, O);
  kitchen(west, M, O);
  archive(east, O);
}

/** Everything on the floor of one half. */
function half(P, M, O, n) {
  const H = LOFT - SLAB;
  // Under the gallery: the end room's wall, the focus room (two ways in), booths, desks, bookcases
  P.boxMM(-HX, 0, -11.1, -21, H, -11, O.plain, { tint: C.white });
  focusRoom(P, M, O, H);
  booth(P, M, O, -27.3, 3.2, 1); booth(P, M, O, -27.3, -8.4, 1);
  pod(P, M, O, -23.4, -7.8, 0, n + 1);
  bookcase(P, O, -18.4, 2.9, n); bookcase(P, O, -19.2, -12.9, n + 1, 2.4);
  // The spawn's corner: a lounge behind a bookcase, with the window to itself
  bookcase(P, O, -17.5, 13.0, n + 2, 5.6);
  sofa(P, O, -24.5, 15.6, Math.PI, C.felt); sofa(P, O, -25.9, 13.4, Math.PI / 2, C.clay); lowTable(P, O, -24.0, 13.9);
  planter(P, O, -25.4, 8.9, 0, n + 4); screen(P, O, -22.2, 4.9, 0, C.felt);
  // The hall: desks at the windows and by the lifts, and big plain pieces to fight round between them
  pod(P, M, O, -13.4, 15.2, Math.PI / 2, n + 2); pod(P, M, O, -8.8, 15.2, Math.PI / 2, n + 3);
  pod(P, M, O, -10.4, -15.4, 0, n + 4);
  planter(P, O, -11.2, 11.2, 0, n, 3.2);
  treePlanter(P, O, -9.6, 6.9, n);
  bar(P, M, O, -10.6, -10.2);
  nook(P, M, O, -8.4, 0);
  bookcase(P, O, -12.6, 4.6, n + 3); bookcase(P, O, -12.6, -1.5, n + 1, 4.0); bookcase(P, O, -6.9, -7.4, n, 4.0);   // (these three and the screen are what hides each end's starts from the other's) bookcase(P, O, -4.7, 10.1, n + 4); bookcase(P, O, -14.8, -12.6, n + 5, 3.2, Math.PI / 2);
  planter(P, O, -5.55, 3.3, Math.PI / 2, n + 2);                                    // (from here up onto the meeting room)
  screen(P, O, -7.7, -3.5, Math.PI / 2, C.felt);
  drawers(P, O, -14.9, -2.9, Math.PI / 2);
  P.box(-16.2, 0.5, -6, 0.9, 1.0, 1.2, O.oak, { tint: C.oak, ...wood });             // a crate of samples, under the stairs
  plinth(P, M, O, 0, -8.6);
  sofa(P, O, -3.9, -8.9, Math.PI / 2, C.navy);
  [[-27.3, 17.3], [-16.3, -17.3], [-16.6, 17.3], [-6.7, -13.4], [-27.4, -5.3]].forEach(([x, z], i) => plant(P, O, x, z, n + i));
}

/** The gallery's furniture: an office at the far end, desks, bookcases to fight round. */
function loft(P, M, O, n) {
  const H = 2.3, wall = (x0, z0, x1, z1, tint) => P.boxMM(x0, 0, z0, x1, H, z1, O.plain, { tint, ...wood });
  wall(-26.4, -12.1, -21.5, -12, C.white); wall(-21.6, -12.9, -21.5, -12.1, C.white); wall(-21.6, -18, -21.5, -16.8, C.white);
  P.pane(-21.55, 1.2, -15.6, 0.03, 2.2, 2.3);
  [-16.75, -14.45].forEach((z) => P.box(-21.55, H / 2, z, 0.1, H, 0.1, O.steel, { tint: C.dark, ...metal }));
  P.boxMM(-21.6, H, -18, -21.5, H + 0.08, -12, O.steel, { tint: C.dark, ...metal });
  P.boxMM(-28, H, -12.1, -21.6, H + 0.08, -12, O.steel, { tint: C.dark, ...metal });
  desk(P, O, -24.8, -15.4, 2.2); chair(P, O, -24.8, -16.4, 0, C.slate); airliner(P, O, -24.2, -15.4, 0.86, 0.6, 0.32);
  sofa(P, O, -27.3, -14.8, Math.PI / 2, C.clay);
  print(P, O, -24.2, 1.45, -12, 0, 0.8, n % 4);
  pod(P, M, O, -24.6, -8.6, 0, n); pod(P, M, O, -24.6, -3.2, 0, n + 1);
  bookcase(P, O, -20.9, -4.4, n); bookcase(P, O, -24.0, 0.9, n + 1, 3.2, Math.PI / 2);
  booth(P, M, O, -27.3, 3.6, 1);
  sofa(P, O, -19.2, -17.4, 0, C.felt); screen(P, O, -20.4, -9.3, Math.PI / 2, C.felt); planter(P, O, -22.6, 3.3, 0, n + 6);
  [[-27.4, 5.4], [-17.6, -17.4], [-27.4, -5.9]].forEach(([x, z], i) => plant(P, O, x, z, n + 5 + i));
  // on the bridge, one each side; on the meeting room's roof, the air conditioning
  planter(P, O, -6.6, -1.1, 0, n + 3);
  const roof = ROOM.h + 0.12 - LOFT;
  P.box(-3, roof + 0.5, 2.9, 1.5, 1.0, 0.9, O.steel, { tint: C.pale, bevel: 0.03, ...metal });
  for (let k = 0; k < 5; k++) P.vis(Assets.boxGeo(1.3, 0.05, 0.02), O.plain, -3, roof + 0.2 + k * 0.15, 3.36, { ...c, tint: C.greige });
}

/** A closed room under the gallery, x -28..-22.4, z -4.5..1: a door on the hall's side and one at the back. */
function focusRoom(P, M, O, H) {
  const wall = (x0, z0, x1, z1, tint) => P.boxMM(x0, 0, z0, x1, H, z1, O.plain, { tint });
  wall(-28, -4.6, -22.4, -4.5, C.white);
  wall(-26.5, 1, -22.4, 1.1, C.white);
  wall(-22.5, -4.5, -22.4, -3.1, C.white);
  P.boxMM(-22.5, 2.3, -3.1, -22.4, H, 1, O.plain, { tint: C.white });
  P.pane(-22.45, 1.17, -0.3, 0.03, 2.2, 2.4);
  [-1.65, 0.95].forEach((z) => P.box(-22.45, 1.15, z, 0.1, 2.3, 0.1, O.steel, { tint: C.dark, ...metal }));
  P.vis(face(5.5, H, 0, 0, 5.5 / 0.8, 1), O.slats, -25.25, H / 2, -4.492, { ...c, keepUV: true, tint: 0xffffff });
  desk(P, O, -25.4, -2.1, 1.8); chair(P, O, -25.4, -3.0, 0, C.clay); chair(P, O, -25.2, -1.2, Math.PI + 0.4, C.slate);
  drawers(P, O, -27.65, -2.6, Math.PI / 2);
}

/** A plain table with two board legs. */
function desk(P, O, x, z, w) {
  P.box(x, 0.72, z, w, 0.05, 0.85, O.oak, { tint: C.oak, ...wood });
  [-1, 1].forEach((s) => P.box(x + s * (w / 2 - 0.1), 0.345, z, 0.05, 0.69, 0.75, O.plain, { tint: C.white, ...wood }));
}
/** A round low table with a book and a cup on it. */
function lowTable(P, O, x, z) {
  P.vis(Assets.cylGeo(0.5, 0.5, 0.05, 24), O.oak, x, 0.395, z, { tint: C.oak }); P.vis(Assets.cylGeo(0.06, 0.26, 0.37, 14), O.plain, x, 0.185, z, { ...c, tint: C.dark });
  P.collider(x, 0.21, z, 0.8, 0.42, 0.8, 0, wood);
  P.vis(Assets.boxGeo(0.3, 0.03, 0.22), O.plain, x - 0.1, 0.435, z + 0.1, { ...c, ry: 0.4, tint: C.navy }); P.vis(Assets.cylGeo(0.04, 0.034, 0.09, 10), O.gloss, x + 0.2, 0.465, z - 0.1, { ...c, tint: C.white });
}

/**
 * A bookcase to walk round, 2.1 m tall, L long (along z, or turned by ry): hides anyone, and too tall to climb. The
 * frame is real; the shelves' contents are a picture set 8 cm back in it.
 */
function bookcase(P, O, x, z, i, L = 3.2, ry = 0) {
  const f = P.frame(x, z, ry), H = 2.1, D = 0.48, n = Math.round(L / 0.8), oak = { tint: C.oak };
  f.col(0, H / 2, 0, D, H, L, wood);
  [H - 0.025, 0.05].forEach((y, k) => f.vis(Assets.boxGeo(D, k ? 0.1 : 0.05, L), O.oak, 0, y, 0, oak));
  for (let k = 0; k <= n; k++) { const e = k === 0 ? 0.02 : k === n ? -0.02 : 0; f.vis(Assets.boxGeo(D - (e ? 0.004 : 0.02), H - 0.16, 0.04), O.oak, 0, H / 2 + 0.025, -L / 2 + (L * k) / n + e, oak); }
  for (let s = 1; s < 5; s++) f.vis(Assets.boxGeo(D - 0.03, 0.03, L - 0.05), O.oak, 0, 0.1 + (s * (H - 0.15)) / 5, 0, { ...c, ...oak });
  [1, -1].forEach((s) => { const u = ((i * 3 + (s > 0 ? 1 : 0)) % 4) / 4; f.vis(face(L - 0.06, H - 0.15, u, 0, u + n / 4, 1), O.books, s * (D / 2 - 0.08), 0.1 + (H - 0.15) / 2, 0, { ...c, keepUV: true, ry: (s * Math.PI) / 2, tint: 0xffffff, ao: false }); });
}

/** A tree in a round planter with a bench round it: the bench and the planter hide someone crouching, the trunk doesn't. */
function treePlanter(P, O, x, z, seed) {
  P.vis(Assets.cylGeo(1.3, 1.3, 0.07, 28), O.oak, x, 0.415, z, { tint: C.oak }); P.vis(Assets.cylGeo(1.16, 1.16, 0.38, 28), O.plain, x, 0.19, z, { ...c, tint: C.stone });
  P.vis(Assets.cylGeo(0.85, 0.78, 0.66, 28), O.plain, x, 0.77, z, { tint: C.white }); P.vis(Assets.cylGeo(0.8, 0.8, 0.02, 24), O.plain, x, 1.1, z, { ...c, tint: 0x4a3a2a });
  [0, Math.PI / 4].forEach((a) => { P.collider(x, 0.225, z, 2.1, 0.45, 2.1, a, wood); P.collider(x, 0.55, z, 1.36, 1.1, 1.36, a, { surface: 'concrete' }); });
  P.vis(Assets.cylGeo(0.07, 0.11, 2.6, 9), O.plain, x, 2.3, z, { rz: 0.05, tint: 0x7b6650 }); P.collider(x, 2.3, z, 0.2, 2.4, 0.2, 0, { ...wood, map: false });
  [[0.5, 0.6], [-0.6, 0.2], [0.1, -0.7]].forEach(([rx, rz]) => P.vis(Assets.cylGeo(0.03, 0.05, 1.3, 7), O.plain, x - rz * 0.6, 3.8, z + rx * 0.6, { ...c, rx, rz, tint: 0x7b6650 }));
  for (let k = 0; k < 40; k++) {
    const r = (q) => Assets.hash(k, seed, q), a = k * 2.4, d = 0.25 + Math.sqrt(r(1)) * 1.0;
    P.vis(face(1.25, 1.25, 0, 0, 1, 1), O.plant, x + Math.cos(a) * d, 4.2 + (r(2) - 0.4) * 1.5 - d * 0.35, z + Math.sin(a) * d, { ...c, keepUV: true, ry: a + r(3), rx: (r(4) - 0.5) * 1.8, order: 'YXZ', tint: [C.green, 0x8fb26a, 0x5b8046][k % 3], ao: false });
  }
  for (let k = 0; k < 10; k++) P.vis(face(0.5, 0.5, 0, 0, 1, 1), O.plant, x + Math.cos(k * 0.63) * 0.55, 1.22, z + Math.sin(k * 0.63) * 0.55, { ...c, keepUV: true, ry: k * 1.3, rx: 0.3, order: 'YXZ', tint: 0x7d9f58, ao: false });
}

/** A high bar to stand at, 2.8 m along x, solid to the floor: stools on one side, lamps hung over it. */
function bar(P, M, O, x, z) {
  P.box(x, 1.08, z, 2.9, 0.06, 0.85, O.oak, { tint: C.oak, ...wood });
  P.box(x, 0.525, z + 0.08, 2.7, 1.05, 0.5, O.plain, { tint: C.white, ...wood });
  P.vis(face(2.7, 1.05, 0, 0, 2.7 / 0.8, 1), O.slats, x, 0.525, z + 0.338, { ...c, keepUV: true, tint: 0xffffff });
  [-0.95, 0, 0.95].forEach((d) => {
    stool(P, O, x + d, z - 0.72);
    pendant(P, M, O, x + d, z, 2.35, CEILING, d ? C.clay : C.navy);
  });
  [[-1.1, C.white], [-0.98, C.clay], [0.5, C.navy]].forEach(([d, tint]) => P.vis(Assets.cylGeo(0.04, 0.034, 0.1, 10), O.gloss, x + d, 1.16, z + 0.1, { ...c, tint }));
  P.vis(Assets.cylGeo(0.17, 0.1, 0.09, 16), O.gloss, x + 0.95, 1.155, z + 0.05, { ...c, tint: C.white }); [0, 1, 2].forEach((k) => P.vis(Assets.getGeo('officeFruit', () => new THREE.SphereGeometry(0.05, 8, 6)), O.gloss, x + 0.9 + k * 0.05, 1.22, z + 0.02 + (k % 2) * 0.06, { ...c, tint: k % 2 ? 0xd98a2f : 0xc9522e }));
}
function stool(P, O, x, z) {
  P.vis(Assets.cylGeo(0.18, 0.18, 0.05, 16), O.oak, x, 0.72, z, { tint: C.oak }); P.vis(Assets.cylGeo(0.025, 0.17, 0.7, 10), O.plain, x, 0.35, z, { ...c, tint: C.dark });
  P.collider(x, 0.37, z, 0.34, 0.74, 0.34, 0, metal);
}
/** A shade on a cord from `top` down to y. */
function pendant(P, M, O, x, z, y, top, tint) {
  P.vis(Assets.boxGeo(0.014, top - y - 0.1, 0.014), O.plain, x, (top + y + 0.1) / 2, z, { ...c, tint: C.dark, ao: false });
  P.vis(Assets.cylGeo(0.05, 0.2, 0.2, 18), O.plain, x, y + 0.1, z, { ...c, tint, ao: false }); P.vis(Assets.cylGeo(0.15, 0.15, 0.02, 16), M.lightPanel, x, y - 0.002, z, { ...c, tint: 0xffe9c8, ao: false, lamp: 1.4 });
}

/** Two high-backed settles face to face across a table: walls of felt 1.55 m tall, open at both ends. */
function nook(P, M, O, x, z) {
  [-1, 1].forEach((s) => {
    P.box(x, 0.79, z + s * 1.32, 2.0, 1.54, 0.16, O.plain, { tint: C.slate, bevel: 0.03, ...cloth }); P.box(x, 0.24, z + s * 0.95, 1.9, 0.42, 0.56, O.plain, { tint: C.slate, bevel: 0.03, ...cloth });
    [-0.48, 0.48].forEach((d) => P.vis(Assets.chamferBox(0.9, 0.09, 0.54, 0.03), O.plain, x + d, 0.48, z + s * 0.94, { ...c, tint: C.greige }));
    P.vis(Assets.boxGeo(0.4, 0.3, 0.1), O.plain, x - s * 0.6, 0.66, z + s * 1.18, { ...c, rx: s * 0.25, tint: C.clay });
  });
  P.box(x, 0.73, z, 1.5, 0.05, 0.75, O.oak, { tint: C.oak, ...wood }); P.box(x, 0.35, z, 0.3, 0.7, 0.3, O.plain, { tint: C.dark, ...wood });
  P.vis(Assets.boxGeo(0.34, 0.016, 0.24), O.plain, x - 0.3, 0.765, z + 0.1, { ...c, tint: 0xb9c0c7 }); P.vis(Assets.boxGeo(0.34, 0.22, 0.012), O.plain, x - 0.3, 0.87, z - 0.04, { ...c, rx: -0.25, tint: 0x23272c });
  P.vis(Assets.cylGeo(0.04, 0.034, 0.1, 10), O.gloss, x + 0.4, 0.805, z - 0.1, { ...c, tint: C.white });
}

/** A free-standing acoustic screen, 2 m wide: hides someone standing. */
function screen(P, O, x, z, ry, tint) {
  const f = P.frame(x, z, ry);
  f.box(0, 0.98, 0, 2.0, 1.8, 0.1, O.plain, { tint, bevel: 0.03, ...cloth });
  f.vis(Assets.boxGeo(2.02, 0.035, 0.12), O.oak, 0, 1.89, 0, { ...c, tint: C.oak });
  [-0.8, 0.8].forEach((lx) => f.vis(Assets.boxGeo(0.06, 0.08, 0.5), O.plain, lx, 0.04, 0, { ...c, tint: C.dark }));
}

/** A long planter full of leaves (L metres): hides someone crouching, and can be stood on. */
function planter(P, O, x, z, ry, seed, L = 2.0) {
  const f = P.frame(x, z, ry);
  f.box(0, 0.4, 0, L, 0.8, 0.5, O.plain, { tint: C.white, ...wood });
  f.vis(Assets.boxGeo(L + 0.02, 0.06, 0.52), O.oak, 0, 0.8, 0, { ...c, tint: C.oak });
  f.col(0, 0.95, 0, L - 0.1, 0.3, 0.36, { surface: 'fabric' });
  f.vis(Assets.boxGeo(L - 0.34, 0.24, 0.2), O.plain, 0, 0.87, 0, { ...c, tint: 0x3c5730 });
  [-1, 1].forEach((m) => [-0.1, 0.08].forEach((lz, q) => f.vis(face(0.46, 0.46, 0, 0, 1, 1), O.plant, m * (L / 2 - 0.15), 1.0 + q * 0.06, lz, { ...c, keepUV: true, ry: m * (Math.PI / 2 - 0.5 + q), rx: -0.4, order: 'YXZ', tint: q ? C.green : 0x5b8046, ao: false })));
  for (let k = 0; k < L * 11; k++) {
    const r = (q) => Assets.hash(k, seed, q);
    f.vis(face(0.46, 0.46, 0, 0, 1, 1), O.plant, (r(1) - 0.5) * (L - 0.3), 0.98 + r(2) * 0.14, (k % 2 ? 1 : -1) * (0.08 + r(3) * 0.12), { ...c, keepUV: true, ry: (k % 2 ? 0 : Math.PI) + (r(4) - 0.5) * 1.5, rx: -0.3 - r(5) * 0.7, tint: [C.green, 0x8aae62, 0x5b8046][k % 3], ao: false });
  }
}

/** A two-seat sofa facing +Z of its frame. */
function sofa(P, O, x, z, ry, tint) {
  const f = P.frame(x, z, ry);
  f.box(0, 0.24, 0, 1.9, 0.36, 0.8, O.plain, { tint, bevel: 0.04, ...cloth });
  f.box(0, 0.6, -0.42, 1.9, 0.84, 0.2, O.plain, { tint, bevel: 0.04, ...cloth });
  [-0.98, 0.98].forEach((lx) => f.box(lx, 0.4, -0.05, 0.16, 0.6, 0.9, O.plain, { tint, bevel: 0.04, ...cloth }));
  [-0.45, 0.45].forEach((lx) => f.vis(Assets.chamferBox(0.84, 0.1, 0.62, 0.03), O.plain, lx, 0.46, 0.04, { ...c, tint: C.pale }));
}

/** A low run of drawers, 2.2 m long, chest high. */
function drawers(P, O, x, z, ry) {
  const f = P.frame(x, z, ry);
  f.box(0, 0.55, 0, 2.2, 1.1, 0.5, O.plain, { tint: C.white, ...wood });
  f.vis(Assets.boxGeo(2.24, 0.03, 0.54), O.oak, 0, 1.115, 0, { ...c, tint: C.oak });
  [-1, 1].forEach((m) => { [-0.365, 0.365].forEach((lx) => f.vis(Assets.boxGeo(0.006, 0.96, 0.004), O.plain, lx, 0.56, m * 0.251, { ...c, tint: C.greige })); f.vis(Assets.boxGeo(2.2, 0.08, 0.004), O.plain, 0, 0.04, m * 0.251, { ...c, tint: C.dark }); });
  f.vis(Assets.cylGeo(0.07, 0.05, 0.22, 12), O.gloss, 0.7, 1.24, 0, { ...c, tint: C.clay });
  f.vis(Assets.boxGeo(0.3, 0.1, 0.22), O.plain, -0.6, 1.18, 0, { ...c, ry: 0.2, tint: 0xffffff });
}

/** Rows of bookcases to slip between, and the printers (the end room opposite the kitchen). */
function archive(P, O) {
  [-26.1, -23.9, -21.6].forEach((x, i) => bookcase(P, O, x, -14.6, i + 1, 3.2));
  [-23.4, -22.3].forEach((x) => {
    P.box(x, 0.55, -HZ + 0.42, 0.85, 1.1, 0.75, O.steel, { tint: C.pale, bevel: 0.02, ...metal });
    [0.5, 0.26].forEach((y) => P.vis(Assets.boxGeo(0.7, 0.03, 0.02), O.plain, x, y, -HZ + 0.8, { ...c, tint: C.greige }));
    P.vis(Assets.boxGeo(0.26, 0.02, 0.18), O.plain, x - 0.22, 1.14, -HZ + 0.62, { ...c, rx: 0.4, tint: 0x15181c });
  });
}

/** A swivel chair facing +Z of its frame. */
function chair(B, O, x, z, ry, tint = C.dark) {
  const f = B.frame(x, z, ry);
  f.box(0, 0.47, 0, 0.48, 0.08, 0.46, O.plain, { tint, bevel: 0.02, noCol: true });
  f.box(0, 0.76, -0.23, 0.44, 0.5, 0.06, O.plain, { tint, bevel: 0.02, noCol: true });
  f.vis(Assets.cylGeo(0.03, 0.03, 0.4, 8, true), O.steel, 0, 0.25, 0, { ...c, tint: 0x9aa2aa });
  [0, 1, 2, 3, 4].forEach((k) => f.vis(Assets.boxGeo(0.05, 0.04, 0.27), O.plain, Math.sin(k * 1.257) * 0.14, 0.06, Math.cos(k * 1.257) * 0.14, { ...c, ry: k * 1.257, tint: 0x3a4149 }));
  f.col(0, 0.26, 0, 0.5, 0.52, 0.48, cloth);
  f.col(0, 0.76, -0.23, 0.44, 0.5, 0.08, { ...cloth, map: false });
}

/** Four desks back to back round a screen: 3.2 m along the frame's X, 1.6 m deep. */
function pod(B, M, O, x, z, ry, seed) {
  const f = B.frame(x, z, ry), h = (k) => Assets.hash(seed, k, 31);
  f.box(0, 0.72, 0, 3.22, 0.04, 1.6, O.oak, { tint: C.oak, ...wood });
  f.box(0, 0.62, 0, 3.1, 1.2, 0.05, O.plain, { tint: C.felt, ...cloth });   // the screen, floor to 1.22 m
  [-1.58, 1.58].forEach((lx) => f.box(lx, 0.35, 0, 0.04, 0.7, 1.5, O.plain, { tint: C.white, ...wood }));
  [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => {
    const k = (sx + 1) + (sz + 1) / 2, mx = sx * 0.8;
    f.box(mx + 0.5 * sx, 0.285, sz * 0.45, 0.4, 0.55, 0.55, O.steel, { tint: C.pale, ...metal });   // drawers
    // monitor on its foot, keyboard, mouse, and whatever this one keeps on the desk
    f.vis(Assets.boxGeo(0.62, 0.37, 0.03), O.plain, mx, 1.06, sz * 0.23, { ...c, tint: 0x15181c });
    f.vis(Assets.getGeo('officeScreen', () => new THREE.PlaneGeometry(0.58, 0.326)), O.screen, mx, 1.06, sz * 0.247, { ...c, keepUV: true, ry: sz > 0 ? 0 : Math.PI });
    f.vis(Assets.boxGeo(0.05, 0.2, 0.03), O.plain, mx, 0.84, sz * 0.2, { ...c, tint: 0x2a2f35 });
    f.vis(Assets.boxGeo(0.24, 0.015, 0.16), O.plain, mx, 0.748, sz * 0.22, { ...c, tint: 0x2a2f35 });
    f.vis(Assets.boxGeo(0.42, 0.018, 0.13), O.plain, mx - 0.04, 0.75, sz * 0.5, { ...c, tint: h(k) > 0.5 ? 0x23272c : 0xe6e9ec });
    f.vis(Assets.boxGeo(0.06, 0.025, 0.1), O.plain, mx + 0.26, 0.752, sz * 0.5, { ...c, tint: 0x23272c });
    f.col(mx, 1.05, sz * 0.17, 0.62, 0.42, 0.2, { surface: 'metal', map: false });
    if (h(k + 10) < 0.4) f.vis(Assets.cylGeo(0.04, 0.035, 0.1, 10), O.gloss, mx + 0.55, 0.79, sz * 0.6, { ...c, tint: [C.white, C.navy, C.clay][k % 3] });
    else if (h(k + 10) < 0.75) f.vis(Assets.boxGeo(0.22, 0.04 + h(k + 20) * 0.05, 0.3), O.plain, mx + 0.5, 0.775, sz * 0.5, { ...c, ry: h(k) * 0.6, tint: C.white });
    else airliner(B, O, ...f.pt(mx + 0.5, sz * 0.5), 0.78, ry + h(k) * 6, 0.16);
    const tw = (h(k + 30) - 0.5) * 0.9;
    chair(B, O, ...f.pt(mx + (h(k + 40) - 0.5) * 0.2, sz * 1.02), ry + (sz > 0 ? Math.PI : 0) + tw, C.slate);
  }));
}

/** A phone booth against an end wall, its open side toward the room (dir: +1 faces +X). */
function booth(B, M, O, x, z, dir) {
  const W = 1.5, D = 1.3, H = 2.25, f = B.frame(x, z, dir > 0 ? 0 : Math.PI);   // local +X is the open side
  f.box(-D / 2 + 0.04, H / 2, 0, 0.08, H, W, O.plain, { tint: C.white, ...wood });
  [-1, 1].forEach((s) => f.box(0, H / 2, s * (W / 2 - 0.04), D, H, 0.08, O.plain, { tint: C.white, ...wood }));
  f.box(0, H + 0.04, 0, D, 0.08, W, O.plain, { tint: C.white, ...wood });
  f.box(-0.4, 0.45, 0, 0.42, 0.1, W - 0.16, O.plain, { tint: C.clay, ...cloth });
  f.box(-0.4, 0.2, 0, 0.36, 0.4, W - 0.16, O.plain, { tint: C.dark, ...wood });
  f.vis(face(W - 0.16, H, 0, 0, (W - 0.16) / 0.8, 1), O.slats, -D / 2 + 0.088, H / 2, 0, { ...c, keepUV: true, ry: Math.PI / 2, tint: 0xffffff });
  f.vis(Assets.boxGeo(0.5, 0.02, 0.9), M.lightPanel, 0, H - 0.01, 0, { ...c, tint: 0xfff0d8, lamp: 0.9 });
}

function meeting(B, M, O) {
  B.box(0, 0.73, 0, 3.6, 0.06, 1.2, O.oak, { tint: C.oak, bevel: 0.02, ...wood });
  [-1.2, 1.2].forEach((x) => B.box(x, 0.35, 0, 0.5, 0.7, 0.5, O.plain, { tint: C.dark, ...wood }));
  [-1.2, 0, 1.2].forEach((x, i) => { chair(B, O, x, 1.0, Math.PI + (i - 1) * 0.3, C.slate); chair(B, O, x, -1.0, (1 - i) * 0.3, C.slate); });
  airliner(B, O, 0, 0, 0.86, 0.5, 0.42);
  [[-1.1, 0.3], [0.9, -0.3], [1.3, 0.25]].forEach(([x, z], i) => {
    B.vis(Assets.boxGeo(0.32, 0.015, 0.22), O.plain, x, 0.768, z, { ...c, ry: i, tint: 0xb9c0c7 });
  });
  drawers(B, O, 3.3, -ROOM.z + 0.5, 0); sofa(B, O, -3.3, 2.9, Math.PI, C.clay);
  // the screen on the solid panel: where the project stands
  const tv = sign([{ text: 'A350 · FAL', y: 0.2, size: 0.16, color: '#8fc7e8' }, { text: 'PRONTO PARA VOAR', y: 0.48, size: 0.2 }, { text: 'Lisboa, 5.º piso', y: 0.78, size: 0.11, weight: 400 }], { w: 1024, h: 576, bg: '#0a2a5e', lit: true });
  B.vis(Assets.boxGeo(1.66, 0.96, 0.05), O.plain, 3.35, 1.45, ROOM.z - 0.08, { ...c, tint: 0x15181c });
  B.vis(new THREE.PlaneGeometry(1.58, 0.88), tv, 3.35, 1.45, ROOM.z - 0.11, { ...c, keepUV: true, ry: Math.PI });
}

/** Along the north wall: worktop, sink, coffee, fridge; a high table to stand at, lamps over it. */
function kitchen(B, M, O) {
  const z = -HZ + 0.33, X = -24.6;
  B.box(X, 0.44, z, 5.6, 0.88, 0.62, O.plain, { tint: C.white, ...wood });
  B.box(X, 0.91, z + 0.01, 5.7, 0.05, 0.68, O.oak, { tint: C.oak, ...wood });
  for (let k = 0; k < 7; k++) B.vis(Assets.boxGeo(0.78, 0.76, 0.015), O.plain, X - 2.4 + k * 0.8, 0.46, z + 0.315, { ...c, tint: 0x8c9a86 });
  B.vis(face(5.6, 0.7, 0, 0, 14, 1.75), tiles(), X, 1.29, -HZ + 0.006, { ...c, keepUV: true });
  B.box(X, 1.95, -HZ + 0.18, 5.6, 0.6, 0.34, O.oak, { tint: C.oak, ...wood });
  B.box(X + 3.4, 1.0, -HZ + 0.36, 0.75, 2.0, 0.7, O.steel, { tint: 0xc9d0d6, ...metal });
  B.vis(Assets.boxGeo(0.7, 0.012, 0.02), O.steel, X + 3.4, 1.3, -HZ + 0.715, { ...c, tint: 0x4b545c });
  B.vis(Assets.boxGeo(0.03, 0.5, 0.04), O.steel, X + 3.14, 1.6, -HZ + 0.73, { ...c, tint: 0x4b545c });
  // coffee machine, cups, a basin with its tap
  B.box(X - 1.8, 1.14, z - 0.04, 0.36, 0.42, 0.42, O.steel, { tint: 0x23272c, ...metal });
  B.vis(Assets.boxGeo(0.2, 0.06, 0.02), M.lightPanel, X - 1.8, 1.28, z + 0.175, { ...c, tint: 0x9ad0f0 });
  [0, 1, 2, 3].forEach((k) => B.vis(Assets.cylGeo(0.04, 0.034, 0.1, 10), O.gloss, X - 1.3 + k * 0.11, 0.985, z + (k % 2) * 0.1, { ...c, tint: k % 2 ? C.white : C.clay }));
  B.vis(Assets.boxGeo(0.55, 0.012, 0.4), O.steel, X + 0.8, 0.938, z, { ...c, tint: 0x8d959c });
  B.vis(Assets.cylGeo(0.015, 0.015, 0.26, 8), O.steel, X + 0.8, 1.06, z - 0.22, c);
  B.vis(Assets.boxGeo(0.025, 0.02, 0.18), O.steel, X + 0.8, 1.19, z - 0.14, c);
  print(B, O, -25.6, 1.5, -11.1, Math.PI, 0.9, 1); print(B, O, -24.3, 1.5, -11.1, Math.PI, 0.9, 3);
  // the high table and its stools
  B.box(-23.4, 1.06, -14.2, 2.4, 0.06, 0.8, O.oak, { tint: C.oak, ...wood });
  B.box(-23.4, 0.515, -14.2, 2.1, 1.03, 0.12, O.plain, { tint: C.white, ...wood });
  [-24.2, -22.6].forEach((x) => { stool(B, O, x, -14.95); pendant(B, M, O, x, -14.2, 2.15, LOFT - SLAB, C.clay); });
}
/** Blue and white tiles behind the worktop, four to a repeat. */
let azulejo = null;
const tiles = () => (azulejo ||= new THREE.MeshStandardMaterial({ roughness: 0.3, map: Assets.canvasTex(128, (ctx) => {
  ctx.fillStyle = '#f2efe6'; ctx.fillRect(0, 0, 128, 128); ctx.strokeStyle = '#4a7aa6'; ctx.lineWidth = 5;
  [0, 64].forEach((x) => [0, 64].forEach((y) => { ctx.strokeRect(x, y, 64, 64); ctx.beginPath(); ctx.arc(x + 32, y + 32, 17, 0, 7); ctx.stroke(); ctx.fillStyle = '#7ea3c2'; ctx.fillRect(x + 26, y + 26, 12, 12); }));
}) }));

/** A big aircraft model on its plinth, in the middle of the hall. */
function plinth(B, M, O, x, z) {
  B.box(x, 0.5, z, 1.7, 1.0, 0.7, O.plain, { tint: C.white, ...wood });
  B.vis(Assets.boxGeo(1.72, 0.06, 0.72), O.plain, x, 0.06, z, { ...c, tint: C.navy });
  plate ||= sign([{ text: 'A350-900', y: 0.52, size: 0.62 }], { w: 512, h: 128, bg: '#f4f6f8', fg: '#00205b' });
  [1, -1].forEach((s) => B.vis(new THREE.PlaneGeometry(0.8, 0.2), plate, x, 0.72, z + s * 0.353, { ...c, keepUV: true, ry: s > 0 ? 0 : Math.PI }));
  B.vis(Assets.cylGeo(0.02, 0.05, 0.28, 10), O.steel, x, 1.13, z, { ...c, tint: 0x9aa2aa });
  airliner(B, O, x, z, 1.34, 0.35, 0.85);
  B.collider(x, 1.33, z, 1.5, 0.2, 0.5, 0, { ...metal, map: false });
}
let plate = null;

const spray = (B, O, x, y, z, ry, rx, k) => B.vis(face(0.72, 0.72, 0, 0, 1, 1), O.plant, x, y, z, { ...c, keepUV: true, ry, rx, order: 'YXZ', tint: [C.green, 0x8aae62, 0x5b8046][k % 3], ao: false });
/** A potted plant against the glass or in a corner. */
function plant(B, O, x, z, seed) {
  B.vis(Assets.cylGeo(0.24, 0.18, 0.5, 14), O.plain, x, 0.25, z, { tint: seed % 2 ? C.white : C.clay });
  B.vis(Assets.cylGeo(0.215, 0.215, 0.02, 14), O.plain, x, 0.5, z, { ...c, tint: 0x3a2c20 });
  B.collider(x, 0.25, z, 0.42, 0.5, 0.42, 0, { surface: 'concrete' });
  B.collider(x, 0.85, z, 0.42, 0.7, 0.42, 0, { shot: false, map: false });   // the leaves: nobody stands on the pot, shots pass
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4 + seed, t = 0.55 + Assets.hash(k, seed, 12) * 0.5;
    spray(B, O, x + Math.sin(a) * 0.14, 0.82 + (k % 3) * 0.19, z + Math.cos(a) * 0.14, a, t - 0.5, k);
  }
}

/**
 * A desk model of a twin-engine airliner, nose toward +X of its turn; size is half its length in metres.
 * White with a navy tail (a shape of our own, no livery copied).
 */
function airliner(B, O, x, z, y, ry, size) {
  const f = B.frame(x, z, ry), s = size, v = (geo, lx, ly, lz, o) => f.vis(geo, O.gloss, lx * s, y + ly * s, lz * s, { ...c, ao: false, ...o });
  const body = Assets.getGeo('officePlane', () => {
    const pts = [[-1, 0.015], [-0.8, 0.055], [-0.5, 0.095], [0.6, 0.1], [0.82, 0.085], [0.94, 0.05], [1, 0]].map(([a, r]) => new THREE.Vector2(r, a));
    const g = new THREE.LatheGeometry(pts, 14); g.rotateZ(-Math.PI / 2); return g;
  });
  const wing = Assets.getGeo('officeWing', () => {
    const sh = new THREE.Shape([[0.22, 0], [-0.12, 0], [-0.36, 0.92], [-0.28, 0.94]].map((p) => new THREE.Vector2(...p)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: false }); g.rotateX(Math.PI / 2); return g;
  });
  const K = { sx: s, sy: s, sz: s };
  v(body, 0, 0, 0, { ...K, tint: C.white });
  [1, -1].forEach((m) => {
    // (the far wing is the same one turned over about the body, not mirrored: a mirror would turn its faces inside out)
    v(wing, 0.1, -0.03, 0, { ...K, rx: m > 0 ? -0.07 : Math.PI + 0.07, tint: 0xd5dbe1 });
    v(wing, -0.78, 0.03, 0, { sx: s * 0.45, sy: s * 0.5, sz: s * 0.38, rx: m > 0 ? -0.07 : Math.PI + 0.07, tint: 0xd5dbe1 });
    v(Assets.cylGeo(0.05, 0.042, 0.2, 10), 0.16, -0.1, m * 0.31, { ...K, rz: Math.PI / 2, tint: C.navy });
  });
  v(wing, -0.76, 0.06, 0, { sx: s * 0.6, sy: s, sz: s * 0.36, rx: -Math.PI / 2, tint: C.navy });
}

