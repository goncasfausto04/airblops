/**
 * Lisbon round the station, from map data (city-data.js, baked by scripts/bake-oriente.js): the Vasco da Gama mall under
 * its long glass vault and the twin towers to the east, the Tagus behind them, the bus station's canopies to the west,
 * and the real blocks all round, up to the hills of Olivais. The office and AURA are in office.js, in more detail.
 *
 * Nobody gets near any of it, so it is kept plain: a building is its outline with a painted wall, and one picture holds
 * every kind of wall (a row each, going round sideways). Only what is recognisable has a shape of its own. No colliders,
 * no shadows.
 *
 * API: city(B)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { BLOCKS, GRASS, LAND, ROADS, SHORE, TREES } from './city-data.js';
import { STREET } from './layout.js';

const far = { cast: false, ao: false };
/** The picture: PX pixels a metre, SIDE metres across; a row is ROW metres of wall (four storeys), PAD pixels apart. */
const PX = 8, SIDE = 64, STOREY = 3.4, ROW = STOREY * 4, PAD = 8, TALL = 1024;
const ROWS = ['flats', 'loggias', 'office', 'grid', 'glass', 'tower', 'panels', 'canopy'];
/** A step of the land (city-data.js LAND), and how far out the streets are painted (scripts/bake-oriente.js has both too). */
const STEP = 250, COLS = 17, PAINT = 320, WATER = STREET - 5;

const V = (row, h) => 1 - (PAD + ROWS.indexOf(row) * (ROW * PX + PAD * 2) + (ROW - h) * PX) / TALL;
const PLAIN = 12 / TALL;   // (a white strip along the bottom, for what has a plain colour)

let mats = null;
function materials() {
  if (mats) return mats;
  const walls = Assets.canvasTex(SIDE * PX, function* (ctx, w, h) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
    for (const row of ROWS) { paint(ctx, row, w); yield; }
  }, { height: TALL });
  const streets = Assets.canvasTex(1024, function* (ctx, w) {
    const k = w / (PAINT * 2);
    ctx.fillStyle = '#6a665c'; ctx.fillRect(0, 0, w, w);
    ctx.setTransform(k, 0, 0, k, w / 2, w / 2); ctx.lineCap = ctx.lineJoin = 'round';
    const line = (at, n) => { ctx.beginPath(); for (let i = 0; i < n; i++) ctx.lineTo(at[i * 2], at[i * 2 + 1]); };
    each(GRASS, 0, (_, p) => { line(p, p.length / 2); ctx.fillStyle = '#56643b'; ctx.fill(); });
    yield;
    for (const [more, colour] of [[6, '#7f7a6e'], [0, '#434447'], [null, '#a5a49e']]) {
      each(ROADS, 1, ([wide], p) => {
        if (more === null && wide < 6) return;
        line(p, p.length / 2); ctx.strokeStyle = colour; ctx.lineWidth = more === null ? 0.35 : wide + more;
        ctx.setLineDash(more === null ? [3, 5] : []); ctx.stroke();
      });
      yield;
    }
  }, { clamp: true });
  mats = { walls: new THREE.MeshStandardMaterial({ map: walls, vertexColors: true, roughness: 0.7 }), streets: new THREE.MeshStandardMaterial({ map: streets, roughness: 0.95 }) };
  mats.walls.envMapIntensity = 0.5; mats.streets.envMapIntensity = 0.4;
  return mats;
}

/** Reads a baked list: `head` numbers, a count, then that many points; calls fn(head, points). */
function each(list, head, fn) {
  for (let i = 0; i < list.length;) { const n = list[i + head], at = i + head + 1; fn(list.slice(i, i + head), list.slice(at, at + n * 2)); i = at + n * 2; }
}

