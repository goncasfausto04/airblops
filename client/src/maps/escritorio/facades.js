/**
 * The city's paint: one picture with sixteen house fronts, roof tiles, leaves and plain plaster (the atlas), and the
 * pictures of the ground (a street grid, the avenue, the street under the windows). Everything close detail would cost
 * triangles for is painted here: balconies with the shadow under them, shutters, shops with awnings, azulejos.
 *
 * API: cityPaint() -> { atlas, grid, avenue, front } (unlit materials), FRONTS [{ floors, modern }], cell(i) -> rect,
 *      TILES, FLAT, PLAIN, LEAF, DORMER, DARK, ARCADE (rects in the atlas)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';

const CW = 256, CH = 512, W = CW * 8, H = CH * 2, IN = 3;
const rect = (x, y, w, h) => [(x + IN) / W, 1 - (y + h - IN) / H, (x + w - IN) / W, 1 - (y + IN) / H];
export const cell = (i) => rect((i % 8) * CW, Math.floor(i / 8) * CH, CW, CH);
const AT = (i) => [(i % 8) * CW, Math.floor(i / 8) * CH];
export const TILES = cell(14);
const [MX, MY] = AT(15);
export const PLAIN = rect(MX, MY, 128, 128), FLAT = rect(MX + 128, MY, 128, 128), LEAF = rect(MX, MY + 128, 128, 128);
export const DORMER = rect(MX + 128, MY + 128, 128, 128), DARK = rect(MX, MY + 256, 128, 128), ARCADE = rect(MX, MY + 384, 256, 128);

/** wall, trim (stone round the openings), shutter, rail: colours; tiles: azulejo pattern; floors above the ground floor. */
export const FRONTS = [
  { floors: 4, wall: '#f0c75a', trim: '#f7f0df', shut: '#2f6b4a' },
  { floors: 4, wall: '#f5ecda', trim: '#d9c9a8', shut: '#33577a' },
  { floors: 3, wall: '#e89a8c', trim: '#fbf3e6', shut: '#ffffff' },
  { floors: 4, wall: '#7fa9c9', trim: '#f6f3ea', shut: '#ffffff', tiles: ['#2f6797', '#dfeaf2'] },
  { floors: 3, wall: '#fbf7ee', trim: '#e2c27a', shut: '#a33a2c' },
  { floors: 4, wall: '#d9765a', trim: '#f7e9d2', shut: '#2d4a3b' },
  { floors: 3, wall: '#8fbf9f', trim: '#f6f3e6', shut: '#ffffff', tiles: ['#3f8a63', '#eaf2df'] },
  { floors: 4, wall: '#f3d9a8', trim: '#fffaf0', shut: '#7a3b2a' },
  { floors: 4, wall: '#e8b0b8', trim: '#fdf6ee', shut: '#49688a' },
  { floors: 3, wall: '#f2a951', trim: '#fff4df', shut: '#ffffff' },
  { floors: 4, wall: '#b9cfe0', trim: '#ffffff', shut: '#2c4d6e' },
  { floors: 4, wall: '#e9dfc9', trim: '#ffffff', shut: '#3d7a62', tiles: ['#c9a23c', '#f4ecd4'] },
  { floors: 6, modern: true, wall: '#e9e6df', glass: '#4f7f9c' },
  { floors: 6, modern: true, wall: '#b98c6a', glass: '#3c6682' }
];

