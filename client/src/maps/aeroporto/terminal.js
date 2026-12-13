/**
 * Terminal 1: the concourse along the stands (gate 21's piece is the play area's north wall), the pier past the
 * parked A321s whose front steps back (site.js PIER), the departures hall behind with its kerb road and car
 * park, and a jet bridge at each stand. One facade runs along all of it: baggage doors, strip curtains and
 * offices below, the glazed lounge above, a projecting roof.
 *
 * The plan is the real one; the elevations are our own design (no usable photograph of the outside was found).
 * The only collider is the wall along gate 21: nothing on that stretch may stand out more than 12 cm below 4 m.
 *
 * API: terminal(B, M), TERMINAL (the facade's line and height)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { STANDS_X } from './a321.js';
import { buildingMats, plate, roofGear, upright } from './building-parts.js';
import { AC, HALF_X, JET } from './layout.js';
import { DEPARTURES, LANDSIDE, PIER } from './site.js';

/** The terminal's facade (its apron face) and height. */
export const TERMINAL = { z: -33.7, h: 14 };
const c = { cast: false };
const GLASS0 = 4.4, EDGE = 1.4;   // the lounge glass's foot, the roof edge's height and how far it stands out
const WHITE = 0xdfe1e0, CONCRETE = 0xc4beb0, FRAME = 0xc9cdd0;

export function terminal(B, M) {
  const { z, h } = TERMINAL, x0 = -40, x1 = HALF_X + 0.5, x2 = PIER.steps[0].x0;
  facade(B, M, x0, x1, z, { near: true });
  facade(B, M, x1, x2, z, {});
  body(B, M, x0, x2, z, z - 40.6, 1);
  gate21(B);
  B.collider((x0 + x1) / 2, h / 2, z - 0.25, x1 - x0, h, 0.7, 0, { surface: 'concrete' });
  STANDS_X.forEach((x, i) => { standBridge(B, M, x, z, String(22 + i)); B.line(x, -26, x, 30, 0.16, M.yellow); });
  PIER.steps.forEach((s, i) => {
    facade(B, M, s.x0, s.x1, s.z, {});
    body(B, M, s.x0, s.x1, s.z, PIER.back, 2 + i);
    standBridge(B, M, (s.x0 + s.x1) / 2 + 3.4, s.z, String(26 + i));
  });
  departures(B);
  carPark(B);
}

