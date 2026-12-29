/**
 * The buildings round the station with a shape of their own, after the real ones: the Vasco da Gama mall (its green glass
 * arch under a cream brow, stone wings with a terrace) and the two white walkways to it from the station; São Gabriel and
 * São Rafael, with their sails; the Tivoli and its black shaft, Vodafone's offices, the K-Tower, the Moxy, the Mythos, the
 * Expo Tower and the Meliá; the arena by the river and, far off, the Vasco da Gama tower. Simplified, with plain lettering
 * and no logos. Like the rest of the city (city.js): no colliders, no shadows, and mostly seen from the station's side.
 *
 * API: LANDMARKS[kind](B, outline, y0, y1, ground), by a block's kind in city-data.js; walkways(B)
 */
import * as THREE from 'three';
import { beam, box, far, loft, materials, plain, prism, PLAIN, ROW, shape, SIDE, sign, V, WALKWAYS } from './city-kit.js';
import { STREET } from './layout.js';

const WHITE = 0xe6e9ea, CREAM = 0xd8ceb4, STONE = 0xcfcac0, TEAL = 0x5f9a90, FLAT = 0x9b9791;
const TERRACE = 5.2;   // (height of the mall's street floor: the walkways land on its roof)

/** Bars and slabs of plain colour: [w, h, d, x, y, z] in metres, from the middle. */
const slab = (B, w, h, d, x, y, z, tint) => B.vis(plain(new THREE.BoxGeometry(w, h, d)), materials().walls, x, y, z, { ...far, tint });

/** An outline [x, z, x, z ...] pushed out by d metres (in, below 0), turned so its outside is on the right going round. */
function grow(p, d) {
  let q = Array.from({ length: p.length / 2 }, (_, i) => [p[i * 2], p[i * 2 + 1]]);
  const n = q.length, at = (i) => q[(i + n) % n];
  if (q.reduce((s, a, i) => s + a[0] * at(i + 1)[1] - at(i + 1)[0] * a[1], 0) > 0) q = q.reverse();
  const out = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; };
  return q.map((a, i) => { const u = out(at(i - 1), a), v = out(a, at(i + 1)), k = d / Math.max(0.4, 1 + u[0] * v[0] + u[1] * v[1]); return [a[0] + (u[0] + v[0]) * k, a[1] + (u[1] + v[1]) * k]; });
}
const lift = (q, y) => q.map(([x, z]) => [x, y, z]);

// ---- The mall ----
/** The round of its glass roof: how high over the street, x metres off its middle line (MID). */
const MID = -1.5, HALF = 22, R = 27.5, arch = (x) => Math.sqrt(R * R - x * x) - 6;
const TURN = Math.asin(HALF / R), rib = (k) => Math.sin(TURN * k) * R;   // (k from -1 to 1 across the arch)

function mall(B, p, y0, y1, ground) {
  const front = { row: 'mall', at: (x) => x + 67 }, wings = [[-67, -119.5, -67, -114.6, -29, -114.6], [60.6, -119.5, 60.6, -114.6, 26, -114.6]];
  prism(B, p, ground, ground + ROW, (nx, nz, a) => (nz > 0.7 && a[1] > -125 ? front : 'stone'), STONE, 0xb3aea2);
  // The street floor stands out from it, with a terrace on top and a round end at each side of the entrance
  wings.forEach((w, i) => {
    const s = i ? -1 : 1, x = i ? 18 : -21, end = [0, 1, 2, 3, 4].flatMap((k) => { const t = Math.PI / 8 * k; return [x - s * 2.5 * (1 - Math.sin(t)), -117.1 + 2.5 * Math.cos(t)]; });
    prism(B, [...w, ...end, x, -119.5], STREET, STREET + TERRACE, (nx, nz, a, b) => (nz > 0.95 && Math.abs((a[0] + b[0]) / 2) > 40 ? { ...front, high: TERRACE } : 'stone'), STONE, 0xb9a98c);
    sign(B, 'mall', i ? [23, -119] : [-46, -118.41], i ? [43, -119] : [-24, -118.84], 19, STREET + 9, STONE);
    slab(B, i ? 34 : 38, 1, 0.08, i ? 42.5 : -47, STREET + TERRACE + 0.5, -114.9, TEAL);
  });
  const pole = plain(new THREE.BoxGeometry(0.12, 2.4, 0.12)), shade = plain(new THREE.ConeGeometry(1.5, 0.7, 8, 1, true));
  for (let i = 0; i < 16; i++) {
    const x = i < 8 ? -63 + i * 4.4 : 28 + (i - 8) * 4.2, y = STREET + TERRACE;
    B.vis(pole, materials().walls, x, y + 1.2, -116.4, { ...far, tint: 0xd8d8d4 });
    B.vis(shade, materials().walls, x, y + 2.6, -116.4, { ...far, ry: i, tint: [0xd8492f, 0xe8b23a, 0xe6e2d6, 0x2f86a8][i % 4] });
  }
}

