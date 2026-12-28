/**
 * The Alfa Pendular along the south edge: the evacuation train, full and shut, its long nose at x = 37 just past the low
 * wall and its tail out of sight beyond the other end. A simple likeness (red nose, blue and red lines, a dark ribbon of
 * windows), with no logo. Nobody gets in, so it is a closed hull; layout.js has the wall it stands for ('evac').
 *
 * API: alfa(B) (a generator)
 */
import { Assets } from '../../assets/index.js';
import { bar, kitMats } from '../../world/vehicle-kit.js';
import { BLACK, both } from './car.js';
import { HX, PLAT, boxes } from './layout.js';
import { area, textMat } from './texts.js';
import { hull, mirrored, noseOf, patch, sheet, skin } from './train-kit.js';

const RED = 0xb9231d, BLUE = 0x27407c, WHITE = 0xe9ebec, ROOF = 0x80868b, SKIRT = 0x3b4046;
const c0 = { cast: false }, c1 = { cast: false, ao: false };
/** A side from the skirt's foot to the roof's middle: [v, y]. It leans in from the waist up, as a tilting train's does. */
const HALF = [[1.48, 0.3], [1.6, 0.55], [1.6, 0.8], [1.6, 0.83], [1.6, 0.87], [1.6, 1.4], [1.592, 1.75], [1.565, 2.2], [1.5, 2.7], [1.4, 3.1], [1.18, 3.45], [0.75, 3.75], [0, 3.85]];
/** How far the nose leans back at each of those heights. */
const LEAN = [0.16, 0, 0.02, 0.025, 0.03, 0.2, 0.5, 1, 1.65, 2.25, 2.95, 3.75, 4.5];
const SECTION = /* @__PURE__ */ mirrored(HALF), LAST = SECTION.length - 1;
/** How far out a side is at a height. */
const wide = (y) => { const i = Math.max(1, HALF.findIndex((p) => p[1] >= y)), [a, b] = [HALF[i - 1], HALF[i]]; return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]); };
const TIP = -3.4, BODY = 2;           // the nose's tip and where the straight sides start, from the map's edge (u = 0)
const CAR = 25.4, GAP = 0.5;          // a coach, and the bellows between two

export function* alfa(B) {
  const { z0, z1 } = boxes.find((b) => b.kind === 'evac'), F = B.frame(HX, (z0 + z1) / 2, Math.PI), M = B.mats;
  nose(F, M); yield;
  // the first car's sides go on from the nose; two more coaches and the start of a fourth, past the far end
  const cars = [[BODY, 22.4], [22.4 + GAP, 22.4 + CAR], [22.4 + GAP + CAR, 22.4 + CAR * 2], [22.4 + GAP + CAR * 2, 88]];
  for (const [i, [u0, u1]] of cars.entries()) { coach(F, M, u0, u1, i); yield; }
}

/** A panel lying on the +v side (the platform's) round u, `out` metres proud and as curved as the side is; o: patch()'s w, y0, y1, r, area. */
const on = (F, mat, tint, u, out, o, more = {}) => F.vis(patch(`alfa-side-${o.w}-${o.y0}-${o.y1}-${out}-${o.name || ''}`, (v, y) => -wide(y), { n: 2, ...o, out }), mat, u, 0, 0, { ...c1, ry: Math.PI / 2, tint, ...more });
/** One of the texts on the side, w wide, its middle at u, y. */
const sign = (F, name, w, tall, u, y, out, tint = 0xffffff) => on(F, textMat(), tint, u, out, { name, w, y0: +(y - tall / 2).toFixed(3), y1: +(y + tall / 2).toFixed(3), area: area(name) }, { keepUV: true });