// ---------------------------------------------------------------------------
// The facade (its face at z, looking +Z)
// ---------------------------------------------------------------------------
function facade(B, M, x0, x1, z, { near = false }) {
  const m = buildingMats(), h = TERMINAL.h, len = x1 - x0, cx = (x0 + x1) / 2, n = Math.max(1, Math.round(len / 9)), bay = len / n;
  const o = near ? {} : c;
  // Ground floor: the wall, a pilaster at each bay's edge, a service pipe along the top
  B.vis(Assets.boxGeo(len, GLASS0, 0.6), m.cast, cx, GLASS0 / 2, z - 0.3, { ...o, tint: CONCRETE });
  B.vis(Assets.boxGeo(len, 0.5, 0.04), m.smooth, cx, 0.25, z + 0.02, { ...c, tint: 0x7f7c74 });
  B.vis(Assets.cylGeo(0.05, 0.05, len, 6), m.smooth, cx, 4.05, z + 0.06, { ...c, rz: Math.PI / 2, tint: 0x9aa0a4 });
  for (let i = 0; i <= n; i++) {
    const x = Math.min(x1 - 0.35, Math.max(x0 + 0.35, x0 + i * bay));
    B.vis(Assets.boxGeo(0.7, GLASS0 - 0.55, 0.11), m.smooth, x, (GLASS0 - 0.55) / 2, z + 0.056, { ...c, tint: 0xbdb9ae });
    if (i % 2) B.vis(Assets.cylGeo(0.05, 0.05, 3.9, 6), m.smooth, x + 0.46, 1.95, z + 0.055, { ...c, tint: 0x8c9296 });
  }
  let door = 0;
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * bay, kind = [0, 1, 0, 2][i % 4];
    B.vis(Assets.boxGeo(1.5, 0.1, 0.3), m.lamp, x, 4.33, z + 0.65, { ...c, tint: 0xffffff });   // under the canopy
    if (near && Math.abs(x - JET.x) < 3.6) continue;                                            // the jet bridge's link
    if (kind === 2) offices(B, m, x, z); else baggageDoor(B, M, m, x, z, kind === 1, near ? `B${++door}` : null);
  }
  // Canopy at the lounge's floor line
  B.vis(Assets.boxGeo(len, 0.22, 1.6), m.smooth, cx, 4.5, z + 0.5, { ...o, tint: WHITE });
  B.vis(Assets.boxGeo(len, 0.3, 0.06), m.smooth, cx, 4.5, z + 1.33, { ...c, tint: 0x5d6a75 });
  // The lounge: its picture behind upright fins and rails, a dark wall behind that keeps the light out
  const top = h - EDGE, gh = top - GLASS0, gy = GLASS0 + gh / 2, panes = Math.max(1, Math.round(len / 18)), pw = len / panes;
  B.vis(Assets.boxGeo(len, gh, 0.2), m.smooth, cx, gy, z - 0.45, { ...o, tint: 0x30363c });
  for (let i = 0; i < panes; i++) B.vis(upright(pw, gh), loungeMat(), x0 + (i + 0.5) * pw, gy, z - 0.2, { ...c, keepUV: true });
  const fins = Math.round(len / 1.5);
  for (let i = 0; i <= fins; i++) B.vis(Assets.boxGeo(0.06, gh, 0.24), m.smooth, Math.min(x1 - 0.03, Math.max(x0 + 0.03, x0 + i * len / fins)), gy, z - 0.06, { ...c, tint: FRAME });
  [GLASS0 + 0.1, GLASS0 + gh * 0.5, top - 0.06].forEach((y) => B.vis(Assets.boxGeo(len, 0.12, 0.16), m.smooth, cx, y, z - 0.09, { ...c, tint: FRAME }));
  // The roof's edge: a soffit standing out over the glass and a tall white fascia
  B.vis(Assets.boxGeo(len, 0.2, 1.85), m.smooth, cx, top + 0.105, z + 0.425, { ...o, tint: 0xb9bdbf });
  B.vis(Assets.boxGeo(len, EDGE + 0.1, 0.2), m.smooth, cx, h - EDGE / 2 + 0.05, z + 1.4, { ...o, tint: WHITE });
  B.vis(Assets.boxGeo(len, 0.14, 0.04), m.smooth, cx, top + 0.16, z + 1.52, { ...c, tint: 0x2f6f9f });
}

