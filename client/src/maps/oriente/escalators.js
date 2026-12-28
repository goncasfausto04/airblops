/**
 * The two wells in the centre platform where the escalators go down to the station's hall, and what is seen of the hall
 * from above. Each well is solid to players and bullets (layout.js, 'well'): a steel parapet round it, and a grille over
 * it that takes a person's weight, so that nobody goes down. Below is scenery: two escalators, stopped, and the hall's
 * floor, columns and shuttered shops, all under a slab that keeps the sun out. (Two metres under the rails the soft
 * light has no points any more: the hall is lit as if in the open, so its colours are darker than they look.)
 *
 * API: escalators(B) (a generator), WELLS (the holes the platform's paving leaves for them)
 */
import { Assets } from '../../assets/index.js';
import { bar, kitMats } from '../../world/vehicle-kit.js';
import { suitcase } from './cover.js';
import { PLAT, boxes } from './layout.js';
import { wall } from './room.js';
import { sign, signMat } from './signs.js';
import { solid } from './train-kit.js';

const wells = () => boxes.filter((b) => b.kind === 'well');
export const WELLS = () => wells().map((b) => ({ x0: b.x0 + 0.06, x1: b.x1 - 0.06, z0: b.z0 + 0.06, z1: b.z1 - 0.06 }));
const c1 = { cast: false, ao: false }, up = { keepUV: true }, H = Math.PI / 2, dim = (v) => +v.toFixed(3);
/** In a well's own axes: u along the platform, down towards -u (the map's middle), v across. */
const HALL = -5.4, CEIL = -0.72;                    // the hall's floor and ceiling
const FROM = 17, END = 6.6, WIDE = 7;               // how far the hall goes: to the middle of the map, past the well, to each side
const RUN = 0.4, STEPS = 25, RISE = (PLAT - HALL) / STEPS, TOP_U = 2.9;       // the steps, and where the first one goes down
const DIM = 0x55565a;

export function* escalators(B) {
  for (const b of wells()) {
    const F = B.frame((b.x0 + b.x1) / 2, 0, b.x0 > 0 ? 0 : Math.PI), M = B.mats, U = (b.x1 - b.x0) / 2, V = b.z1;
    parapet(F, M, U, V, b.y1); yield;
    grille(F, M, U, V, b.y1); yield;
    for (const v of [-0.7, 0.7]) escalator(F, M, v); yield;
    hall(F, M, U, V); yield;
    shops(F, M); yield;
  }
}

function parapet(F, M, U, V, top) {
  const { paint } = kitMats(), text = signMat(), h = top - 0.08 - PLAT;
  for (const [ry, dist, half] of [[0, V, U], [Math.PI, V, U], [H, U, V], [-H, U, V]]) {
    const put = wall(F, ry, dist), end = half === V, len = end ? half * 2 - 0.2 : half * 2, n = end ? 3 : 8, w = len / n;
    put(Assets.boxGeo(dim(len), dim(h), 0.06), paint, 0, PLAT + h / 2, -0.055, { cast: true, ao: true, tint: 0x565d62 });
    for (let i = 0; i < n; i++) {
      put(Assets.boxGeo(dim(w - 0.02), dim(h - 0.16), 0.03), M.alu, (i - (n - 1) / 2) * w, PLAT + 0.14 + (h - 0.16) / 2, -0.016, { ao: true, tint: 0xb4babd });
      for (const s of [-1, 1]) for (const y of [0.2, h - 0.08]) put(Assets.cylGeo(0.012, 0.012, 0.006, 8), M.dark, (i - (n - 1) / 2) * w + s * (w / 2 - 0.06), PLAT + y, 0, { rx: H });
    }
    put(Assets.boxGeo(dim(len), 0.13, 0.04), paint, 0, PLAT + 0.065, -0.012, { tint: 0x33383c });
    put(Assets.boxGeo(dim(half * 2 + (end ? -0.16 : 0.06)), 0.08, 0.16), M.steel, 0, top - 0.04, -0.05, { cast: true, tint: 0xc3c8cb });
    // which way down: signs on the sides, and a closed gate where people used to get on
    if (!end) for (const u of [-2.5, 2.5]) { put(Assets.boxGeo(1.44, 0.4, 0.02), paint, u, PLAT + 0.58, 0.005, { tint: 0x23282c }); put(sign('ATRIO', 1.4), text, u, PLAT + 0.58, 0.017, up); }
    if (ry === H) {
      put(Assets.boxGeo(2.1, dim(h - 0.1), 0.03), M.grating, 0, PLAT + 0.05 + h / 2, 0.015, { uv: 0.3, tint: 0x8d9398 });
      for (const u of [-1.05, 0, 1.05]) put(Assets.boxGeo(0.07, dim(h - 0.02), 0.07), M.steel, u, PLAT + h / 2 + 0.01, 0.02, { tint: 0xc99a2a });
      for (const y of [0.1, h - 0.06]) put(Assets.boxGeo(2.1, 0.06, 0.06), M.steel, 0, PLAT + y, 0.02, { tint: 0xc99a2a });
      put(sign('FECHADO', 0.4), text, 0.52, PLAT + 0.55, 0.033, up); put(Assets.boxGeo(0.12, 0.1, 0.05), M.steel, 0, PLAT + 0.56, 0.06, { tint: 0xb08a4a });
    }
  }
}

