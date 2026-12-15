/**
 * The office's furniture, which is also its cover: desk pods, lockers, phone booths, the focus rooms, screens and
 * planters, the meeting table, the kitchen, the archive, plants, and the aircraft models. Each piece has a collider per
 * part, as it looks. half() and loft() are laid out for the west and built twice (placed.js).
 *
 * API: furniture(B, M)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { C, HZ, LOFT, ROOM, SLAB } from './layout.js';
import { officeMats, sign } from './materials.js';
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
  // Under the gallery: the end room's wall, the focus room (two ways in), booths, desks, lockers
  P.boxMM(-24, 0, -9.6, -17.6, H, -9.45, O.plain, { tint: C.navy });
  focusRoom(P, M, O, H);
  booth(P, M, O, -23.3, 3.2, 1); booth(P, M, O, -23.3, -7.4, 1);
  pod(P, M, O, -19.6, -7.0, 0, n + 1);
  cabinet(P, O, -16.3, 2.9, n);
  cabinet(P, O, -15.4, -14.2, n + 1, 2.4);
  // The spawn's corner
  cabinet(P, O, -15.4, 10.4, n + 2, 4.8);
  screen(P, O, -21.6, 9.3, 0, C.blue);
  // The hall: desks at the windows and by the lifts, and things to hide behind between them
  pod(P, M, O, -12.2, 13.2, Math.PI / 2, n + 2); pod(P, M, O, -8.0, 13.2, Math.PI / 2, n + 3);
  pod(P, M, O, -10.4, -12.9, 0, n + 4);
  drawers(P, O, -7.4, -9.3, 0);
  P.box(-12.9, 0.5, -5.5, 0.9, 1.0, 1.1, O.plain, { tint: C.pale, ...metal });     // stored under the stairs
  planter(P, O, -12.1, 9.4, 0.5, n); planter(P, O, -9.6, 1.2, Math.PI / 2, n + 1);
  planter(P, O, -5.55, 3.3, Math.PI / 2, n + 2);                                    // (from here up onto the meeting room)
  screen(P, O, -12.2, 4.9, Math.PI / 2, C.sky); screen(P, O, -11.9, -9.2, 0.35, C.blue);
  cabinet(P, O, -12.3, 0.3, n + 3, 2.4); cabinet(P, O, -6.4, 9.0, n, 2.4); cabinet(P, O, -10.3, 4.3, n + 1, 2);
  screen(P, O, -2.4, 5.7, 0.2, C.blue); screen(P, O, -2.6, 9.9, 1.2, C.sky); screen(P, O, -20.6, 5.6, 0.1, C.navy); screen(P, O, -16.6, -12.4, 0.1, C.sky); screen(P, O, -7.2, -3.3, Math.PI / 2 + 0.2, C.navy);
  plinth(P, M, O, 0, -7.5);
  sofa(P, O, -3.6, -7.5, Math.PI / 2, C.blue); sofa(P, O, -4.4, 7.9, 0.2, C.navy);
  [[-23.4, 15.4], [-13.4, -15.4], [-14.6, 15.4], [-6.6, -15.4], [-17.2, -8.9]].forEach(([x, z], i) => plant(P, O, x, z, n + i));
}

/** The gallery's furniture: an office at the far end, desks, lockers to fight round. */
function loft(P, M, O, n) {
  const H = 2.3, wall = (x0, z0, x1, z1, tint) => P.boxMM(x0, 0, z0, x1, H, z1, O.plain, { tint, ...wood });
  wall(-22.4, -10.5, -17.4, -10.4, C.white); wall(-17.5, -11.6, -17.4, -10.5, C.blue); wall(-17.5, -16, -17.4, -15.2, C.blue);
  P.pane(-17.45, 1.2, -14.1, 0.03, 2.2, 2.1);
  [-15.15, -13.05].forEach((z) => P.box(-17.45, H / 2, z, 0.1, H, 0.1, O.plain, { tint: C.dark, ...metal }));
  P.boxMM(-17.5, H, -16, -17.4, H + 0.08, -10.4, O.plain, { tint: C.dark, ...metal });
  P.boxMM(-24, H, -10.5, -17.5, H + 0.08, -10.4, O.plain, { tint: C.dark, ...metal });
  P.box(-21, 0.72, -13.4, 2.2, 0.05, 0.9, O.plain, { tint: C.oak, ...wood });
  [-0.95, 0.95].forEach((d) => P.box(-21 + d, 0.35, -13.4, 0.06, 0.69, 0.8, O.plain, { tint: C.navy, ...wood }));
  chair(P, O, -21, -14.3, 0, C.blue); airliner(P, O, -20.4, -13.4, 0.86, 0.6, 0.32);
  sofa(P, O, -23.3, -13.2, Math.PI / 2, C.navy);
  pod(P, M, O, -21, -7, 0, n); pod(P, M, O, -21, -1.6, 0, n + 1);
  cabinet(P, O, -17.7, -2.9, n); cabinet(P, O, -20.4, 3.6, n + 1);
  booth(P, M, O, -23.3, 3.4, 1);
  screen(P, O, -16.2, -9.0, 0, C.sky); drawers(P, O, -15.4, -13.4, Math.PI / 2);
  [[-23.4, 5.4], [-14.7, -15.3], [-23.4, -4.4]].forEach(([x, z], i) => plant(P, O, x, z, n + 5 + i));
  // on the bridge, one each side; on the meeting room's roof, the air conditioning
  planter(P, O, -6.2, -1.1, 0, n + 3);
  const roof = ROOM.h + 0.12 - LOFT;
  P.box(-3, roof + 0.5, 2.9, 1.5, 1.0, 0.9, O.plain, { tint: C.pale, bevel: 0.03, ...metal });
  for (let k = 0; k < 5; k++) P.vis(Assets.boxGeo(1.3, 0.05, 0.02), O.plain, -3, roof + 0.2 + k * 0.15, 3.36, { ...c, tint: 0x59626b });
}

