/**
 * The A350 cabin's materials, the canvases drawn for them, and its lights. The cabin is lit by its own
 * glow (low diffuse, little of the sky's environment, whose brown ground colour would tint the ceilings):
 * the mood lighting (cool light out of the ceiling's coves, warm light down the side walls) is painted
 * into the emissive maps, so it costs no lights. At night they drop to a quarter and flicker now and then;
 * the screens, the EXIT signs and the floor's path lights stay on.
 *
 * API: cabinMaterials(M), cabinNight(on), updateCabin(dt), dimAtNight(material), BIN_DOOR, PSU, PANEL (metres of one texture repeat)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';

/** Metres along the cabin of one repeat: a bin door, a service unit, a wall panel (two windows). */
export const BIN_DOOR = 1.16, PSU = 0.79, PANEL = 1.27;
const FONT = '"Helvetica Neue", Arial, sans-serif';

let mats = null;
export function cabinMaterials(M) {
  if (mats) return mats;
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, envMapIntensity: 0.15, ...o });
  const glow = (map, k, o = {}) => std({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: k, color: 0x8c8c8c, ...o });
  const sign = (map, k) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: k, roughness: 0.3 });
  const light = (color, k) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: k, roughness: 1 });
  // (the maps' own seat cloth is already dark blue: here the tint is the colour)
  const cloth = M.seat.clone(); cloth.onBeforeCompile = M.seat.onBeforeCompile; cloth.customProgramCacheKey = M.seat.customProgramCacheKey;
  cloth.color.setHex(0xffffff); cloth.emissive.setHex(0x0b0f18); cloth.vertexColors = true;
  mats = {
    wall: glow(wallTex(), 0.46, { side: THREE.BackSide, roughness: 0.85 }),
    ceiling: glow(ceilingTex(), 0.62, { roughness: 0.9 }),
    bin: glow(binTex(), 0.5, { roughness: 0.5 }),
    psu: glow(psuTex(), 0.42, { roughness: 0.6 }),
    plain: std({ color: 0x5a5a5a, emissive: 0xb9b8b4, side: THREE.DoubleSide, roughness: 0.9 }),
    plastic: std({ color: 0xbdbdbd, emissive: 0x72716e, roughness: 0.55 }),
    cap: std({ color: 0xa8a8a8, emissive: 0x6a6966, side: THREE.DoubleSide, roughness: 0.6 }),
    bezel: std({ color: 0xb4b4b2, emissive: 0x83817c, roughness: 0.5 }),
    cool: light(0xbfd6ff, 1.5), warm: light(0xffe9cf, 1.35), path: light(0x3f7dff, 0.9),
    screen: sign(screenTex(), 0.95), exit: sign(exitTex(), 1.1),
    cover: std({ map: coverTex(), color: 0xc4c4c4, emissive: 0x2c2c2b }),
    galley: glow(galleyTex(), 0.22, { roughness: 0.45 }), lav: glow(lavTex(), 0.25, { roughness: 0.6 }),
    seat: cloth, fabric: M.fabric, dark: M.dark, alu: M.alu
  };
  ['wall', 'ceiling', 'bin', 'psu', 'plain', 'plastic', 'cap', 'bezel', 'cool', 'warm', 'cover', 'galley', 'lav'].forEach((k) => lights.set(mats[k], mats[k].emissiveIntensity));
  return mats;
}

// ---- Cabin lights: down at night, and flickering now and then ----
const NIGHT = 0.26;
const lights = new Map();       // material -> its daytime emissive intensity
let night = false, flick = 0, nextFlick = 3;
const dimTo = (k) => lights.forEach((ei, m) => { m.emissiveIntensity = ei * k; });

/** Another of the cabin's glowing materials (the door linings, doors.js), dimmed along with the rest. */
export function dimAtNight(m) { lights.set(m, m.emissiveIntensity); return m; }

export function cabinNight(on) {
  night = on; flick = 0; nextFlick = 2 + Math.random() * 4;
  dimTo(on ? NIGHT : 1);
}

export function updateCabin(dt) {
  if (!night || !lights.size) return;
  if (flick > 0) {
    flick -= dt;
    dimTo(flick > 0 ? NIGHT * (Math.random() < 0.45 ? 0.12 : 1.15) : NIGHT);
  } else if ((nextFlick -= dt) <= 0) {
    flick = 0.25 + Math.random() * 1.1; nextFlick = 4 + Math.random() * 9;
  }
}

// ---------------------------------------------------------------------------
// Textures. The swept surfaces (cabin.js sweep) run u along the cabin and v across the profile.
// ---------------------------------------------------------------------------
const gradient = (ctx, y0, y1, stops) => { const g = ctx.createLinearGradient(0, y0, 0, y1); stops.forEach(([k, c]) => g.addColorStop(k, c)); return g; };