/** Flat bars over the opening, on three beams; strong enough to stand on. */
function grille(F, M, U, V, top) {
  const n = 46, r = U - 0.12, w = (r * 2) / n, o = { ao: false, tint: 0x767d82 };
  for (let i = 1; i < n; i++) F.vis(Assets.boxGeo(0.022, 0.045, V * 2 - 0.2), M.steel, -r + i * w, top - 0.05, 0, o);
  for (const v of [-0.7, 0, 0.7]) F.vis(Assets.boxGeo(r * 2, 0.07, 0.05), M.steel, 0, top - 0.105, v, { ...o, tint: 0x5c6268 });
}

/** One escalator, stopped: a plate at each end, its steps, and its sides with a black handrail. */
function escalator(F, M, v) {
  const { paint } = kitMats(), half = 0.4, slope = RISE / RUN, end = TOP_U - STEPS * RUN, foot = end - 1.1, head = 3.86;
  F.vis(Assets.boxGeo(dim(head - TOP_U), 0.04, half * 2), M.alu, (head + TOP_U) / 2, PLAT - 0.02, v, { ...c1, tint: 0x9aa0a4 }); F.vis(Assets.boxGeo(end - foot, 0.04, half * 2), M.alu, (end + foot) / 2, HALL + 0.03, v, { ...c1, tint: DIM });
  for (let i = 0; i < STEPS; i++) {
    const u = TOP_U - (i + 0.5) * RUN, y = PLAT - (i + 1) * RISE;
    F.vis(Assets.boxGeo(RUN, 0.05, half * 2), M.corr, u, y - 0.025, v, { ...c1, uv: 0.3, tint: 0x80868a });
    F.vis(Assets.boxGeo(0.02, dim(RISE), half * 2), M.corr, u + RUN / 2 - 0.012, y + RISE / 2 - 0.03, v, { ...c1, uv: 0.3, tint: 0x5b6064 });
    F.vis(Assets.boxGeo(0.03, 0.006, half * 2 - 0.02), paint, u - RUN / 2 + 0.017, y + 0.002, v, { ...c1, tint: 0xd8b02c });
    for (const s of [-1, 1]) F.vis(Assets.boxGeo(RUN - 0.03, 0.006, 0.025), paint, u + 0.015, y + 0.002, v + s * (half - 0.02), { ...c1, tint: 0xd8b02c });
  }
  // the sides: brushed steel, their tops level at both ends
  const line = [[head, 0], [TOP_U, 0], [end, -(TOP_U - end) * slope], [foot, -(TOP_U - end) * slope]], at = (d) => line.map(([u, y]) => [u, PLAT + y + d]);
  const pts = [...at(-0.62), ...at(0.78).reverse()], rail = at(0.84);
  for (const s of [-1, 1]) {
    const z = v + s * (half + 0.035);
    F.vis(solid('escalator-side', pts, 0.05), M.alu, 0, 0, z - 0.025, { ...c1, tint: 0xa3a9ac });
    for (let i = 1; i < rail.length; i++) bar(F, [...rail[i - 1], z], [...rail[i], z], 0.075, M.rubber, c1);
    for (const e of [0, 3]) F.vis(Assets.cylGeo(0.09, 0.09, 0.076, 14), M.rubber, rail[e][0], rail[e][1] - 0.054, z, { ...c1, rx: H });
  }
}