let paint = null;
export function cityPaint() {
  if (paint) return paint;
  const atlas = Assets.canvasTex(W, (ctx) => {
    FRONTS.forEach((F, i) => within(ctx, ...AT(i), CW, CH, () => (F.modern ? modern(ctx, F, i) : front(ctx, F, i))));
    within(ctx, ...AT(14), CW, CH, () => tiles(ctx));
    within(ctx, MX, MY, 128, 128, () => { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 128, 128); });
    within(ctx, MX + 128, MY, 128, 128, () => speckle(ctx, 128, 128, '#c9c2b6', 500, 0.14));
    within(ctx, MX, MY + 128, 128, 128, () => {
      ctx.fillStyle = '#b4b4b0'; ctx.fillRect(0, 0, 128, 128);
      for (let k = 0; k < 2600; k++) { const v = Assets.hash(k, 1, 61); ctx.fillStyle = v > 0.55 ? 'rgba(255,255,225,0.4)' : 'rgba(30,44,34,0.26)'; ctx.beginPath(); ctx.ellipse(Assets.hash(k, 2, 61) * 128, Assets.hash(k, 3, 61) * 128, 2.3, 1.5, v * 9, 0, 7); ctx.fill(); }
    });
    within(ctx, MX + 128, MY + 128, 128, 128, () => { ctx.fillStyle = '#fbf6ea'; ctx.fillRect(0, 0, 128, 128); opening(ctx, 30, 22, 68, 88, '#fffdf6', 3, true); });
    within(ctx, MX, MY + 256, 128, 128, () => { ctx.fillStyle = '#26323c'; ctx.fillRect(0, 0, 128, 128); });
    within(ctx, MX, MY + 384, 256, 128, () => {
      ctx.fillStyle = '#f3c84f'; ctx.fillRect(0, 0, 256, 128);
      ctx.fillStyle = '#fbf4e2'; ctx.fillRect(0, 0, 256, 7); ctx.fillRect(0, 62, 256, 6); ctx.fillRect(0, 120, 256, 8);
      for (let k = 0; k < 8; k++) {
        const x = k * 32;
        ctx.fillStyle = '#fbf4e2'; ctx.fillRect(x + 7, 17, 18, 36); ctx.fillStyle = '#31495a'; ctx.fillRect(x + 10, 20, 12, 30);
        ctx.fillStyle = '#fbf4e2'; ctx.beginPath(); ctx.arc(x + 16, 90, 13, Math.PI, 0); ctx.rect(x + 3, 90, 26, 34); ctx.fill();
        ctx.fillStyle = '#4b4238'; ctx.beginPath(); ctx.arc(x + 16, 90, 9.5, Math.PI, 0); ctx.rect(x + 6.5, 90, 19, 34); ctx.fill();
      }
    });
  }, { height: H, clamp: true });
  const M = (map) => new THREE.MeshBasicMaterial({ map, vertexColors: true });
  paint = { atlas: M(atlas), grid: M(gridTex()), avenue: M(avenueTex()), front: M(frontTex()) };
  return paint;
}

function within(ctx, x, y, w, h, draw) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.translate(x, y); draw(); ctx.restore(); }
function speckle(ctx, w, h, base, n, a) {
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  for (let k = 0; k < n; k++) { ctx.fillStyle = k % 2 ? `rgba(255,255,255,${a})` : `rgba(60,50,40,${a})`; const s = 1 + Assets.hash(k, 7, 62) * 4; ctx.fillRect(Assets.hash(k, 5, 62) * w, Assets.hash(k, 6, 62) * h, s * 1.6, s); }
}

/** A window or a balcony door: stone round it, the shadow of its lintel, glass with the sky in it, glazing bars, a curtain. */
function opening(ctx, x, y, w, h, trim, seed, bars = false) {
  const r = (k) => Assets.hash(seed, k, 63);
  ctx.fillStyle = trim; ctx.fillRect(x - 5, y - 6, w + 10, h + 9);
  ctx.fillStyle = 'rgba(60,40,30,0.28)'; ctx.fillRect(x - 5, y + h + 3, w + 10, 3);
  const g = ctx.createLinearGradient(x, y, x + w * 0.4, y + h);
  g.addColorStop(0, '#22303c'); g.addColorStop(0.45, r(1) < 0.45 ? '#6f9dba' : '#3a5468'); g.addColorStop(1, '#2a3a47');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  if (r(2) < 0.5) { ctx.fillStyle = `rgba(246,240,226,${0.45 + r(3) * 0.4})`; const c = w * (0.2 + r(4) * 0.25); ctx.fillRect(x, y, c, h); ctx.fillRect(x + w - c, y, c, h); }
  ctx.fillStyle = 'rgba(10,14,20,0.45)'; ctx.fillRect(x, y, w, 5);
  ctx.fillStyle = '#f5f1e6'; ctx.fillRect(x + w / 2 - 1.2, y, 2.4, h);
  if (bars || h > 30) for (let k = 1; k < 3; k++) ctx.fillRect(x, y + (h * k) / 3 - 0.8, w, 1.6);
}

