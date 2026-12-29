/**
 * Lisbon round the station, from map data (city-data.js, baked by scripts/bake-oriente.js): the real blocks all round, up
 * to the hills of Olivais, the ground, the Tagus to the east and the bus station's canopies to the west. The buildings with
 * a shape of their own (the mall, the twin towers, the neighbours people know) are in landmarks.js, the office and AURA in
 * office.js in more detail, the trees in greenery.js, and what moves in traffic.js.
 *
 * Nobody gets near any of it, so it is kept plain: a building is its outline with a painted wall (city-kit.js). It is
 * colourful on purpose: pale, sun-bleached blocks looked empty. No colliders, no shadows.
 *
 * API: city(B)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { box, COLS, each, far, landAt, materials, PAINT, plain, prism, shape, SIDE, STEP, V } from './city-kit.js';
import { BLOCKS, LAND, SHORE } from './city-data.js';
import { greenery } from './greenery.js';
import { LANDMARKS, walkways } from './landmarks.js';
import { STREET } from './layout.js';

const WATER = STREET - 5;

/** The walls' colours: the new blocks by the river (their sunny sides show, so never paler than this) and the west. */
const NEW = [0xcfc8b8, 0xc9a27e, 0xbfc4c4, 0xb8664a, 0xd0ad62, 0x93aebf, 0xc98d78, 0xa4b08e], OLD = [0xf2dca4, 0xf0b9a2, 0xf4efe2, 0xbcdcc6, 0xe09468, 0xaecbe6, 0xf6d3b8, 0xf4efe2], WORK = [0xcfd3d4, 0xb9c4ca, 0xd2c8b4, 0xc0a48c];
const ROOFS = [0x9b9791, 0xa8a196, 0xb0643f], TILES = [0xb85c36, 0xc26a40, 0xa9512f];
const SHOP = 4.2;   // (the height of the street floor in the picture's `shops`)

function* blocks(B) {
  let count = 0;
  const list = [];
  each(BLOCKS, 3, (head, p) => list.push([head, p]));
  for (const [[kind, foot, top], p] of list) {
    const r = (k) => Assets.hash(p[0], p[1], 40 + k), of = (all, k) => all[Math.floor(r(k) * all.length)], x = p[0], z = p[1], ground = STREET + landAt(x, z), y0 = foot ? ground + foot : ground - 4, y1 = ground + top;
    const old = z > 60, start = Math.floor(r(4) * 16) * 4;
    if (LANDMARKS[kind]) { LANDMARKS[kind](B, p, y0, y1, ground); if (kind > 9 && top > 24) plant(B, p, y1, 0xa8a196); }
    else {
      const homes = old && !kind && top < 18, gabled = old && !kind && top < 27 && p.length === 8;
      const look = [homes ? 'homes' : r(3) < 0.4 ? 'flats' : r(3) < 0.72 || old ? 'loggias' : 'bands', r(3) < 0.55 ? 'office' : 'grid', 'glass', 'panels'][kind];
      const tint = homes ? 0xf6f0e6 : [of(old ? OLD : NEW, 1), of(WORK, 1), 0xd6e8f0, 0xd2cfc6][kind], roof = kind ? of([0x9b9791, 0xa8a196], 2) : of(old ? TILES : ROOFS, 2);
      // Near ones have a street floor of their own
      const shops = kind < 2 && !foot && top > 8 && Math.hypot(x, z) < 380 ? ground + SHOP : y0;
      if (shops > y0) prism(B, p, y0, shops, 'shops', tint, null, start);
      prism(B, p, shops, y1, look, tint, gabled ? null : roof, start);
      if (gabled) gable(B, p, y1, roof); else if (top > 24) plant(B, p, y1, roof);
    }
    if (++count % 20 === 0) yield;
  }
}

/** A tiled roof over an outline of four corners: a ridge along its longer way, sloping at the ends too. */
function gable(B, p, y, tint) {
  let c = [0, 1, 2, 3].map((i) => [p[i * 2], y, p[i * 2 + 1]]);
  const len = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]), mid = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  if (c.reduce((s, a, i) => { const b = c[(i + 1) % 4]; return s + a[0] * b[2] - b[0] * a[2]; }, 0) > 0) c.reverse();   // (seen from above, anticlockwise)
  if (len(c[0], c[1]) < len(c[1], c[2])) c = [c[1], c[2], c[3], c[0]];
  const long = len(c[0], c[1]), wide = len(c[1], c[2]), up = Math.min(4, wide * 0.24), k = Math.min(0.45, wide / 2 / long), e0 = mid(c[0], c[3], 0.5), e1 = mid(c[1], c[2], 0.5), r0 = mid(e0, e1, k), r1 = mid(e1, e0, k), s = shape();
  r0[1] += up; r1[1] += up;
  s.quad([c[0], c[1], r1, r0]); s.quad([c[1], c[2], r1]); s.quad([c[2], c[3], r0, r1]); s.quad([c[3], c[0], r0]);
  s.done(B, tint);
}

/** The lift housing on a tall building's roof, in the middle of its outline. */
function plant(B, p, y, tint) {
  const xs = p.filter((_, i) => !(i % 2)), zs = p.filter((_, i) => i % 2), mid = (v) => v.reduce((s, q) => s + q, 0) / v.length, [x0, x1, z0, z1] = box(p), size = (d) => Math.min(9, d * 0.35) / 2;
  const [x, z, w, d] = [mid(xs), mid(zs), size(x1 - x0), size(z1 - z0)];
  prism(B, [x - w, z - d, x + w, z - d, x + w, z + d, x - w, z + d], y, y + 3, null, tint, tint);
}