/** A closed room under the gallery, x -24..-18.5, z -4.5..1: a door on the hall's side and one at the back. */
function focusRoom(P, M, O, H) {
  const wall = (x0, z0, x1, z1, tint) => P.boxMM(x0, 0, z0, x1, H, z1, O.plain, { tint });
  wall(-24, -4.6, -18.4, -4.5, C.white);
  wall(-22.5, 1, -18.4, 1.1, C.white);
  wall(-18.5, -4.5, -18.4, -3.1, C.blue);
  P.boxMM(-18.5, 2.3, -3.1, -18.4, H, 1, O.plain, { tint: C.blue });
  P.pane(-18.45, 1.17, -0.3, 0.03, 2.2, 2.4);
  [-1.65, 0.95].forEach((z) => P.box(-18.45, 1.15, z, 0.1, 2.3, 0.1, O.plain, { tint: C.dark, ...metal }));
  P.box(-21.4, 0.72, -2.1, 1.8, 0.05, 0.8, O.plain, { tint: C.oak, ...wood });
  [-0.8, 0.8].forEach((d) => P.box(-21.4 + d, 0.35, -2.1, 0.06, 0.69, 0.7, O.plain, { tint: C.white, ...wood }));
  chair(P, O, -21.4, -3.0, 0, C.blue); chair(P, O, -21.2, -1.2, Math.PI + 0.4, C.dark);
  drawers(P, O, -23.65, -2.6, Math.PI / 2);
}

/** A free-standing acoustic screen, 2 m wide: hides someone standing. */
function screen(P, O, x, z, ry, tint) {
  const f = P.frame(x, z, ry);
  f.box(0, 0.98, 0, 2.0, 1.8, 0.1, O.plain, { tint, bevel: 0.02, ...cloth });
  [-0.8, 0.8].forEach((lx) => f.vis(Assets.boxGeo(0.06, 0.08, 0.5), O.plain, lx, 0.04, 0, { ...c, tint: C.dark }));
}