/** A Lisbon front, 256 x 512: cornice, floors with three openings each, a stone ground floor with shops. */
function front(ctx, F, seed) {
  const r = (k) => Assets.hash(seed, k, 64), n = F.floors + 1, top = 20, fh = (CH - top) / (n + 0.12), gy = CH - fh * 1.12;
  speckle(ctx, CW, CH, F.wall, 260, 0.05);
  if (F.tiles) {
    const s = 10;
    for (let y = top; y < gy; y += s) for (let x = 0; x < CW; x += s) {
      const odd = (x / s + Math.round((y - top) / s)) % 2;
      ctx.fillStyle = F.tiles[1]; ctx.fillRect(x, y, s, s);
      ctx.fillStyle = F.tiles[0]; ctx.beginPath(); if (odd) ctx.arc(x + s / 2, y + s / 2, 3.4, 0, 7); else { ctx.moveTo(x + s / 2, y + 0.5); ctx.lineTo(x + s - 0.5, y + s / 2); ctx.lineTo(x + s / 2, y + s - 0.5); ctx.lineTo(x + 0.5, y + s / 2); } ctx.fill();
    }
  }
  // rain streaks and the darker corners of an old wall
  for (let k = 0; k < 12; k++) { const x = r(k + 20) * CW, l = 40 + r(k + 40) * 120, y = top + r(k + 60) * 250, g = ctx.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, 'rgba(90,70,50,0.14)'); g.addColorStop(1, 'rgba(90,70,50,0)'); ctx.fillStyle = g; ctx.fillRect(x, y, 5, l); }
  ctx.fillStyle = F.trim; ctx.fillRect(0, 0, 7, CH); ctx.fillRect(CW - 7, 0, 7, CH);
  for (let f = 0; f < F.floors; f++) {
    const y = top + f * fh, long = f === F.floors - 1 || (seed + f) % 3 === 0;                // balconies: one along the whole front, or one per door
    for (let b = 0; b < 3; b++) {
      const w = 34, x = 27 + b * 84, door = long || (seed + b + f) % 2 === 0, y0 = y + fh * 0.2, h = door ? fh * 0.78 : fh * 0.52;
      opening(ctx, x, y0, w, h, F.trim, seed * 50 + f * 5 + b);
      if (!F.tiles && (seed + f * 2 + b) % 4) { ctx.fillStyle = F.shut; [x - 19, x + w + 5].forEach((sx) => { ctx.fillRect(sx, y0, 14, h * (door ? 0.96 : 1)); ctx.fillStyle = 'rgba(0,0,0,0.16)'; for (let k = 4; k < h - 4; k += 4) ctx.fillRect(sx + 2, y0 + k, 10, 1.4); ctx.fillStyle = F.shut; }); }
      if (door && !long) balcony(ctx, x - 9, y + fh * 0.98, w + 18, fh * 0.34);
      else if (!door && (seed + b) % 2) { ctx.fillStyle = '#4c7a3a'; for (let k = 0; k < 7; k++) { ctx.fillStyle = k % 3 ? '#4c7a3a' : '#d8473f'; ctx.beginPath(); ctx.arc(x + 3 + k * 4.6, y0 + h - 1, 3.4, 0, 7); ctx.fill(); } }
    }
    if (long) balcony(ctx, 10, y + fh * 0.98, CW - 20, fh * 0.34);
    if (f === 1 && seed % 3 === 1) { ctx.strokeStyle = 'rgba(40,40,40,0.5)'; ctx.beginPath(); ctx.moveTo(18, y + fh * 0.3); ctx.lineTo(100, y + fh * 0.3); ctx.stroke(); ['#ffffff', '#e2574c', '#4d8fc4', '#f2d35a', '#ffffff'].forEach((q, k) => { ctx.fillStyle = q; ctx.fillRect(22 + k * 15, y + fh * 0.3, 11, 17 + (k % 2) * 6); }); }
  }
  // ground floor: stone, two shops and the door
  ctx.fillStyle = '#e4dac6'; ctx.fillRect(0, gy, CW, CH - gy); ctx.fillStyle = F.trim; ctx.fillRect(0, gy - 4, CW, 6); ctx.fillStyle = 'rgba(60,40,30,0.25)'; ctx.fillRect(0, gy + 2, CW, 4);
  const awn = ['#c9382f', '#2c6e4f', '#2a5f97', '#e7a52e'][seed % 4];
  [[14, 88], [154, 88]].forEach(([x, w], k) => {
    ctx.fillStyle = '#2a2f33'; ctx.fillRect(x, gy + 18, w, CH - gy - 18);
    const g = ctx.createLinearGradient(0, gy + 18, 0, CH); g.addColorStop(0, '#ffdf9e'); g.addColorStop(1, '#8a6a48'); ctx.fillStyle = g; ctx.fillRect(x + 5, gy + 22, w - 34, CH - gy - 32);
    ctx.fillStyle = '#4a3626'; ctx.fillRect(x + w - 25, gy + 22, 20, CH - gy - 22);
    if ((seed + k) % 3) { for (let s = 0; s < 8; s++) { ctx.fillStyle = s % 2 ? '#ffffff' : awn; ctx.fillRect(x - 4 + s * ((w + 8) / 8), gy + 12, (w + 8) / 8, 18); } ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x - 4, gy + 30, w + 8, 5); }
  });
  ctx.fillStyle = F.trim; ctx.fillRect(110, gy + 10, 36, CH - gy - 10); ctx.fillStyle = F.shut === '#ffffff' ? '#2f5d4c' : F.shut; ctx.fillRect(115, gy + 16, 26, CH - gy - 16);
  // cornice and the shadow it throws
  ctx.fillStyle = F.trim; ctx.fillRect(0, 0, CW, 13); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(0, 2, CW, 3);
  const s = ctx.createLinearGradient(0, 13, 0, 34); s.addColorStop(0, 'rgba(50,35,30,0.5)'); s.addColorStop(1, 'rgba(50,35,30,0)'); ctx.fillStyle = s; ctx.fillRect(0, 13, CW, 21);
}

