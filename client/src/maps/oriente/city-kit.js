/**
 * What the parts of Lisbon round the station share: the one picture that holds every kind of wall (and the trees'
 * leaves), the painted streets, a builder of shapes that use the picture, and the height of the land.
 *
 * A wall's picture is white where the building's own colour goes. Awnings, plants and shopfronts are painted too: from
 * the station a real one is a few pixels, and paint doesn't shimmer. The streets have the shadows of the sun painted on
 * them, as nothing out there casts any.
 *
 * API: materials() -> { walls, streets }, V(row, h), shape(), prism(...), loft(shape, rings), beam(shape, a, b, w, h),
 *      sign(...), plain(geo),
 *      each(list, head, fn), landAt(x, z), box(p), far (options for B.vis); SIDE, STOREY, ROW, PLAIN, STEP, COLS, PAINT,
 *      WALKWAYS
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { BLOCKS, GRASS, LAND, ROADS, TREES } from './city-data.js';
import { AIRBUS, AURA } from './layout.js';

export const far = { cast: false, ao: false };
/** The picture: PX pixels a metre, SIDE metres across; a row is ROW metres of wall (four storeys), PAD pixels apart. */
const PX = 8, PAD = 8, TALL = 2048;
export const SIDE = 64, STOREY = 3.4, ROW = STOREY * 4;
/** A step of the land (city-data.js LAND), and how far out the streets are painted (scripts/bake-oriente.js has both too). */
export const STEP = 250, COLS = 17, PAINT = 320;
/** Where the two walkways from the station to the mall run (x), one at each side of its entrance. */
export const WALKWAYS = [-24.5, 21.5];

const H = Assets.hash;
const AWNINGS = ['#c4472f', '#2c7a5c', '#e0a030', '#356fae', '#d8cfba'], SHUTTERS = ['#3f7058', '#8c4a34', '#ece4d2', '#3f6f9a'];
const FLOWERS = ['#d0476a', '#e7c23e', '#e9e4da', '#c8452e'];