/** A long planter with a hedge: hides someone crouching, and can be stood on. */
function planter(P, O, x, z, ry, seed) {
  const f = P.frame(x, z, ry);
  f.box(0, 0.4, 0, 2.0, 0.8, 0.5, O.plain, { tint: seed % 2 ? C.white : C.navy, ...wood });
  f.box(0, 0.95, 0, 1.9, 0.3, 0.4, O.plain, { tint: 0x4a7340, bevel: 0.05, surface: 'fabric' });
  const leaf = Assets.getGeo('officeHedge', () => { const g = new THREE.SphereGeometry(1, 5, 4); g.scale(0.05, 0.11, 0.015); return g; });
  for (let k = 0; k < 44; k++) {
    const r = (q) => Assets.hash(k, seed, q);
    f.vis(leaf, O.plant, (r(1) - 0.5) * 1.86, 1.0 + r(2) * 0.12, (r(3) - 0.5) * 0.4, { ...c, ry: r(4) * 6, rx: (r(5) - 0.5) * 1.6, tint: k % 3 ? C.green : 0x6a9a55 });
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
  f.box(0, 0.55, 0, 2.2, 1.1, 0.5, O.plain, { tint: C.navy, ...metal });
  f.vis(Assets.boxGeo(2.24, 0.03, 0.54), O.plain, 0, 1.115, 0, { ...c, tint: C.oak });
  f.vis(Assets.boxGeo(0.3, 0.1, 0.22), O.plain, -0.6, 1.18, 0, { ...c, ry: 0.2, tint: 0xffffff });
}

/** Rows of shelving to slip between, and the printers (the end room opposite the kitchen). */
function archive(P, O) {
  [-21.9, -19.6, -17.3].forEach((x, i) => cabinet(P, O, x, -12.9, i, 3.2));
  [-19.0, -17.9].forEach((x) => {
    P.box(x, 0.55, -HZ + 0.42, 0.85, 1.1, 0.75, O.plain, { tint: 0xe2e6ea, bevel: 0.02, ...metal });
    [0.5, 0.26].forEach((y) => P.vis(Assets.boxGeo(0.7, 0.03, 0.02), O.plain, x, y, -HZ + 0.8, { ...c, tint: 0x59626b }));
    P.vis(Assets.boxGeo(0.26, 0.02, 0.18), O.plain, x - 0.22, 1.14, -HZ + 0.62, { ...c, rx: 0.4, tint: 0x15181c });
  });
}

/** A swivel chair facing +Z of its frame. */
function chair(B, O, x, z, ry, tint = C.dark) {
  const f = B.frame(x, z, ry);
  f.box(0, 0.47, 0, 0.48, 0.08, 0.46, O.plain, { tint, bevel: 0.02, noCol: true });
  f.box(0, 0.76, -0.23, 0.44, 0.5, 0.06, O.plain, { tint, bevel: 0.02, noCol: true });
  f.vis(Assets.cylGeo(0.03, 0.03, 0.4, 8), O.gloss, 0, 0.25, 0, { ...c, tint: 0x9aa2aa });
  [0, 1, 2, 3, 4].forEach((k) => f.vis(Assets.boxGeo(0.05, 0.04, 0.27), O.plain, Math.sin(k * 1.257) * 0.14, 0.06, Math.cos(k * 1.257) * 0.14, { ...c, ry: k * 1.257, tint: 0x3a4149 }));
  f.col(0, 0.26, 0, 0.5, 0.52, 0.48, cloth);
  f.col(0, 0.76, -0.23, 0.44, 0.5, 0.08, { ...cloth, map: false });
}

/** Four desks back to back round a screen: 3.2 m along the frame's X, 1.6 m deep. */
function pod(B, M, O, x, z, ry, seed) {
  const f = B.frame(x, z, ry), h = (k) => Assets.hash(seed, k, 31);
  f.box(0, 0.72, 0, 3.22, 0.04, 1.6, O.plain, { tint: C.oak, ...wood });
  f.box(0, 0.62, 0, 3.1, 1.2, 0.05, O.plain, { tint: seed % 2 ? C.blue : C.navy, ...cloth });   // the screen, floor to 1.22 m
  [-1.58, 1.58].forEach((lx) => f.box(lx, 0.35, 0, 0.04, 0.7, 1.5, O.plain, { tint: C.white, ...wood }));
  [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => {
    const k = (sx + 1) + (sz + 1) / 2, mx = sx * 0.8;
    f.box(mx + 0.5 * sx, 0.285, sz * 0.45, 0.4, 0.55, 0.55, O.plain, { tint: C.pale, ...metal });   // drawers
    // monitor on its foot, keyboard, mouse, and whatever this one keeps on the desk
    f.vis(Assets.boxGeo(0.62, 0.37, 0.03), O.plain, mx, 1.06, sz * 0.23, { ...c, tint: 0x15181c });
    f.vis(Assets.getGeo('officeScreen', () => new THREE.PlaneGeometry(0.58, 0.326)), O.screen, mx, 1.06, sz * 0.247, { ...c, keepUV: true, ry: sz > 0 ? 0 : Math.PI });
    f.vis(Assets.boxGeo(0.05, 0.2, 0.03), O.plain, mx, 0.84, sz * 0.2, { ...c, tint: 0x2a2f35 });
    f.vis(Assets.boxGeo(0.24, 0.015, 0.16), O.plain, mx, 0.748, sz * 0.22, { ...c, tint: 0x2a2f35 });
    f.vis(Assets.boxGeo(0.42, 0.018, 0.13), O.plain, mx - 0.04, 0.75, sz * 0.5, { ...c, tint: h(k) > 0.5 ? 0x23272c : 0xe6e9ec });
    f.vis(Assets.boxGeo(0.06, 0.025, 0.1), O.plain, mx + 0.26, 0.752, sz * 0.5, { ...c, tint: 0x23272c });
    f.col(mx, 1.05, sz * 0.17, 0.62, 0.42, 0.2, { surface: 'metal', map: false });
    if (h(k + 10) < 0.4) f.vis(Assets.cylGeo(0.04, 0.035, 0.1, 10), O.gloss, mx + 0.55, 0.79, sz * 0.6, { ...c, tint: [C.white, C.navy, C.sky][k % 3] });
    else if (h(k + 10) < 0.75) f.vis(Assets.boxGeo(0.22, 0.04 + h(k + 20) * 0.05, 0.3), O.plain, mx + 0.5, 0.775, sz * 0.5, { ...c, ry: h(k) * 0.6, tint: C.white });
    else airliner(B, O, ...f.pt(mx + 0.5, sz * 0.5), 0.78, ry + h(k) * 6, 0.16);
    const tw = (h(k + 30) - 0.5) * 0.9;
    chair(B, O, ...f.pt(mx + (h(k + 40) - 0.5) * 0.2, sz * 1.02), ry + (sz > 0 ? Math.PI : 0) + tw, k % 2 ? C.dark : 0x35506e);
  }));
}

