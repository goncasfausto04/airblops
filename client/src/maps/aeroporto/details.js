/**
 * Small things that make the apron look used, where players can see them: on the ground (hydrant pits, manholes,
 * drains, mended slabs, tyre marks, the walkway), on the terminal's and the hangar's walls (signs, clocks, cameras,
 * lamps, hose reels, air units on the canopy, ladders, the roof's rail and aerials) and on the edge walls.
 *
 * Looks only: flat on the ground, or within 12 cm of a wall below 4 m, so nothing needs a collider. All the
 * pictures are on one sheet (`sheet`): one draw call.
 *
 * API: details(B, M)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { kitMats } from '../../world/vehicle-kit.js';
import { EDGE } from './apron.js';
import { buildingMats } from './building-parts.js';
import { HANGAR } from './hangar.js';
import { HALF_X, HALF_Z, JET } from './layout.js';
import { TERMINAL } from './terminal.js';

const c = { cast: false };
const STEEL = 0x8f969b, DARK = 0x2b3035, WHITE = 0xd2d5d9;

// ---------------------------------------------------------------------------
// The sheet: 4 x 4 pictures of 256 px
// ---------------------------------------------------------------------------
const TILES = ['pit', 'manhole', 'patch', 'arc', 'skid', 'walk', 'drain', 'crack', 'smoke', 'danger', 'limit', 'helmet', 'clock', 'zone', 'hose', 'army'];
const S = 256;
// Thin bands of rubber separated by grooves. Fade each pass in and out, breaking up the
// shoulders more than the centre so turns and straight runs keep a soft edge at a distance.
function tyreTracks(ctx, turn) {
  const count = 64;
  for (const centre of turn ? [196, 236] : [62, 178]) {
    const width = turn ? 13 : 32;
    for (let i = 0; i < count; i++) {
      const fade = Math.sin(Math.PI * (i + 0.5) / count);
      const pressure = fade * (0.32 + 0.22 * Assets.hash(i, centre, 8));
      for (let j = 0; j < 4; j++) {
        const pos = centre + (j - 1.5) * width / 4;
        const edge = j === 0 || j === 3;
        ctx.strokeStyle = `rgba(27,25,24,${pressure * (edge ? 0.65 : 1)})`;
        ctx.lineWidth = width * (0.16 + 0.06 * Assets.hash(i, j, centre));
        ctx.beginPath();
        if (turn) ctx.arc(0, 0, pos, i * Math.PI / (2 * count), (i + 1) * Math.PI / (2 * count));
        else { ctx.moveTo(pos, i * S / count); ctx.lineTo(pos, (i + 1) * S / count); }
        ctx.stroke();
      }
    }
  }
}

/** Each draws in a 256 px square. */
const DRAW = {
  pit(x) { disc(x, 118, '#8d2018'); disc(x, 98, '#5d6064'); ring(x, 88, '#3a3d41', 5); x.fillStyle = '#34373b'; x.fillRect(70, 122, 116, 12); x.fillRect(108, 60, 40, 12); text(x, 'JET A-1', 172, 34, '#d9dcde'); },
  manhole(x) { disc(x, 108, '#3c3f43'); ring(x, 100, '#5b5f64', 6); x.fillStyle = 'rgba(120,125,130,0.5)'; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) if (i * i + j * j < 17) x.fillRect(122 + i * 20, 122 + j * 20, 12, 12); },
  patch(x) { x.fillStyle = 'rgba(58,58,58,0.85)'; x.fillRect(8, 8, 240, 240); speckle(x, 900); x.strokeStyle = 'rgba(22,22,23,0.95)'; x.lineWidth = 9; x.strokeRect(10, 10, 236, 236); },
  arc(x) { tyreTracks(x, true); },
  skid(x) { tyreTracks(x, false); },
  walk(x) { x.fillStyle = 'rgba(214,218,216,0.85)'; x.beginPath(); x.arc(128, 50, 22, 0, 7); x.fill(); x.lineWidth = 24; x.lineCap = 'round'; x.strokeStyle = 'rgba(214,218,216,0.85)'; [[[128, 90], [124, 150]], [[124, 150], [92, 222]], [[124, 150], [160, 222]], [[128, 96], [82, 136]], [[128, 96], [172, 130]]].forEach(([a, b]) => { x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.stroke(); }); },
  drain(x) { x.fillStyle = '#4b4f53'; x.fillRect(0, 70, S, 116); x.fillStyle = '#17191b'; for (let i = 0; i < 16; i++) x.fillRect(i * 16 + 4, 82, 8, 92); },
  crack(x) { x.strokeStyle = 'rgba(26,26,27,0.75)'; x.lineWidth = 6; x.lineJoin = 'round'; [[[10, 40], [70, 66], [96, 120], [160, 138], [196, 200], [246, 226]], [[96, 120], [60, 170], [72, 240]], [[160, 138], [206, 96], [214, 30]]].forEach((p) => { x.beginPath(); p.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q))); x.stroke(); }); },
  smoke(x) { card(x, '#eceeec'); ring(x, 74, '#c3241c', 17, 112); x.fillStyle = '#1b1e21'; x.fillRect(84, 104, 88, 15); x.save(); x.translate(128, 112); x.rotate(Math.PI / 4); x.fillStyle = '#c3241c'; x.fillRect(-70, -8, 140, 16); x.restore(); text(x, 'NÃO FUMAR', 226, 34, '#1b1e21'); },
  danger(x) { card(x, '#e2b41c'); x.fillStyle = '#17191b'; x.beginPath(); x.moveTo(128, 26); x.lineTo(212, 172); x.lineTo(44, 172); x.fill(); x.fillStyle = '#e2b41c'; x.fillRect(119, 76, 18, 52); x.fillRect(119, 140, 18, 18); text(x, 'JATO DE REATOR', 214, 30, '#17191b'); },
  limit(x) { card(x, '#eceeec'); ring(x, 82, '#c3241c', 18, 110); text(x, '20', 114, 84, '#17191b'); text(x, 'km/h', 222, 34, '#17191b'); },
  helmet(x) { card(x, '#1d559c'); x.fillStyle = '#eef0f0'; x.beginPath(); x.arc(128, 118, 56, Math.PI, 0); x.fill(); x.fillRect(58, 118, 140, 16); text(x, 'COLETE E', 178, 34, '#eef0f0'); text(x, 'PROTETORES', 216, 34, '#eef0f0'); },
  clock(x) { disc(x, 122, '#23282c'); disc(x, 108, '#e8eae8'); x.strokeStyle = '#17191b'; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; x.lineWidth = i % 3 ? 5 : 11; x.beginPath(); x.moveTo(128 + Math.cos(a) * 82, 128 + Math.sin(a) * 82); x.lineTo(128 + Math.cos(a) * 99, 128 + Math.sin(a) * 99); x.stroke(); } x.lineWidth = 11; x.beginPath(); x.moveTo(128, 128); x.lineTo(92, 96); x.stroke(); x.lineWidth = 8; x.beginPath(); x.moveTo(128, 128); x.lineTo(158, 56); x.stroke(); },
  zone(x) { card(x, '#eceeec'); x.fillStyle = '#b3201a'; x.fillRect(10, 10, 236, 70); text(x, 'ZONA', 48, 54, '#f2f3f2'); text(x, 'RESTRITA', 124, 50, '#17191b'); text(x, 'ACESSO SÓ COM', 178, 27, '#17191b'); text(x, 'CARTÃO VISÍVEL', 214, 27, '#17191b'); },
  hose(x) { x.fillStyle = '#b3201a'; x.fillRect(0, 0, S, S); x.strokeStyle = '#7c1512'; x.lineWidth = 8; x.strokeRect(10, 10, 236, 236); ring(x, 66, '#e9ebea', 15, 112); ring(x, 34, '#e9ebea', 12, 112); text(x, 'INCÊNDIO', 218, 40, '#f2f3f2'); },
  army(x) { card(x, '#525a43'); text(x, 'ZONA MILITAR', 66, 33, '#e6e3d2'); text(x, 'PARE', 132, 78, '#e2b41c'); text(x, 'ENTRADA PROIBIDA', 204, 27, '#e6e3d2'); }
};
const disc = (x, r, fill) => { x.fillStyle = fill; x.beginPath(); x.arc(128, 128, r, 0, 7); x.fill(); };
const ring = (x, r, stroke, w, cy = 128) => { x.strokeStyle = stroke; x.lineWidth = w; x.beginPath(); x.arc(128, cy, r, 0, 7); x.stroke(); };
const text = (x, t, y, size, fill) => { x.fillStyle = fill; x.font = `700 ${size}px Arial, sans-serif`; x.fillText(t, 128, y, 222); };
const card = (x, fill) => { x.fillStyle = fill; x.fillRect(0, 0, S, S); x.strokeStyle = 'rgba(30,33,36,0.8)'; x.lineWidth = 6; x.strokeRect(5, 5, S - 10, S - 10); };
const speckle = (x, n) => { for (let i = 0; i < n; i++) { const k = Assets.hash(i, 3, 71); x.fillStyle = `rgba(${k > 0.5 ? '120,120,118' : '20,20,20'},0.16)`; x.fillRect(12 + Assets.hash(i, 1, 71) * 228, 12 + Assets.hash(i, 2, 71) * 228, 3, 3); } };

