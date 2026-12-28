/**
 * The burnt Intercidades between the centre and south platforms: a red locomotive's face at x = 30, two gutted coaches
 * to run through, a coach's flat end at x = -4. The glass is gone, soot runs up from every opening, a few emergency
 * lamps still burn. A simple likeness, with no logo. Looks only: layout.js has its colliders (and SHUT, the windows
 * covered with a steel plate), car.js builds the cars; here are what the fire left and the two ends.
 *
 * API: intercity(B) (a generator), burntMats() -> { side (ribbed steel), wall (a lining, black towards the top),
 *      scorch (pale, to be tinted), soot (a see-through sheet: SOOT has its two halves) }
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { bar, kitMats } from '../../world/vehicle-kit.js';
import { BLACK, CAB, FOOT, IN, OVER, SHOULDER, both, car } from './car.js';
import { BAYS, CAR, CARS, PLAT, SHUT, TRAIN_Z } from './layout.js';
import { cabSide } from './suburban.js';
import { area, textMat } from './texts.js';
import { frameGeo, mirrored, noseOf, patch, rounded, sheet, skin, solid } from './train-kit.js';

const { half: W, sill, head, ceil, doors, wall } = CAR, NOSE = -CAR.len / 2;
const RED = 0xb0322a, LIME = 0x84934a, STEEL = 0xd9d6d0, GREY = 0x4a4d50;
const c0 = { cast: false }, c1 = { cast: false, ao: false };
const { hash } = Assets;

let mats = null;
/** The soot sheet's halves, [x0, y0, x1, y1]: a tongue going up, and a round blot. */
const SOOT = { tongue: [0, 0, 0.5, 1], blot: [0.5, 0, 1, 1] };
export function burntMats() {
  if (mats) return mats;
  const { fbm } = Assets, TILE = 3.6, k = (t, e, f) => Math.min(1, Math.max(0, (t - e) / (f - e)));
  const mix = (p, q, t) => p.map((c, i) => c + (q[i] - c) * t);
  /** Ribbed steel after a fire: ash and rust in streaks, soot thicker the higher up. The picture is 3.6 m high. */
  const side = Assets.pixelTex(1024, (u, v, x, y) => {
    const h = (1 - v) * TILE, big = fbm(u * 4, v * 4, 4, 201, 5), fine = fbm(u * 24, v * 24, 24, 202, 3), run = fbm(u * 44, v * 3, 44, 203, 3);
    let p = mix([168, 168, 165], [196, 191, 181], k(big, 0.46, 0.7) * 0.7);
    p = mix(p, [134, 86, 56], k(run * 0.55 + fine * 0.45, 0.46, 0.62) * (0.3 + 0.6 * k(h, 0.8, 2.2)));
    p = mix(p, [44, 41, 39], k(big * 0.8 + h * 0.13, 0.52, 0.92) * 0.85);
    if (h > 0.46 && h < 1.29) p = p.map((c) => c * (0.6 + 0.5 * Math.sin((((h - 0.46) / 0.076) % 1) * Math.PI)));
    const line = [1.3, 2.6, 2.94].some((l) => Math.abs(h - l) < 0.004) ? 0.6 : 1, sp = (hash(x, y, 204) - 0.5) * 10;
    return p.map((c) => c * line + sp);
  });
  const lining = Assets.pixelTex(512, (u, v, x, y) => {
    const h = (1 - v) * TILE, big = fbm(u * 5, v * 5, 5, 205, 5), fine = fbm(u * 28, v * 28, 28, 206, 3);
    let p = mix([192, 178, 154], [124, 98, 74], k(fine * 0.6 + big * 0.4, 0.42, 0.62));
    p = mix(p, [47, 43, 40], k(h + (big - 0.5) * 2.4, 0.9, 2.1) * 0.93);
    return p.map((c) => c + (hash(x, y, 207) - 0.5) * 12);
  });
  const scorch = Assets.pixelTex(512, (u, v, x, y) => {
    const big = fbm(u * 3, v * 3, 3, 208, 6), fine = fbm(u * 18, v * 18, 18, 209, 4);
    let p = mix([214, 211, 205], [168, 138, 114], k(fine * 0.7 + big * 0.3, 0.4, 0.78) * 0.8);
    p = mix(p, [58, 54, 51], k(big * 0.85 + fine * 0.15, 0.34, 0.8) * 0.95);
    return p.map((c) => c + (hash(x, y, 210) - 0.5) * 14);
  });
  const soot = Assets.canvasTex(512, function* (ctx, w, h) {
    const img = ctx.createImageData(w, h), n = w / 2;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, a = ((x % n) + 0.5) / n, up = 1 - (y + 0.5) / h;
        let s, brown;
        if (x < n) {      // a tongue: as wide as the opening at its foot, ragged and thin at the top
          const across = Math.abs(a - 0.5) * 2, lick = fbm(a * 7 + 3, up * 2.2, 64, 211, 4), wide = 0.92 - up * 0.42 + (lick - 0.5) * 0.9;
          const e = k(wide - across, 0, 0.42);
          s = e * k(1.02 - up + (lick - 0.5) * 1.1, 0, 0.7) * k(1 - across, 0, 0.12) * k(1 - up, 0, 0.1); brown = 1 - k(e, 0.2, 0.8);
        } else {
          const r = Math.hypot(a - 0.5, up - 0.5) * 2, f = fbm(a * 6, up * 6, 64, 212, 4);
          s = k(1 - r + (f - 0.5) * 0.9, 0.05, 0.6) * k(1 - r, 0, 0.15) * 0.85; brown = 0.2;
        }
        const g = 20 + hash(x, y, 213) * 10;
        img.data[i] = g + brown * 62; img.data[i + 1] = g * 0.95 + brown * 34; img.data[i + 2] = g * 0.9 + brown * 16; img.data[i + 3] = s * 235;
      }
      if (y % 8 === 7) yield;
    }
    ctx.putImageData(img, 0, 0);
  }, { clamp: true });
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  mats = {
    side: std({ map: side, ...Assets.relief(side, 2, { rough: 0.3 }), roughness: 0.75, metalness: 0.3, envMapIntensity: 0.5 }),
    wall: std({ map: lining, roughness: 0.9, envMapIntensity: 0.35 }),
    scorch: std({ map: scorch, roughness: 0.85, metalness: 0.1, envMapIntensity: 0.4 }),
    soot: new THREE.MeshStandardMaterial({ map: soot, transparent: true, depthWrite: false, roughness: 1, envMapIntensity: 0.2, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
  };
  mats.side.userData.uv = mats.wall.userData.uv = TILE; mats.scorch.userData.uv = 2.6;
  return mats;
}

/** How burnt a place is, 0 to 1: the fire was in the locomotive's coach, near its middle. */
const heat = (u, i) => Math.exp(-(((i ? 8.5 - u + 10 : u + 0.5) / 7) ** 2));
const CORAL = /* @__PURE__ */ new THREE.Color(0xd8553f), COAL = /* @__PURE__ */ new THREE.Color(0x2a2725);
const look = (M) => {
  const { side, wall: lining, scorch } = burntMats(), { paint } = kitMats();
  return {
    side: [side, STEEL], band: [scorch, 0x3a3836], lining: [lining, 0xffffff], cove: [lining, 0x9a948c], ceiling: [scorch, 0x6e6a66], floor: [scorch, 0x9a948c],
    wall: [scorch, 0x77706a], leaf: [scorch, LIME], step: [scorch, 0x9a8a50], accent: [scorch, LIME], roof: [scorch, 0x7a7672], seam: [scorch, 0x5a5653],
    end: [paint, 0x2c2c2d], skirt: [scorch, GREY], seats: [M.fabric], bench: [scorch, GREY], benchEnd: [scorch, 0xa59c8e],
    cases: [0x8a8580, 0x757068, 0x7d766e], fan: 0x5f5a55, arm: 0x4c443f, cabDoor: [0x3c3b3a, 0x6d6862], lampCase: 0x6b6762, text: 0x8f877c, pantograph: 0,
    seat: (u, s, i) => CORAL.clone().lerp(COAL, Math.min(1, heat(u, i) * 1.15 + (hash(Math.round(u * 7), s + 2, 31) - 0.5) * 0.5 + 0.12)),
    // (three emergency lamps still burn in each coach)
    lamp: (k, s, i) => (s > 0 ? [1, 6] : [i ? 3 : 4]).includes(k) && { tint: 0xffe2b8, lampColor: 0xffc98a, lamp: 0.85, lampDrop: 0.3, lampSize: 1.4 },
  };
};

export function* intercity(B) {
  const L = look(B.mats);
  for (const [i, [x, way]] of CARS.entries()) {
    const F = B.frame(-x, -TRAIN_Z, way > 0 ? Math.PI : 0);
    yield* car(F, B.mats, L, i);
    if (i) coachEnd(F, B.mats); else { face(F, B.mats); cabSide(F, B.mats, 0x232222); }
    yield;
    openings(F, B.mats, i); yield;
    wreck(F, B.mats, i); yield;
  }
}

/** One half of the soot sheet, w by h, facing +Z. */
const blot = (name, w, h) => Assets.getGeo(`ic-soot-${name}-${w}-${h}`, () => {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, [x0, y0, x1, y1] = SOOT[name];
  for (let i = 0; i < uv.count; i++) uv.setXY(i, x0 + uv.getX(i) * (x1 - x0), y0 + uv.getY(i) * (y1 - y0));
  return g;
});
/** A tongue of soot w wide, from a side's openings up over the roof's edge (on the +v side; turned for the other). */
function tongue(w) {
  const up = [[W, head - 0.03], [W, 2.75], ...OVER.slice(0, 5).map(([i, y]) => [W - i, y])], out = 0.016;
  const along = up.reduce((l, [v, y], i) => [...l, i ? l[i - 1] + Math.hypot(v - up[i - 1][0], y - up[i - 1][1]) : 0], []), all = along[along.length - 1];
  return skin(`ic-tongue-${w}`, up.length, 2, (i, j) => [(j - 0.5) * w, up[i][1] + (i > 2 ? out : 0), up[i][0] + (i > 4 ? 0 : out)], (i, j) => [j * 0.5, along[i] / all]);
}

/** Around the windows and doors: soot above them, broken glass in the frames, a steel plate over the shut ones. */
function openings(F, M, i) {
  const { soot, scorch } = burntMats(), rest = Math.PI;
  /** What is left of a pane along one edge of its frame: a strip of spikes. */
  const jag = (n) => solid(`ic-jag${n}`, [[-0.6, -0.55], [0.6, -0.55], ...Array.from({ length: 11 }, (_, k) => [0.6 - (k + (k % 10 ? hash(k, n, 42) * 0.8 - 0.4 : 0)) * 0.12, -0.49 + (k % 2 ? hash(k, n, 41) ** 2.4 * 0.3 : 0.005)])], 0.008);
  both((s, ry) => {
    BAYS.forEach(({ windows }, bay) => windows.forEach(([p, q], n) => {
      const u = (p + q) / 2, h = hash(bay * 4 + n, s + 1 + i * 3, 43), y = (sill + head) / 2;
      F.vis(tongue(+(1.35 + Math.round(h * 3) * 0.12).toFixed(2)), soot, u + (h - 0.5) * 0.1, 0, 0, { ...c1, ry, keepUV: true });
      if (SHUT.some((t) => t.car === i && t.side === s && t.bay === bay && t.window === n)) {
        F.vis(Assets.boxGeo(1.44, 1.2, 0.02), scorch, u, y, s * (W + 0.022), { tint: 0xa5784f, rz: 0.012 });
        F.vis(Assets.boxGeo(1.28, 1.08, 0.02), scorch, u, y, s * (IN + 0.03), { ...c0, tint: 0x8a6a4c });
        for (const e of [-0.62, 0, 0.62]) for (const d of [-0.52, 0.52]) F.vis(Assets.cylGeo(0.018, 0.018, 0.02, 6), M.steel, u + e, y + d, s * (W + 0.036), { ...c0, rx: rest / 2, tint: 0x6a6460 });
        return;
      }
      F.vis(jag(Math.floor(h * 4)), M.glass, u, y, s * (W - wall / 2) - 0.004, c1);
      if (h > 0.45) F.vis(jag(Math.floor(h * 9) % 4), M.glass, u, y, s * (W - wall / 2) + 0.004, { ...c1, rz: rest });
    }));
    for (const d of doors) F.vis(tongue(2.15), soot, d, 0, 0, { ...c1, ry, keepUV: true });
    // (the skirts' feet, blackened)
    for (const u of [-3, 1.4]) F.vis(blot('blot', 3.4, 1.2), soot, u + s * 0.8, 0.98, s * (W + 0.004), { ...c1, ry, keepUV: true });
  });
}

/** Inside: ceiling panels down, wires, burnt things on the floor. (What hangs stays above 2.25 m, over people's heads.) */
function wreck(F, M, i) {
  const { soot, scorch } = burntMats(), { paint } = kitMats(), floor = { ...c1, rx: -Math.PI / 2, keepUV: true };
  for (const [u, v, s] of i ? [[-4.6, 0.1, 2.4], [1.2, -0.2, 2.2], [5.6, 0.1, 2]] : [[-3.6, 0, 2.6], [-0.6, 0.1, 2.7], [2.2, -0.1, 2.6], [6.2, 0, 2.2]]) {
    F.vis(blot('blot', s, 2.3), soot, u, PLAT + 0.006, v, { ...floor, rz: Math.round(hash(u * 10, 3, 47) * 2) * Math.PI });
    F.vis(blot('blot', s, 2.1), soot, u + 0.3, ceil - 0.005, v, { ...floor, rx: Math.PI / 2 });
  }
  for (const [u, v, turn, lengths] of i ? [[-1.4, 0.34, 0.75, 1.1], [6.4, -0.36, -0.6, 1]] : [[-5.4, -0.3, -0.7, 1.1], [-1.2, 0.36, 0.85, 1.3], [1.6, -0.34, -0.8, 1.2], [6.6, 0.3, 0.6, 1]]) {
    const w = 0.5, a = Math.abs(turn), to = -Math.sign(turn);
    F.vis(Assets.boxGeo(lengths, 0.012, w), M.dark, u, ceil - 0.004, v + to * w / 2, c0);                                               // where it was
    F.vis(Assets.boxGeo(lengths, 0.016, w), scorch, u, ceil - 0.02 - (Math.sin(a) * w) / 2, v + (to * Math.cos(a) * w) / 2, { rx: -to * -a, tint: 0x8d8781 });
    for (let n = 0; n < 3; n++) {
      const x = u + (n - 1) * 0.32, z = v + to * (0.12 + hash(n, u * 3, 49) * 0.3), l = 0.24 + hash(n, u * 5, 51) * 0.2, lean = (hash(n, u * 7, 53) - 0.5) * 0.24;
      bar(F, [x, ceil, z], [x + lean, ceil - l * 0.6, z], 0.011, M.rubber, c0); bar(F, [x + lean, ceil - l * 0.6, z], [x + lean * 0.7, ceil - l, z + 0.05], 0.011, M.rubber, c0);
    }
    F.vis(Assets.boxGeo(+(lengths * 0.8).toFixed(2), 0.014, 0.44), scorch, u + 0.5, PLAT + 0.022, -v * 1.4, { ...c0, ry: hash(u * 9, 1, 55) * 0.8, rz: 0.012, tint: 0x837c75 });
  }
  for (let n = 0; n < 26; n++) {
    const u = CAB + 0.5 + hash(n, i, 57) * 14.2, v = (hash(n, i, 58) - 0.5) * 1.7, w = 0.07 + hash(n, i, 59) * 0.16, h = 0.02 + hash(n, i, 60) * 0.045;
    F.vis(Assets.chamferBox(1, 1, 1, 0.12), n % 5 ? scorch : paint, u, PLAT + h / 2, v, { ...c0, sx: w, sy: h, sz: w * (0.5 + hash(n, i, 62) * 0.9), ry: hash(n, i, 61) * 3, tint: n % 5 ? 0x3d3835 : 0x6a625a });
  }
}

/** The locomotive's red face: a grey beam with the buffers, the lamps, the windscreen, two headlamps over it. */
function face(F, M) {
  const { scorch, soot } = burntMats(), { gloss, glass, lens, paint } = kitMats();
  const over = OVER.map(([i, y], n) => [i, y, [0.52, 0.58, 0.68, 0.84, 1.14, 1.5][n]]), rows = [[0.06, 0.3, 0.1], [0, 0.36, 0.05], [0, 0.94, 0.05], [0, 1.02, 0.05], [0, 1.52, 0], [0, 2.1, 0.22], [0, 2.7, 0.44], ...over];
  const { cells, face: at } = noseOf('ic', { tip: NOSE, back: CAB, half: W, round: 0.16, bow: 0.05, rows });
  const part = (r0, r1, mat, tint) => F.vis(cells('all', r0, r1), mat, 0, 0, 0, { tint, ao: false });
  part(0, 3, scorch, 0x55585a); part(3, 8, scorch, RED); part(8, rows.length - 1, scorch, 0x7a7672);
  const on = (key, o, mat, tint, more = {}) => F.vis(patch(`ic-${key}`, at, o), mat, 0, 0, 0, { ...c1, tint, ...more });
  on('surround', { w: 2.66, y0: 1.72, y1: 2.56, r: 0.1, out: 0.006 }, gloss, BLACK);
  on('screen', { w: 2.52, y0: 1.79, y1: 2.49, r: 0.06, out: 0.013 }, glass, 0xffffff);
  F.vis(Assets.boxGeo(0.02, 0.76, 0.05), gloss, at(0, 2.14) - 0.012, 2.14, 0, { ...c0, rz: -0.36, tint: BLACK });
  on('top', { w: 0.56, y0: 2.68, y1: 2.92, r: 0.04, out: 0.012, n: 4 }, gloss, BLACK);
  const lamp = (v, y, r, tint) => {
    F.vis(Assets.cylGeo(r, r, 0.04, 14), M.chrome, at(v, y) - 0.004, y, v, { ...c0, rz: Math.PI / 2 });
    F.vis(Assets.cylGeo(r - 0.014, r - 0.014, 0.04, 14), lens, at(v, y) - 0.01, y, v, { ...c0, rz: Math.PI / 2, tint });
  };
  for (const s of [-1, 1]) {
    lamp(s * 0.13, 2.8, 0.085, 0xb9b3a6);
    on(`lamps${s}`, { v: s * 1.02, w: 0.56, y0: 1.1, y1: 1.32, r: 0.03, out: 0.008, n: 4 }, gloss, BLACK);
    lamp(s * 0.9, 1.21, 0.08, 0xc9c3b4); lamp(s * 1.12, 1.21, 0.08, 0xc47a22);
    for (let k = 0; k < 4; k++) F.vis(Assets.boxGeo(0.012, 0.014, 0.4), M.dark, at(0.5, 1.14 + k * 0.045) - 0.004, 1.14 + k * 0.045, s * 0.47, c0);      // louvres beside them
    buffer(F, M, NOSE + 0.08, s * 0.9);
    // a wiper stopped half way
    const w = s * 0.75, a = [at(w, 1.8) - 0.03, 1.8, w], b = [at(w - 0.3, 2.3) - 0.03, 2.3, w - 0.3];
    bar(F, a, b, 0.022, M.dark, c0);
  }
  on('no', { v: -0.95, w: 0.4, y0: 0.985, y1: 1.085, out: 0.01, n: 4, area: insetArea('5631') }, textMat(), 0xc4b8aa, { keepUV: true });
  // the hook, its hoses, the plough
  F.vis(Assets.chamferBox(0.16, 0.2, 0.16, 0.02), M.steel, NOSE + 0.02, 0.66, 0, { tint: 0x2c2c2e });
  for (const v of [-0.34, -0.22, 0.24, 0.36]) { bar(F, [NOSE + 0.04, 0.66, v], [NOSE - 0.05, 0.5, v], 0.035, M.rubber, c0); bar(F, [NOSE - 0.05, 0.5, v], [NOSE + 0.02, 0.36, v * 0.9], 0.035, M.rubber, c0); }
  F.vis(Assets.boxGeo(0.05, 0.26, 2.3), paint, NOSE + 0.2, 0.2, 0, { rz: -0.2, tint: 0x2b2c2e });
  // soot out of the windscreen's top and up one side
  on('soot', { v: 0.35, w: 2.1, y0: 2.3, y1: 2.99, out: 0.024, area: SOOT.tongue }, soot, 0xffffff, { keepUV: true });
  on('soot2', { v: 0.8, w: 1.3, y0: 1, y1: 2.2, out: 0.02, area: SOOT.blot }, soot, 0xffffff, { keepUV: true });
}
/** A number's place on the texts' sheet without the margin above and below it. */
const insetArea = (name) => { const [x0, y0, x1, y1] = area(name), d = (y1 - y0) * 0.17; return [x0 + d, y0 + d * 0.8, x1 - d, y1 - d]; };

/** A buffer sticking out of a car's end at u. */
function buffer(F, M, u, v) {
  F.vis(Assets.cylGeo(0.085, 0.1, 0.24, 12), M.steel, u - 0.12, 0.68, v, { rz: Math.PI / 2, tint: 0x35363a });
  F.vis(Assets.cylGeo(0.2, 0.2, 0.035, 18), M.steel, u - 0.25, 0.68, v, { rz: Math.PI / 2, tint: 0x55504b });
}

/** The other end: a coach's flat one, its door shut behind the rubber of the way through, the tail lamps out. */
function coachEnd(F, M) {
  const { side, scorch, soot } = burntMats(), { lens, gloss } = kitMats(), out = { ry: -Math.PI / 2 };
  const roof = mirrored(OVER.map(([i, y]) => [W - i, y])), L = CAB - NOSE;
  both((s, ry) => F.vis(Assets.getGeo('ic-endside', () => new THREE.PlaneGeometry(L, SHOULDER - FOOT)), side, NOSE + L / 2, (SHOULDER + FOOT) / 2, s * W, { ry, ao: false, tint: STEEL }));
  F.vis(skin('ic-endroof', roof.length, 2, (i, j) => [j ? CAB : NOSE, roof[i][1], roof[i][0]]), scorch, 0, 0, 0, { tint: 0x7a7672, ao: false });
  F.vis(sheet('ic-end', [[W, FOOT], ...roof, [-W, FOOT]]), scorch, NOSE, 0, 0, { ...out, ao: false, tint: 0x9b958d });
  F.vis(Assets.boxGeo(0.05, 0.2, W * 2 - 0.1), scorch, NOSE + 0.05, 0.3, 0, { tint: GREY });
  F.vis(sheet('ic-enddoor', rounded(-0.56, 0.5, 0.56, 2.5, 0.12)), gloss, NOSE - 0.008, 0, 0, { ...out, ...c1, tint: 0x1b1b1c });
  F.vis(frameGeo('ic-gangway', 1.46, 2.34, 0.17, 0.2, 0.24), M.rubber, NOSE - 0.1, 1.5, 0, out);
  for (const s of [-1, 1]) {
    buffer(F, M, NOSE + 0.11, s * 0.98);
    F.vis(Assets.chamferBox(0.05, 0.3, 0.16, 0.015), gloss, NOSE - 0.02, 1.2, s * 1.28, { ...c0, tint: BLACK });
    F.vis(Assets.cylGeo(0.06, 0.06, 0.03, 12), lens, NOSE - 0.04, 1.26, s * 1.28, { ...c0, rz: Math.PI / 2, tint: 0x7c1d17 });
    F.vis(Assets.boxGeo(0.03, 1.1, 0.03), M.steel, NOSE - 0.03, 1.9, s * 1.45, { ...c0, tint: 0x77716a });
    for (const y of [0.9, 1.7, 2.8]) F.vis(Assets.boxGeo(0.02, 0.05, 0.72), scorch, NOSE - 0.008, y, s * 1.2, { ...c0, tint: 0x6a655f });
  }
  F.vis(blot('tongue', 1.8, 1.5), soot, NOSE - 0.02, 2.55, 0.2, { ...out, ...c1, keepUV: true });
}