/** The long round roof over the mall's middle: a glass front bulging towards the station, under a brow of open steelwork. */
function vault(B, p) {
  const [, , back] = box(p), glass = shape(), roof = shape(), steel = shape(), N = 14, FRONT = -114;
  const bulge = (x) => FRONT - 2 + 1.5 * (1 - (x / 18) ** 2), top = (x) => STREET + arch(x) - 0.1;
  for (let i = 0; i < 12; i++) {
    const [a, b] = [i * 3 - 18, i * 3 - 15], u = [(i % 8 * 3 + 0.06) / SIDE, (i % 8 * 3 + 2.94) / SIDE];
    for (let y = STREET; y < Math.max(top(a), top(b)); y += ROW) {
      const to = (x) => Math.max(y, Math.min(y + ROW, top(x))), v = (h) => V('sheets', h - y);
      glass.quad([[MID + a, y, bulge(a)], [MID + b, y, bulge(b)], [MID + b, to(b), bulge(b)], [MID + a, to(a), bulge(a)]], [[u[0], v(y)], [u[1], v(y)], [u[1], v(to(b))], [u[0], v(to(a))]]);
    }
    beam(steel, [MID + a, STREET + 4.3, bulge(a) + 0.1], [MID + b, STREET + 4.3, bulge(b) + 0.1], 0.3, 0.5);
  }
  for (const s of [-1, 1]) { const q = [[MID + s * 18, STREET, bulge(18)], [MID + s * 18, STREET, -119.2], [MID + s * 18, top(18), -119.2], [MID + s * 18, top(18), bulge(18)]]; roof.quad(s > 0 ? q : q.reverse(), Array(4).fill([0.5, PLAIN])); }
  const at = (k, z) => [MID + rib(k), STREET + arch(rib(k)), z];
  for (let i = 0; i < N; i++) {
    const [a, b] = [i / N * 2 - 1, (i + 1) / N * 2 - 1], v = [V('canopy', 0.2), V('canopy', 3.2)], L = (FRONT - back) / SIDE;
    roof.quad([at(a, FRONT), at(b, FRONT), at(b, back), at(a, back)], [[0, v[0]], [0, v[1]], [L, v[1]], [L, v[0]]]);
    roof.quad([at(b, FRONT), at(a, FRONT), at(a, FRONT - 5), at(b, FRONT - 5)], [[0, v[1]], [0, v[0]], [0.08, v[0]], [0.08, v[1]]]);   // (its underside, over the glass)
  }
  // The brow: furthest out over the doors
  const M = 12, over = (k, t) => { const [x, y, z] = at(k, FRONT); return [x, y + 0.1, z + t * (1.6 + 4.6 * Math.cos(k * Math.PI / 2))]; };
  for (let i = 0; i <= M; i++) {
    const k = i / M * 2 - 1;
    beam(steel, over(k, 0), over(k, 1), 0.3, 0.45);
    if (i < M) for (const t of [0.02, 0.35, 0.68, 1]) beam(steel, over(k, t), over(k + 2 / M, t), 0.45, t === 1 ? 0.7 : 0.35);
  }
  for (const s of [-1, 1]) for (const k of [0.8, 0.96]) beam(steel, over(s * k, 0.9), [MID + s * 21.3, STREET + TERRACE, -114.9], 0.3);
  glass.done(B, 0xe4efe9); roof.done(B, 0xe6dcc4); steel.done(B, CREAM);
}