let mat = null;
function sheet(B) {
  mat = mat || B.decalMat(Assets.canvasTex(S * 4, (ctx) => {
    ctx.clearRect(0, 0, S * 4, S * 4); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    TILES.forEach((t, i) => { ctx.save(); ctx.translate((i % 4) * S, Math.floor(i / 4) * S); ctx.beginPath(); ctx.rect(1, 1, S - 2, S - 2); ctx.clip(); DRAW[t](ctx); ctx.restore(); });
  }, { height: S * 4, clamp: true }));
  return mat;
}
const onSheet = (g, i) => { const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (i % 4 + 0.01 + uv.getX(k) * 0.98) / 4, 1 - (Math.floor(i / 4) + 0.01 + (1 - uv.getY(k)) * 0.98) / 4); return g; };
/** A picture lying on the ground, w along x and d along z. */
function onGround(B, name, x, z, w, d = w, ry = 0) {
  const i = TILES.indexOf(name);
  B.vis(Assets.getGeo(`detailG${i}`, () => onSheet(new THREE.PlaneGeometry(1, 1), i).rotateX(-Math.PI / 2)), sheet(B), x, 0.018, z, { ...c, keepUV: true, sx: w, sz: d, ry });
}
/** A picture on a wall, facing +Z turned by ry. */
function onWall(B, name, x, y, z, w, ry = 0) {
  const i = TILES.indexOf(name);
  B.vis(Assets.getGeo(`detailW${i}`, () => onSheet(new THREE.PlaneGeometry(1, 1), i)), sheet(B), x, y, z, { ...c, keepUV: true, sx: w, sy: w, ry });
}