/** The rows, from the top of the picture. Each paints storey f with its top at pixel y (f from -1 to 4: over the edges), with a kit's tools. */
const WALLS = {
  /** Windows, and every third bay a balcony. */
  flats(f, y, { w, rect, pane, h, balcony }) {
    for (let x = 0, i = 0; x < w; x += 32, i++) {
      if (i % 3 === 2) { rect('#8d8a85', x + 3, y + 4, 26, 21); rect(pane(i, f), x + 7, y + 6, 18, 17); balcony(x + 3, y, 26, i, f, 4, 17); rect('#e9e8e4', x + 2, y + 17, 28, 7); continue; }
      rect('#d5d3ce', x + 7, y + 7, 14, 15); rect(pane(i, f), x + 8, y + 7, 12, 14);
      if (h(i, f, 1) < 0.45) rect(h(i, f, 2) < 0.3 ? SHUTTERS[i % 2] : '#ece4d2', x + 8, y + 7, 12, 3 + h(i, f, 3) * 9);
    }
  },
  /** A balcony all along, the flats' dividing walls across it. */
  loggias(f, y, { w, rect, pane, balcony }) {
    for (let x = 0, i = 0; x < w; x += 64, i++) {
      rect('#77746f', x, y + 4, 64, 15);
      [5, 24, 43].forEach((at, k) => { rect(pane(i + at, f), x + at, y + 6, 15, 13); balcony(x + at - 1, y, 18, i * 3 + k, f, 4, 18); });
      rect('#efeeea', x, y + 4, 4, 23); rect('#dcdad5', x, y + 18, 64, 1);
    }
  },
  /** The newer blocks by the river: glass all along behind fronts of coloured panels. */
  bands(f, y, { w, rect, pane, h, balcony }) {
    rect('#5b6066', 0, y + 4, w, 14);
    for (let x = 0, i = 0; x < w; x += 16, i++) {
      rect(pane(i, f, true), x + 1, y + 4, 14, 14); if (i % 4 === 1) balcony(x, y, 32, i, f, 4, 17);
      const k = h(i >> 1, f, 5); rect(k < 0.16 ? '#dd7f3c' : k < 0.32 ? '#3f9a96' : k < 0.42 ? '#e5bd48' : '#d7dedd', x, y + 17, 15.5, 7);
    }
  },
  /** The old streets: narrow houses side by side, each of its own colour, one of tiles; stone round the windows. */
  homes(f, y, { w, rect, pane, h, balcony }) {
    let x = 0;
    [[88, '#e2b35a'], [80, null], [96, '#e29a88'], [72, '#f0eadc'], [88, '#8fb6d8'], [88, '#cd7a55']].forEach(([wide, colour], j) => {
      rect(colour || '#d9e4ec', x, y, wide, STOREY * PX + 1);
      if (!colour) for (let a = 0; a < wide; a += 4) for (let b = 0; b < 28; b += 4) rect('#5b8cc0', x + a + (b % 8) / 4, y + b, 2, 2);
      if (f === 0) rect('#f3eee2', x, y, wide, 3);
      const n = Math.round(wide / 26), step = wide / n;
      for (let k = 0; k < n; k++) {
        const at = Math.round(x + step * (k + 0.5)) - 5, id = j * 5 + k;
        rect('#f3eee2', at - 2, y + 5, 14, 21); rect(pane(id, f), at, y + 7, 10, 17);
        if (j % 2) { rect(SHUTTERS[j >> 1], at - 2, y + 7, 4, 17); rect(SHUTTERS[j >> 1], at + 8, y + 7, 4, 17); } else if (h(id, f, 4) < 0.3) balcony(at - 2, y, 14, id, f, 6, 20);
        rect('#33383a', at - 3, y + 19, 16, 1); for (let q = 0; q < 8; q++) rect('#33383a', at - 3 + q * 2, y + 19, 0.7, 6);
      }
      rect('rgba(40,30,20,0.45)', x, y, 1, 28); x += wide;
    });
    if (x !== w) throw new Error('homes: the houses must fill the row');
  },
  /** A street floor 4.2 m high at the top of the row, and plain wall under it (sloping land). */
  shops(f, y, { w, rect, h }) {
    if (f) return;
    rect('#ffffff', 0, y - PAD, w, ROW * PX + PAD * 2);
    for (let x = 0, i = 0; x < w; x += 64, i++) {
      const c = AWNINGS[(i * 2 + 1) % 5], c2 = AWNINGS[(i * 3) % 4];
      rect('#2b2f33', x + 5, y + 4, 54, 29.6); rect('#c9a86a', x + 8, y + 17, 30, 10); rect('#4a5258', x + 42, y + 12, 14, 21.6);
      for (let k = 0; k < 5; k++) rect(h(i, k, 6) < 0.5 ? '#8a5a3c' : '#e6dcc4', x + 9 + k * 6, y + 21, 4, 9);
      rect(c2, x + 5, y + 2, 54, 6); for (let k = 0; k < 5; k++) rect('#f5f2ea', x + 18 + k * 5, y + 4, 3, 2.4);
      for (let k = 0; k < 9; k++) rect(k % 2 ? '#f1ece0' : c, x + 5 + k * 6, y + 9, 6, 7);
    }
  },
  office(f, y, { w, rect, pane }) { rect('#c9ccce', 0, y + 9, w, 18); for (let x = 0, i = 0; x < w; x += 16, i++) rect(pane(i, f, true), x + 1, y + 9, 15, 16); },
  grid(f, y, { w, rect, pane }) { for (let x = 0, i = 0; x < w; x += 32, i++) { rect('#cfcdc8', x + 4, y + 4, 24, 20); rect(pane(i, f, true), x + 5, y + 5, 23, 19); } },
  glass(f, y, { w, rect, pane }) { rect('#7f8d95', 0, y, w, STOREY * PX); for (let x = 0, i = 0; x < w; x += 16, i++) { rect(pane(i, f, true), x + 1, y + 1, 15, 19); rect('#46545c', x + 1, y + 21, 15, 5); } },
  /**
   * São Gabriel and São Rafael, from the end by the station (0 m) to the one by the river (64 m): both ends green glass,
   * then small windows in pale stone, and the flats' dark balconies with red strips between them.
   */
  tower(f, y, { rect, h }) {
    const tall = STOREY * PX + 1, green = (x) => `hsl(${170 + h(x, f, 1) * 8} ${36 + h(x, f, 3) * 8}% ${30 + h(x, f, 2) * 15}%)`;
    for (const at of [0, 440]) { rect('#c3dad4', at, y, 72, tall); for (let x = at; x < at + 72; x += 12) rect(green(x), x + 1, y + 1, 11, tall - 3); }
    rect('#c3dad4', 72, y, 24, tall); rect(green(72), 73, y + 2, 14, tall - 4); rect('#7d2f28', 88, y, 8, tall);
    for (const at of [108, 140, 172, 410]) for (const x of [at, at + 12]) { rect('#d6d5d0', x - 1, y + 7, 10, 12); rect(h(x, f, 4) < 0.3 ? '#8fb8b2' : '#2f4a4c', x, y + 8, 8, 10); }
    rect('#3a3f41', 200, y, 200, tall);
    for (let x = 200, i = 0; x < 400; x += 25, i++) { rect(green(x), x + 2, y + 9, 15, 17); rect(i % 2 ? '#8a352c' : '#d9dad6', x + 20, y, 4, tall); rect('#6f9d96', x, y + 19, 19, 6); }
    rect('#e6e8e4', 200, y, 200, 3.5);
  },
  /** The mall by the avenue: shop windows at the street, boards on the stone above. Its own height, 0 to 13.6 m; x + 67 is where. */
  mall(f, y, { w, rect, h, ctx }) {
    if (f) return;
    const Y = (up) => y + (ROW - up) * PX;
    rect('#f3f0e8', 0, y - PAD, w, ROW * PX + PAD * 2);
    for (let k = 0; k < 12; k++) rect('#d8d4ca', 0, Y(k * 1.2), w, 1);
    ['#1d6f66', '#24292c', '#7b1f52', '#1d6f66', '#24292c', '#9c2f25', '#24292c', '#1f4f7a'].forEach((c, i) => {
      const x = i * 64 + 5;
      rect('#24292c', x, Y(3.9), 54, 31.2); rect(c, x + 1, Y(3.1), 52, 23); rect(c, x + 1, Y(3.8), 52, 5); for (let k = 0; k < 6; k++) rect('#f5f2ea', x + 14 + k * 4.4, Y(3.7), 3, 3.4);
      for (let k = 0; k < 6; k++) rect(['#e9d9b0', '#d8674a', '#eef0ec', '#3b4247'][Math.floor(h(i, k, 1) * 4)], x + 4 + k * 8, Y(1.2 + h(i, k, 2) * 1.1), 5, 13);
    });
    [[1, 9.2, 6.8, 12.4, '#24292c', '#f4f2ec', 'CINEMA'], [11.2, 7.6, 7.6, 11.6, '#c4302b', '#ffffff', 'MODA'], [47.6, 7, 7.6, 11.6, '#efb72c', '#24292c', 'SALDOS'], [55.5, 7.5, 6.8, 12.4, '#1d7f78', '#ffffff', 'LIVROS']].forEach(([x, wide, low, top, c, ink, word], i) => {
      rect(c, x * PX, Y(top), wide * PX, (top - low) * PX); letters(ctx, word, (x + 0.8) * PX, Y((top + low) / 2), (wide - 1.6) * PX, 15, ink, 'bold');
      if (i % 3 === 0) for (let k = 0; k < 7; k++) rect(['#d8492f', '#efb72c', '#e9e4da'][k % 3], (x + 0.8) * PX + k * 8, Y(low + 0.9), 5, 3);
    });
  },
  /** Three walls side by side: the mall's green glass, Vodafone's silver louvres, and pale stone. */
  sheets(f, y, { rect, h }) {
    const tall = STOREY * PX + 1;
    rect('#93bcb0', 0, y, 192, tall);
    for (let x = 0; x < 192; x += 16) rect(`hsl(${163 + h(x, f, 1) * 8} 42% ${22 + Math.sin((x + f * 40) * 0.065) * 5 + h(x, f, 2) * 6}%)`, x + 1, y, 14.5, tall);
    rect('#4f8a7b', 0, y, 192, 1); 
    rect('#6d777d', 192, y, 192, tall);
    for (let k = 0; k < 3; k++) for (let x = 192 - k * 3; x < 384; x += 10) { const l = 168 + h(x, f * 3 + k, 3) * 70; rect(`rgb(${l} ${l + 3} ${l + 6})`, Math.max(192, x), y + 2 + k * 6, Math.min(9, 384 - x), 4.6); }
    rect('#f3efe6', 384, y, 128, tall); for (const k of [0, 13.6]) rect('#d9d4c8', 384, y + k, 128, 1); for (let x = 384 + (f & 1) * 16; x < 512; x += 32) rect('#dfdace', x, y, 1, tall);
  },
  /** Four walls side by side: the Tivoli's small windows, the Moxy's scattered ones, the K-Tower's fins, the Mythos's black boxes. */
  named(f, y, { rect, h }) {
    const tall = STOREY * PX + 1;
    rect('#eceef0', 0, y, 128, tall); rect('#d3d6d8', 0, y, 128, 1); for (let x = 7; x < 128; x += 25.6) { rect('#ffffff', x, y + 7, 13, 14); rect(h(x, f, 1) < 0.2 ? '#6f7d86' : '#2a3036', x + 2, y + 9, 9, 10); }
    rect('#f4f4f1', 128, y, 128, tall); for (let x = 128, i = 0; x < 256; x += 16, i++) { rect('#d2d3d1', x, y, 1, tall); if ((i + f) % 2) rect(h(i, f, 2) < 0.25 ? '#66747c' : '#23292e', x + 4, y + 4 + h(i, f, 3) * 5, 9, 17); } rect('#d2d3d1', 128, y, 128, 1);
    rect('#2c3236', 256, y, 128, tall); rect('#58707a', 256, y + 5, 128, 14); for (let x = 257, i = 0; x < 384; x += 8, i++) rect('#eef0ee', x, y, 3 + (i * 5 % 3) * 0.7, tall);
    rect('#1d1f22', 384, y, 128, tall); rect('#2b2e32', 384, y, 128, 1); for (let x = 384; x < 512; x += 16) rect('#2b2e32', x, y, 1, tall);
    if (f === 1 || f === 2) { rect('#eceeec', 408, y, 62, tall); for (let k = 0; k < 4; k++) rect('#5b7079', 412 + k * 14, y + (f === 1 ? 5 : 0), 12, tall - 7); }
    else rect('#6d818a', 484, y + 6, 16, 14);
  },
  /** White panels, a band of louvres and one of windows. */
  panels(f, y, { w, rect, pane, h }) {
    const storey = STOREY * PX;
    for (let x = 0; x < w; x += 32) { const l = 236 + h(x, f, 0) * 19; rect(`rgb(${l} ${l} ${l - 3})`, x, y, 32, storey); rect('#b9b9b4', x, y, 1, storey); }
    rect('#b4b4ae', 0, y, w, 1);
    if (f === 1) for (let k = 0; k < 4; k++) rect('#8a8b88', 0, y + 5 + k * 5, w, 2);
    if (f === 3) for (let x = 0; x < w; x += 16) rect(pane(x >> 4, f, true), x + 1, y + 6, 15, 18);
  },
  canopy(f, y, { w, rect }) { rect('#aab4b6', 0, y, w, STOREY * PX); for (let x = 0; x < w; x += 16) rect('#e9ecec', x, y, 3, STOREY * PX); },
  /** The buildings' names, SIGNS, on the colour of the wall they hang on. */
  signs(f, y, { ctx, rect }) {
    if (f) return;
    rect('#f3f0e8', 0, y - PAD, 512, ROW * PX + PAD * 2);
    for (const [x, at, wide, tall, word, ink, font] of Object.values(SIGNS)) letters(ctx, word, x + 8, y + at + tall / 2, wide - 16, tall * 0.92, ink, font);
  },
  /** Leaves, in greys for a tree's own green. */
  leaves(f, y, { w, ctx, h }) {
    if (f) return;
    ctx.fillStyle = '#a9a9a9'; ctx.fillRect(0, y - PAD, w, ROW * PX + PAD * 2);
    for (let i = 0; i < 620; i++) {
      const k = h(i, 1, 0), l = Math.round(84 + h(i, 2, 0) * 171), x = k * w, r = 2.5 + h(i, 4, 0) * 5;
      ctx.fillStyle = `rgb(${l} ${l} ${l})`;
      for (const at of [x - w, x, x + w]) { ctx.beginPath(); ctx.arc(at, y - PAD + h(i, 3, 0) * (ROW * PX + PAD * 2), r, 0, 7); ctx.fill(); }
    }
  }
};
/** Parts of a row with a wall of their own: row, from (m), wide (m). */
const PARTS = { green: ['sheets', 0, 24], louvres: ['sheets', 24, 24], stone: ['sheets', 48, 16], hotel: ['named', 0, 16], moxy: ['named', 16, 16], fins: ['named', 32, 16], black: ['named', 48, 16] };
/** x, y, wide and high in the picture's row, what it says, its colour, its letters: plain ones, nobody's logo. */
const SIGNS = { mall: [0, 0, 512, 48, 'VASCO DA GAMA', '#4c5257', 'serif'], tivoli: [0, 56, 250, 50, 'TIVOLI', '#2a2c30', 'serif'], vodafone: [262, 56, 250, 50, 'vodafone', '#d3211c', 'bold'] };
/** A word spread over `w` pixels round height y, whatever width its font turns out to have. */
function letters(ctx, word, x, y, w, size, ink, font) {
  ctx.font = `${font === 'bold' ? 'bold ' : ''}${size}px ${font === 'serif' ? 'Georgia, "Times New Roman", serif' : 'Arial, Helvetica, sans-serif'}`; ctx.fillStyle = ink; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const wide = [...word].map((c) => ctx.measureText(c).width), sum = wide.reduce((s, q) => s + q, 0), k = Math.min(1, w * 0.96 / sum), gap = Math.min(size * 0.35, (w - sum * k) / (word.length - 1));
  let at = x + (w - sum * k - gap * (word.length - 1)) / 2;
  [...word].forEach((c, i) => { ctx.fillText(c, at, y, wide[i] * k + 1); at += wide[i] * k + gap; });
}
const ROWS = Object.keys(WALLS);
const topOf = (row) => PAD + ROWS.indexOf(row) * (ROW * PX + PAD * 2);
/** The picture's v at h metres up a row. */
export const V = (row, h) => 1 - (topOf(row) + (ROW - h) * PX) / TALL;
export const PLAIN = 12 / TALL;   // (a white strip along the bottom, for what has a plain colour)

