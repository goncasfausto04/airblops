/**
 * The yellow Regional that ran past its signal and came through the blast wall at x = -34, on the south side's free track:
 * its nose stands inside the map among the broken concrete, the rest lies off its rails behind the wall. A simple
 * likeness (yellow face, black stripes, ribbed steel sides), with no logo. Looks only: layout.js has the colliders
 * ('wreck' the train, 'broken' the wall's torn edges, 'rubble').
 *
 * API: regional(B) (a generator)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { bar, groupFrame, kitMats } from '../../world/vehicle-kit.js';
import { BLACK, OVER, both, carMats } from './car.js';
import { HX, PLAT, ROOF, WRECK } from './layout.js';
import { area, textMat } from './texts.js';
import { hull, mirrored, noseOf, patch, rounded, sheet, solid } from './train-kit.js';

const YELLOW = 0xdf9a1b, STEEL = 0xcfd2d2, GREY = 0x7e8183, DARK = 0x2b2f33;
const c0 = { cast: false }, c1 = { cast: false, ao: false };
const { hash } = Assets;
const W = 1.55, TIP = -2.4, BODY = -1.5;        // half the width; the nose's tip and where the sides start, from the wall (u = 0)
const HALF = [[1.48, 0.34], [W, 0.5], [W, 0.98], [W, 1.3], [W, 2.1], [W, 2.7], ...OVER.map(([i, y]) => [(W * (1.6 - i)) / 1.6, y])];
const LEAN = [0.1, 0.03, 0.03, 0, 0.05, 0.12, 0.17, 0.21, 0.32, 0.5, 0.8, 1.2];
const SECTION = /* @__PURE__ */ mirrored(HALF), LAST = SECTION.length - 1;

export function* regional(B) {
  const M = B.mats;
  // The first car stands askew, leaning, its wheels in the gravel; the second folded back towards the track
  const car = new THREE.Group(), F = groupFrame(car);
  car.position.set(-HX, -0.05, WRECK.z); car.rotation.set(0.035, Math.PI - WRECK.turn, 0, 'YXZ');
  body(F, M, BODY, 19); face(F, M); yield;
  B.group(car); yield;
  const next = new THREE.Group(), far = -HX - 20.3 * Math.cos(WRECK.turn);
  next.position.set(far, -0.03, WRECK.z - 19.8 * Math.sin(WRECK.turn)); next.rotation.set(-0.02, Math.PI + WRECK.turn, 0, 'YXZ');
  body(groupFrame(next), M, 0, 22); B.group(next); yield;
  wall(B); yield;
  rubble(B); yield;
}

/** A car's closed shell from u0 to u1, seen from the platforms and the footbridge. */
function body(F, M, u0, u1) {
  const { steel } = carMats(), { paint, gloss, glass } = kitMats(), key = `reg${u0}`, L = u1 - u0, mid = (u0 + u1) / 2;
  const band = (a, b, mat, tint) => F.vis(hull(`${key}-${a}`, SECTION, a, b, u0, u1), mat, 0, 0, 0, { tint, ao: false });
  band(0, 1, paint, DARK); band(1, 6, steel, STEEL); band(6, LAST - 6, paint, 0x6f757a); band(LAST - 6, LAST - 1, steel, STEEL); band(LAST - 1, LAST, paint, DARK);
  for (const [u, turn] of [[u0, -1], [u1, 1]]) F.vis(sheet('reg-end', SECTION), paint, u, 0, 0, { ...c1, ry: (turn * Math.PI) / 2, tint: 0x43484c });
  both((s, ry) => {
    const on = (name, pts, mat, tint, u, out) => F.vis(sheet(`reg-${name}`, pts), mat, u, 0, s * (W + out), { ...c1, ry, tint });
    if (u0 < 0) {      // the driver's window and door by the nose, yellow as it is
      on('cabside', rounded(-0.62, 0.52, 0.62, 2.98, 0.02), gloss, YELLOW, BODY + 0.62, 0.006);
      on('cabdoor', rounded(-0.36, 0.56, 0.36, 2.74, 0.08), M.rubber, 0xffffff, BODY + 0.72, 0.01);
      on('cableaf', rounded(-0.34, 0.58, 0.34, 2.72, 0.07), gloss, YELLOW, BODY + 0.72, 0.014);
      on('cabpane', rounded(-0.24, 1.6, 0.24, 2.5, 0.06), glass, 0xffffff, BODY + 0.72, 0.02);
      F.vis(Assets.boxGeo(0.03, 0.7, 0.03), M.chrome, BODY + 0.24, 1.3, s * (W + 0.04), c0);
      F.vis(Assets.chamferBox(0.1, 0.42, 0.24, 0.03), paint, BODY - 0.06, 2.24, s * (W + 0.1), { ...c0, tint: 0x15171a });      // its mirror
    }
    for (let u = u0 + 2.6; u < u1 - 1.6; u += 2) {
      const door = Math.round((u - u0) / 2) % 4 === 3;
      if (door) { on('doorway', rounded(-0.68, 0.5, 0.68, 2.62, 0.05), gloss, YELLOW, u, 0.008); on('doorpane', rounded(-0.5, 1.4, 0.5, 2.4, 0.08), glass, 0xffffff, u, 0.014); }
      else { on('band', rounded(-1, 1.36, 1, 2.46, 0.06), gloss, BLACK, u, 0.006); on('pane', rounded(-0.84, 1.44, 0.84, 2.38, 0.08), glass, 0xffffff, u, 0.012); }
    }
  });
  for (const [a, b, w] of [[0.12, 0.28, 0.8], [0.4, 0.62, 0.95], [0.72, 0.86, 0.8]]) F.vis(Assets.chamferBox(+(L * (b - a)).toFixed(2), 0.36, w * 2, 0.05), paint, u0 + (L * (a + b)) / 2, 3.58, 0, { tint: 0x8a9095, ao: false });
  F.vis(Assets.boxGeo(L - 0.6, 0.5, 2.3), M.dark, mid + 0.2, 0.3, 0, c0);
  for (const u of [u0 + 3.6, u1 - 3.2]) for (const e of [-1.1, 1.1]) for (const s of [-1, 1]) F.vis(Assets.cylGeo(0.43, 0.43, 0.12, 20), M.steel, u + e, 0.36, s * 0.86, { ...c0, rx: Math.PI / 2, tint: 0x6b5444 });
}