/** A baggage hall door: a roller shutter, or (open) the dark hall behind a strip curtain. */
function baggageDoor(B, M, m, x, z, open, number) {
  const w = 4.4, h = 3.3;
  if (open) {
    B.vis(upright(w, h), curtainMat(), x, h / 2, z + 0.03, { ...c, keepUV: true });
  } else {
    B.vis(Assets.boxGeo(w, h, 0.04), m.clad, x, h / 2, z + 0.03, { ...c, tint: 0x98a1a8, uv: 1.6 });
    B.vis(Assets.boxGeo(w, 0.16, 0.07), m.smooth, x, 0.08, z + 0.035, { ...c, tint: 0x4a5056 });
  }
  // Frame, the shutter's drum box, rubber buffers and a warning band at the foot
  [-1, 1].forEach((s) => {
    B.vis(Assets.boxGeo(0.18, h + 0.1, 0.1), m.smooth, x + s * (w / 2 + 0.09), (h + 0.1) / 2, z + 0.05, { ...c, tint: 0x58616a });
    B.vis(Assets.boxGeo(0.185, 0.9, 0.105), M.hazard, x + s * (w / 2 + 0.09), 0.45, z + 0.052, { ...c, uv: 0.6 });
  });
  B.vis(Assets.boxGeo(w + 0.4, 0.42, 0.11), m.smooth, x, h + 0.21, z + 0.055, { ...c, tint: 0x6b747c });
  if (number) plate(B, number, x + w / 2 + 0.55, 2.5, z + 0.015, 0.5, 0.5);
}
/** Crew offices: two windows and a door. */
function offices(B, m, x, z) {
  [-2.5, -0.6].forEach((dx) => {
    B.vis(Assets.boxGeo(1.7, 1.2, 0.08), m.smooth, x + dx, 2.1, z + 0.04, { ...c, tint: 0xe4e5e3 });
    B.vis(Assets.boxGeo(1.54, 1.04, 0.03), m.glass, x + dx, 2.1, z + 0.085, { ...c, tint: 0x2b3944 });
    B.vis(Assets.boxGeo(0.05, 1.04, 0.02), m.smooth, x + dx, 2.1, z + 0.1, { ...c, tint: 0xe4e5e3 });
    B.vis(Assets.boxGeo(1.86, 0.07, 0.11), m.smooth, x + dx, 1.46, z + 0.055, { ...c, tint: 0xc4c5c2 });
  });
  B.vis(Assets.boxGeo(1.3, 2.3, 0.07), m.smooth, x + 1.7, 1.15, z + 0.035, { ...c, tint: 0xd7d9d8 });
  B.vis(Assets.boxGeo(1.1, 2.16, 0.03), m.smooth, x + 1.7, 1.08, z + 0.08, { ...c, tint: 0x2f5f86 });
  B.vis(Assets.boxGeo(0.34, 0.8, 0.02), m.glass, x + 1.7, 1.55, z + 0.1, { ...c, tint: 0x2b3944 });
  B.vis(Assets.boxGeo(0.6, 0.9, 0.1), m.smooth, x + 3.1, 1.4, z + 0.05, { ...c, tint: 0xb3261c });   // fire hose cabinet
}

/** The block behind a facade and what stands on its roof. */
function body(B, M, x0, x1, zFace, zBack, seed) {
  const m = buildingMats(), h = TERMINAL.h, len = x1 - x0, cx = (x0 + x1) / 2, z1 = zFace - 0.6, d = z1 - zBack, cz = (z1 + zBack) / 2, top = h - 0.3;
  B.vis(Assets.boxGeo(len - 0.02, top, d), m.clad, cx, top / 2, cz, { ...c, tint: 0xc6c5bf });
  B.vis(Assets.boxGeo(len - 0.02, 0.1, d + 1.9), m.smooth, cx, top + 0.05, cz + 0.95, { ...c, tint: 0x8b8d8c });
  // Long rooflights, then plant between them
  const n = Math.max(1, Math.round(len / 32)), lw = len / n;
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * lw;
    B.vis(Assets.boxGeo(lw - 7, 1.5, 4.4), m.smooth, x, top + 0.85, z1 - 7, { ...c, tint: 0xb9bec2, groundY: top });
    B.vis(Assets.boxGeo(lw - 8, 1.0, 4.44), m.glass, x, top + 0.95, z1 - 7, { ...c, tint: 0x53697a });
    B.vis(Assets.boxGeo(lw - 6.4, 0.14, 5.0), m.smooth, x, top + 1.67, z1 - 7, { ...c, tint: 0xd2d5d7 });
  }
  roofGear(B, M, x0 + 4, x1 - 4, zBack + 2, z1 - 12, top + 0.1, seed);
}

/** What only gate 21 has: the airport's name, the fire door where the jet bridge's link meets the wall, the gate's sign. */
function gate21(B) {
  const { z, h } = TERMINAL, m = buildingMats();
  B.vis(Assets.boxGeo(26, 1.2, 0.05), nameMat(B), 4, h - EDGE / 2 + 0.08, z + 1.53, { ...c, keepUV: true });
  B.vis(Assets.boxGeo(JET.halfW * 2 + 0.6, 3.1, 0.6), m.smooth, JET.x, AC.floor + 1.3, z + 0.1, { tint: 0xc4c7cc });
  B.vis(Assets.boxGeo(JET.halfW * 2 - 0.1, 2.45, 0.08), m.smooth, JET.x, AC.floor + 1.25, z + 0.48, { tint: 0x8b2a22 });
  B.vis(Assets.boxGeo(2.4, 0.85, 0.04), gateMat(B), JET.x + 3.6, AC.floor + 3.2, z + 0.1, { ...c, keepUV: true });
}