/** One row of the picture. */
function paint(ctx, row, w) {
  const top = topOf(row), seed = ROWS.indexOf(row) * 31, h = (i, f, k) => H(i * 7 + k, f, seed + k);
  const rect = (fill, x, y, wide, tall) => { ctx.fillStyle = fill; ctx.fillRect(x, y, wide, tall); };
  // (glass: dark, a few panes lighter; the big sheets of it change slowly along the wall, as a reflection does)
  const pane = (x, f, blue) => { const r = H(x, f, seed), l = blue ? 28 + r * 5 + Math.sin(x * 0.4 + f * 0.7) * 4 + (r > 0.93 ? 12 : 0) : 17 + r * r * 28; return `hsl(${blue ? 203 : 212} ${blue ? 34 : 18}% ${l}%)`; };
  // What people put on a balcony: an awning over it, plants or washing on its rail
  const balcony = (x, y, wide, i, f, over, rail) => {
    const k = h(i, f, 11);
    if (k < 0.3) { rect(AWNINGS[Math.floor(h(i, f, 12) * 5)], x, y + over, wide, 6); rect('rgba(0,0,0,0.25)', x, y + over + 5, wide, 2); }
    if (k > 0.2 && k < 0.6) for (let q = 0; q < wide - 1; q += 2) { rect(q % 6 ? '#4d7a3a' : FLOWERS[i & 3], x + q, y + rail - 2 - h(q, i, 13) * 2, 2, 3.5); }
    if (k > 0.86) for (let q = 0; q < 4; q++) rect(['#f4f1ea', '#4f86b8', '#d65a48', '#eccb5a'][(q + i) & 3], x + 2 + q * 5, y + rail + 1, 4, 5);
  };
  ctx.save(); ctx.beginPath(); ctx.rect(0, top - PAD, w, ROW * PX + PAD * 2); ctx.clip();
  for (let f = -1; f < 5; f++) WALLS[row](f, top + f * STOREY * PX, { w, ctx, rect, pane, h, balcony });
  ctx.restore();
}