function face(F, M) {
  const { gloss, paint, glass, lens } = kitMats(), rows = HALF.map(([v, y], i) => [W - v, y, LEAN[i]]);
  const { cells, face: at } = noseOf('reg', { tip: TIP, back: BODY, half: W, round: 0.42, bow: 0.07, rows });
  const part = (r0, r1, mat, tint) => F.vis(cells('all', r0, r1), mat, 0, 0, 0, { tint, ao: false });
  part(0, 2, M.steel, GREY); part(2, 8, gloss, YELLOW); part(8, rows.length - 1, paint, 0x6f757a);
  const on = (key, o, mat, tint, more = {}) => F.vis(patch(`reg-${key}`, at, o), mat, 0, 0, 0, { ...c1, tint, ...more });
  const spot = (v, y, out) => [at(v, y) - out, y, v];

  // the windscreen's three panes; over it the black brow with the train's lit name
  on('surround', { w: 2.6, y0: 1.66, y1: 2.6, r: 0.07, out: 0.012, n: 26 }, gloss, BLACK);
  for (const [v, w] of [[-0.81, 0.82], [0, 0.68], [0.81, 0.82]]) on(`pane${v}`, { v, w, y0: 1.73, y1: 2.53, r: 0.05, out: 0.02, n: 8 }, glass, 0xffffff);
  on('brow', { w: 1.72, y0: 2.68, y1: 3.24, r: 0.09, out: 0.02 }, gloss, 0x24282c);
  on('name', { w: 1.3, y0: 2.76, y1: 3.00375, out: 0.032, area: area('REGIONAL') }, textMat(), 0xffffff, { keepUV: true });
  on('no', { v: -1.09, w: 0.34, y0: 2.78, y1: 2.9075, out: 0.01, n: 4, area: area('2299') }, textMat(), 0xffffff, { keepUV: true });
  // the black stripes under it, all leaning one way
  for (let k = 0; k < 7; k++) {
    const v = 1.08 - k * 0.36, a = [1.31, 1.45, 1.59];
    F.vis(Assets.getGeo(`reg-stripe${k}`, () => {
      const pos = [], p = a.map((y, j) => [0.09, -0.09].map((d) => spot(v + d + (j - 1) * 0.11, y, 0.009)));
      for (let j = 0; j < 2; j++) pos.push(...p[j][0], ...p[j + 1][0], ...p[j][1], ...p[j][1], ...p[j + 1][0], ...p[j + 1][1]);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(24).fill(0), 2));
      g.computeVertexNormals();
      return g;
    }), gloss, 0, 0, 0, { ...c1, tint: BLACK });
  }
  // round lamps: one still burning, the other smashed; two dark tail lamps beside each
  for (const s of [-1, 1]) {
    const round = (v, y, r, mat, tint, out) => F.vis(Assets.cylGeo(r, r, 0.04, 18), mat, at(v, y) - out, y, v, { ...c0, rz: Math.PI / 2, tint });
    round(s * 1.06, 1.14, 0.125, M.chrome, 0xffffff, 0); round(s * 1.06, 1.14, 0.1, s > 0 ? M.lightPanel : lens, s > 0 ? 0xffd9a0 : 0x2a2b2c, 0.008);
    for (const v of [0.8, 0.62]) { round(s * v, 1.1, 0.062, M.dark, 0xffffff, 0); round(s * v, 1.1, 0.05, lens, 0x7d1a14, 0.006); }
    const w = s > 0 ? 1.06 : -0.6;
    bar(F, spot(w, 1.7, 0.03), spot(w - 0.34, 2.1, 0.045), 0.024, M.dark, c0); bar(F, spot(w - 0.56, 1.94, 0.036), spot(w - 0.12, 2.22, 0.036), 0.018, M.rubber, c0);
  }
  // the windscreen cracked where the wall hit it: lines out from two points, on the glass
  for (const [cv, cy, n, r] of [[-0.92, 2.2, 13, 0.36], [0.66, 1.95, 9, 0.22]]) for (let k = 0; k < n; k++) {
    const a = ((k + hash(k, n, 91) * 0.7) / n) * Math.PI * 2, l = r * (0.45 + hash(k, n, 92) * 0.75), b = a + (hash(k, n, 93) - 0.5) * 0.5;
    const inside = (v, y) => spot(Math.sign(cv) * Math.min(1.2, Math.max(0.42, Math.abs(v))), Math.min(2.5, Math.max(1.76, y)), 0.022);
    const p = [cv + Math.cos(a) * l * 0.5, cy + Math.sin(a) * l * 0.5], q = [p[0] + Math.cos(b) * l * 0.6, p[1] + Math.sin(b) * l * 0.6];
    bar(F, inside(cv, cy), inside(...p), 0.007, paint, { ...c1, tint: 0xcfd8dc });
    if (Math.hypot(...inside(...p).map((x, i) => x - inside(...q)[i])) > 0.04) bar(F, inside(...p), inside(...q), 0.005, paint, { ...c1, tint: 0xb9c3c8 });
  }
  // the coupler in its black box, hoses, and the plough, one end torn loose
  F.vis(Assets.chamferBox(0.2, 0.4, 0.86, 0.04), paint, TIP + 0.02, 0.72, 0, { tint: 0x222528 });
  F.vis(Assets.chamferBox(0.2, 0.24, 0.32, 0.03), M.steel, TIP - 0.12, 0.72, 0, { tint: 0x4a4744 });
  F.vis(Assets.cylGeo(0.08, 0.08, 0.1, 12), M.steel, TIP - 0.22, 0.75, 0.04, { rz: Math.PI / 2, tint: 0x6d655d });
  for (const v of [-0.52, -0.6, 0.55]) { bar(F, [TIP + 0.04, 0.74, v], [TIP - 0.07, 0.5, v * 1.04], 0.035, M.rubber, c0); bar(F, [TIP - 0.07, 0.5, v * 1.04], [TIP + 0.03, 0.28, v], 0.035, M.rubber, c0); }
  F.vis(Assets.boxGeo(0.05, 0.24, 2.3), paint, TIP + 0.12, 0.24, -0.1, { rx: 0.09, rz: -0.2, ry: 0.06, tint: DARK });
}