/** A run of lockers 2.1 m tall, L long (along z): hides anyone, and too tall to climb. */
function cabinet(B, O, x, z, i, L = 3.2) {
  B.box(x, 1.05, z, 0.5, 2.1, L, O.plain, { tint: C.white, ...metal });
  for (let k = 0; k < Math.round(L / 0.4); k++) [-1, 1].forEach((s) => {
    const zz = z - L / 2 + 0.2 + k * 0.4;
    B.vis(Assets.boxGeo(0.014, 1.9, 0.37), O.plain, x + s * 0.255, 1.08, zz, { ...c, tint: (k + i) % 4 === 1 ? C.blue : (k + i) % 4 === 3 ? C.navy : C.pale });
    B.vis(Assets.boxGeo(0.02, 0.14, 0.02), O.gloss, x + s * 0.27, 1.15, zz + 0.13, { ...c, tint: 0x59626b });
  });
}

/** A phone booth against an end wall, its open side toward the room (dir: +1 faces +X). */
function booth(B, M, O, x, z, dir) {
  const W = 1.5, D = 1.3, H = 2.25, f = B.frame(x, z, dir > 0 ? 0 : Math.PI);   // local +X is the open side
  f.box(-D / 2 + 0.04, H / 2, 0, 0.08, H, W, O.plain, { tint: C.navy, ...wood });
  [-1, 1].forEach((s) => f.box(0, H / 2, s * (W / 2 - 0.04), D, H, 0.08, O.plain, { tint: C.navy, ...wood }));
  f.box(0, H + 0.04, 0, D, 0.08, W, O.plain, { tint: C.navy, ...wood });
  f.box(-0.4, 0.45, 0, 0.42, 0.1, W - 0.16, O.plain, { tint: C.sky, ...cloth });
  f.box(-0.4, 0.2, 0, 0.36, 0.4, W - 0.16, O.plain, { tint: C.dark, ...wood });
  f.vis(Assets.boxGeo(0.5, 0.02, 0.9), M.lightPanel, 0, H - 0.01, 0, { ...c, tint: 0xfff0d8 });
}