/** The walkways from the station, over the square and the avenue, to the mall's terrace; between them, the station's fan-shaped porch. */
export function walkways(B) {
  const Z0 = -34.4, Z1 = -114.45, y = STREET + TERRACE, bars = shape(), rails = shape(), glass = shape(), legs = shape();
  const pane = (h) => [0.5 / SIDE, 16.5 / SIDE].map((u) => [u, V('sheets', h)]);
  const chord = (t, e) => [e * (2.1 + 0.35 * Math.sin(Math.PI * t)), y + 1.2 + 3 * Math.sin(Math.PI * t), Z0 + (Z1 - Z0) * t], put = (x, [a, b, c]) => [x + a, b, c];
  for (const x of WALKWAYS) {
    slab(B, 4.4, 0.35, Z0 - Z1, x, y - 0.18, (Z0 + Z1) / 2, 0xcfd0cb); slab(B, 1.1, 0.5, Z0 - Z1, x, y - 0.58, (Z0 + Z1) / 2, 0xaeb2b0);
    for (const e of [-1, 1]) {
      for (let i = 0; i < 14; i++) beam(bars, put(x, chord(i / 14, e)), put(x, chord((i + 1) / 14, e)), 0.28);
      for (let i = 1; i < 30; i++) beam(bars, [x + e * 2.12, y, Z0 + (Z1 - Z0) * (i + 1) / 30], put(x, chord(i / 30, e)), 0.14);
      beam(rails, [x + e * 2, y + 0.55, Z0], [x + e * 2, y + 0.55, Z1], 0.06, 1.1);
    }
    // Glass overhead as far as the avenue
    for (let i = 0; i < 6; i++) { const [a, b] = [chord(i / 14, 0), chord((i + 1) / 14, 0)], q = [[a, -2.1], [a, 2.1], [b, 2.1], [b, -2.1]].map(([[, h, z], e]) => [x + e, h, z]), t = [...pane(1), ...pane(5).reverse()]; glass.quad(q, t); glass.quad([...q].reverse(), [...t].reverse()); }
    for (const z of [-57, -80, -110]) for (const e of [-1, 1]) beam(legs, [x, STREET, z], [x + e * 1.7, y - 0.3, z + 2.2], 0.45);
  }
  const [a, b] = WALKWAYS, mid = (a + b) / 2, wide = (b - a) / 2 - 3.2, fan = (i, k) => { const t = Math.PI * i / 14; return [mid - Math.cos(t) * wide * k, STREET + 6.4 + 1.3 * k, Z0 - Math.sin(t) * 15 * k]; };
  for (let i = 0; i <= 14; i++) {
    beam(bars, fan(i, 0.12), fan(i, 1), 0.2, 0.3);
    if (i < 14) { beam(bars, fan(i, 1), fan(i + 1, 1), 0.4); const u = (k) => (k ? 6 : 1) / SIDE; glass.quad([fan(i, 0.12), fan(i + 1, 0.12), fan(i + 1, 1), fan(i, 1)], [[0, V('sheets', 0)], [u(0), V('sheets', 0)], [u(1), V('sheets', 13)], [0, V('sheets', 13)]]); }
  }
  bars.done(B, WHITE); rails.done(B, 0x5d958a); glass.done(B, 0xd6e6e0); legs.done(B, 0xc4c7c5);
  // The square's tall lamps
  const crown = plain(new THREE.CylinderGeometry(1.7, 0.8, 0.8, 10));
  for (const [x, z] of [[-48, -50], [-48, -74], [45, -50], [45, -74]]) { slab(B, 0.34, 17, 0.34, x, STREET + 8.5, z, 0xbfc4c4); B.vis(crown, materials().walls, x, STREET + 17.2, z, { ...far, tint: 0xe9e4d2 }); }
  // The striped post by the mall's corner, with its boards and a globe
  const band = plain(new THREE.CylinderGeometry(0.75, 0.75, 1.7, 10, 1, true)), [px, pz] = [86, -112.6];
  for (let i = 0; i < 11; i++) B.vis(band, materials().walls, px, STREET + 0.85 + i * 1.7, pz, { ...far, tint: i % 2 ? 0xe6e4de : 0xc23a2c });
  slab(B, 6.4, 4, 0.25, px, STREET + 16, pz + 1, 0xd7d5cd); slab(B, 0.25, 4, 6.4, px - 1.1, STREET + 16, pz - 2.4, 0xd7d5cd);
  B.vis(plain(new THREE.SphereGeometry(1.5, 10, 8)), materials().walls, px, STREET + 20, pz, { ...far, tint: 0xcfdcdf });
}

