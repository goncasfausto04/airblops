/**
 * What the two rooms on the platforms share (the café, and the command post turned round the middle): walls, door frames,
 * ceiling and roof, over the boxes of layout.js. A room is drawn in its own axes, x along the platform, its front to +Z
 * and its middle at 0, 0: ROOM.at(B, s) places it (s = 1 the north one).
 *
 * API: ROOM (sizes in those axes), roomMats() -> { tiles (blue and white), floor (patterned cement tiles), plaster },
 *      wall(F, ry, dist) -> put(geo, mat, u, y, out, o) (on the wall whose face looks along ry, `dist` from the middle: u
 *        along it to the right, `out` metres off it), OUT and INN (the walls' faces: { front, back, left, right }),
 *      sheet(w, h), shell(F, M, look), blind(put, M, u0, u1, y0, y1, o) (a window: dark glass, a shutter partly down),
 *      rear(F, M) (the service door and grille on the track side), clock(F, M) (over the left door, inside)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { bar, kitMats } from '../../world/vehicle-kit.js';
import { PLAT } from './layout.js';

const c1 = { cast: false, ao: false }, H = Math.PI / 2;
export const ROOM = {
  x: 4, z: 2.25, wall: 0.15, top: 3.4, head: 2.6, ceil: 3.36,
  front: [-1.4, 0.2], side: [-0.85, 0.75],           // the two doors: along the front wall, and the left one
  at: (B, s) => B.frame(s * 18, s * -17.35, s > 0 ? 0 : Math.PI),
};
const { x: X, z: Z, wall: T, top: TOP, head: HEAD } = ROOM;

export const sheet = (w, h) => Assets.getGeo(`or-sheet_${w.toFixed(3)}_${h.toFixed(3)}`, () => new THREE.PlaneGeometry(w, h));
export const wall = (F, ry, dist) => (geo, mat, u, y, out = 0, o = {}) =>
  F.vis(geo, mat, Math.sin(ry) * (dist + out) + Math.cos(ry) * u, y, Math.cos(ry) * (dist + out) - Math.sin(ry) * u, { ...c1, ...o, ry: ry + (o.ry || 0) });
/** Each wall's face: which way it looks, how far from the middle, half its length, its door along it. */
export const OUT = { front: [0, Z, X, ROOM.front], back: [Math.PI, Z, X], left: [-H, X, Z, ROOM.side], right: [H, X, Z] };
const turned = ([a, b]) => [-b, -a];
export const INN = { front: [Math.PI, T - Z, X - T, turned(ROOM.front)], back: [0, T - Z, X - T], left: [H, T - X, Z - T, turned(ROOM.side)], right: [-H, T - X, Z - T] };