/** A balcony seen from the front: slab, iron bars, a hand rail and the shadow below. y: its floor. */
function balcony(ctx, x, y, w, h) {
  ctx.fillStyle = '#e9e1d0'; ctx.fillRect(x, y - 3, w, 5);
  const g = ctx.createLinearGradient(0, y + 2, 0, y + 15); g.addColorStop(0, 'rgba(40,28,24,0.5)'); g.addColorStop(1, 'rgba(40,28,24,0)'); ctx.fillStyle = g; ctx.fillRect(x, y + 2, w, 13);
  ctx.fillStyle = '#1f2a2a'; ctx.fillRect(x, y - h, w, 2.4); ctx.fillRect(x, y - 6, w, 1.5);
  for (let k = 0; k <= w; k += 5) ctx.fillRect(x + k - 0.6, y - h, 1.3, h - 3);
}

/** A block of flats: bands of glass between slabs, some with blinds. */
function modern(ctx, F, seed) {
  speckle(ctx, CW, CH, F.wall, 200, 0.05);
  const n = F.floors + 1, fh = CH / n;
  for (let f = 0; f < n; f++) {
    const y = f * fh + fh * 0.24, h = fh * (f === n - 1 ? 0.76 : 0.56);
    for (let b = 0; b < 8; b++) {
      const x = 5 + b * 31, q = Assets.hash(seed * 9 + f, b, 65), g = ctx.createLinearGradient(x, y, x + 20, y + h);
      g.addColorStop(0, '#24343f'); g.addColorStop(0.6, F.glass); g.addColorStop(1, q < 0.3 ? '#a9cfe2' : '#30485a');
      ctx.fillStyle = g; ctx.fillRect(x, y, 28, h);
      if (q > 0.6) { ctx.fillStyle = 'rgba(240,236,226,0.8)'; ctx.fillRect(x, y, 28, h * (q - 0.35)); }
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x, y, 28, 5);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(0, y + h, CW, 3);
  }
}