// ---- The twin towers: a ship's plan, its round ends in green glass, on a red skirt over a smaller white foot ----
function tower(B, p, y0, y1, ground) {
  const q = grow(p, 0), n = q.length, [, , z0, z1] = box(p), body = ground + 88, foot = ground + 17.6, tip = [q.findIndex((c) => c[1] === z1), q.findIndex((c) => c[1] === z0)], along = new Map(), s = shape();
  // How far each corner is from the station's end (0) to the river's (64), going round either side
  for (const d of [1, -1]) {
    const way = [tip[0]]; while (way[way.length - 1] !== tip[1]) way.push((way[way.length - 1] + d + n) % n);
    const run = [0]; for (let i = 1; i < way.length; i++) { const a = q[way[i - 1]], b = q[way[i]]; run.push(run[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    way.forEach((c, i) => along.set(q[c].join(), run[i] / run[run.length - 1] * SIDE));
  }
  prism(B, q.flat(), foot, body, () => ({ row: 'tower', at: (x, z) => along.get([x, z].join()) }), 0xe9ebe9, null);
  prism(B, q.flat(), body, (x, z) => { const t = (z1 - z) / (z1 - z0); return body + 1.4 + 5.6 * t * t; }, null, WHITE, 0xcfd4d5);
  prism(B, grow(p, -1.6).flat(), ground, ground + 14.6, null, 0xd2d2cc, null);
  const skirt = shape(); loft(skirt, [lift(grow(p, -1.5), ground + 13.8), lift(grow(p, 1.3), ground + 15.4), lift(grow(p, 0.06), foot + 0.1)]); skirt.done(B, 0x7a3028);
  // A balcony round each end, every second storey
  const o = grow(p, 1.1);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, m = (q[i][1] + q[j][1]) / 2; if (m < z1 - 9 && m > z0 + 9) continue;
    for (let y = body - 6.8; y > foot + 3; y -= 6.8) {
      s.quad([[o[i][0], y, o[i][1]], [o[j][0], y, o[j][1]], [o[j][0], y + 0.9, o[j][1]], [o[i][0], y + 0.9, o[i][1]]]);
      s.quad([[q[i][0], y, q[i][1]], [q[j][0], y, q[j][1]], [o[j][0], y, o[j][1]], [o[i][0], y, o[i][1]]]);
    }
  }
  s.done(B, WHITE);
  const mid = (z) => { const c = q.filter((v) => v[1] === z); return c.reduce((t, v) => t + v[0], 0) / c.length; };
  sail(B, mid(z0), z0 + 0.5, 1, 14, body + 3, y1 + 6); sail(B, mid(z1), z1 - 1, -1, 7, body + 0.5, body + 9);
}
/** A white fin on a tower's end: thick at its foot, hollow on the inner side, its thin tip leaning over the roof (`side`). */
function sail(B, x, z, side, deep, low, high) {
  const s = shape(), rings = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8, y = low + (high - low) * t, a = z + side * deep * 0.45 * t * t, d = deep * (1 - t) ** 1.45 + 0.3, w = deep * 0.34 * (1 - t) + 0.15;
    const ring = [[x, y, a], [x + w, y, a + side * d * 0.35], [x, y, a + side * d], [x - w, y, a + side * d * 0.35]];
    return side > 0 ? ring.reverse() : ring;
  });
  loft(s, rings); s.done(B, 0xeef0ef);
}