/** One row of the picture: four storeys of a kind of wall, white where the building's own colour goes. */
function paint(ctx, row, w) {
  const top = PAD + ROWS.indexOf(row) * (ROW * PX + PAD * 2), storey = STOREY * PX, seed = ROWS.indexOf(row) * 31;
  const rect = (fill, x, y, wide, tall) => { ctx.fillStyle = fill; ctx.fillRect(x, y, wide, tall); };
  // (glass: dark, a few panes lighter; the big sheets of it change slowly along the wall, as a reflection does)
  const pane = (x, f, blue) => { const r = Assets.hash(x, f, seed), l = blue ? 27 + r * 5 + Math.sin(x * 0.4 + f * 0.7) * 4 + (r > 0.93 ? 12 : 0) : 17 + r * r * 28; return `hsl(${blue ? 204 : 212} ${blue ? 24 : 16}% ${l}%)`; };
  ctx.save(); ctx.beginPath(); ctx.rect(0, top - PAD, w, ROW * PX + PAD * 2); ctx.clip();
  for (let f = -1; f < 5; f++) {
    const y = top + f * storey;
    if (row === 'panels') {
      // white panels, a band of louvres and one of windows
      for (let x = 0; x < w; x += 32) { const l = 236 + Assets.hash(x, f, seed) * 19; rect(`rgb(${l} ${l} ${l - 3})`, x, y, 32, storey); rect('#b9b9b4', x, y, 1, storey); }
      rect('#b4b4ae', 0, y, w, 1);
      if (f === 1) for (let k = 0; k < 4; k++) rect('#8a8b88', 0, y + 5 + k * 5, w, 2);
      if (f === 3) for (let x = 0; x < w; x += 16) rect(pane(x >> 4, f, true), x + 1, y + 6, 15, 18);
      continue;
    }
    if (row === 'canopy') { rect('#aab4b6', 0, y, w, storey); for (let x = 0; x < w; x += 16) rect('#e9ecec', x, y, 3, storey); continue; }
    if (row === 'office') rect('#c9ccce', 0, y + 9, w, 18);
    if (row === 'glass') rect('#7f8d95', 0, y, w, storey);
    if (row === 'tower') rect('#c4cdd1', 0, y + 8, w, 19);
    for (let x = 0, i = 0; x < w; i++) {
      if (row === 'flats') {
        // windows, and every third bay a balcony
        if (i % 3 === 2) { rect('#8d8a85', x + 3, y + 4, 26, 21); rect(pane(i, f), x + 7, y + 6, 18, 17); rect('#e9e8e4', x + 2, y + 17, 28, 7); x += 32; } else { rect('#d5d3ce', x + 7, y + 7, 14, 15); rect(pane(i, f), x + 8, y + 7, 12, 14); x += 32; }
      } else if (row === 'loggias') {
        // a balcony all along, the flats' dividing walls across it
        rect('#77746f', x, y + 4, 64, 15); for (const at of [5, 24, 43]) rect(pane(i + at, f), x + at, y + 6, 15, 13);
        rect('#efeeea', x, y + 4, 4, 23); rect('#dcdad5', x, y + 18, 64, 1); x += 64;
      } else if (row === 'office') { rect(pane(i, f, true), x + 1, y + 9, 15, 16); x += 16; } else if (row === 'grid') { rect('#cfcdc8', x + 4, y + 4, 24, 20); rect(pane(i, f, true), x + 5, y + 5, 23, 19); x += 32; } else if (row === 'glass') { rect(pane(i, f, true), x + 1, y + 1, 15, 19); rect('#46545c', x + 1, y + 21, 15, 5); x += 16; } else { rect(pane(i, f, true), x + 1, y + 9, 15, 15); if (i % 4 === 3) rect('#ffffff', x + 12, y, 6, storey); x += 16; }
    }
  }
  ctx.restore();
}

/** Height of the land over the street. */
function landAt(x, z) {
  const at = (i, j) => j < 0 ? 0 : LAND[Math.min(LAND.length / COLS - 1, j) * COLS + Math.max(0, Math.min(COLS - 1, i))];
  const u = x / STEP + (COLS - 1) / 2, v = z / STEP - 1, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j;
  return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t;
}

