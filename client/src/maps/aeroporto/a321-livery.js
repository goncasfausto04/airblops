/**
 * The A321neos' paint: TAP, Lufthansa, easyJet, Iberia and Azul, drawn by hand after photographs of
 * real A321neos (approximations in the canvas' shapes and the machine's fonts, not traced artwork).
 *
 * Four canvases a livery: the body, the fin, the sharklets and the nacelles. Everything is placed in
 * metres: d aft of the nose's tip, y above the ground (a321-shape.js).
 *   body(p)      once a side. p.poly(colour, [[d, y], ...]) fills a shape seen from the side (points
 *                above the crown or under the keel run to the centre line); p.at(d, y, fn(ctx)) draws
 *                upright at a point, in centimetres; p.side +1 is the right side (the nose to the
 *                viewer's right), -1 the left
 *   fin(f)       once a side: f.poly, f.at as above
 *   sharklet(s)  the outer face (s.inner false) and the inner one: s.poly
 *   nacelle      { bg, art(ctx) } (art upright on both sides, in centimetres)
 * Lettering goes through word(), which stretches whatever font the machine has to the real title's
 * width and cap height. Emblems that face forward take p.side; text never mirrors.
 *
 * API: LIVERIES, materials(id), finUV, sharkletUV, wingUV
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { angleAt, DOORS, ENGINE, LEN, NOSE, section, WINDOWS } from './a321-shape.js';

const SANS = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif';
const COOPER = '900 100px "Cooper Black", "Cooper Std", Georgia, "DejaVu Serif", "Times New Roman", serif';
const WHITE = '#e6e8ea';

// ---------------------------------------------------------------------------
// Drawing helpers
// ---------------------------------------------------------------------------
/** Text centred on (0, 0): w wide with capitals `cap` high, whatever the font's own proportions. */
function word(ctx, text, { w, cap, color, font = `bold 100px ${SANS}`, fat = 0 }) {
  ctx.save();
  ctx.font = font; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const parts = Array.isArray(text) ? text : [[text, color]];
  const width = ctx.measureText(parts.map(([s]) => s).join('')).width, H = ctx.measureText('H').actualBoundingBoxAscent || 72;
  ctx.scale(w / width, cap / H); ctx.translate(-width / 2, H / 2);
  let before = '';
  parts.forEach(([s, c]) => {
    const x = ctx.measureText(before).width;
    ctx.fillStyle = ctx.strokeStyle = c; ctx.lineJoin = 'round';
    if (fat) { ctx.lineWidth = fat; ctx.strokeText(s, x, 0); }
    ctx.fillText(s, x, 0);
    before += s;
  });
  ctx.restore();
}

/** A smooth line through points (Catmull-Rom), as points. */
function curve(pts, n = 8) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], e = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + e[j]) * t3)));
    }
  }
  return [...out, pts[pts.length - 1]];
}

/** The outline with a point at least every `step` metres (the body's canvas bends straight lines). */
function dense(pts, step = 0.12) {
  const out = [];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / step));
    for (let k = 0; k < n; k++) out.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
  });
  return out;
}

function fillPath(ctx, color, pts) {
  ctx.fillStyle = color; ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath(); ctx.fill();
}

/** A flag w cm wide, its stripes [colour, share], across or down. */
function flag(ctx, x, y, w, stripes, across = true) {
  const h = w * 0.66; let at = 0;
  stripes.forEach(([c, s]) => {
    ctx.fillStyle = c;
    if (across) ctx.fillRect(x - w / 2, y - h / 2 + at * h, w, s * h + 0.5); else ctx.fillRect(x - w / 2 + at * w, y - h / 2, s * w + 0.5, h);
    at += s;
  });
}
const FLAGS = {
  pt: (c, x, y, w) => { flag(c, x, y, w, [['#0a6a38', 0.4], ['#d3222a', 0.6]], false); c.fillStyle = '#f4d93a'; c.beginPath(); c.arc(x - w * 0.1, y, w * 0.13, 0, 7); c.fill(); },
  de: (c, x, y, w) => flag(c, x, y, w, [['#16181a', 1 / 3], ['#d01f26', 1 / 3], ['#f5c400', 1 / 3]]),
  eu: (c, x, y, w) => { flag(c, x, y, w, [['#123a96', 1]]); c.strokeStyle = '#f2cf1d'; c.lineWidth = w * 0.06; c.setLineDash([w * 0.06, w * 0.06]); c.beginPath(); c.arc(x, y, w * 0.2, 0, 7); c.stroke(); c.setLineDash([]); },
  es: (c, x, y, w) => flag(c, x, y, w, [['#c3122a', 0.25], ['#f6c21a', 0.5], ['#c3122a', 0.25]]),
  br: (c, x, y, w) => { flag(c, x, y, w, [['#128a42', 1]]); fillPath(c, '#f8d520', [[x - w * 0.4, y], [x, y - w * 0.26], [x + w * 0.4, y], [x, y + w * 0.26]]); c.fillStyle = '#1d3a8a'; c.beginPath(); c.arc(x, y, w * 0.14, 0, 7); c.fill(); }
};