/** The wall's torn edges on both sides of the hole: its own thickness and colour, with the steel bars that were in it. */
function wall(B) {
  const M = B.mats, { gap, torn } = WRECK, tint = 0x8b867d, rust = { ...c0, tint: 0x6e4630 };
  for (const [side, from, to] of [[-1, gap[0], torn[0]], [1, gap[1], torn[1]]]) {
    // (from the whole wall at `from` to about `to`, further in at some heights than others)
    const edge = [0.05, 0.22, -0.06, 0.16, -0.16, 0.02, -0.22, -0.1, -0.34, -0.26], n = edge.length - 1;
    const pts = [[from, 0], ...edge.map((d, i) => [to - side * d, (i / n) * ROOF]), [from, ROOF]];
    B.vis(solid(`reg-torn${side}`, side < 0 ? pts : [...pts].reverse(), 0.4, [], 20), M.concPlain, -HX, 0, 0, { ry: -Math.PI / 2, tint });
    for (let i = 0; i < 9; i++) {
      const y = 0.35 + i * 0.41, k = Math.min(n - 1, Math.floor((y / ROOF) * n)), z = to - side * Math.max(edge[k], edge[k + 1]), l = 0.12 + hash(i, side + 2, 95) * 0.2, x = -HX - (i % 2 ? 0.1 : 0.3);
      const p = [x, y, z + side * 0.12], q = [x + (hash(i, side, 96) - 0.3) * 0.2, y - 0.02 - hash(i, side, 97) * 0.14, z - side * l];
      bar(B, p, q, 0.02, M.steel, rust);
      if (i % 3 === 1) bar(B, q, [q[0] + 0.05, q[1] - 0.14, q[2] - side * 0.02], 0.02, M.steel, rust);
    }
  }
}