// ---------------------------------------------------------------------------
// Jet bridges at the other stands
// ---------------------------------------------------------------------------
/** Rotunda, two telescoping sections, the wheeled column and the cab, out to door 1 of an A321 at x (or parked). */
function standBridge(B, M, x, z, number) {
  const m = buildingMats(), bx = x - 3.4, shell = { ...c, tint: 0xd3d6d8 }, dark = { ...c, tint: 0x2a343d }, trim = { ...c, tint: 0x6f777e };
  const tube = (w, h, a, b, y) => {
    const len = b - a, cz = z + (a + b) / 2;
    B.vis(Assets.boxGeo(w, h, len), m.smooth, bx, y, cz, shell);
    B.vis(Assets.boxGeo(w + 0.04, 0.95, len - 0.5), m.glass, bx, y + 0.25, cz, dark);
    for (let s = a + 0.25; s < b; s += 1.1) B.vis(Assets.boxGeo(w + 0.08, 1.0, 0.07), m.smooth, bx, y + 0.25, z + s, shell);
    B.vis(Assets.boxGeo(w + 0.1, 0.22, len - 0.04), m.smooth, bx, y - h / 2 + 0.05, cz, trim);
  };
  tube(2.4, 2.6, 0, 1.2, 4.5);
  B.vis(Assets.cylGeo(1.75, 1.75, 2.9, 14), m.smooth, bx, 4.5, z + 2.3, shell);
  B.vis(Assets.cylGeo(1.9, 1.9, 0.25, 14), m.smooth, bx, 6.05, z + 2.3, trim);
  B.vis(Assets.cylGeo(0.5, 0.6, 3.1, 12), M.concPlain, bx, 1.55, z + 2.3, { ...c, tint: 0xb6b3ac });
  tube(2.9, 2.8, 3.4, 6.6, 4.5);
  tube(2.5, 2.4, 6.2, 9.0, 4.45);
  B.vis(Assets.boxGeo(3.1, 3.0, 0.25), m.smooth, bx, 4.5, z + 6.55, trim);
  // Cab and its bellows
  B.vis(Assets.boxGeo(3.5, 2.9, 1.7), m.smooth, bx, 4.5, z + 9.55, shell);
  B.vis(Assets.boxGeo(3.54, 0.9, 1.1), m.glass, bx, 4.9, z + 9.6, dark);
  B.vis(Assets.boxGeo(2.9, 2.6, 0.5), M.rubber, bx, 4.4, z + 10.6, { ...c, tint: 0x3a3d40 });
  // Wheeled column
  [-1, 1].forEach((s) => {
    B.vis(Assets.boxGeo(0.26, 3.0, 0.3), m.smooth, bx + s * 1.0, 2.2, z + 7.8, trim);
    B.vis(Assets.cylGeo(0.5, 0.5, 0.4, 14), M.rubber, bx + s * 1.25, 0.5, z + 7.8, { ...c, rz: Math.PI / 2 });
    B.vis(Assets.cylGeo(0.24, 0.24, 0.42, 10), m.smooth, bx + s * 1.25, 0.5, z + 7.8, { ...c, rz: Math.PI / 2, tint: 0xb9bec2 });
  });
  B.vis(Assets.boxGeo(2.1, 0.5, 0.7), m.smooth, bx, 0.85, z + 7.8, { ...c, tint: 0xd9a51e });
  plate(B, number, x + 2.2, 5.5, z + 1.42, 1.5, 1.5);
  B.vis(Assets.boxGeo(1.66, 1.66, 0.06), m.smooth, x + 2.2, 5.5, z + 1.385, { ...c, tint: 0x24292e });
}