/** Clay tiles in rows down the slope, every one a little different, with lichen and a mended patch. */
function tiles(ctx) {
  const cols = 24, rows = 30, w = CW / cols, h = CH / rows;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const v = Assets.hash(x, y, 66), px = x * w, py = y * h;
    ctx.fillStyle = `rgb(${205 + v * 45},${104 + v * 46},${68 + v * 36})`; ctx.fillRect(px, py, w + 0.5, h + 0.5);
    ctx.fillStyle = 'rgba(70,20,10,0.42)'; ctx.fillRect(px, py, 2.6, h);
    ctx.fillStyle = 'rgba(255,225,190,0.35)'; ctx.fillRect(px + 4.6, py, 2.6, h);
    ctx.fillStyle = 'rgba(60,18,10,0.42)'; ctx.fillRect(px, py + h - 3, w, 3);
  }
  for (let k = 0; k < 22; k++) { ctx.fillStyle = k % 3 ? 'rgba(110,100,70,0.16)' : 'rgba(255,190,140,0.2)'; ctx.beginPath(); ctx.ellipse(Assets.hash(k, 1, 67) * CW, Assets.hash(k, 2, 67) * CH, 12 + Assets.hash(k, 3, 67) * 26, 8 + Assets.hash(k, 4, 67) * 20, 0, 0, 7); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,214,170,0.75)'; ctx.fillRect(0, 0, CW, 9); ctx.fillStyle = 'rgba(60,20,10,0.4)'; ctx.fillRect(0, 9, CW, 4);   // the ridge
}

// ---- The ground ----
const STONE = '#d8d0c0', ROAD = '#6b6d70';
function road(ctx, x, y, w, h) { within(ctx, x, y, w, h, () => speckle(ctx, w, h, ROAD, Math.round((w * h) / 260), 0.07)); }
function stone(ctx, x, y, w, h) { within(ctx, x, y, w, h, () => speckle(ctx, w, h, STONE, Math.round((w * h) / 120), 0.1)); }
/** Calçada: dark waves across pale stone. */
function waves(ctx, x, y, w, h, up) {
  stone(ctx, x, y, w, h);
  within(ctx, x, y, w, h, () => {
    ctx.strokeStyle = 'rgba(70,70,76,0.5)'; ctx.lineWidth = 5;
    const L = up ? h : w, A = up ? w : h, n = Math.round(L / 64);
    for (let c = 0; c < A / 17; c++) { ctx.beginPath(); for (let t = 0; t <= L; t += 8) { const v = c * 17 + 8 + Math.sin((t / L) * n * Math.PI * 2) * 5; if (up) ctx[t ? 'lineTo' : 'moveTo'](v, t); else ctx[t ? 'lineTo' : 'moveTo'](t, v); } ctx.stroke(); }
  });
}
function zebra(ctx, x, y, w, h, across) { ctx.fillStyle = 'rgba(245,245,240,0.92)'; if (across) for (let k = 0; k < w; k += 18) ctx.fillRect(x + k, y, 9, h); else for (let k = 0; k < h; k += 18) ctx.fillRect(x, y + k, w, 9); }
function dashes(ctx, x, y, len, up) { ctx.fillStyle = 'rgba(245,245,240,0.85)'; for (let k = 6; k < len; k += 44) if (up) ctx.fillRect(x - 1.5, y + k, 3, 22); else ctx.fillRect(x + k, y - 1.5, 22, 3); }