/** Triangles gathered into one geometry of the walls' picture. A point is [x, y, z]. */
function shape() {
  const pos = [], uv = [], index = [];
  return {
    add(points, uvs) { const i = pos.length / 3; points.forEach((p, k) => { pos.push(...p); uv.push(...(uvs ? uvs[k] : [0.5, PLAIN])); }); return i; },
    tri(...abc) { index.push(...abc); },
    /** Four corners, anticlockwise from outside. */
    quad(points, uvs) { const i = this.add(points, uvs); index.push(i, i + 1, i + 2, i, i + 2, i + 3); },
    done(B, tint) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(index); g.computeVertexNormals();
      B.vis(g, materials().walls, 0, 0, 0, { ...far, tint });
    }
  };
}

/** Gives a shape the picture's plain white, for a tint of its own. */
function plain(geo) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, PLAIN);
  return geo;
}

/**
 * A building: walls of one kind (null: plain) round an outline [x, z, x, z ...] from y0 up to `top`, a height or a
 * function of a corner, and a flat roof. The storeys are counted down from the top.
 */
function prism(B, p, y0, top, kind, tint, roof, start = 0) {
  const n = p.length / 2, at = (i) => [p[(i % n) * 2], p[(i % n) * 2 + 1]], up = typeof top === 'function' ? top : () => top, walls = shape(), cap = shape();
  let turn = 0;
  for (let i = 0; i < n; i++) { const a = at(i), b = at(i + 1); turn += a[0] * b[1] - b[0] * a[1]; }
  for (let i = 0, along = start; i < n; i++) {
    const [a, b] = turn > 0 ? [at(i + 1), at(i)] : [at(i), at(i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const face = (y, ya, yb) => walls.quad([[a[0], y, a[1]], [b[0], y, b[1]], [b[0], yb, b[1]], [a[0], ya, a[1]]],
      kind && [[along / SIDE, V(kind, ROW - ya + y)], [(along + L) / SIDE, V(kind, ROW - ya + y)], [(along + L) / SIDE, V(kind, ROW)], [along / SIDE, V(kind, ROW)]]);
    if (kind) for (let y = top; y > y0 + 0.01; y -= ROW) face(Math.max(y0, y - ROW), y, y); else face(y0, up(...a), up(...b));
    along += L;
  }
  const flat = Array.from({ length: n }, (_, i) => new THREE.Vector2(...at(i))), first = cap.add(flat.map((q) => [q.x, up(q.x, q.y), q.y]));
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(flat, [])) {
    const [u, v, w] = [flat[a], flat[b], flat[c]], back = (v.x - u.x) * (w.y - u.y) - (v.y - u.y) * (w.x - u.x) > 0;
    cap.tri(first + a, first + (back ? c : b), first + (back ? b : c));
  }
  walls.done(B, tint); cap.done(B, roof);
}

const PAINTS = [0xe4dfd4, 0xd9d1c0, 0xcac6bc, 0xddd0b6, 0xc7b199, 0xb8bdbf, 0xd4bb9f, 0xb98a68];
const ROOFS = [0x9b9791, 0x8b8a88, 0xa8a196, 0xa2674a];

function* blocks(B) {
  let count = 0;
  const list = [];
  each(BLOCKS, 3, (head, p) => list.push([head, p]));
  for (const [[kind, foot, top], p] of list) {
    const r = (k) => Assets.hash(p[0], p[1], 40 + k), x = p[0], z = p[1], ground = STREET + landAt(x, z), y0 = foot ? ground + foot : ground - 4, y1 = ground + top;
    const old = z > 60, tint = PAINTS[Math.floor(r(1) * (old ? 8 : 6))], roof = ROOFS[Math.floor(r(2) * (old ? 4 : 3))];
    if (kind === 4) tower(B, p, ground, y1);
    else if (kind === 5) vault(B, p, y1);
    else if (kind === 6) arena(B, p, ground, top);
    else {
      const look = [r(3) < 0.55 ? 'flats' : 'loggias', r(3) < 0.55 ? 'office' : 'grid', 'glass', 'panels'][kind];
      prism(B, p, y0, y1, look, kind === 2 ? 0xe4ecee : kind === 3 ? 0xd2cfc6 : tint, roof, Math.floor(r(4) * 16) * 4);
      if (top > 24) plant(B, p, y1, roof);
    }
    if (++count % 25 === 0) yield;
  }
}

/** The lift housing on a tall building's roof, in the middle of its outline. */
function plant(B, p, y, tint) {
  const xs = p.filter((_, i) => !(i % 2)), zs = p.filter((_, i) => i % 2), mid = (v) => v.reduce((s, q) => s + q, 0) / v.length, size = (v) => Math.min(9, (Math.max(...v) - Math.min(...v)) * 0.35);
  const [x, z, w, d] = [mid(xs), mid(zs), size(xs) / 2, size(zs) / 2];
  prism(B, [x - w, z - d, x + w, z - d, x + w, z + d, x - w, z + d], y, y + 3, null, tint, tint);
}

/** São Gabriel and São Rafael: a ship's plan, white ribs over blue glass, and a white sail on top, rising to the river. */
function tower(B, p, ground, y1) {
  const zs = p.filter((_, i) => i % 2), [z0, z1] = [Math.min(...zs), Math.max(...zs)], body = y1 - 17;
  prism(B, p, ground, body, 'tower', 0xffffff, 0xd8dcdd);
  prism(B, p, body, (x, z) => { const t = (z1 - z) / (z1 - z0); return body + 1.5 + 15.5 * t * t; }, null, 0xf4f5f4, 0xdfe3e4);
}

/** The mall's glass vault, along the whole building over its middle, with a glazed arch for a front towards the station. */
function vault(B, p, crown) {
  const xs = p.filter((_, i) => !(i % 2)), zs = p.filter((_, i) => i % 2), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), front = Math.max(...zs) + 0.6;
  const foot = STREET + 17, N = 12, s = shape(), at = (i) => { const a = Math.PI * i / N; return [(x0 + x1) / 2 - Math.cos(a) * (x1 - x0) / 2, foot + Math.sin(a) * (crown + 4 - foot)]; };
  for (let i = 0; i < N; i++) {
    const [a, b] = [at(i), at(i + 1)], [r0, r1] = [V('glass', i % 4 * STOREY), V('glass', (i % 4 + 1) * STOREY)], L = (front - z0) / SIDE;
    s.quad([[a[0], a[1], front], [b[0], b[1], front], [b[0], b[1], z0], [a[0], a[1], z0]], [[0, r0], [0, r1], [L, r1], [L, r0]]);
    // The front, a strip under each piece of the arch, cut where the picture's row ends
    for (let y = STREET; y < Math.max(a[1], b[1]); y += ROW) {
      const to = (q) => Math.max(y, Math.min(y + ROW, q[1])), uv = (q, h) => [q[0] / SIDE, V('glass', h - y)];
      s.quad([[a[0], y, front], [b[0], y, front], [b[0], to(b), front], [a[0], to(a), front]], [uv(a, y), uv(b, y), uv(b, to(b)), uv(a, to(a))]);
    }
  }
  s.done(B, 0xeaf3f5);
  // Its white rim
  const rim = shape();
  for (let i = 0; i < N; i++) {
    const [a, b] = [at(i), at(i + 1)], out = ([x, y]) => [(x - (x0 + x1) / 2) * 1.05 + (x0 + x1) / 2, y + 0.9];
    rim.quad([[a[0], a[1], front + 0.3], [b[0], b[1], front + 0.3], [...out(b), front + 0.3], [...out(a), front + 0.3]]);
  }
  rim.done(B, 0xf6f6f3);
}

