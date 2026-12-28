/**
 * The command post on the south platform: the same room as the café (room.js), painted over by the army. Outside, a
 * camouflage net over the front, sandbags on the window sills and an aerial on the roof; inside, a map table on transport
 * cases with a field radio, the map of the area, a whiteboard, helmets on hooks, ammunition crates. Looks only: layout.js
 * has the colliders. The left half of the back wall stays clear for the zombies' overhaul machine.
 *
 * API: post(B) (a generator)
 */
import { Assets } from '../../assets/index.js';
import { bar, kitMats } from '../../world/vehicle-kit.js';
import { ammoCrate, bags } from './cover.js';
import { PLAT } from './layout.js';
import { INN, OUT, ROOM, blind, clock, rear, sheet, shell, wall } from './room.js';
import { screenMat, sign, signMat } from './signs.js';
import { skin } from './train-kit.js';

const c0 = { cast: false }, c1 = { cast: false, ao: false }, up = { keepUV: true };
const OLIVE = 0x4d5440, KHAKI = 0xb3a988, DARK = 0x33382c, PLY = 0xb9945f;
const LAMP = { tint: 0xf4f7ff, lampColor: 0xf2f5ff };
const { hash } = Assets;

export function* post(B) {
  const F = ROOM.at(B, -1), M = B.mats, { paint } = kitMats();
  shell(F, M, {
    dado: 1.02, plaster: KHAKI, lining: 0xd3d6c8, trim: DARK, frame: DARK, fascia: OLIVE, ceiling: [paint, 0xd6d8cf],
    outside: [M.concPlain, 0x6b7259], inside: paint, insideTint: 0x6f7862, floor: [M.concPlain, 0xb9b9ab],
  }); yield;
  front(F, M); yield;
  net(F, M); yield;
  aerial(F); yield;
  table(F, M); yield;
  walls(F, M); yield;
  corner(F, M); lamps(F, M); yield;
}

function front(F, M) {
  const { paint } = kitMats(), text = signMat(), face = wall(F, ...OUT.front), left = wall(F, ...OUT.left), right = wall(F, ...OUT.right);
  const look = { tint: DARK, shutter: 0x6b7259 }, y = 1.53, SILL = { lines: [0], deep: 0.11 };
  blind(face, M, 0.55, 3.7, 1.56, 2.62, { ...look, shut: 0, panes: 3, tape: true });
  blind(face, M, -3.7, -1.75, 1.56, 2.62, { ...look, shut: 1 });
  blind(right, M, -1.5, 1.5, 1.56, 2.62, { ...look, shut: 0.4, panes: 2, tape: true });
  bags((g, m, u, v, w, o) => face(g, m, u, v, 0.09 + w, o), M, 0.62, 3.64, y, 3, 5, SILL);
  bags((g, m, u, v, w, o) => right(g, m, u, v, 0.09 + w, o), M, -1.42, 1.42, y, 2, 6, SILL);
  face(sign('ORDENS', 0.5), text, -3.22, 2.1, 0.052, up); face(sign('AVISO', 0.5), text, -2.42, 2.06, 0.052, { ...up, rz: 0.03 });
  face(sign('POSTO', 4.3), text, 0, 3.09, 0.056, up);
  left(sign('POSTO', 3.4), text, 0, 3.09, 0.056, up); right(sign('POSTO', 3.4), text, 0, 3.09, 0.056, up);
  rear(F, M);
  // a cable from the aerial down the corner and in over the door
  for (const [a, b] of [[[3.6, 3.5, 2.36], [3.6, 2.72, 2.33]], [[3.6, 2.72, 2.33], [0.3, 2.7, 2.33]]]) bar(F, a, b, 0.025, paint, { ...c1, tint: 0x1c1f1c });
}