/** Reads a baked list: `head` numbers, a count, then that many points; calls fn(head, points). */
export function each(list, head, fn) {
  for (let i = 0; i < list.length;) { const n = list[i + head], at = i + head + 1; fn(list.slice(i, i + head), list.slice(at, at + n * 2)); i = at + n * 2; }
}
/** [x0, x1, z0, z1] of an outline [x, z, x, z ...]. */
export function box(p) {
  const xs = p.filter((_, i) => !(i % 2)), zs = p.filter((_, i) => i % 2);
  return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
}

/** The streets, the squares and the lawns, `k` pixels a metre with the station in the middle. */
function* streets(ctx, k, w) {
  ctx.fillStyle = '#8f8674'; ctx.fillRect(0, 0, w, w);
  ctx.setTransform(k, 0, 0, k, w / 2, w / 2); ctx.lineCap = ctx.lineJoin = 'round';
  const line = (at) => { ctx.beginPath(); for (let i = 0; i < at.length; i += 2) ctx.lineTo(at[i], at[i + 1]); };
  each(GRASS, 0, (_, p) => { line(p); ctx.fillStyle = '#5c7d34'; ctx.fill(); });
  yield;
  for (const [more, colour] of [[6, '#a89e8b'], [0, '#46484c'], [null, '#c9c8bf']]) {
    each(ROADS, 1, ([wide], p) => {
      if (more === null && wide < 6) return;
      line(p); ctx.strokeStyle = colour; ctx.lineWidth = more === null ? 0.4 : wide + more;
      ctx.setLineDash(more === null ? [3, 5] : []); ctx.stroke();
    });
    yield;
  }
  ctx.setLineDash([]);
  // The square between the station and the avenue: pale squares of paving with dark lines, over the car park really there
  ctx.save(); ctx.beginPath(); ctx.rect(-73, -80, 146, 58); ctx.clip();
  for (let x = -73; x < 73; x += 6) for (let z = -80; z < -22; z += 6) { ctx.fillStyle = (x + z + 153) / 6 % 2 ? '#b9b0a0' : '#aca392'; ctx.fillRect(x, z, 6, 6); ctx.fillStyle = '#5c5850'; ctx.fillRect(x, z, 6, 0.9); ctx.fillRect(x, z, 0.9, 6); }
  ctx.restore();
  // The avenue: a green strip down its middle, a red lane for bicycles, crossings
  for (const [x0, x1] of [[-300, -124], [-74, -8], [8, 72], [124, 300]]) { ctx.fillStyle = '#5f8436'; ctx.fillRect(x0, -98.9, x1 - x0, 2.4); }
  for (const [x0, x1, z] of [[-73, 73, -81.9], [126, 320, -114.4], [-320, -124, -114.4]]) { ctx.fillStyle = '#a8472f'; ctx.fillRect(x0, z, x1 - x0, 1.9); }
  ctx.fillStyle = '#e6e4dc';
  for (const x of [0, -60, 58, 150, -165]) for (let z = -106; z < -88; z += 2.4) if (z < -99.5 || z > -96.5) ctx.fillRect(x - 2.4, z, 4.8, 1.2);
  yield;
  // The shadows: what is under each edge's way along the ground (every piece turned the same way, to fill as one)
  const path = new Path2D(), S = [-0.525, -0.54];
  const piece = (q) => { let a = 0; q.forEach((p, i) => { const r = q[(i + 1) % q.length]; a += p[0] * r[1] - r[0] * p[1]; }); if (a < 0) q.reverse(); q.forEach((p, i) => (i ? path.lineTo(...p) : path.moveTo(...p))); path.closePath(); };
  const shade = (points, top) => {
    const moved = points.map(([x, z]) => [x + S[0] * top, z + S[1] * top]);
    piece([...points]); piece([...moved]); points.forEach((p, i) => { const j = (i + 1) % points.length; piece([p, points[j], moved[j], moved[i]]); });
  };
  each(BLOCKS, 3, ([, , top], p) => { if (Math.hypot(p[0], p[1]) < PAINT * 1.5) shade(pairs(p), top); });
  shade(AIRBUS.outline, AIRBUS.corner.top); shade(AIRBUS.tower.outline, AIRBUS.tower.top); shade(AURA.outline, AURA.main);
  shade([[-150, -34], [150, -34], [150, 46], [-150, 46]], 9);
  for (const x of WALKWAYS) shade([[x - 2.2, -34], [x + 2.2, -34], [x + 2.2, -115], [x - 2.2, -115]], 5.2);
  for (let i = 0; i < TREES.length; i += 2) path.addPath(round(TREES[i] - 3, TREES[i + 1] - 3, 3.2));
  ctx.fillStyle = 'rgba(24,30,48,0.46)'; ctx.fill(path);
}
const pairs = (p) => Array.from({ length: p.length / 2 }, (_, i) => [p[i * 2], p[i * 2 + 1]]);
const round = (x, z, r) => { const p = new Path2D(); p.arc(x, z, r, 0, 7); return p; };