// ---------------------------------------------------------------------------
// The land side: departures hall, kerb, car park
// ---------------------------------------------------------------------------
/** Half a cylinder of unit size lying along X, its flat side down. */
const vault = () => Assets.getGeo('vault', () => new THREE.CylinderGeometry(0.5, 0.5, 1, 28, 1, false, 0, Math.PI).rotateZ(Math.PI / 2));
function departures(B) {
  const m = buildingMats(), { x0, x1, z0, z1, h } = DEPARTURES, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  B.vis(Assets.boxGeo(w, h - 4, d), m.clad, cx, (h - 4) / 2, cz, { ...c, tint: 0xcbc9c2 });
  B.vis(Assets.boxGeo(w - 6, 9, 0.3), m.glass, cx, 8, z0 - 0.1, { ...c, tint: 0x40566a });
  B.vis(Assets.boxGeo(w - 3, 2.6, 0.2), m.glass, cx, h - 5.6, z1 + 0.06, { ...c, tint: 0x40566a });   // clerestory over the concourse's roof
  // A shallow vault over the hall, seen above the concourse
  B.vis(vault(), m.smooth, cx, h - 4, cz, { ...c, sx: w + 3, sy: 8.4, sz: d + 5, tint: 0xc3c8cc });
  for (let x = x0 + 8; x < x1; x += 13) B.vis(vault(), m.smooth, x, h - 3.92, cz, { ...c, sx: 0.5, sy: 8.5, sz: d + 5.2, tint: 0x9299a0 });
  // Canopy over the kerb
  B.vis(Assets.boxGeo(w - 10, 0.35, 9), m.smooth, cx, 6, z0 - 4.4, { ...c, tint: 0xdcdedd });
  for (let x = x0 + 10; x < x1 - 5; x += 14) B.vis(Assets.cylGeo(0.25, 0.25, 5.9, 8), m.smooth, x, 2.95, z0 - 2.4, { ...c, tint: 0xdcdedd });
}

const CARS = [0xd9dbdc, 0x2a2d31, 0x8a9097, 0x8f1f1c, 0x24406b, 0xb9bec2, 0x5c6268];
function carPark(B) {
  const m = buildingMats(), [x0, x1, z0, z1] = LANDSIDE[1];
  for (let row = 0; row < 4; row++) for (let x = x0 + 6; x < x1 - 5; x += 3) {
    const z = z0 + 4.2 + row * 5.6 + (row > 1 ? 1 : 0), k = Assets.hash(Math.round(x), row, 12);
    B.line(x - 1.5, z - 2.4, x - 1.5, z + 2.4, 0.12, B.mats.whiteLine, 0.06);
    if (k < 0.45 || z > z1 - 3) continue;
    const tint = CARS[Math.floor(k * 97) % CARS.length];
    B.vis(Assets.boxGeo(1.75, 0.75, 4.2), m.smooth, x, 0.72, z, { ...c, tint });
    B.vis(Assets.boxGeo(1.5, 0.55, 2.2), m.glass, x, 1.35, z - 0.2, { ...c, tint: 0x27313a });
  }
}