/** The alliance badge by the front door: five small darts in a ring. */
function starBadge(ctx, r, color) {
  for (let i = 0; i < 5; i++) {
    ctx.save(); ctx.rotate((i * Math.PI * 2) / 5);
    fillPath(ctx, color, [[0, -r], [r * 0.34, -r * 0.42], [0, -r * 0.55], [-r * 0.34, -r * 0.42]]);
    ctx.restore();
  }
}

/** Lufthansa's crane in its ring, r the ring's radius, flying toward dir (+1 right). */
function crane(ctx, r, color, dir) {
  ctx.save(); ctx.scale(dir * r, r);
  ctx.strokeStyle = color; ctx.lineWidth = 0.075; ctx.beginPath(); ctx.arc(0, 0, 0.96, 0, Math.PI * 2); ctx.stroke();
  fillPath(ctx, color, [
    [-0.84, -0.24], [-0.26, -0.25], [-0.19, -0.1], [-0.08, 0.03], [0.1, 0.06], [0.28, -0.01], [0.62, -0.19], [0.8, -0.25], [0.83, -0.18], [0.66, -0.1],   // feathers, back, neck, beak
    [0.3, 0.12], [-0.04, 0.29], [-0.3, 0.38], [-0.56, 0.42], [-0.58, 0.35], [-0.38, 0.31], [-0.2, 0.23], [-0.1, 0.13], [-0.18, 0.06], [-0.34, 0.03],       // breast, legs, under the wing
    [-0.64, 0.04], [-0.67, -0.02], [-0.42, -0.03], [-0.42, -0.06], [-0.72, -0.07], [-0.75, -0.12], [-0.45, -0.11], [-0.45, -0.14], [-0.78, -0.16]          // the feathers' gaps
  ]);
  fillPath(ctx, color, [[0.2, -0.04], [0.47, -0.16], [0.5, -0.12], [0.26, 0.0]]);
  ctx.restore();
}

/** Azul's map of Brazil in coloured blocks, h tall, centred (it reads the same way on both sides). */
const BLOCKS = [
  [13, 35, 70, 95, '#2fb0e0'], [82, 38, 65, 95, '#2b57b8'], [46, 0, 28, 55, '#2fa84a'], [110, 0, 22, 50, '#8cc63f'], [145, 50, 32, 70, '#5cc5e8'], [148, 95, 60, 42, '#f2c53a'],
  [178, 65, 28, 45, '#f2a13a'], [205, 85, 20, 18, '#a53a7a'], [196, 125, 26, 28, '#8fe0e8'], [120, 97, 28, 75, '#63cfae'], [0, 127, 42, 30, '#f6d52e'], [42, 133, 32, 45, '#6bbf4a'],
  [72, 130, 50, 85, '#6fd3ec'], [148, 140, 48, 50, '#1fb5ad'], [196, 155, 14, 12, '#d8262c'], [123, 172, 30, 50, '#2f78c9'], [180, 185, 14, 70, '#5cc5e8'], [84, 213, 38, 70, '#8a2b63'],
  [122, 238, 42, 42, '#d8262c'], [140, 187, 42, 72, '#f4a63c'], [108, 265, 35, 30, '#1f9aa5'], [110, 292, 28, 28, '#3f86d6'], [94, 310, 32, 50, '#ef5a24']
];
function brazil(ctx, h) {
  const k = h / 360;
  BLOCKS.forEach(([x, y, w, t, c]) => { ctx.fillStyle = c; ctx.fillRect((x - 112) * k * 1.3, (y - 180) * k, w * k * 1.3 + 0.5, t * k + 0.5); });
}