let mats = null;
export function materials() {
  if (mats) return mats;
  const walls = Assets.canvasTex(SIDE * PX, function* (ctx, w, h) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
    for (const row of ROWS) { paint(ctx, row, w); yield; }
  }, { height: TALL });
  const ground = Assets.canvasTex(1024, (ctx, w) => streets(ctx, w / (PAINT * 2), w), { clamp: true });
  mats = { walls: new THREE.MeshStandardMaterial({ map: walls, vertexColors: true, roughness: 0.7 }), streets: new THREE.MeshStandardMaterial({ map: ground, roughness: 0.95 }) };
  mats.walls.envMapIntensity = 0.5; mats.streets.envMapIntensity = 0.4;
  return mats;
}

/** Height of the land over the street. */
export function landAt(x, z) {
  const at = (i, j) => j < 0 ? 0 : LAND[Math.min(LAND.length / COLS - 1, j) * COLS + Math.max(0, Math.min(COLS - 1, i))];
  const u = x / STEP + (COLS - 1) / 2, v = z / STEP - 1, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j;
  return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t;
}

/** Triangles gathered into one geometry of the walls' picture. A point is [x, y, z]. */
export function shape() {
  const pos = [], uv = [], index = [];
  let shade = null;
  return {
    /** How light each point is, 0 to 1 (all of them, in the order they were added). */
    shades(list) { shade = list; },
    add(points, uvs) { const i = pos.length / 3; points.forEach((p, k) => { pos.push(...p); uv.push(...(uvs ? uvs[k] : [0.5, PLAIN])); }); return i; },
    tri(...abc) { index.push(...abc); },
    /** Three or four corners, anticlockwise from outside. */
    quad(points, uvs) { const i = this.add(points, uvs); index.push(i, i + 1, i + 2); if (points.length > 3) index.push(i, i + 2, i + 3); },
    done(B, tint, x = 0, y = 0, z = 0, o = {}) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      if (shade) g.setAttribute('bakedShade', new THREE.Float32BufferAttribute(shade, 1));
      g.setIndex(index); g.computeVertexNormals();
      B.vis(g, materials().walls, x, y, z, { ...far, ...o, tint });
    }
  };
}