function coach(F, M, u0, u1, i) {
  const { paint, gloss, glass, lens } = kitMats(), L = +(u1 - u0).toFixed(2), mid = (u0 + u1) / 2, key = `alfa${i}`;
  const band = (a, b, mat, tint, o = {}) => F.vis(hull(`${key}-${a}`, SECTION, a, b, u0, u1), mat, 0, 0, 0, { tint, ao: false, ...o });
  const far = { cast: false };      // (the far side is never seen: it only closes the shape)
  band(0, 1, paint, SKIRT); band(1, 2, gloss, BLUE); band(2, 3, gloss, WHITE); band(3, 4, gloss, RED); band(4, 9, gloss, WHITE); band(9, LAST - 9, paint, ROOF); band(LAST - 9, LAST, paint, WHITE, far);

  // the doors at both ends of each coach, shut, and the dark ribbon of windows between them
  const doors = [...(i ? [u0 + 1.5] : []), u1 - 1.5], from = i ? u0 + 2.6 : u0 + 0.6, to = u1 - 2.6;
  const y0 = 1.62, y1 = 2.42, W = +(to - from).toFixed(2), count = Math.floor(W / 1.9), step = W / count, w = +(step - 0.18).toFixed(2);
  on(F, gloss, BLACK, (from + to) / 2, 0.012, { w: W, y0, y1, r: 0.16 });
  for (let k = 0; k < count; k++) {
    const u = from + (k + 0.5) * step, blind = Assets.hash(k, i, 71);
    on(F, glass, 0xffffff, u, 0.02, { w, y0: y0 + 0.06, y1: y1 - 0.06, r: 0.1 });
    // (blinds drawn to different heights: the train is full)
    if (blind > 0.4) on(F, paint, 0x8d8779, u, 0.026, { w: +(w - 0.1).toFixed(2), y0: +(y1 - 0.24 - Math.floor(blind * 5) * 0.09).toFixed(2), y1: y1 - 0.08 });
  }
  for (const d of doors) {
    on(F, M.rubber, 0xffffff, d, 0.012, { w: 0.96, y0: 0.5, y1: 2.86, r: 0.1 });
    on(F, gloss, RED, d, 0.022, { w: 0.9, y0: 0.53, y1: 2.83, r: 0.08 });
    on(F, glass, 0xffffff, d, 0.03, { w: 0.5, y0: 1.72, y1: 2.5, r: 0.1 });
    F.vis(Assets.boxGeo(0.05, 0.3, 0.05), M.chrome, d + 0.34, 1.35, wide(1.35) + 0.05, c0);
    F.vis(Assets.boxGeo(1, 0.05, 0.2), M.steel, d, PLAT + 0.02, wide(0.45) + 0.06, { ...c0, tint: 0x9aa0a4 });
    sign(F, 'LOTADO', 0.36, 0.2475, d - 0.03, 1.46, 0.034);
    // the red lamp over a door that is locked, the coach's lit display and its number beside it
    F.vis(Assets.cylGeo(0.04, 0.04, 0.03, 10), lens, d, 2.94, wide(2.94) + 0.01, { ...c0, rx: Math.PI / 2, tint: 0xd0261c });
    const side = d < mid ? 1 : -1;
    sign(F, 'EVACUAÇÃO', 1, 0.1875, d + side * 1.1, 2.64, 0.014);
    sign(F, 'CARRUAGEM', 0.4, 0.15, d + side * 0.78, 1.3, 0.012);
  }

  // the roof's cases and ribs, then the bogies' dark covers and the bellows to the next coach
  for (const [a, b, w, tall] of [[0.12, 0.34, 0.75, 0.2], [0.42, 0.56, 0.6, 0.14], [0.66, 0.88, 0.75, 0.2]]) F.vis(Assets.chamferBox(+(L * (b - a)).toFixed(2), tall + 0.12, w * 2, 0.05), paint, u0 + (L * (a + b)) / 2, 3.85 + tall / 2 - 0.1, 0, { tint: 0x8d9499, ao: false });
  for (const u of [u0 + 3.9, u1 - 3.9]) {
    F.vis(Assets.boxGeo(2.9, 0.3, 0.05), M.dark, u, 0.28, 1.5, c0);
    for (const e of [-0.9, 0.9]) F.vis(Assets.cylGeo(0.36, 0.36, 0.1, 18), M.steel, u + e, 0.41, 1.44, { ...c0, rx: Math.PI / 2, tint: 0x5b4c42 });
  }
  F.vis(Assets.boxGeo(L - 0.4, 0.3, 2.4), M.dark, mid, 0.3, 0, c0);
  const small = SECTION.map(([v, y]) => [v * 0.93, y > 3 ? y - 0.12 : y]);
  if (i) F.vis(skin(`alfa-bellows${i}`, small.length, 6, (a, j) => [u0 - GAP - 0.02 + (j * (GAP + 0.04)) / 5, small[a][1], small[a][0] * (j % 2 ? 0.965 : 1)], null, 20), M.rubber, 0, 0, 0, { ao: false });
  for (const [u, turn] of [...(i ? [[u0, -1]] : []), [u1, 1]]) F.vis(sheet('alfa-end', SECTION), paint, u, 0, 0, { ...c1, ry: (turn * Math.PI) / 2, tint: 0x54595e });
  if (i === 1) pantograph(F, M, mid + 4.2);
}