/** Iberia's small emblem: a yellow and a red feather, r across. */
function feather(ctx, r) {
  fillPath(ctx, '#f2a900', curve([[-0.1 * r, -0.12 * r], [0.12 * r, -0.36 * r], [0.5 * r, -0.45 * r]]).concat(curve([[0.5 * r, -0.45 * r], [0.38 * r, -0.2 * r], [-0.1 * r, -0.12 * r]])));
  fillPath(ctx, IB.red, curve([[-0.5 * r, 0.35 * r], [-0.15 * r, 0], [0.4 * r, -0.12 * r]]).concat(curve([[0.4 * r, -0.12 * r], [0.2 * r, 0.25 * r], [-0.5 * r, 0.35 * r]])));
}

// ---------------------------------------------------------------------------
// The liveries
// ---------------------------------------------------------------------------
const TAP = { light: '#86bd2c', dark: '#1c8529', red: '#c20c1c', deep: '#7d0914', ink: '#3b3f43' };
const LH = '#04113a', EZY = '#fa5000', IB = { red: '#bd0a28', yellow: '#f2a900' }, AZ = { navy: '#0a1c3a', blue: '#1f62d6', yellow: '#e9c81d', green: '#1c8a3c' };
/** The paint over the whole rear fuselage: its front edge (top to keel) and its back edge (keel to top). */
const rear = (front, back) => [...curve(front), ...curve(back)];
const registration = (p, d, y, text, flags = []) => p.at(d, y, (c) => {
  word(c, text, { w: 130, cap: 24, color: '#24282c' });
  flags.forEach((f, i) => f(c, p.side * -(92 + i * 44), 0, 34));
});