// ---------------------------------------------------------------------------
export function details(B) {
  ground(B);
  terminalWall(B);
  hangarWall(B);
  walls(B);
  masts(B);
}

/** On the concrete, inside the walls and just past them. */
function ground(B) {
  [[-12, -10.5], [14.5, 10.6], [-13.5, 11.8], [40, 12]].forEach(([x, z]) => onGround(B, 'pit', x, z, 1.5));
  [[-30, 8], [3, -25], [32, -20], [34, 27], [-22, -26], [16, 24.6]].forEach(([x, z], i) => onGround(B, 'manhole', x, z, 0.95, 0.95, i));
  [[-27, -17.5, 4.6, 3.4], [27.5, -11.5, 3, 4.8], [-3, 18.5, 4.8, 2.6], [17, -18.6, 3.6, 3.6], [-34, 22.5, 3, 4.4], [60, 45, 5, 4], [-18, 60, 4.6, 4.6]].forEach(([x, z, w, d]) => onGround(B, 'patch', x, z, w, d));
  [[-31, -4, 0.4], [8, -14, 2.1], [26, 16, 1.2], [-8, 27, 3.4], [41, -20, 0.9], [-17, 8, 4.4]].forEach(([x, z, r]) => onGround(B, 'crack', x, z, 3.2, 3.2, r));
  // Tyre marks: turns off the service road, the tugs' straight runs
  [[-27, 24, 11, 0], [15, 20, 12, Math.PI / 2], [33, -8, 11, Math.PI], [-25, -13, 12, -Math.PI / 2], [38, 22, 10, 0.3], [56, 30, 14, 2.6]].forEach(([x, z, s, r]) => onGround(B, 'arc', x, z, s, s, r));
  [[-6, 31.4, 2.1, 17, Math.PI / 2], [24, 31.8, 2.1, 20, Math.PI / 2], [-30, -7, 2, 13, 0.2], [31, -15, 2.1, 15, -0.5], [1, -27.5, 2, 16, Math.PI / 2], [20, 12, 1.9, 11, 0.7], [66, 29, 2.2, 22, Math.PI / 2], [112, 28, 2.2, 22, Math.PI / 2]].forEach(([x, z, w, d, r]) => onGround(B, 'skid', x, z, w, d, r));
  // Lead-in from the west, paired tyres either side of each gear strut.
  for (const z of [-4.9, 4.9]) onGround(B, 'skid', -18, z, 2.42, 34, Math.PI / 2);
  onGround(B, 'skid', 6, 0, 1.38, 37, Math.PI / 2);
  // The drain along the service road
  for (let x = -37; x < HALF_X - 1; x += 3) onGround(B, 'drain', x, 29.35, 3, 1);
  // The walkway along the terminal: its figure at each crossing
  [-34, -16, 2, 34].forEach((x) => onGround(B, 'walk', x, -29.4, 1.1, 1.1, Math.PI / 2));
}