// ---------------------------------------------------------------------------
// Pictures
// ---------------------------------------------------------------------------
let lounge = null;
/** 18 m of the gate lounge behind its glass: two floors with ceiling lamps, seats, screens and columns, the sky's reflection over it. */
function loungeMat() {
  if (lounge) return lounge;
  const tex = Assets.canvasTex(1024, (ctx, w, h) => {
    const floor = (y0, y1, wall, seats) => {
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, '#2b333a'); g.addColorStop(0.25, wall); g.addColorStop(1, '#232b32');
      ctx.fillStyle = g; ctx.fillRect(0, y0, w, y1 - y0);
      const H = y1 - y0;
      ctx.fillStyle = 'rgba(255,236,200,0.75)';
      for (let x = 30; x < w; x += 128) { ctx.fillRect(x, y0 + H * 0.1, 70, 4); ctx.fillRect(x + 34, y0 + H * 0.2, 44, 3); }
      ctx.fillStyle = 'rgba(190,200,206,0.5)';
      for (let x = 100; x < w; x += 256) ctx.fillRect(x, y0, 22, H);
      ctx.fillStyle = '#1c2329'; ctx.fillRect(0, y1 - 10, w, 10);
      if (!seats) return;
      for (let x = 150; x < w; x += 256) {
        ctx.fillStyle = '#10161b'; ctx.fillRect(x, y0 + H * 0.3, 74, 34);
        ctx.fillStyle = '#4f86ad'; ctx.fillRect(x + 4, y0 + H * 0.3 + 4, 66, 26);
        ctx.fillStyle = 'rgba(255,255,255,0.6)'; for (let k = 0; k < 4; k++) ctx.fillRect(x + 8, y0 + H * 0.3 + 8 + k * 6, 30 + (k * 17) % 24, 2);
      }
      for (let x = 6; x < w; x += 30) {
        if (Math.floor(x / 120) % 3 === 2) continue;
        ctx.fillStyle = '#12181d'; ctx.fillRect(x, y1 - 44, 22, 24); ctx.fillRect(x + 2, y1 - 22, 18, 5); ctx.fillRect(x + 4, y1 - 18, 2, 9); ctx.fillRect(x + 16, y1 - 18, 2, 9);
      }
    };
    floor(0, h / 2, '#4a5a66', false); floor(h / 2, h, '#57676f', true);
    const s = ctx.createLinearGradient(0, 0, 0, h);
    s.addColorStop(0, 'rgba(130,165,190,0.62)'); s.addColorStop(0.45, 'rgba(105,140,165,0.3)'); s.addColorStop(1, 'rgba(70,90,105,0.12)');
    ctx.fillStyle = s; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    [[120, 90], [640, 150]].forEach(([x, b]) => { ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + 260, 0); ctx.lineTo(x + 260 + b, 0); ctx.lineTo(x + b, h); ctx.fill(); });
  }, { height: 512, clamp: true });
  lounge = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.15, metalness: 0.35, emissive: 0x0d1418 });
  lounge.envMapIntensity = 0.9;
  return lounge;
}

let strips = null;
/** An open baggage door: the dark hall, a belt's lit edge, and a curtain of plastic strips. */
function curtainMat() {
  if (strips) return strips;
  const tex = Assets.canvasTex(256, (ctx, w) => {
    const g = ctx.createLinearGradient(0, 0, 0, w);
    g.addColorStop(0, '#14181b'); g.addColorStop(0.7, '#23282c'); g.addColorStop(1, '#3a3f42');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = 'rgba(255,226,170,0.35)'; ctx.fillRect(40, 30, 60, 4); ctx.fillRect(150, 30, 60, 4);
    ctx.fillStyle = '#4d545a'; ctx.fillRect(0, 176, w, 14); ctx.fillStyle = '#b48a1e'; ctx.fillRect(0, 190, w, 4);
    for (let x = 0; x < w; x += 16) {
      const k = Assets.hash(x, 2, 8), low = w - 6 - k * 22;
      ctx.fillStyle = `rgba(196,206,200,${0.16 + k * 0.14})`; ctx.fillRect(x, 0, 15, low);
      ctx.fillStyle = 'rgba(235,240,236,0.28)'; ctx.fillRect(x, 0, 2, low);
    }
  }, { clamp: true });
  strips = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 });
  strips.envMapIntensity = 0.3;
  return strips;
}

let names = null;
function nameMat(B) {
  if (!names) names = B.decalMat(B.signTex([{ text: 'AEROPORTO HUMBERTO DELGADO  ·  LISBOA', y: 0.55, size: 0.66 }], { bg: '#dfe1e0', fg: '#16365c', w: 2048, h: 96 }));
  names.transparent = false; names.depthWrite = true;
  return names;
}
let gate = null;
function gateMat(B) {
  if (!gate) gate = B.decalMat(B.signTex([{ text: '21', y: 0.56, size: 0.78, x: 0.16 }, { text: 'PORTA · GATE', y: 0.55, size: 0.26, x: 0.64 }], { bg: '#ffd400', fg: '#111', w: 512, h: 180 }));
  gate.transparent = false; gate.depthWrite = true;
  return gate;
}