export const LIVERIES = {
  /** No airline's: the wrecks in the menu's hangar (white, a navy tail with two bars). */
  works: {
    doors: 'classic',
    body(p) {
      p.poly('#14264d', rear([[33.4, 6.2], [34.6, 4.6], [36.4, 1.6]], [[44.6, 1.6], [44.6, 6.2]]));
      p.at(9.6, 5.16, (c) => word(c, 'A321neo', { w: 420, cap: 62, color: '#14264d', font: `900 100px "Arial Black", ${SANS}` }));
    },
    fin(f) {
      f.poly('#14264d', f.all);
      f.poly('#2f6fb8', [[38.2, 5.4], [40.4, 5.4], [44, 9.6], [44, 11.4]]);
      f.poly('#8fc1e8', [[40.9, 5.4], [41.8, 5.4], [44, 7.9], [44, 8.9]]);
    },
    sharklet(s) { s.poly('#14264d', s.all); },
    nacelle: { bg: WHITE, rings: [[0.4, 0.16, '#14264d']] }
  },

  tap: {
    doors: 'classic',
    /** The T-A-P logo wraps the whole fuselage; it reads left to right on both sides. */
    body(p) {
      const R = (pts) => pts.map(([u, y]) => [p.side < 0 ? u : 18.92 - u, y]);
      const { light, dark, red, deep } = TAP;
      p.poly(light, R([[6.0, 5.75], [9.62, 5.75], [9.55, 1.95], [9.45, 2.6], [8.1, 2.6], [7.9, 1.95], [6.82, 1.95], [6.96, 4.71], [6.0, 4.71]]));
      p.poly(light, R([[9.4, 2.7], [9.66, 2.7], [9.6, 1.95], [9.5, 1.95]]));
      p.poly(dark, R([...curve([[7.87, 5.75], [7.6, 4.7], [7.2, 3.3], [6.82, 1.95]]), ...curve([[7.9, 1.95], [8.0, 3.0], [8.3, 4.6], [8.74, 5.75]])]));
      p.poly(WHITE, R([[8.82, 4.6], [8.95, 4.6], [9.18, 3.68], [8.58, 3.68]]));
      p.poly(red, R([[9.62, 5.75], ...curve([[12.0, 5.75], [12.72, 5.4], [12.92, 4.6], [12.82, 3.75], [12.35, 3.15], [11.6, 2.98]]), [10.72, 2.98], [10.62, 1.95], [9.55, 1.95]]));
      p.poly(deep, R([...curve([[9.62, 5.75], [9.95, 4.7], [10.3, 3.7], [10.72, 2.98]]), [10.62, 1.95], [9.55, 1.95]]));
      p.poly(WHITE, R([[10.76, 4.6], ...curve([[11.6, 4.6], [11.84, 4.48], [11.84, 4.18], [11.6, 4.05]]), [10.76, 4.05]]));
      p.at(17.2, 5.12, (c) => word(c, 'PORTUGAL', { w: 560, cap: 66, color: TAP.ink, font: '100px Optima, Candara, "Gill Sans", "Trebuchet MS", "DejaVu Sans", sans-serif' }));
      p.at(33.4, 5.2, (c) => word(c, [['fly', '#3f8f34'], ['tap', '#a3182a'], ['.com', '#3f8f34']], { w: 260, cap: 34, font: `600 100px ${SANS}` }));
      p.at(4.1, 4.85, (c) => starBadge(c, 20, TAP.ink));
      registration(p, 33.5, 3.68, 'CS-TJJ', [FLAGS.pt]);
    },
    /** The same logo, cropped by the fin: green, the P's stem with AIR PORTUGAL up it, its bowl. */
    fin(f) {
      const { light, dark, red, deep } = TAP;
      f.poly(WHITE, f.all);
      if (f.side < 0) {
        f.poly(light, [[39.85, 12], [34, 12], [34, 6.72], [39.75, 6.72], [39.98, 5.4], [40.1, 5.4]]);
        f.poly(dark, [[34, 7.2], [37.0, 6.8], [37.35, 5.4], [34, 5.4]]);
        f.poly(red, [[39.85, 12], [44, 12], [44, 10.05], [41.7, 10.05], [41.7, 9.1], [44, 9.1], [44, 7.25], [41.75, 7.25], [41.8, 5.4], [40.0, 5.4]]);
        f.poly(deep, [[39.85, 12], [40.1, 5.4], [41.8, 5.4], [41.75, 7.6]]);
      } else {
        f.poly(light, [[42.25, 12], [44, 12], [44, 5.4], [42.35, 5.4]]);
        f.poly(red, [[42.25, 12], [38, 12], [38, 10.15], [40.8, 10.15], [40.8, 9.25], [34, 9.25], [34, 7.55], [40.85, 7.55], [40.85, 5.4], [42.35, 5.4]]);
        f.poly(deep, [[42.25, 12], [40.85, 7.2], [40.85, 5.4], [42.35, 5.4]]);
      }
      f.at(f.side < 0 ? 41.05 : 41.6, 8.45, (c) => { c.rotate(-Math.PI / 2); word(c, 'AIR PORTUGAL', { w: 460, cap: 62, color: '#f4f4f4', font: `600 100px ${SANS}` }); });
    },
    sharklet(s) {
      s.poly(WHITE, s.all);
      if (s.inner) { s.poly(TAP.light, [[25, 4.75], [28, 4.75], [28, 7], [25, 7]]); s.poly(TAP.red, [[25.2, 4.75], [26.1, 4.75], [27.5, 7], [26.4, 7]]); }
    },
    nacelle: { bg: WHITE }
  },

  lufthansa: {
    doors: 'acf', mask: true,
    body(p) {
      p.poly(LH, rear([[37.4, 6.1], [36.6, 5.3], [35.7, 4.1], [34.6, 2.9], [33.4, 1.7]], [[40.6, 3.0], [41.1, 3.9], [41.25, 4.7], [41.8, 5.4], [42.5, 6]]));
      p.at(10.35, 5.2, (c) => word(c, 'Lufthansa', { w: 620, cap: 84, color: LH }));
      p.at(4.0, 3.3, (c) => crane(c, 24, LH, p.side));
      p.at(4.15, 4.75, (c) => starBadge(c, 20, LH));
      p.at(8.2, 3.5, (c) => word(c, 'Airbus A321neo', { w: 120, cap: 13, color: LH }));
      registration(p, 31.6, 3.72, 'D-AIEP', [FLAGS.de, FLAGS.eu]);
    },
    fin(f) {
      f.poly(WHITE, f.all);
      f.poly(LH, [[44, 12], [42.15, 12], [37.6, 6.7], [37.2, 6.1], [37.2, 5.4], [44, 5.4]]);
      f.at(40.75, 8.0, (c) => crane(c, 145, '#f2f3f5', f.side));
    },
    sharklet(s) { s.poly(WHITE, s.all); s.at(26.35, 5.45, (c) => crane(c, 26, LH, 1)); },
    nacelle: { bg: WHITE }
  },

  easyjet: {
    doors: 'acf',
    /** The ribbon from over the flight deck, down across the windows and the wing to a point aft. */
    body(p) {
      p.poly(EZY, [[2.1, 5.2], [2.3, 6.2], [11.2, 6.2], ...curve([[11.5, 5.96], [14.5, 5.5], [17.6, 4.95], [25.2, 3.62], [32.3, 2.3]]), ...curve([[32.3, 2.3], [25.2, 2.98], [17.6, 3.72], [12.5, 4.2], [5, 4.72], [2.1, 5.02]])]);
      p.poly(EZY, rear([[37.6, 6.1], [36.7, 5.2], [35.8, 3.9], [34.9, 2.8], [33.7, 1.6]], [[41.3, 3.4], [41.75, 4.3], [42.0, 5.0], [42.5, 6]]));
      p.at(8.85, 5.24, (c) => word(c, 'easyJet', { w: 540, cap: 66, color: '#ffffff', font: COOPER, fat: 5 }));
      p.at(34.0, 5.08, (c) => word(c, 'G-UZMF', { w: 140, cap: 24, color: '#24282c' }));
    },
    /** Orange, the name in white along the leading edge's sweep: up it on the left, down it on the right. */
    fin(f) {
      f.poly(WHITE, f.all);
      f.poly(EZY, [[44, 12], [39, 12], [37.0, 7.0], [36.9, 5.4], [44, 5.4]]);
      f.at(40.95, 8.65, (c) => { c.rotate(f.side * 0.855); word(c, 'easyJet', { w: 610, cap: 104, color: '#ffffff', font: COOPER, fat: 5 }); });
    },
    sharklet(s) { s.poly(WHITE, s.all); s.poly(EZY, s.inner ? s.all : [[28, 7.1], [26.9, 7.1], [25.95, 5.3], [26.9, 5.1], [28, 5.1]]); },
    nacelle: { bg: EZY }
  },

  iberia: {
    doors: 'acf', mask: true,
    body(p) {
      p.poly(IB.red, rear([[37.5, 6.1], [36.6, 5.4], [35.8, 4.4], [34.8, 3.1], [33.2, 1.7]], [[40.7, 3.0], [41.3, 4.0], [42.0, 4.9], [42.5, 6]]));
      p.at(9.75, 5.23, (c) => word(c, 'IBERIA', { w: 560, cap: 84, color: IB.red }));
      p.at(3.9, 3.75, (c) => word(c, 'IBERIA', { w: 46, cap: 9, color: '#33373b' }));
      registration(p, 32.2, 3.72, 'EC-OIL', [FLAGS.es]);
    },
    /** Red, then a white and a yellow band sweeping up toward the trailing edge. */
    fin(f) {
      const red = curve([[36, 7.0], [38.4, 8.0], [40.6, 9.05], [42.4, 9.55], [44, 9.75]]), gold = curve([[38, 8.4], [39.8, 9.35], [41.4, 10.15], [42.8, 10.55], [44, 10.7]]);
      f.poly(WHITE, f.all);
      f.poly(IB.red, [...red, [44, 5.4], [36.9, 5.4], [37.3, 6.5]]);
      f.poly(IB.yellow, [...gold, [44, 12], [38, 12]]);
    },
    sharklet(s) {
      s.poly(WHITE, s.all);
      s.poly(IB.red, [[28, 7.1], [27.3, 7.1], [25.95, 5.3], [26.9, 5.1], [28, 5.1]]);
      if (s.inner) s.poly(IB.yellow, [[28, 7.1], [26, 7.1], [26, 6.35], [28, 6.6]]);
    },
    nacelle: { bg: WHITE, art(c) { word(c, 'IBERIA', { w: 92, cap: 16, color: IB.red }); c.translate(66, 0); feather(c, 26); } }
  },

  azul: {
    doors: 'acf',
    /** White over a navy belly, a green and a yellow line along its edge. */
    body(p) {
      const edge = (up) => curve([[3.4, 1.6], [4.6, 1.92], [7, 2.28], [10.5, 2.66], [15, 3.02], [20, 3.16], [25, 3.0], [29, 2.58], [32.4, 2.02], [34, 1.6]].map(([d, y]) => [d, y + up]));
      p.poly(AZ.green, edge(0.22)); p.poly(AZ.yellow, edge(0.12)); p.poly(AZ.navy, edge(0));
      p.at(8.85, 4.45, (c) => word(c, [['Az', AZ.navy], ['u', AZ.blue], ['l', AZ.navy]], { w: 560, cap: 182, font: `900 100px "Arial Black", ${SANS}` }));
      p.at(13.4, 5.15, (c) => { word(c, 'Brasil', { w: 100, cap: 26, color: '#5a6168', font: `100px ${SANS}` }); FLAGS.br(c, p.side * 78, 0, 42); });
      p.at(4.05, 4.62, (c) => brazil(c, 46));
      registration(p, 33.4, 3.8, 'PR-YJA', [FLAGS.br]);
    },
    fin(f) {
      f.poly(AZ.navy, f.all);
      f.poly(AZ.yellow, [[43.46, 12], [42.0, 5.4], [44, 5.4], [44, 12]]);
      f.poly(AZ.green, [[43.58, 12], [42.12, 5.4], [44, 5.4], [44, 12]]);
      f.at(40.95, 8.35, (c) => brazil(c, 290));
    },
    sharklet(s) {
      s.poly(AZ.navy, s.all);
      s.poly(AZ.yellow, [[27.5, 7.1], [26.55, 5.1], [26.2, 4.3], [28, 4.3], [28, 7.1]]);
      s.poly(AZ.green, [[27.58, 7.1], [26.63, 5.1], [26.28, 4.3], [28, 4.3], [28, 7.1]]);
    },
    nacelle: { bg: AZ.navy, rings: [[0.32, 0.1, AZ.yellow], [0.42, 0.1, AZ.green]], art: (c) => word(c, 'voeazul.com.br', { w: 165, cap: 19, color: '#eef1f4' }) }
  }
};