/** The camouflage net over the door and the big window: a sagging sheet of mesh with strips of cloth tied into it. */
function net(F, M) {
  const { paint } = kitMats(), u0 = -1.75, u1 = 3.95, z0 = OUT.front[1] + 0.06, deep = 1.15, cols = 13, rows = 5;
  const at = (a, b) => {      // a along the wall, b out from it (0 to 1)
    const sag = 0.16 * Math.sin(b * Math.PI) * (0.5 + 0.5 * Math.abs(Math.sin(a * Math.PI * 3))), hem = b > 0.95 ? 0.07 * Math.abs(Math.sin(a * 21)) : 0;
    return [u0 + (u1 - u0) * a, 2.78 - b * 0.16 - sag - hem, z0 + deep * b];
  };
  F.vis(skin('camo-net', cols, rows, (i, j) => at(i / (cols - 1), j / (rows - 1)), null, 80), M.net, 0, 0, 0, { ...c1, tint: 0x55603f });
  const strip = [Assets.boxGeo(0.3, 0.006, 0.09), Assets.boxGeo(0.2, 0.006, 0.13), Assets.boxGeo(0.13, 0.006, 0.17)];
  for (let i = 0; i < 230; i++) {
    const r = (k) => hash(i, k, 91), [x, y, z] = at(0.01 + r(1) * 0.98, 0.03 + r(2) * 0.95);
    F.vis(strip[i % 3], M.fabric, x, y + 0.012 - r(3) * 0.05, z, { cast: true, ao: false, rx: (r(4) - 0.5) * 0.7, ry: r(5) * 3.1, rz: (r(6) - 0.5) * 0.7, tint: [0x59663f, 0x46502f, 0x7d7450, 0x5e5238, 0x6d7a4c][Math.floor(r(7) * 5)] });
  }
  for (const u of [u0 + 0.05, 0.3, 2.1, u1 - 0.05]) { const [, y, z] = at((u - u0) / (u1 - u0), 1); bar(F, [u, 2.86, z0 - 0.02], [u, y + 0.03, z], 0.03, paint, { ...c1, tint: DARK }); }
  bar(F, [u0, 2.64, z0 + deep], [u1, 2.64, z0 + deep], 0.03, paint, { ...c1, tint: DARK });
}

/** On the roof: a mast held by wires, with the radio's aerials on it, and a dish. */
function aerial(F) {
  const { paint } = kitMats(), M = { tint: 0x5b604f, ao: false }, top = ROOM.top + 0.14, [x, z] = [3.1, 0.6], tall = top + 4.6;
  F.vis(Assets.boxGeo(0.5, 0.06, 0.5), paint, x, top + 0.03, z, M);
  for (const [a, b, r] of [[top, top + 1.7, 0.045], [top + 1.7, top + 3.3, 0.033], [top + 3.3, tall, 0.02]]) F.vis(Assets.cylGeo(r, r, +(b - a).toFixed(2), 10), paint, x, (a + b) / 2, z, M);
  for (const y of [top + 1.7, top + 3.3]) F.vis(Assets.cylGeo(0.06, 0.06, 0.09, 10), paint, x, y, z, { ...M, tint: 0x2b2e28 });
  for (const [dx, dz] of [[-2.1, 1.2], [-2.1, -2.2], [0.9, -2.6], [0.9, 1.5]]) bar(F, [x, top + 3.2, z], [x + dx, top + 0.02, z + dz], 0.012, paint, { ...c1, tint: 0x24272a });
  for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.4; bar(F, [x, top + 3.4, z], [x + Math.cos(a) * 0.75, top + 2.95, z + Math.sin(a) * 0.75], 0.014, paint, { ...c1, tint: 0x24272a }); }
  for (const d of [-0.5, 0.5]) { bar(F, [x, top + 2.4, z], [x + d, top + 2.4, z], 0.025, paint, { ...c1, ...M }); F.vis(Assets.cylGeo(0.012, 0.018, 1.3, 6), paint, x + d, top + 3.02, z, { ...c1, tint: 0x24272a }); }
  // the dish, looking up at the south sky
  bar(F, [-0.5, top, 1.3], [-0.5, top + 0.5, 1.3], 0.05, paint, M);
  F.vis(skin('dish', 17, 4, (i, j) => { const a = (i / 16) * 2 * Math.PI, r = 0.42 * (j / 3); return [Math.cos(a) * r, r * r * 0.55, Math.sin(a) * r]; }), paint, -0.5, top + 0.52, 1.3, { ao: false, rx: 0.7, tint: 0xc3c5ba });
  F.vis(skin('dish-back', 17, 4, (i, j) => { const a = (-i / 16) * 2 * Math.PI, r = 0.42 * (j / 3); return [Math.cos(a) * r, r * r * 0.55 - 0.012, Math.sin(a) * r]; }), paint, -0.5, top + 0.52, 1.3, { ao: false, rx: 0.7, tint: 0x6b7259 });
}