// ---- The neighbours ----
/** Light panels and small windows, a glass face towards the station with its name on top, and a black shaft standing out of it. */
function tivoli(B, p, y0, y1) {
  prism(B, p, y0, y1, (nx, nz) => (nx < -0.75 && nz < -0.4 ? 'green' : 'hotel'), 0xc9cccf, FLAT);
  sign(B, 'tivoli', [114, -61], [109, -53], 8.6, y1 - 3.4, STONE);
  const shaft = [126, -71, 121, -76, 118, -73, 122, -68], crown = shape();
  prism(B, grow(shaft, 0.2).flat(), y0, y1 + 5, null, 0x2b2e32, null);
  loft(crown, [lift(grow(shaft, 0.2), y1 + 5), lift(grow(shaft, 1.8), y1 + 8), lift(grow(shaft, 1.7), y1 + 8.6), lift(grow(shaft, -1.5), y1 + 8.6)]); crown.done(B, 0x23262a);
}
function vodafone(B, p, y0, y1) {
  prism(B, p, y0, y1, (nx, nz) => (nz > 0.7 ? 'stone' : 'louvres'), 0xc9c6be, FLAT);
  sign(B, 'vodafone', [134, -123], [150, -123.2], 14, y1 - 4.4, 0xc9c6be);
}

/** The arena by the river: a low grey dome over its outline. */
function arena(B, p, y0, y1, ground) {
  const q = grow(p, 0), [x0, x1, z0, z1] = box(p), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, s = shape();
  loft(s, [[1, 0], [1, 0.4], [0.86, 0.7], [0.55, 0.93], [0, 1]].map(([k, h]) => q.map(([x, z]) => [mx + (x - mx) * k, ground + h * (y1 - ground), mz + (z - mz) * k])));
  s.done(B, 0xb9bec0);
}

/** The Vasco da Gama tower, a kilometre off by the river: the hotel's sail, and the thin mast beside it with its round room. */
function mast(B, p, y0, y1, ground) {
  const [x0, x1, z0, z1] = box(p), x = (x0 + x1) / 2;
  prism(B, p, ground, ground + 76, 'glass', 0xd6e8f0, null);
  prism(B, p, ground + 76, (_, z) => ground + 78 + 34 * ((z1 - z) / (z1 - z0)) ** 2, null, WHITE, WHITE);
  for (const [dx, dy] of [[-8, 0], [8, -6]]) slab(B, 5, y1 - ground, 5, x + dx, (ground + y1) / 2 + dy, z1 + 5, WHITE);
  B.vis(plain(new THREE.CylinderGeometry(15, 9, 8, 12)), materials().walls, x, y1 - 30, z1 + 5, { ...far, tint: WHITE });
}

/** A plain outline in its own walls. */
const walls = (look, tint, roof = FLAT) => (B, p, y0, y1) => prism(B, p, y0, y1, look, tint, roof);

export const LANDMARKS = {
  4: tower, 5: vault, 6: arena, 7: mast, 8: mall, 9: tivoli, 10: vodafone,
  11: walls((nx) => (nx > 0.7 ? 'green' : 'fins'), 0xc4d6da),   // K-Tower: glass towards the station, white fins round the rest
  12: walls('fins', 0xd2d4d2), 13: walls('moxy', 0xd6d5d0), 14: walls('black', 0xffffff, 0x2a2c2f),
  15: walls((nx, nz) => (nz < -0.3 ? 'green' : 'grid'), 0xd9dbd8), 16: walls('hotel', 0xd6cfc2)
};