/** One block of the grid with half a street all round: 27 x 46 m in 512 x 1024. */
const gridTex = () => Assets.canvasTex(512, (ctx, w, h) => {
  road(ctx, 0, 0, w, h);
  stone(ctx, 57, 66, w - 114, h - 132);
  ctx.strokeStyle = 'rgba(60,55,50,0.6)'; ctx.lineWidth = 3; ctx.strokeRect(57, 66, w - 114, h - 132);
  const paints = ['#c43b32', '#f2f2ee', '#2f5f93', '#30343a', '#c9ccd0', '#e8c04a'];
  for (let k = 0; k < 14; k++) [0, 1].forEach((s) => {
    const q = Assets.hash(k, s, 68); if (q < 0.25) return;
    const x = s ? w - 56 : 18, y = 90 + k * 62;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x - 2, y + 4, 40, 46);
    ctx.fillStyle = paints[Math.floor(q * 60) % 6]; ctx.fillRect(x, y, 36, 46); ctx.fillStyle = '#1d262d'; ctx.fillRect(x + 4, y + 10, 28, 9); ctx.fillRect(x + 4, y + 33, 28, 7);
  });
  zebra(ctx, 62, 4, w - 124, 26, true);
}, { height: 1024 });

/** The avenue, 30 x 46 m in 512 x 768: wide stone pavements, two lanes each way, trees in the middle. */
const avenueTex = () => Assets.canvasTex(512, (ctx, w, h) => {
  road(ctx, 0, 0, w, h);
  waves(ctx, 0, 0, 86, h, true); waves(ctx, w - 86, 0, 86, h, true);
  stone(ctx, 206, 0, 100, h); ctx.fillStyle = '#6d8f4c'; ctx.fillRect(220, 20, 72, h - 40);
  for (let k = 0; k < 500; k++) { ctx.fillStyle = k % 2 ? 'rgba(150,190,90,0.4)' : 'rgba(50,80,40,0.35)'; ctx.fillRect(220 + Assets.hash(k, 1, 69) * 68, 20 + Assets.hash(k, 2, 69) * (h - 44), 4, 4); }
  dashes(ctx, 146, 0, h, true); dashes(ctx, 366, 0, h, true);
  // the trees' shade on the road
  [100, 355, 610].forEach((y) => [56, 256, 456].forEach((x) => { const g = ctx.createRadialGradient(x - 14, y + 18, 6, x - 14, y + 18, 46); g.addColorStop(0, 'rgba(30,34,50,0.55)'); g.addColorStop(1, 'rgba(30,34,50,0)'); ctx.fillStyle = g; ctx.fillRect(x - 70, y - 40, 120, 120); }));
}, { height: 768 });

/** The street under the windows, 46 m of it, 25.6 m across (the top edge at our own wall): 1024 x 512. */
const frontTex = () => Assets.canvasTex(1024, (ctx, w, h) => {
  road(ctx, 0, 0, w, h);
  waves(ctx, 0, 0, w, 92, false); waves(ctx, 0, h - 132, w, 132, false);
  ctx.fillStyle = '#f1ece0'; ctx.fillRect(0, 92, w, 5); ctx.fillRect(0, h - 137, w, 5);
  // tram rails, lane lines, a crossing, a bus lane's letters
  stone(ctx, 0, 196, w, 70); ctx.fillStyle = '#4a4d52'; [206, 226, 238, 258].forEach((y) => ctx.fillRect(0, y - 1.5, w, 3.5));
  dashes(ctx, 0, 146, w, false); dashes(ctx, 0, 318, w, false);
  zebra(ctx, 470, 98, 74, h - 236, false);
  [120, 375, 632, 888].forEach((x) => { const g = ctx.createRadialGradient(x - 20, h - 46, 8, x - 20, h - 46, 74); g.addColorStop(0, 'rgba(30,34,50,0.5)'); g.addColorStop(1, 'rgba(30,34,50,0)'); ctx.fillStyle = g; ctx.fillRect(x - 100, h - 130, 170, 130); });
}, { height: 512 });