function meeting(B, M, O) {
  B.box(0, 0.73, 0, 3.6, 0.06, 1.2, O.plain, { tint: C.white, bevel: 0.02, ...wood });
  [-1.2, 1.2].forEach((x) => B.box(x, 0.35, 0, 0.5, 0.7, 0.5, O.plain, { tint: C.dark, ...wood }));
  [-1.2, 0, 1.2].forEach((x, i) => { chair(B, O, x, 1.0, Math.PI + (i - 1) * 0.3, C.blue); chair(B, O, x, -1.0, (1 - i) * 0.3, C.blue); });
  airliner(B, O, 0, 0, 0.86, 0.5, 0.42);
  [[-1.1, 0.3], [0.9, -0.3], [1.3, 0.25]].forEach(([x, z], i) => {
    B.vis(Assets.boxGeo(0.32, 0.015, 0.22), O.plain, x, 0.768, z, { ...c, ry: i, tint: 0xb9c0c7 });
  });
  drawers(B, O, 3.3, -ROOM.z + 0.5, 0); sofa(B, O, -3.3, 2.9, Math.PI, C.navy);
  // the screen on the blue panel: where the project stands
  const tv = sign([{ text: 'A350 · FAL', y: 0.2, size: 0.16, color: '#8fc7e8' }, { text: 'PRONTO PARA VOAR', y: 0.48, size: 0.2 }, { text: 'Lisboa, 5.º piso', y: 0.78, size: 0.11, weight: 400 }], { w: 1024, h: 576, bg: '#0a2a5e', lit: true });
  B.vis(Assets.boxGeo(1.66, 0.96, 0.05), O.plain, 3.35, 1.45, ROOM.z - 0.08, { ...c, tint: 0x15181c });
  B.vis(new THREE.PlaneGeometry(1.58, 0.88), tv, 3.35, 1.45, ROOM.z - 0.11, { ...c, keepUV: true, ry: Math.PI });
}

/** Along the north wall: worktop, sink, coffee, fridge; a high table to stand at. */
function kitchen(B, M, O) {
  const z = -HZ + 0.33;
  B.box(-20.6, 0.44, z, 5.6, 0.88, 0.62, O.plain, { tint: C.white, ...wood });
  B.box(-20.6, 0.91, z + 0.01, 5.7, 0.05, 0.68, O.plain, { tint: C.oak, ...wood });
  for (let k = 0; k < 7; k++) B.vis(Assets.boxGeo(0.76, 0.76, 0.015), O.plain, -23.0 + k * 0.8, 0.46, z + 0.315, { ...c, tint: k % 3 === 1 ? C.sky : C.pale });
  B.box(-20.6, 1.95, -HZ + 0.18, 5.6, 0.6, 0.34, O.plain, { tint: C.navy, ...wood });
  B.box(-17.2, 1.0, -HZ + 0.36, 0.75, 2.0, 0.7, O.gloss, { tint: 0xc9d0d6, ...metal });
  B.vis(Assets.boxGeo(0.7, 0.012, 0.02), O.plain, -17.2, 1.3, -HZ + 0.715, { ...c, tint: 0x4b545c });
  B.vis(Assets.boxGeo(0.03, 0.5, 0.04), O.gloss, -17.46, 1.6, -HZ + 0.73, { ...c, tint: 0x4b545c });
  // coffee machine, cups, a basin with its tap
  B.box(-22.4, 1.14, z - 0.04, 0.36, 0.42, 0.42, O.gloss, { tint: 0x23272c, ...metal });
  B.vis(Assets.boxGeo(0.2, 0.06, 0.02), M.lightPanel, -22.4, 1.28, z + 0.175, { ...c, tint: 0x9ad0f0 });
  [0, 1, 2, 3].forEach((k) => B.vis(Assets.cylGeo(0.04, 0.034, 0.1, 10), O.gloss, -21.9 + k * 0.11, 0.985, z + (k % 2) * 0.1, { ...c, tint: k % 2 ? C.white : C.navy }));
  B.vis(Assets.boxGeo(0.55, 0.012, 0.4), M.steel, -19.8, 0.938, z, { ...c, tint: 0x8d959c });
  B.vis(Assets.cylGeo(0.015, 0.015, 0.26, 8), M.chrome, -19.8, 1.06, z - 0.22, c);
  B.vis(Assets.boxGeo(0.025, 0.02, 0.18), M.chrome, -19.8, 1.19, z - 0.14, c);
  // the high table and its stools
  B.box(-19.4, 1.06, -12.6, 2.2, 0.06, 0.75, O.plain, { tint: C.oak, ...wood });
  B.box(-19.4, 0.52, -12.6, 1.9, 1.02, 0.12, O.plain, { tint: C.white, ...wood });
  [-20.2, -18.6].forEach((x) => {
    B.box(x, 0.7, -13.35, 0.36, 0.06, 0.36, O.plain, { tint: C.blue, noCol: true });
    B.vis(Assets.cylGeo(0.03, 0.17, 0.68, 10), O.gloss, x, 0.34, -13.35, { ...c, tint: 0x6b747d });
    B.collider(x, 0.37, -13.35, 0.34, 0.73, 0.34, 0, { ...metal });
  });
}