/** Gate 21's wall and on along the next stands: flat things below 4 m, fuller ones on the canopy and the roof. */
function terminalWall(B) {
  const m = buildingMats(), P = kitMats().paint, z = TERMINAL.z, h = TERMINAL.h, x0 = -39, x1 = 214;
  const box = (x, y, dz, w, hh, d, tint, mat = m.smooth, o = {}) => B.vis(Assets.boxGeo(w, hh, d), mat, x, y, z + dz, { ...c, tint, ...o });
  // Pilasters stand every 9 m or so: signs on every other one, hose reels and key pads between
  const signs = ['smoke', 'zone', 'danger', 'limit', 'helmet'], n = Math.round((HALF_X + 0.5 + 40) / 9), bay = (HALF_X + 40.5) / n;
  for (let i = 1; i < n; i++) {
    const x = -40 + i * bay;
    if (Math.abs(x - JET.x) < 4.5) continue;
    onWall(B, signs[i % 5], x, 2.15, z + 0.117, 0.62);
    if (i % 2) onWall(B, 'hose', x, 1.2, z + 0.117, 0.56);
    else { box(x, 1.25, 0.113, 0.16, 0.24, 0.012, DARK); box(x, 1.3, 0.1195, 0.1, 0.06, 0.004, 0x6fae7c); }
  }
  // On the canopy's roof: air units, a cable tray on its brackets; under its edge, cameras
  for (let x = x0 + 5, i = 0; x < x1; x += 11.5, i++) {
    if (Math.abs(x - JET.x) < 5) continue;
    box(x, 5.02, 0.6, 1.25, 0.8, 0.62, 0xc3c7ca); box(x, 5.02, 0.915, 1.0, 0.6, 0.02, DARK); box(x, 4.655, 0.6, 1.4, 0.1, 0.5, 0x5d6469);
    if (x > 90) continue;
    [-0.18, 0, 0.18].forEach((dy) => box(x, 5.02 + dy, 0.93, 1.0, 0.03, 0.02, 0x9aa0a4));
    if (i % 2) { box(x + 3.6, 4.3, 1.16, 0.06, 0.2, 0.06, WHITE); box(x + 3.6, 4.14, 1.24, 0.15, 0.14, 0.34, WHITE, P, { rx: 0.35 }); box(x + 3.6, 4.08, 1.41, 0.11, 0.1, 0.02, 0x15181b, P, { rx: 0.35 }); }
  }
  box((x0 + HALF_X) / 2, 4.7, 0.16, HALF_X - x0, 0.1, 0.2, STEEL);
  // Two clocks and the roof's rail, aerials and lightning rods over the fascia
  [-22, 37].forEach((x) => { B.vis(Assets.cylGeo(0.62, 0.62, 0.16, 20), P, x, h - 0.62, z + 1.58, { ...c, rx: Math.PI / 2, tint: DARK }); onWall(B, 'clock', x, h - 0.62, z + 1.668, 1.2); });
  [0.5, 1.0].forEach((y) => box((x0 + x1) / 2, h + 0.1 + y, 0.9, x1 - x0, 0.045, 0.045, STEEL));
  for (let x = x0; x <= x1 + 0.1; x += 2.75) box(x, h + 0.44, 0.9, 0.045, 1.36, 0.045, STEEL);
  for (let x = x0 + 9, i = 0; x < x1; x += 23, i++) {
    box(x, h + 2.28, 0.2, 0.07, 5.04, 0.07, STEEL);
    if (i % 2) [3.1, 3.7, 4.3].forEach((y, k) => box(x, h + y, 0.2, 1.5 - k * 0.35, 0.04, 0.04, STEEL));
    else { B.vis(Assets.cylGeo(0.75, 0.1, 0.3, 14), P, x + 0.45, h + 2.2, z + 0.55, { ...c, rx: Math.PI / 2 - 0.6, rz: 0.4, tint: WHITE }); box(x, h + 4.86, 0.2, 0.16, 0.16, 0.16, 0xff5040, m.red); }
  }
}

