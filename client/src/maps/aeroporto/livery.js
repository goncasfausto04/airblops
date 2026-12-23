/**
 * The A350's paint: its materials and the canvases drawn for them, all in metres. The scheme is a
 * simplified take on Airbus's house colours: white, a big pale blue title under the windows, a blue fin
 * with lighter sweeps, the blue running on down the rear fuselage to the belly.
 *
 * Canvas frames: the skin's is (x, metres round from the crown), one half per side; the fin's and the
 * wing's are flat projections (x, y) and (|z|, x), one half per face. finUV / wingUV give the matching
 * UVs to wingLoft (world/aircraft.js). Every canvas side is a power of two.
 *
 * API: airframeMaterials(), finUV, wingUV
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { doorRect } from './hull.js';
import { AC, wingAt } from './layout.js';

const DW = AC.doorW, LENGTH = AC.nose - AC.tail;
const BLUE = '#0c2a7a', BLUE_DARK = '#081f5e', PALE = '#86a3d6', LINE = 'rgba(70,78,88,0.45)';
const FONT = '"Arial Black", "Helvetica Neue", Arial, sans-serif';

let mats = null;
/** The airliner's own materials (no vertex colours: the skin and glass are not tinted). */
export function airframeMaterials() {
  if (mats) return mats;
  const std = (o) => new THREE.MeshStandardMaterial(o);
  mats = {
    skin: std({ map: skinTex(), roughness: 0.34, metalness: 0.12 }),
    glass: std({ color: 0x1d2a36, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 }),
    // The same panes from outside only: a lit cabin behind clear glass made the windows look pale
    tint: std({ color: 0x0d141b, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.FrontSide, envMapIntensity: 1.8 }),
    // (the flight deck's glass is darker and more reflective from outside, as on the real thing)
    windscreen: std({ color: 0x14202c, roughness: 0.03, metalness: 0.85, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.FrontSide, envMapIntensity: 2.4 }),
    windowRing: std({ color: 0xbfc3c8, roughness: 0.4, metalness: 0.15, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    windowRingBlue: std({ color: 0x0c2a7a, roughness: 0.4, metalness: 0.15, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    frame: std({ color: 0x3a3e44, roughness: 0.35, metalness: 0.6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }),
    deckReveal: std({ color: 0x3b3f45, roughness: 0.7, side: THREE.DoubleSide }),
    mask: std({ color: 0x0b0d10, roughness: 0.25, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    // (a glow of its own: a hand's breadth deep in the wall, the soft light can't tell it from the wall's inside)
    reveal: std({ color: 0xd9d8d3, roughness: 0.7, side: THREE.DoubleSide, emissive: 0x4a4945 }),
    cowl: std({ map: cowlTex(), roughness: 0.32, metalness: 0.12 }),
    lip: std({ color: 0xc3c8ce, roughness: 0.2, metalness: 0.85 }),
    inlet: std({ color: 0x8f959c, roughness: 0.5, metalness: 0.35 }),
    titanium: std({ color: 0x8b8178, roughness: 0.42, metalness: 0.65 }),
    dark: std({ color: 0x1c1e21, roughness: 0.6, metalness: 0.3 }),
    fan: std({ map: fanTex(), roughness: 0.42, metalness: 0.5 }),
    wing: std({ map: wingTex(), roughness: 0.45, metalness: 0.2 }),
    white: std({ color: 0xd2d5d9, roughness: 0.38, metalness: 0.12, side: THREE.DoubleSide }),
    grey: std({ color: 0x959ca4, roughness: 0.45, metalness: 0.2, side: THREE.DoubleSide }),
    fin: std({ map: finTex(), roughness: 0.36, metalness: 0.12 })
  };
  mats.reveal.userData.glow = 0;   // it lights nothing round it
  return mats;
}

/** Text centred at (cx, cy) canvas px, `size` metres tall, sx / sy px per metre, turned over when dir < 0. */
function title(ctx, str, cx, cy, size, sx, sy, dir, width, o = {}) {
  ctx.save();
  ctx.setTransform(dir * sx / 100, 0, 0, dir * sy / 100, cx, cy);
  ctx.font = `${o.weight || 900} ${size * 100}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  if (o.stroke) { ctx.strokeStyle = o.stroke; ctx.lineWidth = 7; ctx.strokeText(str, 0, 0, width * 100); } else { ctx.fillStyle = o.fill; ctx.fillText(str, 0, 0, width * 100); }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Fuselage
// ---------------------------------------------------------------------------
// A soft deposit at a panel lip, thinning with water run-off (+s) or airflow (−x on the wing).
function streak(ctx, x, y, width, length, opacity) {
  const g = ctx.createLinearGradient(x, y, x, y + length);
  g.addColorStop(0, `rgba(55,49,42,${opacity})`);
  g.addColorStop(1, 'rgba(55,49,42,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - width / 2, y, width, length);
}

function skinTex() {
  const W = 4096, H = 1024, sx = W / LENGTH, sy = H / (6 * Math.PI);
  const sOf = (y) => 3 * Math.acos(Math.max(-1, Math.min(1, (y - 5.2) / 3)));   // metres round from the crown (constant section)
  return Assets.canvasTex(W, (ctx) => {
    ctx.fillStyle = '#d2d5d9'; ctx.fillRect(0, 0, W, H);
    const belly = ctx.createLinearGradient(0, H / 2 - 2.6 * sy, 0, H / 2 + 2.6 * sy);
    belly.addColorStop(0, 'rgba(196,201,207,0)'); belly.addColorStop(0.5, 'rgba(196,201,207,0.8)'); belly.addColorStop(1, 'rgba(196,201,207,0)');
    ctx.fillStyle = belly; ctx.fillRect(0, H / 2 - 2.6 * sy, W, 5.2 * sy);
    [1, -1].forEach((side) => {
      const cx = (x) => (x - AC.tail) * sx, cy = (s) => (side > 0 ? s * sy : H - s * sy);
      ctx.setTransform(sx, 0, 0, side * sy, -AC.tail * sx, side > 0 ? 0 : H);   // (x, s) in metres from here on
      const line = (pts, w = 0.02, c = LINE) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); pts.forEach(([x, s], i) => (i ? ctx.lineTo(x, s) : ctx.moveTo(x, s))); ctx.stroke(); };
      const rr = (x, s, w, h, r) => {
        ctx.beginPath(); ctx.moveTo(x + r, s); ctx.lineTo(x + w - r, s); ctx.quadraticCurveTo(x + w, s, x + w, s + r); ctx.lineTo(x + w, s + h - r); ctx.quadraticCurveTo(x + w, s + h, x + w - r, s + h);
        ctx.lineTo(x + r, s + h); ctx.quadraticCurveTo(x, s + h, x, s + h - r); ctx.lineTo(x, s + r); ctx.quadraticCurveTo(x, s, x + r, s); ctx.closePath();
      };
      // The fin's blue running down the rear fuselage, forward as it goes; the tail cone stays grey
      ctx.fillStyle = '#c3c8ce'; ctx.fillRect(AC.tail, 0, 8, 9.5);
      ctx.fillStyle = BLUE; ctx.beginPath(); ctx.moveTo(-23.2, -0.1); ctx.bezierCurveTo(-22.6, 3, -21.9, 5.4, -17.6, 9.5);
      ctx.lineTo(-23.2, 9.5); ctx.bezierCurveTo(-26.4, 6.4, -28.4, 4, -31, 2.6); ctx.lineTo(-31, -0.1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#d2d5d9'; ctx.beginPath(); ctx.moveTo(-23.2, -0.1); ctx.bezierCurveTo(-22.6, 3, -21.9, 5.4, -17.6, 9.5); ctx.lineTo(-15, 9.5); ctx.lineTo(-15, -0.1); ctx.closePath(); ctx.fill();
      // Barrel joints and the long panels' laps
      [20.1, 13.4, 5.2, -5.6, -13.2, -18.6, -24.6, -28.6].forEach((x) => {
        const joint = [[x, 0], [x, 9.42]];
        line(joint, 0.18, 'rgba(67,61,55,0.055)');
        line(joint, 0.065, 'rgba(67,61,55,0.10)');
        line(joint, 0.018);
      });
      // Water gathers below the lower lap and around the door sills.
      streak(ctx, -0.3, 6.7, 48.6, 0.26, 0.12);
      for (let i = 0; i < 145; i++) {
        const x = -24.6 + Assets.hash(i, side, 43) * 48.6;
        streak(ctx, x, 6.7, 0.02 + Assets.hash(i, 2, 44) * 0.09, 0.12 + Assets.hash(i, 3, 45) * 0.85, 0.14);
      }
      [2.05, 6.7].forEach((s) => line([[-24.6, s], [24, s]], 0.014, 'rgba(70,78,88,0.28)'));
      // The radome's joint, the nose gear's doors
      line([[27.9, 0], [27.75, 9.42]], 0.03);
      line([[21.9, 9.42], [21.9, 8.85], [25.6, 8.95], [25.6, 9.42]], 0.025);
      // Doors: the seam, the sill, a window and the handle (an open door's own panel wears them: doors.js)
      AC.doors.forEach((x, i) => {
        const { t0, t1 } = doorRect(i), s0 = 3 * t0 - 0.07, s1 = 3 * t1 + 0.04, sill = 3 * t1;
        for (const edge of [-1, 1]) {
          const corner = x + edge * (DW / 2 - 0.04);
          streak(ctx, corner, s1, 0.18, 0.54, 0.1);
          streak(ctx, corner, s1, 0.04, 0.87, 0.17);
        }
        rr(x - DW / 2 - 0.07, s0, DW + 0.14, s1 - s0, 0.16); ctx.strokeStyle = 'rgba(60,68,78,0.75)'; ctx.lineWidth = 0.035; ctx.stroke();
        rr(x - 0.1, sill - 1.62, 0.2, 0.28, 0.08); ctx.fillStyle = '#20262c'; ctx.fill();
        rr(x - 0.2, sill - 1.1, 0.4, 0.11, 0.03); ctx.fillStyle = '#7b838c'; ctx.fill();
        ctx.fillStyle = '#b3262b'; ctx.fillRect(x - 0.32, sill - 0.12, 0.64, 0.05);
      });
      // Right side: the forward, aft and bulk cargo doors under the floor
      if (side > 0) [[12.2, 2.9], [-16.2, 2.8], [-19.3, 1.1]].forEach(([x, w]) => {
        rr(x, sOf(3.95), w, 1.75, 0.14); ctx.strokeStyle = 'rgba(60,68,78,0.7)'; ctx.lineWidth = 0.03; ctx.stroke();
        ctx.fillStyle = '#7b838c'; ctx.fillRect(x + w / 2 - 0.15, sOf(3.95) + 1.5, 0.3, 0.07);
      });
      // Static ports, small service hatches and drains
      [[24.9, 5.6], [24.2, 5.6]].forEach(([x, s]) => { ctx.strokeStyle = 'rgba(190,60,50,0.8)'; ctx.lineWidth = 0.02; ctx.strokeRect(x, s, 0.3, 0.3); ctx.fillStyle = '#5a6068'; ctx.fillRect(x + 0.12, s + 0.12, 0.06, 0.06); });
      for (let i = 0; i < 16; i++) { const x = -20 + Assets.hash(i, side + 2, 31) * 42, s = 7 + Assets.hash(i, side + 2, 32) * 1.9, w = 0.3 + Assets.hash(i, 5, 33) * 0.4; rr(x, s, w, 0.35, 0.06); ctx.strokeStyle = 'rgba(70,78,88,0.4)'; ctx.lineWidth = 0.018; ctx.stroke(); }
      // Titles: under the windows, read from either side
      const put = (str, x, y, size, w, o) => title(ctx, str, cx(x), cy(sOf(y)), size, sx, sy, side, w, o);
      put('AIRBUS', 15.9, 4.08, 1.45, 7.0, { fill: PALE });
      put('A350', 11.4, 3.6, 0.82, 2.25, { fill: BLUE });
      put('XWB', 8.6, 3.2, 1.15, 3.4, { stroke: '#8b929a' });
      put('AIRBUS', 24.0, 4.5, 0.22, 1.0, { fill: BLUE });
      put('F-WLIS', -18.4, 4.55, 0.42, 1.9, { fill: BLUE, weight: 700 });
    });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // A few scorch marks from the fighting on the aft fuselage
    for (let i = 0; i < 4; i++) {
      const x = (0.14 + Assets.hash(i, 4, 5) * 0.3) * W, y = (0.25 + Assets.hash(i, 5, 5) * 0.5) * H, r = 60 + Assets.hash(i, 6, 5) * 80;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(20,18,16,0.4)'); g.addColorStop(1, 'rgba(20,18,16,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }, { height: H, clamp: true });   // (repeating, the tail's blue bled onto the radome's tip)
}

// ---------------------------------------------------------------------------
// Fin: (x, y), the +Z face on the left half, the -Z face (seen the other way round) on the right
// ---------------------------------------------------------------------------
const FIN = { x0: -31.6, x1: -17.6, y0: 7, y1: 17.4 };
export const finUV = (x, y, z, plus) => {
  const u = (x - FIN.x0) / (FIN.x1 - FIN.x0);
  return [plus ? u / 2 : 1 - u / 2, (y - FIN.y0) / (FIN.y1 - FIN.y0)];
};
function finTex() {
  const W = 2048, H = 1024, sx = W / 2 / (FIN.x1 - FIN.x0), sy = H / (FIN.y1 - FIN.y0);
  return Assets.canvasTex(W, (ctx) => {
    [1, -1].forEach((face) => {
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath(); ctx.rect(face > 0 ? 0 : W / 2, 0, W / 2, H); ctx.clip();
      ctx.setTransform(face * sx, 0, 0, -sy, face > 0 ? -FIN.x0 * sx : W + FIN.x0 * sx, FIN.y1 * sy);   // (x, y) in metres
      const g = ctx.createLinearGradient(0, FIN.y0, 0, FIN.y1); g.addColorStop(0, BLUE); g.addColorStop(1, BLUE_DARK);
      ctx.fillStyle = g; ctx.fillRect(FIN.x0, FIN.y0, 14, 11);
      // Lighter bands sweeping up from the leading edge and over to the tip's rear
      [['#3c5fb4', 23.5, 12.4, 1.15], ['#86a3d6', 24.6, 13.5, 0.75], ['#3c5fb4', 25.5, 14.5, 0.6], ['#b9c9e8', 26.2, 15.3, 0.4]].forEach(([c, x, y, w]) => {
        ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-x + 1.6, y + 1.2);
        ctx.quadraticCurveTo(-x - 2.4, y - 1.6, -32, y - 2.1); ctx.lineTo(-32, y - 2.1 + w * 0.25);
        ctx.quadraticCurveTo(-x - 2.4, y - 1.6 + w, -x + 1.6, y + 1.2 + w * 1.5); ctx.closePath(); ctx.fill();
      });
      // The white leading edge, the rudder's hinge line and its split, the panel joints
      ctx.strokeStyle = '#e3e6ea'; ctx.lineWidth = 0.75; ctx.beginPath(); ctx.moveTo(-17.8, 7.3); ctx.lineTo(-20.9, 8.6); ctx.lineTo(-27.5, 16.4); ctx.lineTo(-28.6, 17.3); ctx.stroke();
      ctx.strokeStyle = 'rgba(190,205,235,0.55)'; ctx.lineWidth = 0.035;
      [[[-27.0, 7], [-30.0, 17]], [[-28.4, 11.6], [-31, 11.3]], [[-22.4, 10.6], [-27.6, 9.8]], [[-25.3, 14], [-29, 13.4]]].forEach(([a, b]) => { ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); });
      ctx.restore();
      const cx = (face > 0 ? (x) => (x - FIN.x0) * sx : (x) => W - (x - FIN.x0) * sx);
      title(ctx, 'A350', cx(-25.6), (FIN.y1 - 9.35) * sy, 1.75, sx, sy, 1, 5.4, { fill: '#e9ecf0' });
    });
  }, { height: H, clamp: true });
}

// ---------------------------------------------------------------------------
// Wing: (|z|, x), the top on the left half, the underside on the right
// ---------------------------------------------------------------------------
const PLAN = { z0: 2, z1: 30.6, x0: -15.5, x1: 7 };
export const wingUV = (x, y, z, upper) => [((z - PLAN.z0) / (PLAN.z1 - PLAN.z0)) / 2 + (upper ? 0 : 0.5), (x - PLAN.x0) / (PLAN.x1 - PLAN.x0)];
function wingTex() {
  const W = 2048, H = 1024, sz = W / 2 / (PLAN.z1 - PLAN.z0), sx = H / (PLAN.x1 - PLAN.x0);
  return Assets.canvasTex(W, (ctx) => {
    [0, 1].forEach((half) => {
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(half * W / 2, 0, W / 2, H); ctx.clip();
      ctx.setTransform(sz, 0, 0, -sx, half * W / 2 - PLAN.z0 * sz, PLAN.x1 * sx);   // (z, x) in metres
      ctx.fillStyle = half ? '#8d949c' : '#9299a1'; ctx.fillRect(PLAN.z0, PLAN.x0, 30, 24);
      const at = (z, c) => { const p = wingAt(z); return [z, p.le - (p.le - p.te) * c]; };
      const span = (z0, z1, c, n = 12) => Array.from({ length: n + 1 }, (_, i) => at(z0 + ((z1 - z0) * i) / n, c));
      const path = (pts) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); };
      const line = (pts, w = 0.035, c = 'rgba(48,55,64,0.6)') => { path(pts); ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); };
      const panel = (z0, z1, c0, c1, fill) => { path([...span(z0, z1, c0), ...span(z0, z1, c1).reverse()]); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } ctx.strokeStyle = 'rgba(48,55,64,0.6)'; ctx.lineWidth = 0.035; ctx.stroke(); };
      // Slats along the leading edge (bare-metal bright), flaps and the ailerons behind
      [[3.4, 8.8], [11.4, 15], [15, 18.6], [18.6, 22.3], [22.3, 26.6]].forEach(([a, b]) => panel(a, b, -0.02, half ? 0.06 : 0.11, '#b4b9bf'));
      panel(3.2, 10.8, 0.76, 1.03, half ? '#838a92' : '#888f97'); panel(10.9, 19.4, 0.74, 1.04, half ? '#838a92' : '#888f97');
      panel(19.6, 22.6, 0.73, 1.05, '#8c939b'); panel(22.7, 26, 0.73, 1.05, '#8c939b');
      if (!half) {
        // Spoilers, the walkway's edge, the fuel vents
        [[4.2, 7.4], [7.4, 10.6], [11.4, 13.4], [13.4, 15.4], [15.4, 17.4], [17.4, 19.3]].forEach(([a, b]) => panel(a, b, 0.6, 0.75, '#9ca3ab'));
        line([...span(3, 18, 0.18), ...span(3, 18, 0.56).reverse(), at(3, 0.18)], 0.05, 'rgba(60,66,74,0.5)');
      } else {
        // The tanks' oval access panels in a row
        for (let z = 4; z < 26; z += 0.95) { const [a, b] = at(z, 0.38); ctx.beginPath(); ctx.ellipse(a, b, 0.2, 0.34, 0, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(48,55,64,0.4)'; ctx.lineWidth = 0.025; ctx.stroke(); }
      }
      [6.2, 11.1, 16.2, 21.2, 25].forEach((z) => line([at(z, 0.1), at(z, 0.6)], 0.03, 'rgba(48,55,64,0.35)'));
      // Grime in the flap hinges, drawn aft in fine streaks over the control surfaces.
      for (const [a, b, chord] of [[3.2, 10.8, 0.76], [10.9, 19.4, 0.74], [19.6, 26, 0.73]]) {
        line(span(a, b, chord), 0.16, 'rgba(45,42,38,0.12)');
        for (let i = 0; i < 64; i++) {
          const z = a + (b - a) * Assets.hash(i, half, 51);
          const [, x] = at(z, chord);
          streak(ctx, z, x, 0.03 + Assets.hash(i, 4, 52) * 0.1, -0.9 * Assets.hash(i, 5, 53), 0.23);
        }
      }
      // The blended tip in the fin's blue
      ctx.fillStyle = BLUE; ctx.beginPath(); ctx.moveTo(28.1, -8); ctx.lineTo(28.7, -16); ctx.lineTo(32, -16); ctx.lineTo(32, -8); ctx.closePath(); ctx.fill();
      ctx.restore();
    });
  }, { height: H, clamp: true });
}

// ---------------------------------------------------------------------------
// Engines
// ---------------------------------------------------------------------------
/** The cowl: u round it (0 = the +Z side, 0.25 = the top), v aft from the lip. */
function cowlTex() {
  return Assets.canvasTex(1024, (ctx, w, h) => {
    ctx.fillStyle = '#d2d5d9'; ctx.fillRect(0, 0, w, h);
    const y = (v) => (1 - v) * h;
    ctx.strokeStyle = 'rgba(60,68,78,0.7)'; ctx.lineWidth = 3;
    [0.2, 0.52].forEach((v) => { ctx.beginPath(); ctx.moveTo(0, y(v)); ctx.lineTo(w, y(v)); ctx.stroke(); });   // inlet / fan cowl / reverser
    ctx.lineWidth = 2; [0.17, 0.33, 0.75].forEach((u) => { ctx.beginPath(); ctx.moveTo(u * w, y(0.2)); ctx.lineTo(u * w, y(1)); ctx.stroke(); });   // hinges, the latches' line
    ctx.fillStyle = '#8f969e'; for (let i = 0; i < 5; i++) ctx.fillRect(0.742 * w, y(0.26 + i * 0.055), 0.016 * w, 5);
    [0.06, 0.44].forEach((u) => {
      ctx.fillStyle = BLUE; ctx.fillRect(u * w - 13, y(0.34), 26, 22);
      ctx.strokeStyle = 'rgba(190,60,50,0.85)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo((u - 0.035) * w, y(0.46)); ctx.lineTo((u - 0.035) * w, y(0.24)); ctx.stroke();
      ctx.strokeStyle = 'rgba(60,68,78,0.6)'; ctx.strokeRect((u + 0.05) * w, y(0.42), 34, 40); ctx.strokeRect((u - 0.09) * w, y(0.7), 46, 30);
    });
    ctx.fillStyle = 'rgba(70,66,60,0.16)'; ctx.fillRect(0, 0, w, y(0.95));
    for (let i = 0; i < 70; i++) { ctx.fillStyle = 'rgba(80,80,80,0.05)'; ctx.fillRect(Assets.hash(i, 1, 41) * w, Assets.hash(i, 2, 41) * h * 0.8, 3, 60 + Assets.hash(i, 3, 41) * 120); }
  }, { height: 512 });
}

/** The fan face: swept titanium blades round the hub, dark gaps between them. */
function fanTex() {
  return Assets.canvasTex(512, (ctx, w) => {
    const c = w / 2, R = w / 2;
    ctx.fillStyle = '#0a0b0d'; ctx.fillRect(0, 0, w, w);
    const n = 22;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = a0 + (Math.PI * 2 / n) * 0.66, sweep = 0.38;
      const p = (r, a) => [c + Math.cos(a) * r * R, c + Math.sin(a) * r * R];
      ctx.beginPath();
      ctx.moveTo(...p(0.3, a0)); ctx.quadraticCurveTo(...p(0.66, a0 + sweep * 0.4), ...p(0.97, a0 + sweep));
      ctx.lineTo(...p(0.97, a1 + sweep)); ctx.quadraticCurveTo(...p(0.66, a1 + sweep * 0.4), ...p(0.3, a1));
      ctx.closePath();
      const [gx, gy] = p(0.66, a0 + sweep * 0.4), [hx, hy] = p(0.66, a1 + sweep * 0.4), g = ctx.createLinearGradient(gx, gy, hx, hy);
      g.addColorStop(0, '#9aa0a8'); g.addColorStop(0.25, '#6a7078'); g.addColorStop(1, '#3a3e44');
      ctx.fillStyle = g; ctx.fill();
    }
    ctx.fillStyle = '#2a2d31'; ctx.beginPath(); ctx.arc(c, c, 0.31 * R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#15171a'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(c, c, 0.985 * R, 0, Math.PI * 2); ctx.stroke();
  }, { clamp: true });
}