// ---------------------------------------------------------------------------
// Canvases
// ---------------------------------------------------------------------------
/** The body: x along the fuselage (tail at 0), y round it from the crown, the right side first. */
function bodyTex(L) {
  const W = 2048, H = 512, S = W / LEN, px = (d) => W - d * S;
  return Assets.canvasTex(W, (ctx) => {
    ctx.fillStyle = WHITE; ctx.fillRect(0, 0, W, H);
    [1, -1].forEach((side) => {
      const ty = (t) => ((side > 0 ? t : Math.PI * 2 - t) / (Math.PI * 2)) * H, Q = ([d, y]) => [px(d), ty(angleAt(d, y))];
      const p = {
        side,
        map: (pts) => dense(pts).map(Q),
        poly(color, pts) { fillPath(ctx, color, p.map(pts)); },
        // Upright and reading forward or aft as the side does, in centimetres (stretched where the skin turns over)
        at(d, y, draw) {
          const t = angleAt(d, y), [, hh] = section(d), ky = H / (Math.PI * 2) / (hh * Math.max(0.35, Math.sin(t)));
          ctx.save(); ctx.translate(px(d), ty(t)); if (side < 0) ctx.scale(-1, -1); ctx.scale(S / 100, ky / 100); draw(ctx); ctx.restore();
        }
      };
      ctx.save(); ctx.beginPath(); ctx.rect(0, side > 0 ? 0 : H / 2, W, H / 2); ctx.clip();
      L.body(p);
      fittings(ctx, p, L, side);
      ctx.restore();
    });
  }, { height: H, clamp: true });
}