/** A big aircraft model on its plinth, in the middle of the hall. */
function plinth(B, M, O, x, z) {
  B.box(x, 0.5, z, 1.7, 1.0, 0.7, O.plain, { tint: C.white, ...wood });
  B.vis(Assets.boxGeo(1.72, 0.06, 0.72), O.plain, x, 0.06, z, { ...c, tint: C.navy });
  plate ||= sign([{ text: 'A350-900', y: 0.52, size: 0.62 }], { w: 512, h: 128, bg: '#f4f6f8', fg: '#00205b' });
  [1, -1].forEach((s) => B.vis(new THREE.PlaneGeometry(0.8, 0.2), plate, x, 0.72, z + s * 0.353, { ...c, keepUV: true, ry: s > 0 ? 0 : Math.PI }));
  B.vis(Assets.cylGeo(0.02, 0.05, 0.28, 10), O.gloss, x, 1.13, z, { ...c, tint: 0x9aa2aa });
  airliner(B, O, x, z, 1.34, 0.35, 0.85);
  B.collider(x, 1.33, z, 1.5, 0.2, 0.5, 0, { ...metal, map: false });
}
let plate = null;

/** A potted plant against the glass or in a corner. */
function plant(B, O, x, z, seed) {
  B.vis(Assets.cylGeo(0.24, 0.18, 0.5, 14), O.plain, x, 0.25, z, { tint: seed % 2 ? C.white : C.navy });
  B.vis(Assets.cylGeo(0.215, 0.215, 0.02, 14), O.plain, x, 0.5, z, { ...c, tint: 0x3a2c20 });
  B.collider(x, 0.25, z, 0.42, 0.5, 0.42, 0, { surface: 'concrete' });
  B.collider(x, 0.85, z, 0.42, 0.7, 0.42, 0, { shot: false, map: false });   // the leaves: nobody stands on the pot, shots pass
  const leaf = Assets.getGeo('officeLeaf', () => { const g = new THREE.SphereGeometry(1, 6, 5); g.scale(0.09, 0.5, 0.02); g.translate(0, 0.5, 0); return g; });
  for (let k = 0; k < 14; k++) {
    const a = k * 2.4 + seed, t = 0.08 + Assets.hash(k, seed, 12) * 0.3, s = 0.75 + Assets.hash(k, seed, 13) * 0.45;
    B.vis(leaf, O.plant, x, 0.48, z, { cast: false, ry: a, rx: t, order: 'YXZ', sx: s, sy: s, sz: s, tint: k % 3 ? C.green : 0x6a9a55 });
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