/** The arena by the river: a low grey dome over its outline. */
function arena(B, p, ground, top) {
  const n = p.length / 2, xs = p.filter((_, i) => !(i % 2)), zs = p.filter((_, i) => i % 2), mx = (Math.min(...xs) + Math.max(...xs)) / 2, mz = (Math.min(...zs) + Math.max(...zs)) / 2, s = shape();
  const rings = [[1, 0], [1, 0.4], [0.86, 0.7], [0.55, 0.93], [0, 1]].map(([k, h]) => s.add(xs.map((x, i) => [mx + (x - mx) * k, ground + h * top, mz + (zs[i] - mz) * k])));
  const turn = xs.reduce((q, x, i) => q + x * zs[(i + 1) % n] - xs[(i + 1) % n] * zs[i], 0);
  for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < n; i++) {
    const [i0, i1] = turn > 0 ? [(i + 1) % n, i] : [i, (i + 1) % n], [a, b] = [rings[r], rings[r + 1]];
    s.tri(a + i0, a + i1, b + i1); s.tri(a + i0, b + i1, b + i0);
  }
  s.done(B, 0xb9bec0);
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
function ground(B, M) {
  B.vis(B.plane(PAINT * 2, PAINT * 2), materials().streets, 0, STREET, 0, far);
  const land = shape(), river = shape(), bank = shape(), END = 2300;
  const flat = (s, x0, z0, x1, z1, y) => s.quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]]);
  for (const e of [[-END, -PAINT], [PAINT, END]]) flat(land, e[0], -PAINT, e[1], 0, STREET);
  for (let i = 0; i + 3 < SHORE.length; i += 2) land.quad([[SHORE[i], STREET, -PAINT], [SHORE[i + 2], STREET, -PAINT], [SHORE[i + 2], STREET, SHORE[i + 3]], [SHORE[i], STREET, SHORE[i + 1]]]);
  flat(river, -END, -END, END, -360, WATER);
  // The land to the west, a grid with its first row at z = 0
  const rows = LAND.length / COLS + 1, x = (i) => (i - (COLS - 1) / 2) * STEP, points = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < COLS; i++) points.push([x(i), STREET + (j ? LAND[(j - 1) * COLS + i] : 0), j * STEP]);
  const first = land.add(points);
  for (let j = 0; j + 1 < rows; j++) for (let i = 0; i + 1 < COLS; i++) {
    if (!j && x(i) >= -STEP && x(i + 1) <= STEP) continue;
    const a = first + j * COLS + i, b = a + COLS;
    land.tri(a, b, b + 1); land.tri(a, b + 1, a + 1);
  }
  land.done(B, 0x6c7259); river.done(B, 0x6c8792);
  // The tracks' bank: [x, its middle, half its width], from the viaduct's ends to where the haze takes over
  for (const line of [[[-130, 9, 33], [-300, 10, 33], [-450, 18, 25], [-700, 50, 15], [-1100, 130, 12]], [[130, 9, 33], [300, 9, 32], [450, 19, 22], [700, 30, 11], [1100, 34, 10]]]) for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = line[0][0] > 0 ? [line[i], line[i + 1]] : [line[i + 1], line[i]], y = -0.12, low = STREET - 1, p = ([px, m, h], s, at) => [px, at, m + s * h];
    bank.quad([p(a, 1, y), p(b, 1, y), p(b, -1, y), p(a, -1, y)]);
    bank.quad([p(a, 1.08, low), p(b, 1.08, low), p(b, 1, y), p(a, 1, y)]); bank.quad([p(b, -1.08, low), p(a, -1.08, low), p(a, -1, y), p(b, -1, y)]);
  }
  bank.done(B, 0x6e6961);
  const crown = Assets.sphGeo(1, 8, 5);
  for (let i = 0; i < TREES.length; i += 2) {
    const [tx, tz] = [TREES[i], TREES[i + 1]], r = Assets.hash(tx, tz, 7), h = 6 + r * 4;
    B.vis(crown, M.grass, tx, STREET + landAt(tx, tz) + h * 0.62, tz, { ...far, sx: h * 0.36, sy: h * 0.42, sz: h * 0.36, ry: r * 6, tint: r > 0.5 ? 0x6f8a4c : 0x839a58 });
  }
}

export function* city(B) {
  ground(B, B.mats); yield;
  buses(B); yield;
  yield* blocks(B);
}