/** The bus station: five long canopies like open wings, across a covered way that ends in a round one. */
function buses(B) {
  const y = STREET + 7.5, s = shape(), posts = plain(new THREE.BoxGeometry(0.35, 7.4, 0.35)), white = 0xe9ecec;
  const wing = (a, b, side) => {   // from the low middle line a-b up to its edge `side` away
    const ribs = Math.hypot(b[0] - a[0], b[1] - a[1]) / SIDE, flip = (b[0] - a[0]) * side[1] - (b[1] - a[1]) * side[0] > 0;
    const q = [[a[0], y, a[1]], [b[0], y, b[1]], [b[0] + side[0], y + 1.3, b[1] + side[1]], [a[0] + side[0], y + 1.3, a[1] + side[1]]], t = [[0, V('canopy', 0)], [ribs, V('canopy', 0)], [ribs, V('canopy', 4.6)], [0, V('canopy', 4.6)]];
    if (flip) { q.reverse(); t.reverse(); }
    s.quad(q, t);
  };
  for (const z of [88.5, 111.5, 134.5, 157.5, 180.5]) for (const e of [-1, 1]) {
    wing([e * 7.5, z], [e * 52, z], [0, -4.6]); wing([e * 7.5, z], [e * 52, z], [0, 4.6]);
    for (const x of [14, 26, 38, 50]) B.vis(posts, materials().walls, e * x, STREET + 3.7, z, { ...far, tint: white });
  }
  wing([0, 78], [0, 208], [-7, 0]); wing([0, 78], [0, 208], [7, 0]);
  s.done(B, 0xaebabd);
  B.vis(plain(new THREE.CylinderGeometry(21, 21, 0.5, 24)), materials().walls, 0, y + 1.5, 220, { ...far, tint: white });
}

/** The ground: painted streets near the station, plain land beyond, the river, and the railway's bank past the viaduct. */
function ground(B) {
  B.vis(B.plane(PAINT * 2, PAINT * 2), materials().streets, 0, STREET, 0, far);
  const land = shape(), river = shape(), bank = shape(), END = 2300;
  const flat = (s, x0, z0, x1, z1, y) => s.quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]]);
  for (const e of [[-END, -PAINT], [PAINT, END]]) flat(land, e[0], -PAINT, e[1], 0, STREET);
  for (let i = 0; i + 3 < SHORE.length; i += 2) land.quad([[SHORE[i], STREET, -PAINT], [SHORE[i + 2], STREET, -PAINT], [SHORE[i + 2], STREET, SHORE[i + 3]], [SHORE[i], STREET, SHORE[i + 1]]]);
  flat(river, -END, -END, END, -360, WATER);
  // The land to the west, a grid with its first row at z = 0, in patches of lighter and darker green
  const FINE = 4, hills = shape(), rows = (LAND.length / COLS) * FINE + 1, cols = (COLS - 1) * FINE + 1, step = STEP / FINE, x = (i) => (i - (cols - 1) / 2) * step, points = [], light = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { points.push([x(i), STREET + landAt(x(i), j * step), j * step]); light.push(0.62 + Assets.hash(i, j, 91) * 0.38); }
  hills.add(points); hills.shades(light);
  for (let j = 0; j + 1 < rows; j++) for (let i = 0; i + 1 < cols; i++) {
    if (j < FINE && x(i) >= -STEP && x(i + 1) <= STEP) continue;
    const a = j * cols + i, b = a + cols;
    hills.tri(a, b, b + 1); hills.tri(a, b + 1, a + 1);
  }
  hills.done(B, 0x7f9150);
  // The avenue goes on where the painted streets end
  const road = shape(); for (const e of [[-900, -PAINT], [PAINT, 900]]) flat(road, e[0], -108, e[1], -88, STREET + 0.05);
  land.done(B, 0x71814c); river.done(B, 0x4f86a4); road.done(B, 0x4c4e52);
  // The tracks' bank: [x, its middle, half its width], from the viaduct's ends to where the haze takes over
  for (const line of [[[-130, 9, 33], [-300, 10, 33], [-450, 18, 25], [-700, 50, 15], [-1100, 130, 12]], [[130, 9, 33], [300, 9, 32], [450, 19, 22], [700, 30, 11], [1100, 34, 10]]]) for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = line[0][0] > 0 ? [line[i], line[i + 1]] : [line[i + 1], line[i]], y = -0.12, low = STREET - 1, p = ([px, m, h], s, at) => [px, at, m + s * h];
    bank.quad([p(a, 1, y), p(b, 1, y), p(b, -1, y), p(a, -1, y)]);
    bank.quad([p(a, 1.08, low), p(b, 1.08, low), p(b, 1, y), p(a, 1, y)]); bank.quad([p(b, -1.08, low), p(a, -1.08, low), p(a, -1, y), p(b, -1, y)]);
  }
  bank.done(B, 0x6e6961);
}

export function* city(B) {
  ground(B); yield;
  buses(B); yield;
  walkways(B); yield;
  yield* greenery(B); yield;
  yield* blocks(B);
}