/**
 * The lining round the section (v = 1 - t / 2π), one panel wide: the warm wash under the bins fading
 * down to the windows, the dado below the armrests, the panels' joint at the edge. Mirrored.
 */
function wallTex() {
  return Assets.canvasTex(128, (ctx, w, h) => {
    const y = (t) => (t / (2 * Math.PI)) * h;
    [false, true].forEach((flip) => {
      ctx.save(); if (flip) { ctx.translate(0, h); ctx.scale(1, -1); }
      ctx.fillStyle = gradient(ctx, 0, h / 2, [[0, '#d9dbe0'], [0.38, '#dcdcdc'], [0.395, '#fff1dc'], [0.44, '#f6ead9'], [0.5, '#e6e2da'], [0.553, '#d6d3cd'], [0.554, '#8f8d88'], [0.559, '#8f8d88'], [0.56, '#aeaca6'], [0.75, '#8c8a85'], [1, '#7d7b77']]);
      ctx.fillRect(0, 0, w, h / 2 + 1);
      ctx.fillStyle = 'rgba(90,86,80,0.35)'; ctx.fillRect(0, y(1.1), 1.5, y(1.2));
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(2, y(1.1), 1.5, y(0.64));
      ctx.restore();
    });
  }, { height: 1024 });
}

/** A ceiling panel: cool light out of the coves at both edges, the joint between panels. */
function ceilingTex() {
  return Assets.canvasTex(128, (ctx, w, h) => {
    ctx.fillStyle = gradient(ctx, 0, h, [[0, '#6f9fff'], [0.12, '#94b7ff'], [0.32, '#cfdcf2'], [0.5, '#e6e6e6'], [0.68, '#cfdcf2'], [0.88, '#94b7ff'], [1, '#6f9fff']]);
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(80,90,105,0.45)'; ctx.fillRect(0, 0, 1, h);
  }, { height: 256 });
}

/** A bin door (v from its lower lip to the cove above): the joint either side, the latch, the row's number. */
function binTex() {
  return Assets.canvasTex(256, (ctx, w, h) => {
    ctx.fillStyle = gradient(ctx, 0, h, [[0, '#c3d6fa'], [0.12, '#dbe3f0'], [0.4, '#e4e3df'], [0.75, '#cfcdc8'], [0.93, '#b3b1ac'], [1, '#a09e99']]);
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(60,62,66,0.75)'; ctx.fillRect(0, h * 0.06, 2, h * 0.87); ctx.fillRect(0, h * 0.925, w, 2); ctx.fillRect(0, h * 0.06, w, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(2, h * 0.06, 1, h * 0.86);
    ctx.fillStyle = '#5b5f64'; ctx.fillRect(w / 2 - 14, h * 0.86, 28, h * 0.05);
    ctx.fillStyle = '#8d9196'; ctx.fillRect(w / 2 - 12, h * 0.865, 24, h * 0.015);
  });
}