/** The map table: a board over transport cases (its box is the café's counter), and the radio on its right-hand end. */
function table(F, M) {
  const { paint, gloss } = kitMats(), x0 = 0.6, x1 = 2.9, z = -0.75, mid = (x0 + x1) / 2, h = 0.515, w = (x1 - x0 - 0.02) / 3;
  F.vis(Assets.chamferBox(x1 - x0 + 0.08, 0.05, 0.66, 0.006), M.wood, mid, 1.475, z, { ao: false, tint: PLY });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const x = x0 + 0.01 + (i + 0.5) * w, y = PLAT + 0.003 + (j + 0.5) * h, tint = [0x59624a, 0x4b523f, 0x6f7259][Math.floor(hash(i, j, 92) * 3)];
    F.vis(Assets.chamferBox(+(w - 0.014).toFixed(3), h - 0.012, 0.56, 0.018), paint, x, y, z, { ao: false, tint });
    for (const s of [-1, 1]) {
      const at = z + s * 0.282;
      for (const e of [-1, 1]) F.vis(Assets.boxGeo(0.05, 0.09, 0.02), M.steel, x + e * 0.24, y + 0.1, at, { ...c1, tint: 0xa5a89c });      // clasps
      F.vis(Assets.boxGeo(w - 0.02, 0.018, 0.012), M.alu, x, y + 0.13, at, c1); F.vis(Assets.boxGeo(0.2, 0.03, 0.025), M.dark, x, y - 0.03, at, c1);
      if (s > 0 && (i + j) % 2) F.vis(Assets.boxGeo(0.16, 0.09, 0.004), paint, x - 0.2, y - 0.13, at, { ...c1, tint: 0xd8d2b4 });
    }
  }
  const flat = { ...c1, ...up, rx: -Math.PI / 2 };
  F.vis(sign('MAPA', 0.86), signMat(), 1.24, 1.503, z, flat);
  F.vis(Assets.cylGeo(0.036, 0.03, 0.08, 12), gloss, 0.72, 1.54, z + 0.22, { ...c1, tint: 0x6b7259 }); F.vis(Assets.cylGeo(0.03, 0.03, 0.002, 12), gloss, 0.72, 1.576, z + 0.22, { ...c1, tint: 0x3a2012 });
  for (const [x, q, a] of [[1.12, 0.1, 0.4], [1.42, -0.12, 1.1]]) F.vis(Assets.boxGeo(0.15, 0.008, 0.008), paint, x, 1.508, z + q, { ...c1, ry: a, tint: a > 1 ? 0xb3281f : 0x1d4f9c });
  for (const s of [-1, 1]) F.vis(Assets.cylGeo(0.028, 0.034, 0.15, 12), M.dark, 1.86 + s * 0.036, 1.533, z + 0.12, { ...c1, rx: Math.PI / 2 });      // binoculars
  // the radio, its handset on a hook, a whip aerial that ends under the ceiling
  F.vis(Assets.chamferBox(0.68, 0.36, 0.4, 0.02), paint, 2.5, 1.69, z, { ao: false, tint: 0x3e4536 });
  F.vis(sign('RADIO', 0.64), signMat(), 2.5, 1.69, z + 0.203, { ...c1, ...up });
  for (const s of [-1, 1]) { F.vis(Assets.boxGeo(0.03, 0.4, 0.03), M.steel, 2.5 + s * 0.35, 1.7, z + 0.2, { ...c1, tint: 0x2b2f26 }); F.vis(Assets.boxGeo(0.03, 0.03, 0.4), M.steel, 2.5 + s * 0.35, 1.885, z, { ...c1, tint: 0x2b2f26 }); }
  for (let i = 0; i < 6; i++) F.vis(Assets.boxGeo(0.5, 0.012, 0.01), M.dark, 2.5, 1.58 + i * 0.045, z - 0.2, c1);
  F.vis(Assets.chamferBox(0.06, 0.05, 0.22, 0.015), M.dark, 2.4, 1.9, z + 0.02, { ...c1, ry: 0.3 }); F.vis(Assets.cylGeo(0.004, 0.008, 1.1, 6), M.dark, 2.76, 2.42, z - 0.12, c1);
}