/** What every A321neo has on its skin: panel joints, cargo doors, doors, windows, the flight deck's windows. */
function fittings(ctx, p, L, side) {
  const line = 'rgba(96,104,112,0.5)', rect = (d, w, y0, y1) => [[d - w / 2, y0], [d + w / 2, y0], [d + w / 2, y1], [d - w / 2, y1]];
  const stroke = (pts, color, w) => {
    const q = p.map(pts); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.beginPath();
    q.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.stroke();
  };
  [3.75, 8.1, 14.6, 21, 27.9, 31.2, 35.4, 39.6].forEach((d) => stroke([[d, 6.2], [d, 1.5]], 'rgba(96,104,112,0.22)', 1));
  stroke([[1.05, 5], [1.05, 2]], 'rgba(96,104,112,0.4)', 1);   // the radome
  if (side > 0) [[8.56, 1.82, 1.95, 3.2], [30.02, 1.82, 1.95, 3.2], [33.22, 0.95, 2.3, 3.1]].forEach(([d, w, a, b]) => stroke(rect(d, w, a, b), line, 1.5));
  WINDOWS[L.doors].forEach(([a, b]) => {
    for (let d = a; d <= b + 0.01; d += WINDOWS.pitch) cabinWindow(ctx, p.map([[d, WINDOWS.y]])[0]);
  });
  DOORS[L.doors].forEach(([d, w, a, b]) => {
    stroke(rect(d, w, a, b), 'rgba(250,251,252,0.75)', 3.5);
    stroke(rect(d, w, a, b), 'rgba(70,78,86,0.75)', 1.3);
    if (w < 0.7) cabinWindow(ctx, p.map([[d, WINDOWS.y]])[0]);
    else { const [x, y] = p.map([[d, WINDOWS.y]])[0]; ctx.fillStyle = '#20262d'; ctx.fillRect(x - 3, y - 4, 6, 8); }
  });
  // The flight deck: windscreen (to the centre post), sliding window, aft window; the newer aircraft
  // have the black surround with its curled-back corner
  if (L.mask) p.poly('#0b0d10', [[1.2, 4.6], [1.9, 5.3], ...curve([[2.2, 4.95], [2.75, 4.99], [3.2, 4.93], [3.5, 4.72], [3.6, 4.42], [3.42, 4.2], [3.0, 4.17]]), ...curve([[3.0, 4.17], [2.4, 4.2], [1.85, 4.27], [1.3, 4.24]])]);
  const glass = L.mask ? '#2a343e' : '#161b21';
  [[[1.38, 4.6], [1.36, 4.35], [1.83, 4.38], [2.17, 4.83], [1.8, 4.9]], [[1.93, 4.36], [2.62, 4.3], [2.62, 4.83], [2.28, 4.83]], [[2.72, 4.3], [3.25, 4.3], [3.25, 4.72], [3.14, 4.83], [2.72, 4.83]]].forEach((pane) => {
    p.poly(glass, pane);
    stroke(pane, L.mask ? '#0b0d10' : 'rgba(70,78,86,0.8)', 1.2);
  });
}
function cabinWindow(ctx, [x, y]) {
  ctx.fillStyle = 'rgba(150,156,162,0.9)'; ctx.beginPath(); ctx.ellipse(x, y, 7, 10, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#1d232a'; ctx.beginPath(); ctx.ellipse(x, y, 5, 8, 0, 0, 7); ctx.fill();
}

/** A side elevation: two halves of a canvas, each a box [d0, d1] x [y0, y1] seen from one side. */
function elevation(box, w, h, paint) {
  const [d0, d1, y0, y1] = box, half = w / 2, sx = half / (d1 - d0), sy = h / (y1 - y0);
  return Assets.canvasTex(w, (ctx) => {
    [1, -1].forEach((side) => {
      const left = side > 0 ? 0 : half, P = ([d, y]) => [left + (side > 0 ? d1 - d : d - d0) * sx, h - (y - y0) * sy];
      ctx.save(); ctx.beginPath(); ctx.rect(left, 0, half, h); ctx.clip();
      paint({
        side, inner: side < 0, all: [[d0, y0], [d1, y0], [d1, y1], [d0, y1]],
        poly: (color, pts) => fillPath(ctx, color, pts.map(P)),
        at(d, y, draw) { ctx.save(); ctx.translate(...P([d, y])); ctx.scale(sx / 100, sy / 100); draw(ctx); ctx.restore(); }
      });
      ctx.restore();
    });
  }, { height: h, clamp: true });
}
const elevationUV = ([d0, d1, y0, y1]) => (x, y, second) => {
  const d = NOSE - x, k = (d - d0) / (d1 - d0);
  return [second ? 0.5 + k / 2 : (1 - k) / 2, (y - y0) / (y1 - y0)];
};
const FIN_BOX = [35.5, 43.8, 5.3, 11.95], SHARKLET_BOX = [24.4, 27.8, 4.2, 7.05];
const finAt = elevationUV(FIN_BOX), sharkletAt = elevationUV(SHARKLET_BOX);
/** UVs for wingLoft: the fin (its +Z face is the canvas's first half), the sharklet (the outer face first), the wing (plan). */
export const finUV = (x, y, z, upper) => finAt(x, y, !upper);
export const sharkletUV = (x, y, z, upper) => sharkletAt(x, y, upper);
export const wingUV = (x, y, z) => [(NOSE - x - 16) / 11, z / 17];

/** The nacelle: x aft along it, y round it (a321.js sets the UVs): the left side's art at half height, the right's at the seam. */
function nacelleTex({ bg, rings = [], art }) {
  return Assets.canvasTex(256, (ctx, w, h) => {
    const S = w / ENGINE.len, ky = h / 8.5;
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    rings.forEach(([a, t, c]) => { ctx.fillStyle = c; ctx.fillRect(a * S, 0, t * S, h); });
    ctx.fillStyle = 'rgba(40,46,52,0.35)'; [0.95, 2.05].forEach((a) => ctx.fillRect(a * S, 0, 1.5, h));
    ctx.fillStyle = '#8f959b'; ctx.fillRect(3.5 * S, 0, w, h);
    if (art) [[0, 1], [h / 2, 0], [h, 1]].forEach(([y, turn]) => {
      ctx.save(); ctx.translate(w * 0.5, y); if (turn) ctx.rotate(Math.PI); ctx.scale(S / 100, ky / 100); art(ctx); ctx.restore();
    });
  }, { height: 512 });
}

/** The wing in plan: slats, the flaps' and spoilers' joints, the walkway. */
function wingTex() {
  return Assets.canvasTex(256, (ctx, w, h) => {
    const P = (d, z) => [((d - 16) / 11) * w, h - (z / 17) * h], le = (z) => 16.07 + z * 0.518, te = (z) => (z < 6.4 ? 23.23 : 23.23 + (z - 6.4) * 0.285);
    const strip = (z0, z1, f, g, color, lw) => { ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(...P(f(z0), z0)); ctx.lineTo(...P(f(z1), z1)); if (g) { ctx.lineTo(...P(g(z1), z1)); ctx.lineTo(...P(g(z0), z0)); ctx.closePath(); } ctx.stroke(); };
    ctx.fillStyle = '#a4a9af'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#c9cdd1'; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(...P(le(0), 0)); ctx.lineTo(...P(le(17), 17)); ctx.stroke();
    const ink = 'rgba(60,66,72,0.6)';
    strip(2, 6.3, (z) => te(z) - 1.0, null, ink, 1.5); strip(6.5, 12.4, (z) => te(z) - 0.75 - (12.4 - z) * 0.06, null, ink, 1.5);
    strip(12.6, 15.6, (z) => te(z) - 0.5, te, ink, 1.5); strip(6.8, 12, (z) => te(z) - 1.8, (z) => te(z) - 1.1, ink, 1);
  }, { height: 256, clamp: true });
}

/** The LEAP's fan from ahead: 18 wide, swept blades round the spinner and its white swirl. */
function fanTex() {
  return Assets.canvasTex(256, (ctx, w) => {
    const c = w / 2;
    ctx.fillStyle = '#0b0c0e'; ctx.fillRect(0, 0, w, w); ctx.translate(c, c);
    for (let i = 0; i < 18; i++) {
      ctx.save(); ctx.rotate((i * Math.PI) / 9);
      const g = ctx.createLinearGradient(0, -14, 0, 16); g.addColorStop(0, '#6f767d'); g.addColorStop(0.5, '#3b4046'); g.addColorStop(1, '#14161a');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(30, -4); ctx.quadraticCurveTo(80, -30, 124, -8); ctx.lineTo(122, 20); ctx.quadraticCurveTo(80, -8, 30, 7); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#2a2d31'; ctx.beginPath(); ctx.arc(0, 0, 38, 0, 7); ctx.fill();
  });
}
/** The spinner's swirl (u round it, v along it). */
const spinnerTex = () => Assets.canvasTex(64, (ctx, w) => { ctx.fillStyle = '#2a2d31'; ctx.fillRect(0, 0, w, w); ctx.strokeStyle = '#e4e6e8'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(0, w * 0.75); ctx.lineTo(w * 0.6, w * 0.35); ctx.stroke(); });

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------
const std = (o) => new THREE.MeshStandardMaterial(o);
const mats = new Map();
let shared = null;

/** A livery's materials (no vertex colours, so a copy can be batched or baked); the plain ones are shared by all. */
export function materials(id) {
  if (mats.has(id)) return mats.get(id);
  const L = LIVERIES[id];
  shared = shared || {
    wing: std({ map: wingTex(), roughness: 0.45, metalness: 0.3 }),
    grey: std({ color: 0xa4a9af, roughness: 0.45, metalness: 0.3 }),
    white: std({ color: 0xe6e8ea, roughness: 0.35, metalness: 0.1 }),
    metal: std({ color: 0xb4bac0, roughness: 0.28, metalness: 0.8 }),
    hot: std({ color: 0x6d6a66, roughness: 0.5, metalness: 0.75 }),
    dark: std({ color: 0x17191c, roughness: 0.8, metalness: 0.1 }),
    fan: std({ map: fanTex(), roughness: 0.45, metalness: 0.4 }),
    spinner: std({ map: spinnerTex(), roughness: 0.5, metalness: 0.2 })
  };
  const m = {
    ...shared,
    skin: std({ map: bodyTex(L), roughness: 0.34, metalness: 0.1 }),
    fin: std({ map: elevation(FIN_BOX, 1024, 512, L.fin), roughness: 0.36, metalness: 0.1 }),
    sharklet: std({ map: elevation(SHARKLET_BOX, 256, 128, L.sharklet), roughness: 0.36, metalness: 0.1 }),
    nacelle: std({ map: nacelleTex(L.nacelle), roughness: 0.32, metalness: 0.12 })
  };
  mats.set(id, m);
  return m;
}