/** Gives a shape the picture's plain white, for a tint of its own. */
export function plain(geo) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, PLAIN);
  return geo;
}

/**
 * A building: walls round an outline [x, z, x, z ...] from y0 up to `top`, a height or a function of a corner, and a flat
 * roof (null: none). The storeys are counted down from the top. `kind` is a row of the picture or one of its PARTS, null
 * for plain walls, { row, at(x, z), high } for a place of its own in a row (metres along, and how far up it the walls end),
 * or a function giving any of these for a wall, from the way it faces and its two corners.
 */
export function prism(B, p, y0, top, kind, tint, roof, start = 0) {
  const n = p.length / 2, at = (i) => [p[(i % n) * 2], p[(i % n) * 2 + 1]], up = typeof top === 'function' ? top : () => top, walls = shape(), cap = shape();
  let turn = 0;
  for (let i = 0; i < n; i++) { const a = at(i), b = at(i + 1); turn += a[0] * b[1] - b[0] * a[1]; }
  for (let i = 0, along = start; i < n; i++) {
    const [a, b] = turn > 0 ? [at(i + 1), at(i)] : [at(i), at(i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
    let look = typeof kind === 'function' ? kind(-dz / L, dx / L, a, b) : kind;
    if (!look) { walls.quad([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], up(...b), b[1]], [a[0], up(...a), a[1]]]); continue; }
    if (typeof look === 'string') look = { row: look };
    const part = PARTS[look.row], row = part ? part[0] : look.row, step = part ? part[2] : L, high = look.high || ROW;
    for (let y = top; y > y0 + 0.01; y -= high) for (let s = 0; s < L - 0.01; s += step) {
      const low = Math.max(y0, y - high), e = Math.min(L, s + step), q = (d) => [a[0] + dx * d / L, a[1] + dz * d / L], [c, d] = [q(s), q(e)], v0 = V(row, high - y + low), v1 = V(row, high);
      const [u0, u1] = (look.at ? [look.at(...a), look.at(...b)] : part ? [part[1] + 0.06, part[1] + e - s - 0.06] : [along, along + L]).map((m) => m / SIDE);
      walls.quad([[c[0], low, c[1]], [d[0], low, d[1]], [d[0], y, d[1]], [c[0], y, c[1]]], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
    }
    along += L;
  }
  walls.done(B, tint);
  if (roof === null) return;
  const flat = Array.from({ length: n }, (_, i) => new THREE.Vector2(...at(i))), first = cap.add(flat.map((q) => [q.x, up(q.x, q.y), q.y]));
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(flat, [])) {
    const [u, v, w] = [flat[a], flat[b], flat[c]], back = (v.x - u.x) * (w.y - u.y) - (v.y - u.y) * (w.x - u.x) > 0;
    cap.tri(first + a, first + (back ? c : b), first + (back ? b : c));
  }
  cap.done(B, roof);
}