let mats = null;
export function roomMats() {
  if (mats) return mats;
  const mk = (o, uv) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 0.5, ...o }); m.userData.uv = uv; return m; };
  const S = 512, N = 4, t = S / N;
  // Azulejos, 14 cm: quarter rings that join into circles, a small flower where four meet
  const tiles = Assets.canvasTex(S, (ctx) => {
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const x = i * t, y = j * t, k = Assets.hash(i, j, 3);
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, t, t); ctx.clip();
      ctx.fillStyle = `hsl(48 ${14 + k * 8}% ${88 + k * 5}%)`; ctx.fillRect(x, y, t, t);
      for (const [cx, cy] of [[x, y], [x + t, y], [x, y + t], [x + t, y + t]]) {
        ctx.strokeStyle = `hsl(214 62% ${33 + k * 6}%)`; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(cx, cy, t * 0.42, 0, 7); ctx.stroke();
        ctx.strokeStyle = 'hsl(210 45% 62%)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(cx, cy, t * 0.3, 0, 7); ctx.stroke();
        ctx.fillStyle = 'hsl(214 62% 35%)'; ctx.beginPath(); ctx.arc(cx, cy, t * 0.12, 0, 7); ctx.fill();
      }
      ctx.fillStyle = 'hsl(214 62% 35%)'; for (let q = 0; q < 4; q++) { ctx.beginPath(); ctx.ellipse(x + t / 2 + Math.cos(q * H) * 15, y + t / 2 + Math.sin(q * H) * 15, 15, 7, q * H, 0, 7); ctx.fill(); }
      ctx.fillStyle = 'hsl(42 75% 56%)'; ctx.beginPath(); ctx.arc(x + t / 2, y + t / 2, 7, 0, 7); ctx.fill();
      ctx.restore(); ctx.strokeStyle = 'rgba(105,104,98,0.9)'; ctx.lineWidth = 2.5; ctx.strokeRect(x, y, t, t);
    }
  });
  // Cement floor tiles, 20 cm: a star of eight points in three plain colours
  const floor = Assets.canvasTex(S, (ctx) => {
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const x = i * t, y = j * t, l = (Assets.hash(i, j, 9) - 0.5) * 6, c = [x + t / 2, y + t / 2];
      ctx.fillStyle = `hsl(38 20% ${66 + l}%)`; ctx.fillRect(x, y, t, t);
      ctx.fillStyle = `hsl(26 20% ${50 + l}%)`; for (const [sx, sy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { ctx.beginPath(); ctx.moveTo(x + sx * t, y + sy * t); ctx.lineTo(x + (sx ? t * 0.66 : t * 0.34), y + sy * t); ctx.lineTo(x + sx * t, y + (sy ? t * 0.66 : t * 0.34)); ctx.fill(); }
      ctx.fillStyle = `hsl(196 9% ${50 + l}%)`; for (const a of [0, Math.PI / 4]) { ctx.save(); ctx.translate(...c); ctx.rotate(a); ctx.fillRect(-t * 0.25, -t * 0.25, t * 0.5, t * 0.5); ctx.restore(); }
      ctx.fillStyle = `hsl(38 20% ${68 + l}%)`; ctx.beginPath(); ctx.arc(...c, t * 0.12, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(60,54,46,0.8)'; ctx.lineWidth = 2; ctx.strokeRect(x, y, t, t);
    }
    for (let i = 0; i < 220; i++) { ctx.fillStyle = `rgba(50,42,32,${Assets.hash(i, 3, 4) * 0.12})`; ctx.fillRect(Assets.hash(i, 1, 4) * S, Assets.hash(i, 2, 4) * S, 4 + Assets.hash(i, 4, 4) * 26, 3 + Assets.hash(i, 5, 4) * 9); }
  });
  const plaster = Assets.pixelTex(256, (u, v) => {
    const n = Assets.fbm(u * 4, v * 4, 4, 17, 4), f = Assets.vnoise(u * 64, v * 64, 64, 9), g = 232 + (n - 0.5) * 26 + (f - 0.5) * 10;
    return [g, g - 1, g - 3];
  });
  mats = {
    tiles: mk({ map: tiles, roughness: 0.28 }, 0.56), floor: mk({ map: floor, roughness: 0.55 }, 0.8),
    plaster: mk({ map: plaster, ...Assets.relief(plaster, 1.2, { soft: true }), roughness: 0.9 }, 2),
  };
  return mats;
}

/** A band of a wall's face from y0 to y1, left open where its door is. */
function band(F, [ry, dist, half, door], y0, y1, mat, tint, out = 0) {
  const put = wall(F, ry, dist), piece = (a, b, p, q) => { if (b - a > 0.01 && q - p > 0.01) put(sheet(b - a, q - p), mat, (a + b) / 2, (p + q) / 2, out, { tint }); };
  if (!door || y0 >= HEAD) { piece(-half, half, y0, y1); return; }
  piece(-half, door[0], y0, y1); piece(door[1], half, y0, y1); piece(...door, HEAD, y1);
}
/** A moulding along a wall, `t` proud of it: broken at the door unless it is over it. */
function strip(F, [ry, dist, half, door], y, h, t, mat, tint, more = 0) {
  const put = wall(F, ry, dist), L = half + more, piece = (a, b) => put(Assets.boxGeo(+(b - a).toFixed(3), h, t), mat, (a + b) / 2, y, t / 2, { tint });
  if (door && y < HEAD) { piece(-L, door[0] - 0.05); piece(door[1] + 0.05, L); } else piece(-L, L);
}

/**
 * The room without what is in it. look: { dado (height of the tiles, from the platform), plaster, lining, trim, frame, fascia:
 * tints, ceiling: [material, tint]; outside, floor: the same, for the dado outside (tiles) and the floor (cement tiles);
 * inside, insideTint: for the dado inside }.
 */
export function shell(F, M, look) {
  const { paint } = kitMats(), R = roomMats(), dado = PLAT + look.dado;
  // the walls themselves: only their shadow and their thickness count, both faces are laid on below
  const core = (x0, x1, z0, z1, y0, y1) => F.vis(Assets.boxGeo(+(x1 - x0).toFixed(3), +(y1 - y0).toFixed(3), +(z1 - z0).toFixed(3)), paint, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, { ao: false, tint: 0x8d8a83 });
  const e = 0.01, up = TOP + 0.1;
  core(-X + e, X - e, -Z + e, -Z + T - e, PLAT, up); core(X - T + e, X - e, -Z + e, Z - e, PLAT, up);
  for (const [a, b, p, q] of [[-X + e, ROOM.front[0], PLAT, up], [ROOM.front[1], X - e, PLAT, up], [...ROOM.front, HEAD, up]]) core(a, b, Z - T + e, Z - e, p, q);
  for (const [a, b, p, q] of [[-Z + e, ROOM.side[0], PLAT, up], [ROOM.side[1], Z - e, PLAT, up], [...ROOM.side, HEAD, up]]) core(-X + e, -X + T - e, a, b, p, q);
  // outside: a stone foot, tiles, a moulding, plaster, and a broad band under the roof
  for (const w of Object.values(OUT)) {
    strip(F, w, PLAT + 0.07, 0.14, 0.025, paint, 0x5d5b57, 0.025); band(F, w, PLAT, dado, ...(look.outside ?? [R.tiles, 0xffffff]));
    strip(F, w, dado + 0.03, 0.06, 0.035, paint, look.trim, 0.035); band(F, w, dado, 2.8, R.plaster, look.plaster);
    strip(F, w, 3.09, 0.62, 0.05, paint, look.fascia, 0.05); strip(F, w, 2.79, 0.035, 0.07, paint, look.trim, 0.07);
  }
  for (const w of Object.values(INN)) {
    strip(F, w, PLAT + 0.05, 0.1, 0.018, paint, 0x5b4a3b); band(F, w, PLAT, dado, look.inside ?? R.tiles, look.insideTint ?? 0xffffff);
    strip(F, w, dado + 0.02, 0.045, 0.025, paint, look.trim); band(F, w, dado, TOP, R.plaster, look.lining);
  }
  // door frames, their thresholds, and the two open doorways' reveals
  for (const [w, [a, b]] of [[OUT.front, ROOM.front], [OUT.left, ROOM.side]]) {
    const put = wall(F, w[0], w[1]), deep = T + 0.06;
    for (const u of [a - 0.01, b + 0.01]) put(Assets.boxGeo(0.09, HEAD - PLAT + 0.04, deep), paint, u, (HEAD + PLAT) / 2 + 0.02, -T / 2, { tint: look.frame });
    put(Assets.boxGeo(+(b - a - 0.07).toFixed(3), 0.09, deep - 0.004), paint, (a + b) / 2, HEAD + 0.015, -T / 2, { tint: look.frame });
    put(Assets.boxGeo(+(b - a - 0.07).toFixed(3), 0.024, deep), M.steel, (a + b) / 2, PLAT + 0.004, -T / 2, { tint: 0x9b9d9e });
  }
  F.vis(Assets.getGeo('or-room-floor', () => new THREE.PlaneGeometry((X - T) * 2, (Z - T) * 2).rotateX(-H)), look.floor?.[0] ?? R.floor, 0, PLAT + 0.008, 0, { ...c1, tint: look.floor?.[1] ?? 0xffffff });
  F.vis(Assets.getGeo('or-room-ceiling', () => new THREE.PlaneGeometry((X - T) * 2, (Z - T) * 2).rotateX(H)), look.ceiling[0], 0, ROOM.ceil, 0, { ...c1, tint: look.ceiling[1] });
  roof(F, M);
}

/** The roof: a flat deck inside a metal rim, with the air conditioning (its box is in layout.js), a pipe and a hatch. */
function roof(F, M) {
  const { paint } = kitMats(), ox = X + 0.2, oz = Z + 0.2, rim = { tint: 0xb9bdbf, ao: false };
  F.vis(Assets.boxGeo(ox * 2 - 0.1, 0.12, oz * 2 - 0.1), M.concPlain, 0, TOP + 0.08, 0, { ao: false, tint: 0x77756f });
  for (const s of [-1, 1]) {
    F.vis(Assets.boxGeo(ox * 2, 0.21, 0.1), paint, 0, TOP + 0.115, s * (oz - 0.05), rim); F.vis(Assets.boxGeo(0.1, 0.206, oz * 2 - 0.2), paint, s * (ox - 0.05), TOP + 0.115, 0, rim);
  }
  const top = TOP + 0.14, ax = -1.9, az = -1.15;
  F.vis(Assets.chamferBox(1.4, 0.6, 0.8, 0.03), paint, ax, top + 0.41, az, { ao: false, tint: 0xc9cbc8 });
  for (const s of [-1, 1]) F.vis(Assets.boxGeo(0.1, 0.12, 0.8), M.dark, ax + s * 0.5, top + 0.05, az, c1);
  for (const s of [-1, 1]) {
    F.vis(Assets.cylGeo(0.24, 0.24, 0.03, 20), M.dark, ax + s * 0.33, top + 0.41, az + 0.4, { ...c1, rx: H });
    for (const r of [0, H]) F.vis(Assets.boxGeo(0.48, 0.014, 0.02), paint, ax + s * 0.33, top + 0.41, az + 0.42, { ...c1, rz: r, tint: 0x9aa0a4 });
    F.vis(Assets.cylGeo(0.07, 0.07, 0.03, 12), paint, ax + s * 0.33, top + 0.41, az + 0.42, { ...c1, rx: H, tint: 0x9aa0a4 });
  }
  bar(F, [ax + 0.7, top + 0.2, az], [0.9, top + 0.06, az], 0.06, paint, { ...c1, tint: 0x4a4f53 });
  F.vis(Assets.cylGeo(0.11, 0.11, 0.5, 14), M.alu, 2.6, top + 0.25, -1.3, { ao: false }); F.vis(Assets.cylGeo(0.03, 0.2, 0.1, 14), M.alu, 2.6, top + 0.56, -1.3, { ao: false });
  F.vis(Assets.chamferBox(0.8, 0.12, 0.8, 0.02), paint, 1.2, top + 0.06, 0.9, { ao: false, tint: 0x8f9497 });
}

/**
 * A window on a wall's face, laid over it: a frame, dark glass, a shutter pulled down over `shut` of it (0 to 1) and
 * strips of tape on the panes, against the blasts. o: tint (the frame), shutter (its tint), panes, tape.
 */
export function blind(put, M, u0, u1, y0, y1, o) {
  const { paint, glass } = kitMats(), w = u1 - u0, h = y1 - y0, u = (u0 + u1) / 2, y = (y0 + y1) / 2, n = o.panes ?? 2, down = h * o.shut, b = 0.07;
  if (o.shut < 1) put(sheet(w - b, h - down), glass, u, y0 + (h - down) / 2, 0.02);
  for (const s of [-1, 1]) { put(Assets.boxGeo(b, h + b, 0.07), paint, u + s * w / 2, y, 0.03, { tint: o.tint }); put(Assets.boxGeo(+(w - b).toFixed(3), b, 0.066), paint, u, y + s * h / 2, 0.03, { tint: o.tint }); }
  put(Assets.boxGeo(+(w + 0.14).toFixed(3), 0.04, 0.14), paint, u, y0 - 0.05, 0.05, { tint: 0xd8d2c4 });
  if (o.shut < 1) for (let i = 0; i < n; i++) {
    const a = u0 + (w * i) / n, p = w / n, v = h - down - b, mid = a + p / 2, long = Math.hypot(p - 0.1, v), lean = Math.atan2(v, p - 0.1);
    if (i) put(Assets.boxGeo(0.045, +v.toFixed(3), 0.05), paint, a, y0 + b / 2 + v / 2, 0.025, { tint: o.tint });
    if (o.tape) for (const s of [-1, 1]) put(Assets.boxGeo(+(long - 0.06).toFixed(3), 0.045, 0.003), paint, mid, y0 + b / 2 + v / 2, 0.024 + (s > 0 ? 0.0035 : 0), { rz: s * lean, tint: 0xcdbf9a });
  }
  if (o.shut <= 0) return;
  put(Assets.boxGeo(+(w - b).toFixed(3), +down.toFixed(3), 0.02), paint, u, y1 - down / 2, 0.03, { tint: o.shutter });
  for (let q = y1 - 0.09; q > y1 - down + 0.03; q -= 0.085) put(Assets.boxGeo(+(w - b).toFixed(3), 0.05, 0.02), paint, u, q, 0.037, { tint: o.shutter });
  put(Assets.boxGeo(+(w - b).toFixed(3), 0.05, 0.04), paint, u, y1 - down, 0.035, { tint: 0x5a5f63 });
}

/** The back, over the track: a service door and a grille. */
export function rear(F, M) {
  const { paint } = kitMats(), back = wall(F, ...OUT.back);
  back(Assets.boxGeo(0.98, 2.08, 0.05), paint, -2.4, PLAT + 1.04, 0.02, { tint: 0x5b625f }); back(Assets.boxGeo(0.86, 1.98, 0.05), paint, -2.4, PLAT + 1.0, 0.03, { tint: 0x7f8783 });
  back(Assets.boxGeo(0.14, 0.03, 0.05), M.chrome, -2.08, PLAT + 1.02, 0.075);
  back(Assets.boxGeo(0.9, 0.5, 0.03), M.dark, 1.9, 2.3, 0.01); for (let i = 0; i < 6; i++) back(Assets.boxGeo(0.86, 0.045, 0.05), paint, 1.9, 2.09 + i * 0.084, 0.02, { tint: 0x9da19e, rx: 0.5 });
}
/** A clock, stopped at 18:47. */
export function clock(F, M) {
  const { paint, gloss } = kitMats(), side = wall(F, ...INN.left), flat = { rx: H, order: 'YXZ' };
  side(Assets.cylGeo(0.2, 0.2, 0.04, 24), paint, 0, 2.98, 0.02, { ...flat, tint: 0x2a2d30 }); side(Assets.cylGeo(0.18, 0.18, 0.01, 24), gloss, 0, 2.98, 0.04, { ...flat, tint: 0xf3f1ea });
  for (const [a, l] of [[(18.78 / 12) * 2 * Math.PI, 0.1], [(47 / 60) * 2 * Math.PI, 0.15]]) side(Assets.boxGeo(0.014, l, 0.004), M.dark, Math.sin(a) * l / 2, 2.98 + Math.cos(a) * l / 2, 0.049, { rz: -a });
}