/** The service units under the bins: reading lights, air outlets, the lit signs, a speaker. */
function psuTex() {
  return Assets.canvasTex(256, (ctx, w, h) => {
    ctx.fillStyle = '#bdbcb8'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(60,62,66,0.5)'; ctx.fillRect(0, 0, 2, h);
    ctx.fillStyle = '#8a8c8f'; ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.42, w * 0.23, h * 0.085, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a3d41'; ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.42, w * 0.215, h * 0.07, 0, 0, Math.PI * 2); ctx.fill();
    [0.36, 0.455, 0.545, 0.64].forEach((u, i) => { ctx.fillStyle = i % 3 ? '#fff6dd' : '#8d9196'; ctx.beginPath(); ctx.arc(w * u, h * 0.42, w * 0.019, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#24272b'; ctx.fillRect(w * 0.4, h * 0.62, w * 0.2, h * 0.07);
    ctx.fillStyle = '#ffb347'; ctx.fillRect(w * 0.425, h * 0.64, w * 0.06, h * 0.03); ctx.fillRect(w * 0.515, h * 0.64, w * 0.06, h * 0.03);
    ctx.fillStyle = 'rgba(60,62,66,0.5)'; for (let i = 0; i < 7; i++) for (let k = 0; k < 3; k++) ctx.fillRect(w * (0.8 + i * 0.02), h * (0.68 + k * 0.03), 2, 2);
  });
}

/** Seat-back screens: the welcome page over a dusk sky, the flight's line along the bottom. */
function screenTex() {
  return Assets.canvasTex(256, (ctx, w, h) => {
    ctx.fillStyle = '#030406'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = gradient(ctx, 0, h, [[0, '#0b2a5c'], [0.55, '#1f6f9e'], [1, '#8fd0c8']]); ctx.fillRect(5, 5, w - 10, h - 10);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(w * 0.16, h * 0.66); ctx.quadraticCurveTo(w * 0.5, h * 0.42, w * 0.84, h * 0.6); ctx.stroke();
    [[0.16, 0.66], [0.84, 0.6]].forEach(([a, b]) => { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(w * a, h * b, 4, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = `bold 21px ${FONT}`; ctx.fillText('BEM-VINDO A BORDO', w / 2, h * 0.28, w * 0.84);
    ctx.font = `14px ${FONT}`; ctx.fillText('Welcome aboard the A350', w / 2, h * 0.4, w * 0.8);
    ctx.fillStyle = 'rgba(4,16,34,0.6)'; ctx.fillRect(5, h * 0.8, w - 10, h * 0.2 - 5);
    ctx.fillStyle = '#dfe7ef'; ctx.font = `13px ${FONT}`; ctx.fillText('LIS  02:14      BOARDING', w / 2, h * 0.92, w * 0.84);
  }, { height: 160 });
}

/** The cloth over a headrest. */
function coverTex() {
  return Assets.canvasTex(128, (ctx, w, h) => {
    ctx.fillStyle = '#a9bddb'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(60,85,135,0.35)'; ctx.lineWidth = 2; ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#44639c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `bold 20px ${FONT}`; ctx.fillText('A350', w / 2, h * 0.78, w * 0.7);
  }, { height: 128 });
}

/**
 * The galley's faces, three bands: standard units and the ovens' row above the black recess, and the
 * trolley bays below the worktop. v: trolleys 0..0.45, ovens 0.45..0.75, the upper units 0.75..1.
 */
function galleyTex() {
  return Assets.canvasTex(1024, (ctx, w, h) => {
    const box = (x, y, bw, bh, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, bw, bh); };
    const rim = (x, y, bw, bh, c = '#7d8288', lw = 3) => { ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.strokeRect(x, y, bw, bh); };
    const latch = (x, y) => { box(x - 5, y, 10, 16, '#a3172b'); box(x - 5, y, 10, 5, '#d0394c'); };
    box(0, 0, w, h, '#9a9fa5');
    // Upper units: pale doors in aluminium frames, red quarter-turn latches, a placard here and there
    for (let i = 0; i < 8; i++) {
      const x = (i * w) / 8 + 5, bw = w / 8 - 10, y = 8, bh = h * 0.25 - 16;
      box(x, y, bw, bh, '#d4d3ce'); rim(x, y, bw, bh); latch(x + bw * 0.3, y + bh - 14); latch(x + bw * 0.7, y + bh - 14);
      if (i % 3 === 1) { box(x + bw * 0.2, y + 14, bw * 0.6, 36, '#f3f1ea'); ctx.fillStyle = '#7b8087'; for (let k = 0; k < 4; k++) ctx.fillRect(x + bw * 0.25, y + 20 + k * 7, bw * (0.3 + 0.2 * ((k * 7) % 3) / 2), 2); } else box(x + bw * 0.32, y + 20, bw * 0.36, 8, '#8b9096');
    }
    // The ovens' row: ovens (black control strip, round handle), the boilers and taps in the middle
    const y0 = h * 0.25, oh = h * 0.3; box(0, y0, w, oh, '#191b1e');
    [0, 1, 2, 5, 6, 7].forEach((i) => {
      const x = (i * w) / 8 + 6, bw = w / 8 - 12;
      box(x, y0 + 8, bw, oh - 14, '#dcdbd6'); rim(x, y0 + 8, bw, oh - 14, '#6b7076');
      box(x + 4, y0 + 12, bw - 8, oh * 0.2, '#15171a'); box(x + 12, y0 + 18, 34, oh * 0.11, '#27425c'); box(x + bw - 22, y0 + 20, 10, 10, '#2d8cff');
      ctx.fillStyle = '#b3b7bb'; ctx.beginPath(); ctx.arc(x + bw * 0.66, y0 + oh * 0.6, 19, 0, Math.PI * 2); ctx.fill(); rim(x + bw * 0.66 - 17, y0 + oh * 0.6 - 4, 34, 8, '#5e6369', 4);
    });
    [3, 4].forEach((i) => {
      const x = (i * w) / 8 + 6, bw = w / 8 - 12;
      box(x, y0 + 8, bw, oh * 0.42, '#c9c8c3'); rim(x, y0 + 8, bw, oh * 0.42, '#6b7076'); box(x + 20, y0 + 22, 14, 14, '#36b257'); box(x + 44, y0 + 22, 14, 14, '#d99a2b');
      box(x + bw * 0.42, y0 + oh * 0.48, bw * 0.16, 24, '#a9adb1'); box(x + bw * 0.25, y0 + oh * 0.48 + 20, bw * 0.5, 8, '#c4c8cc');
      box(x + 8, y0 + oh - 14, bw - 16, 8, '#4d5257');
    });
    // Trolley bays: two doors each, the retaining latches above, a kick plate along the floor
    const t0 = h * 0.55, th = h - t0; box(0, t0, w, th, '#7d8288');
    for (let i = 0; i < 8; i++) {
      const x = (i * w) / 8 + 5, bw = w / 8 - 10, blue = i === 6, c = blue ? '#27437c' : '#c9c8c3';
      box(x, t0 + 22, bw, th - 52, c); rim(x, t0 + 22, bw, th - 52, '#686d73'); ctx.fillStyle = 'rgba(70,74,80,0.7)'; ctx.fillRect(x, t0 + 22 + (th - 52) * 0.48, bw, 2);
      box(x + bw * 0.3, t0 + 34, bw * 0.4, 12, '#8f949a'); latch(x + bw * 0.25, t0 + 4); latch(x + bw * 0.75, t0 + 4);
      if (i % 2 === 0) box(x + bw * 0.38, t0 + 66, bw * 0.24, 10, '#e2c23a');
    }
    box(0, h - 26, w, 26, '#8b9096');
  }, { height: 1024 });
}

/** A lavatory door: the bi-fold panel with its sign plate, the lit "vacant" window, the handle, the ashtray. */
function lavTex() {
  return Assets.canvasTex(256, (ctx, w, h) => {
    ctx.fillStyle = '#d9d7d1'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#8f9297'; ctx.lineWidth = 6; ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = 'rgba(80,82,86,0.6)'; ctx.fillRect(w / 2 - 1.5, 8, 3, h - 16);
    ctx.fillStyle = '#2b5fae'; ctx.fillRect(w * 0.16, h * 0.1, 52, 52);
    ctx.fillStyle = '#fff'; [0.205, 0.3].forEach((u, i) => { const x = w * u + 4; ctx.beginPath(); ctx.arc(x, h * 0.1 + 13, 5, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - (i ? 8 : 5), h * 0.1 + 40); ctx.lineTo(x - (i ? 2 : 5), h * 0.1 + 20); ctx.lineTo(x + (i ? 2 : 5), h * 0.1 + 20); ctx.lineTo(x + (i ? 8 : 5), h * 0.1 + 40); ctx.fill(); });
    ctx.fillStyle = '#23262a'; ctx.fillRect(w * 0.58, h * 0.45, 74, 22); ctx.fillStyle = '#39c463'; ctx.font = `bold 13px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('VACANT', w * 0.58 + 37, h * 0.45 + 16, 66);
    ctx.fillStyle = '#9ea3a8'; ctx.fillRect(w * 0.58, h * 0.51, 46, 12); ctx.fillStyle = '#c3c7cb'; ctx.fillRect(w * 0.58, h * 0.51, 46, 4);
    ctx.fillStyle = '#9ea3a8'; ctx.fillRect(w * 0.2, h * 0.5, 34, 20);
    ctx.fillStyle = '#b9bbbd'; ctx.fillRect(10, h * 0.93, w - 20, h * 0.055);
  }, { height: 512 });
}

/** The exit sign: a white figure at a doorway and the arrow, on green. */
function exitTex() {
  return Assets.canvasTex(256, (ctx, w, h) => {
    ctx.fillStyle = '#0b8f4a'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f2fff6'; ctx.fillRect(w * 0.06, h * 0.14, w * 0.2, h * 0.72); ctx.fillStyle = '#0b8f4a'; ctx.fillRect(w * 0.085, h * 0.22, w * 0.15, h * 0.64);
    ctx.fillStyle = '#f2fff6'; ctx.font = `bold 44px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('EXIT', w * 0.5, h / 2 + 2, w * 0.4);
    ctx.beginPath(); ctx.moveTo(w * 0.94, h / 2); ctx.lineTo(w * 0.84, h * 0.22); ctx.lineTo(w * 0.84, h * 0.4); ctx.lineTo(w * 0.74, h * 0.4); ctx.lineTo(w * 0.74, h * 0.6); ctx.lineTo(w * 0.84, h * 0.6); ctx.lineTo(w * 0.84, h * 0.78); ctx.fill();
  }, { height: 80 });
}