/** Lumps of the wall: two heaps at its foot beside the train, a slab against the coupler, and small pieces round them. */
function rubble(B) {
  const M = B.mats, rust = { ...c0, tint: 0x6e4630 };
  /** A broken piece: an uneven outline about 1 m across, 0.3 m thick, scaled and turned. */
  const lump = (k) => solid(`reg-lump${k}`, Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * Math.PI * 2, r = 0.36 + hash(i, k, 98) * 0.22; return [Math.cos(a) * r, Math.sin(a) * r]; }), 0.3, [], 20);
  const put = (x, y, z, size, o = {}) => {
    const h = (n) => hash(Math.round(x * 31), Math.round(z * 37), n);
    B.vis(lump(Math.floor(h(1) * 5)), M.concPlain, x, y, z, { sx: size, sy: size, sz: size * 0.9, rx: -Math.PI / 2 + (h(2) - 0.5) * 0.7, ry: h(3) * 6, order: 'YXZ', tint: [0x9a958b, 0x8b867d, 0xa8a399][Math.floor(h(4) * 3)], cast: size > 0.3, ...o });
  };
  for (const { x0, x1, z0, z1, y0, y1 } of WRECK.heaps) {
    for (let i = 0; i < 16; i++) {
      const a = hash(i, z0 * 10, 99), b = hash(i, z0 * 10, 100), c = hash(i, z0 * 10, 101), near = 1 - a;      // (higher towards the wall)
      put(x0 + 0.15 + a * (x1 - x0 - 0.2), y0 + c * near * (y1 - y0 - 0.2) * 0.6, z0 + 0.15 + b * (z1 - z0 - 0.3), 0.35 + near * 0.5);
    }
    for (let i = 0; i < 4; i++) { const x = x0 + 0.3 + hash(i, z0, 102) * 0.8, z = (z0 + z1) / 2 + (hash(i, z0, 103) - 0.5) * 0.5; bar(B, [x, y1 - 0.25, z], [x + 0.35 * (hash(i, z0, 104) - 0.3), y1 - 0.02 + hash(i, z0, 105) * 0.04, z + 0.16], 0.02, M.steel, rust); }
  }
  const { x0, x1, z0, z1, y1 } = WRECK.slab;
  B.vis(solid('reg-slab', [[-0.62, -0.36], [0.1, -0.44], [0.58, -0.3], [0.64, 0.2], [0.2, 0.42], [-0.2, 0.3], [-0.6, 0.38]], 0.28, [], 20), M.concPlain, (x0 + x1) / 2, 0.02, (z0 + z1) / 2, { rx: -Math.PI / 2 + 0.06, ry: 1.45, order: 'YXZ', tint: 0x958f85 });
  for (const d of [-0.2, 0.08, 0.3]) bar(B, [x1 - 0.12, y1 - 0.2, (z0 + z1) / 2 + d], [x1 + 0.2, y1 - 0.16 + d * 0.2, (z0 + z1) / 2 + d * 1.2], 0.02, M.steel, rust);
  // small pieces: in the gravel ahead and on the platform's edge, and a few on the train itself
  for (let i = 0; i < 34; i++) {
    const a = hash(i, 5, 106), z = 8.2 + hash(i, 6, 106) * 6.4, on = z > 12.75, size = 0.08 + hash(i, 7, 106) ** 2 * 0.3;
    if (!on && z > 9.4 && z < 12.7 && a < 0.4) continue;
    put(-33.8 + a * 6.4, on ? PLAT : 0, z, size);
  }
  for (const [x, y, z, s] of [[-33.6, 3.42, 10.5, 0.5], [-33.2, 3.4, 11.3, 0.34], [-33.8, 3.42, 11.6, 0.42]]) put(x, y, z, s, { rx: -Math.PI / 2 });
}