function nose(F, M) {
  const { gloss, paint, glass, lens } = kitMats(), rows = HALF.map(([v, y], i) => [1.6 - v, y, LEAN[i]]);
  const { cells, face } = noseOf('alfa', { tip: TIP, back: BODY, half: 1.6, round: 1.05, bow: 0.32, rows });
  const part = (r0, r1, mat, tint) => F.vis(cells('all', r0, r1), mat, 0, 0, 0, { tint, ao: false });
  part(0, 1, paint, SKIRT); part(1, 2, gloss, BLUE); part(2, 3, gloss, WHITE); part(3, 4, gloss, RED); part(4, 5, gloss, WHITE); part(5, 9, gloss, RED); part(9, rows.length - 1, paint, ROOF);
  const put = (key, o, mat, tint, more = {}) => F.vis(patch(`alfa-${key}`, face, { n: 14, ...o }), mat, 0, 0, 0, { ...c1, tint, ...more });
  put('surround', { w: 2.34, y0: 1.98, y1: 3.2, r: 0.2, out: 0.012 }, gloss, BLACK);
  put('screen', { w: 2.14, y0: 2.06, y1: 2.86, r: 0.12, out: 0.024 }, glass, 0xffffff);
  put('lit', { w: 0.9, y0: 2.95, y1: 3.12, out: 0.026, area: area('EVACUAÇÃO') }, textMat(), 0xffffff, { keepUV: true });
  put('no', { w: 0.34, y0: 1.5, y1: 1.6275, out: 0.014, area: area('4011') }, textMat(), 0xffffff, { keepUV: true });
  for (const s of [-1, 1]) {
    put(`lamps${s}`, { v: s * 0.92, w: 0.66, y0: 1.5, y1: 1.72, r: 0.08, out: 0.012 }, gloss, BLACK);
    for (const [v, tint] of [[0.74, 0xf5f6f2], [0.92, 0xf5f6f2], [1.1, 0xc4241c]]) F.vis(Assets.sphGeo(0.07, 12, 8), lens, face(v, 1.61) + 0.02, 1.61, s * v, { ...c0, tint });
    const foot = s > 0 ? 0.7 : -0.05, at = (v, y, o) => [face(v, y) - o, y, v];
    bar(F, at(foot, 2.04, 0.04), at(foot - 0.45, 2.4, 0.05), 0.022, M.dark, c0);
  }
  // the red ends at a slant on the first car's side, on the platform's side; the cab's window there, and the plough
  F.vis(skin('alfa-slant', 5, 2, (i, j) => { const [v, y] = HALF[9 - i]; return [j ? BODY - 0.01 : BODY + 0.35 + (y - 1.4) * 0.62, y, v + 0.006]; }), gloss, 0, 0, 0, { ...c1, tint: RED });
  F.vis(skin('alfa-cabpane', 3, 2, (i, j) => { const y = [2.36, 2.04, 1.72][i]; return [j ? 0.6 : -0.62 + (y - 1.72) * 0.9, y, wide(y) + 0.014]; }), glass, BODY - 0.75, 0, 0, { ...c1, tint: 0xffffff });
  both((s) => F.vis(Assets.boxGeo(1.6, 0.2, 0.05), paint, BODY - 1, 0.24, s * 1.44, { ...c0, tint: SKIRT }));
  F.vis(Assets.boxGeo(0.06, 0.24, 1.9), paint, TIP + 0.62, 0.22, 0, { rz: -0.25, tint: 0x2a2f34 });
  F.vis(Assets.boxGeo(BODY - TIP - 1.1, 0.3, 2), M.dark, (BODY + TIP) / 2 + 0.5, 0.3, 0, c0);
}

/** A folded pantograph on the roof. */
function pantograph(F, M, u) {
  const { paint } = kitMats(), o = { ...c0, tint: 0x6a4038 }, y = 4.12;
  for (const v of [-0.55, 0.55]) {
    bar(F, [u - 1, y, v], [u + 1, y, v], 0.05, paint, o); bar(F, [u + 0.8, y + 0.04, v * 0.9], [u - 0.7, y + 0.14, v * 0.5], 0.045, paint, o);
    for (const e of [-0.8, 0.8]) F.vis(Assets.cylGeo(0.05, 0.07, 0.3, 8), paint, u + e, y - 0.14, v, { ...c0, tint: 0x7c3a2a });
  }
  for (const e of [-1, 1]) bar(F, [u + e, y, -0.55], [u + e, y, 0.55], 0.05, paint, o);
  bar(F, [u + 0.1, y + 0.2, -0.75], [u + 0.1, y + 0.2, 0.75], 0.04, M.dark, c0);
}