/** The whiteboard, helmets and packs on hooks, flat lockers under them; the map of the area at the far end. */
function walls(F, M) {
  const { paint } = kitMats(), back = wall(F, ...INN.back), end = wall(F, ...INN.right), near = wall(F, ...INN.front), text = signMat();
  back(Assets.boxGeo(1.44, 1.1, 0.03), M.alu, 1.12, 2.42, 0.015); back(sign('ESTADO', 1.37), text, 1.12, 2.42, 0.033, up);
  back(Assets.boxGeo(1.8, 0.09, 0.03), M.wood, 2.86, 2.62, 0.015, { tint: PLY });
  const shellGeo = Assets.getGeo('or-helmet', () => skin('helmet', 13, 5, (i, j) => { const a = (-i / 12) * 2 * Math.PI, b = (j / 4) * 1.5; return [Math.cos(a) * Math.cos(b) * 0.13, Math.sin(b) * 0.13, Math.sin(a) * Math.cos(b) * 0.15]; }));
  for (let i = 0; i < 5; i++) {
    const u = 2.1 + i * 0.38; back(Assets.boxGeo(0.02, 0.02, 0.1), M.steel, u, 2.6, 0.06, { tint: 0x8d9194 });
    if (i === 3) continue;
    if (i % 2 === 0) back(shellGeo, paint, u, 2.52, 0.12, { rx: 0.5, tint: 0x5c6349 });
    else { back(Assets.chamferBox(0.28, 0.4, 0.13, 0.04), M.fabric, u, 2.36, 0.07, { tint: 0x5f6146 }); back(Assets.boxGeo(0.2, 0.16, 0.05), M.fabric, u, 2.27, 0.145, { tint: 0x6c6d50 }); }
  }
  for (let i = 0; i < 4; i++) {
    const x = 0.72 + i * 0.86; back(Assets.boxGeo(0.83, 0.88, 0.05), M.steel, x, PLAT + 0.52, 0.025, { tint: 0x7d8471 }); back(Assets.boxGeo(0.03, 0.14, 0.03), M.dark, x + 0.33, PLAT + 0.56, 0.055);
    for (let k = 0; k < 4; k++) back(Assets.boxGeo(0.4, 0.014, 0.008), M.dark, x, PLAT + 0.82 - k * 0.04, 0.052);
  }
  end(Assets.boxGeo(2.84, 1.8, 0.02), M.wood, 0, 2.42, 0.01, { tint: PLY }); end(sign('MAPA', 2.7), text, 0, 2.42, 0.023, up);
  end(Assets.boxGeo(1.5, 0.05, 0.08), paint, 0, 3.32, 0.2, { tint: DARK }); end(Assets.boxGeo(1.4, 0.014, 0.05), M.lightPanel, 0, 3.29, 0.2, { ...LAMP, lamp: 0.8, lampSize: 1 });
  near(sign('ORDENS', 0.46), text, 1.95, 2.04, 0.006, { ...up, rz: 0.03 }); near(sign('AVISO', 0.42), text, 3.0, 2.0, 0.006, up);
  clock(F, M);
}

/** Along the front wall, ammunition crates to sit on; a folding table with a laptop. */
function corner(F, M) {
  const { paint } = kitMats(), x0 = 1.2, x1 = 3.85, n = 3, w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) ammoCrate(F, M, x0 + (i + 0.5) * w, PLAT, 1.875, w - 0.02, i === 1 ? 0.4 : 0.45, 0.44, i);
  F.vis(Assets.chamferBox(0.8, 0.05, 0.42, 0.02), M.fabric, x0 + 1.5 * w, PLAT + 0.425, 1.875, { ...c0, tint: 0x6c6d50 });
  const [tx, tz] = [3.25, 1.25], top = PLAT + 0.735;
  F.vis(Assets.boxGeo(0.6, 0.03, 0.6), paint, tx, top, tz, { ao: false, tint: 0x5c6349 });
  for (const s of [-1, 1]) for (const d of [-1, 1]) bar(F, [tx + s * 0.27, PLAT + 0.01, tz - d * 0.25], [tx + s * 0.27, top - 0.015, tz + d * 0.25], 0.025, M.steel, { ...c1, tint: 0x8d9194 });
  F.vis(Assets.boxGeo(0.36, 0.022, 0.25), M.dark, tx, top + 0.026, tz + 0.05, { ...c1, ry: 0.35 });
  const lid = { ...c1, ry: 0.35, rx: -0.3, order: 'YXZ' }, [sx, cx] = [Math.sin(0.35), Math.cos(0.35)], at = (d) => [tx - sx * d, tz + 0.05 - cx * d];
  { const [x, z] = at(0.16); F.vis(Assets.boxGeo(0.36, 0.24, 0.012), M.dark, x, top + 0.15, z, lid); } { const [x, z] = at(0.152); F.vis(sign('MAPA', 0.33), screenMat(), x, top + 0.152, z, { ...lid, ...up }); }
  F.vis(sheet(0.21, 0.29), paint, tx + 0.18, top + 0.018, tz - 0.12, { ...c1, rx: -Math.PI / 2, rz: 0.3, tint: 0xe7e3d4 });
}

function lamps(F, M) {
  const { paint } = kitMats(), top = ROOM.ceil;
  for (const [x, z] of [[-2.4, 0], [0.3, 0.2], [2.7, 0.2]]) {
    F.vis(Assets.boxGeo(0.2, 0.05, 1.5), paint, x, top - 0.025, z, { ...c1, tint: 0x9da294 });
    for (const s of [-1, 1]) F.vis(Assets.boxGeo(0.045, 0.04, 1.4), M.lightPanel, x + s * 0.05, top - 0.065, z, { ...c1, ...LAMP, lamp: 1.35, lampDrop: 0.3, lampSize: 1.4 });
  }
}