/** The shaft's lining and the hall round it. The ceiling throws a shadow on everything below: only the opening lets the sun in. */
function hall(F, M, U, V) {
  const { paint } = kitMats(), slab = (u0, u1, v0, v1) => F.vis(Assets.boxGeo(dim(u1 - u0), 0.16, dim(v1 - v0)), M.concPlain, (u0 + u1) / 2, CEIL + 0.08, (v0 + v1) / 2, { ao: false, tint: 0x8c8b87 });
  slab(-FROM, -U, -WIDE, WIDE); slab(U, END, -WIDE, WIDE); for (const s of [-1, 1]) slab(-U, U, s > 0 ? V : -WIDE, s > 0 ? WIDE : -V);
  const deep = PLAT + 0.04 - CEIL, y = CEIL + deep / 2;
  for (const s of [-1, 1]) {
    F.vis(Assets.boxGeo(U * 2 + 0.1, dim(deep), 0.1), M.concPlain, 0, y, s * (V - 0.01), { ao: false, tint: 0xa9a59c }); F.vis(Assets.boxGeo(0.1, dim(deep), V * 2 - 0.12), M.concPlain, s * (U - 0.01), y, 0, { ao: false, tint: 0xa9a59c });
    // a strip of light round the edge, where the shaft meets the ceiling
    F.vis(Assets.boxGeo(U * 2 - 0.2, 0.05, 0.03), M.lightPanel, 0, CEIL + 0.06, s * (V - 0.07), { ...c1, tint: 0xfff4e2, lamp: 0.6 });
  }
  F.vis(Assets.boxGeo(FROM + END, 0.1, WIDE * 2), M.concPlain, (END - FROM) / 2, HALL - 0.05, 0, { ...c1, tint: 0x8a857b });
  for (let u = -FROM + 1.5; u < END; u += 1.5) F.vis(Assets.boxGeo(0.02, 0.006, WIDE * 2), M.dark, u, HALL + 0.001, 0, c1);
  for (let v = -6; v <= 6; v += 1.5) F.vis(Assets.boxGeo(FROM + END, 0.006, 0.02), M.dark, (END - FROM) / 2, HALL + 0.0005, v, c1);
  for (const s of [-1, 1]) F.vis(Assets.boxGeo(FROM + END, CEIL - HALL, 0.2), M.concPlain, (END - FROM) / 2, (CEIL + HALL) / 2, s * (WIDE + 0.1), { ao: false, tint: 0x77746d });
  F.vis(Assets.boxGeo(0.2, CEIL - HALL, WIDE * 2), M.concPlain, END + 0.1, (CEIL + HALL) / 2, 0, { ao: false, tint: 0x77746d });
  for (const u of [-15, -9.5, 5]) for (const s of [-1, 1]) { F.vis(Assets.cylGeo(0.34, 0.34, dim(CEIL - HALL), 18), M.concPlain, u, (CEIL + HALL) / 2, s * 3.9, { ao: false, tint: 0x9b978d }); F.vis(Assets.cylGeo(0.37, 0.37, 0.2, 18), paint, u, HALL + 0.1, s * 3.9, { ...c1, tint: 0x33383c }); }
  for (const u of [-14, -8.5, -3]) for (const s of [-1, 1]) F.vis(Assets.boxGeo(2.6, 0.06, 0.2), M.lightPanel, u, CEIL - 0.04, s * 2.9, { ...c1, tint: 0xfff4e2 });
}

/** The hall's shops, all shut, and what people dropped on their way out. */
function shops(F, M) {
  const { paint } = kitMats(), text = signMat();
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const u = -14 + i * 5.2, z = s * (WIDE - 0.02), ry = s > 0 ? Math.PI : 0, o = { ...c1, ry }, y0 = HALL + 0.1, h = 2.5;
    F.vis(Assets.boxGeo(4.2, h, 0.06), M.corr, u, y0 + h / 2, z, { ...o, uv: 0.7, tint: [0x6f7579, 0x77706a, 0x667073][(i + (s > 0 ? 1 : 0)) % 3] });
    F.vis(Assets.boxGeo(4.5, 0.62, 0.14), paint, u, y0 + h + 0.32, z, { ...o, tint: [0x7a2a2a, 0x23506b, 0x2c5745, 0x8a6a2c][(i * 3 + (s > 0 ? 2 : 0)) % 4] });
    for (const e of [-1, 1]) F.vis(Assets.boxGeo(0.16, h + 0.6, 0.16), paint, u + e * 2.2, y0 + (h + 0.6) / 2, z, { ...o, tint: 0x4d5256 });
  }
  F.vis(sign('NOME', 5), text, -12.5, CEIL - 0.55, 1.2, { ...c1, ...up, ry: H, tint: 0xb8b8b8 }); F.vis(sign('ATRIO', 1.5), text, 1.6, CEIL - 0.4, -4.4, { ...c1, ...up, tint: 0xb8b8b8 });
  [[-8.9, 1.6, 0.4], [-9.5, 2.2, 1.3], [-8.7, -1.9, 2.2], [0.5, 2.6, 0.7], [-1.4, -2.7, 1.9], [2.2, -3.1, 0.2]].forEach(([u, v, ry], i) => suitcase(F, M, u, HALL, v, 0.5, i % 3 ? 0.74 : 0.26, i % 3 ? 0.3 : 0.7, i + 40, ry));
  // a case left on the steps
  suitcase(F, M, TOP_U - 7.5 * RUN, PLAT - 8 * RISE, 0.7, 0.34, 0.6, 0.44, 47, 0.1);
}