/** The hangar's front either side of its doors: a caged ladder, downpipes, signs, lamps. */
function hangarWall(B) {
  const m = buildingMats(), x = HANGAR.x, box = (dx, y, z, w, h, d, tint, mat = m.smooth) => B.vis(Assets.boxGeo(w, h, d), mat, x + dx, y, z, { ...c, tint });
  [-1, 1].forEach((s) => {
    // (the ladder starts over head height, as real ones do, so nobody climbs it)
    const z = s * 24.6;
    [-0.24, 0.24].forEach((d) => box(0.2, 12.4, z + d, 0.05, 18.8, 0.05, STEEL));
    for (let y = 3.2; y < 21.6; y += 0.34) box(0.2, y, z, 0.035, 0.035, 0.46, STEEL);
    for (let y = 5; y < 21.6; y += 1.5) { box(0.82, y, z, 0.04, 0.05, 0.72, 0xd9a520); [-0.36, 0.36].forEach((d) => box(0.51, y, z + d, 0.64, 0.05, 0.04, 0xd9a520)); }
    [-0.3, 0, 0.3].forEach((d) => box(0.82, 13.2, z + d, 0.03, 16.6, 0.04, 0xd9a520));
    box(0.08, 11, s * 25.6, 0.12, 21.8, 0.14, 0x7d8a94);
    onWall(B, 'smoke', x + 0.032, 2.2, s * 22.3, 0.8, Math.PI / 2); onWall(B, 'helmet', x + 0.032, 2.2, s * 21.3, 0.8, Math.PI / 2);
    [20.8, 25].forEach((lz) => { box(0.3, 8.2, s * lz, 0.5, 0.1, 0.1, DARK); box(0.5, 8.1, s * lz, 0.34, 0.14, 0.6, DARK); B.vis(Assets.boxGeo(0.26, 0.02, 0.5), m.lamp, x + 0.5, 8.025, s * lz, { ...c, tint: 0xffffff, lamp: 5, halo: 1.4, haloColor: 0xfff0dc }); });
  });
}

/** Signs on the edge walls, facing the apron. */
function walls(B) {
  const X = HALF_X + 0.4 - EDGE.stem - 0.005, Z = HALF_Z + 0.4 - EDGE.stem - 0.005;
  [[-29.2, 'army'], [-2.8, 'danger'], [21.2, 'army']].forEach(([x, t]) => onWall(B, t, x, 1.6, Z, 0.8, Math.PI));
  [[-20.3, 'danger'], [3.7, 'army'], [25.2, 'danger']].forEach(([z, t]) => onWall(B, t, X, 1.6, z, 0.8, -Math.PI / 2));
}

/** The floodlight masts by the walls (apron.js): rungs up them, a switch box. */
function masts(B) {
  const P = kitMats().paint;
  [[-33, 31.2], [8, 31.4], [40, 31.2], [43.4, -12]].forEach(([x, z]) => {
    for (let y = 3; y < 21; y += 0.5) B.vis(Assets.boxGeo(0.62, 0.035, 0.035), P, x, y, z, { ...c, tint: STEEL });
    B.vis(Assets.boxGeo(0.4, 0.6, 0.12), P, x, 3.4, z - 0.3, { ...c, tint: 0x7d8a94 });
    B.vis(Assets.boxGeo(0.24, 0.1, 0.01), P, x, 3.52, z - 0.366, { ...c, tint: 0xe2b41c });
  });
}