/** Adds a skin over rings of points [x, y, z], from the lowest up: all with as many, their outside on the right going round. */
export function loft(s, rings) {
  const n = rings[0].length, at = rings.map((r) => s.add(r));
  for (let k = 0; k + 1 < at.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, [a, b] = [at[k], at[k + 1]]; s.tri(a + i, a + j, b + j); s.tri(a + i, b + j, b + i); }
}

/** Adds a bar from a to b ([x, y, z]), w wide and h high, open at its ends. */
export function beam(s, a, b, w, h = w) {
  const [A, C] = [new THREE.Vector3(...a), new THREE.Vector3(...b)], d = C.clone().sub(A).normalize(), side = new THREE.Vector3(-d.z, 0, d.x);
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  side.normalize(); const n = side.clone().cross(d);
  const ends = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => { const o = side.clone().multiplyScalar(i * w / 2).addScaledVector(n, j * h / 2); return [A.clone().add(o).toArray(), C.clone().add(o).toArray()]; });
  for (let i = 0; i < 4; i++) { const p = ends[i], q = ends[(i + 1) % 4]; s.quad([p[0], p[1], q[1], q[0]]); }
}

/** One of SIGNS, w wide in the middle of a wall from a to b ([x, z], left to right seen from outside), its foot at y. */
export function sign(B, name, a, b, w, y, tint) {
  const [x, at, wide, tall] = SIGNS[name], L = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], s = shape(), u = (k) => k / (SIDE * PX), v = (k) => V('signs', ROW - k / PX);
  const q = (k) => [(a[0] + b[0]) / 2 + d[0] * k - d[1] * 0.15, (a[1] + b[1]) / 2 + d[1] * k + d[0] * 0.15], [l, r] = [q(-w / 2), q(w / 2)], h = w * tall / wide;
  s.quad([[l[0], y, l[1]], [r[0], y, r[1]], [r[0], y + h, r[1]], [l[0], y + h, l[1]]], [[u(x), v(at + tall)], [u(x + wide), v(at + tall)], [u(x + wide), v(at)], [u(x), v(at)]]);
  s.done(B, tint);
}
