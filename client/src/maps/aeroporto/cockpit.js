/**
 * The A350's flight deck, behind the cockpit door (x AC.cabin.cockpit) up to
 * the instrument panel (x AC.cabin.fwd). Laid out after the real one: six large
 * displays (five across the panel, the outer ones turned in, the sixth below
 * the middle one), the glareshield with the flight control unit and the master
 * warning lights, the pedestal with the thrust levers and the two keyboards,
 * sidesticks on the side consoles, two pilot seats, the overhead panel, and the
 * observer seat folded on the bulkhead. The windscreen and the side windows
 * are holes in the nose (hull.js), glazed, with the black mask round them.
 *
 * You can walk in by the open cockpit door and stand behind the pilots' seats; from the seat backs
 * forward it is solid to bodies, not to shots (AC.cabin.seats, a350.js hullColliders).
 *
 * API: flightDeck(B, M)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { fuselageLoft, loftPatch, loftPoint } from '../../world/aircraft.js';
import { COCKPIT_OUTLINES, F, HULL, HULL_XS, INSET, TS, inHole, liningHalf, minHalf, sec } from './hull.js';
import { AC, COCKPIT_PATCH } from './layout.js';
import { slab } from './seats.js';

const inner = { groundY: F, cast: false, ao: false };
const C = AC.cabin.cockpit, P = AC.cabin.fwd, ROOF = F + 2.47;
const metal = { surface: 'metal' };

let mats = null;
function materials(M) {
  if (mats) return mats;
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, ...o });
  const glow = (map, k = 1) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: k, roughness: 0.35 });
  const lit = (map) => new THREE.MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.35, roughness: 0.6 });
  mats = {
    wall: std({ color: 0xffffff, emissive: 0x2b2e33, side: THREE.BackSide }),
    panel: std({ color: 0xffffff, emissive: 0x111214, roughness: 0.6 }),
    pfd: glow(pfdTex()), nd: glow(ndTex()), ewd: glow(ewdTex()), sd: glow(sdTex()),
    fcu: lit(fcuTex()), overhead: lit(overheadTex()), pedestal: lit(pedestalTex()),
    lamp: new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff2a1a, emissiveIntensity: 1.4 }),
    caution: new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffa21a, emissiveIntensity: 1.2 }),
    seat: M.seat, fabric: M.fabric, dark: M.dark, alu: M.alu, rubber: M.rubber
  };
  return mats;
}

export function flightDeck(B, M) {
  const m = materials(M);
  // Lining from the cockpit door to the radome, with the window holes; a disc closes it in front
  const stations = HULL.filter(([x]) => x >= C - 1e-3 && x <= 28.2 + 1e-3);
  B.vis(fuselageLoft(stations, { ts: TS, inset: INSET, skip: inHole }), m.wall, 0, 0, 0, { ...inner, tint: 0x5e6268, keepUV: true });
  // (round the windows the lining is rebuilt like the skin, with the same rounded openings)
  [1, -1].forEach((side) => {
    const { x0, x1, t1 } = COCKPIT_PATCH, flip = (t) => (side > 0 ? t : Math.PI * 2 - t);
    const xs = HULL_XS.filter((x) => x > x0 + 1e-4 && x < x1 - 1e-4), ts = TS.filter((t) => t > 1e-4 && t < t1 - 1e-4);
    const rect = [[x0, 0], ...xs.map((x) => [x, 0]), [x1, 0], ...ts.map((t) => [x1, t]), [x1, t1], ...[...xs].reverse().map((x) => [x, t1]), [x0, t1], ...[...ts].reverse().map((t) => [x0, t])];
    const holes = COCKPIT_OUTLINES.slice(side > 0 ? 0 : 3, side > 0 ? 3 : 6);
    B.vis(loftPatch(HULL, rect.map(([x, t]) => [x, flip(t)]), holes, { inset: INSET, max: 0.15 }), m.wall, 0, 0, 0, { ...inner, tint: 0x5e6268 });
  });
  const [hw, hh, cy] = sec(28.2);
  B.vis(Assets.getGeo('a350NoseDisc', () => new THREE.CircleGeometry(1, 24)), m.panel, 28.2, cy, 0, { sx: hw - INSET + 0.02, sy: hh - INSET + 0.02, ry: -Math.PI / 2, tint: 0x2a2c30, ...inner });

  // Floor and ceiling
  const fw = minHalf(C, P, F) - 0.05;
  B.vis(Assets.boxGeo(P - C, 0.06, fw * 2), m.fabric, (C + P) / 2, F - 0.03, 0, { tint: 0x2e3135, ...inner });
  const rw = Math.min(liningHalf(C, ROOF), liningHalf(25.3, ROOF));
  B.vis(Assets.boxGeo(25.3 - C, 0.05, rw * 2), m.panel, (C + 25.3) / 2, ROOF + 0.025, 0, { tint: 0x6b6f75, ...inner });
  B.vis(Assets.boxGeo(0.5, 0.02, 0.5), m.alu, 24.5, ROOF - 0.005, 0, { tint: 0xfff4dc, ...inner });   // dome light

  instrumentPanel(B, m);
  glareshield(B, m);
  pedestal(B, m);
  [-1, 1].forEach((s) => { pilotSeat(B, m, s); sideConsole(B, m, s); });
  overheadPanel(B, m);
  observer(B, m);
  wipers(B, m);
}

// ---------------------------------------------------------------------------
// Panel, glareshield, pedestal
// ---------------------------------------------------------------------------
/** The main instrument panel: a block to the nose with the displays on its face. */
function instrumentPanel(B, m) {
  const top = F + 0.92, w = 1.42;
  B.box(P + 0.25, (F + top) / 2, 0, 0.5, top - F, w * 2, m.panel, { tint: 0x3b3e43, ...inner, ...metal });
  // Displays, 15 in each: PFD outboard (turned in), ND inboard, the engine display in the middle, the system display below it
  // (ry turns a display in toward its pilot, rz tips its face up; the screen stands 10 mm proud of its frame's middle)
  const disp = (mat, z, y, x = P - 0.012, ry = 0, rz = 0) => {
    B.vis(Assets.boxGeo(0.03, 0.34, 0.44), m.dark, x, y, z, { ry, rz, ...inner });
    B.vis(Assets.boxGeo(0.008, 0.29, 0.39), mat, x - 0.015 * Math.cos(ry) * Math.cos(rz), y - 0.015 * Math.sin(rz), z + 0.015 * Math.sin(ry), { ry, rz, cast: false });
  };
  [-1, 1].forEach((s) => {
    B.box(P - 0.12, F + 0.46, s * 1.15, 0.24, 0.92, 0.5, m.panel, { ry: -s * 0.35, tint: 0x3b3e43, ...inner, ...metal });
    // (the turned block's face is 0.12 m ahead of its middle)
    disp(m.pfd, s * (1.15 - Math.sin(0.35) * 0.13), F + 0.7, P - 0.12 - Math.cos(0.35) * 0.13, -s * 0.35);
    disp(m.nd, s * 0.6, F + 0.7);
  });
  disp(m.ewd, 0, F + 0.7);
  disp(m.sd, 0, F + 0.52, P - 0.17, 0, -1.1);   // lying back between the panel and the pedestal, so you can read it over the levers
  // Rudder pedals under the panel
  [-0.58, 0.58].forEach((z) => [-0.12, 0.12].forEach((dz) => B.vis(Assets.boxGeo(0.06, 0.24, 0.1), m.dark, P - 0.25, F + 0.18, z + dz, { rz: -0.4, ...inner })));
}

function glareshield(B, m) {
  // (under the windscreen's lower edge, which is at F + 1.03 at its back)
  const y = F + 0.9;
  B.vis(Assets.boxGeo(0.62, 0.12, 2.3), m.dark, P + 0.22, y + 0.06, 0, inner);
  B.vis(Assets.boxGeo(0.5, 0.1, 1.3), m.dark, P + 0.65, y + 0.05, 0, inner);
  // Its rear face: the FCU in the middle, the EFIS panels either side, master warning and caution lights
  B.vis(Assets.boxGeo(0.012, 0.115, 2.2), m.fcu, P - 0.095, y + 0.06, 0, { ...inner, keepUV: true });
  [-1, 1].forEach((s) => {
    B.vis(Assets.boxGeo(0.02, 0.035, 0.06), m.lamp, P - 0.1, y + 0.08, s * 0.98, { cast: false });
    B.vis(Assets.boxGeo(0.02, 0.035, 0.06), m.caution, P - 0.1, y + 0.035, s * 0.98, { cast: false });
  });
}

function pedestal(B, m) {
  const x0 = 25.3, x1 = P - 0.3, top = F + 0.72;
  B.box((x0 + x1) / 2, (F + top) / 2, 0, x1 - x0, top - F, 0.5, m.panel, { tint: 0x3b3e43, ...inner, ...metal });
  B.vis(Assets.boxGeo(0.46, 0.012, x1 - x0 - 0.04), m.pedestal, (x0 + x1) / 2, top + 0.006, 0, { ...inner, keepUV: true, ry: -Math.PI / 2 });
  // Thrust levers (two, at idle), the speed brake and the flap lever
  [-0.07, 0.07].forEach((z) => {
    B.vis(Assets.boxGeo(0.03, 0.2, 0.03), m.alu, x1 - 0.42, top + 0.1, z, { rz: 0.3, ...inner });
    B.vis(Assets.boxGeo(0.06, 0.035, 0.1), m.dark, x1 - 0.45, top + 0.19, z, inner);
  });
  B.vis(Assets.boxGeo(0.02, 0.14, 0.02), m.alu, x1 - 0.42, top + 0.07, -0.19, { rz: 0.2, ...inner });
  B.vis(Assets.boxGeo(0.05, 0.03, 0.05), m.dark, x1 - 0.43, top + 0.14, -0.19, inner);
  B.vis(Assets.boxGeo(0.02, 0.14, 0.02), m.alu, x1 - 0.42, top + 0.07, 0.19, { rz: 0.2, ...inner });
  B.vis(Assets.boxGeo(0.06, 0.04, 0.03), m.alu, x1 - 0.43, top + 0.14, 0.19, { tint: 0xdddddd, ...inner });
}

// ---------------------------------------------------------------------------
// Seats, consoles, overhead, observer seat
// ---------------------------------------------------------------------------
function pilotSeat(B, m, s) {
  const x = 25.55, z = s * 0.62, leather = { tint: 0x9a9690, ...inner };
  B.vis(Assets.boxGeo(0.42, 0.34, 0.36), m.dark, x, F + 0.17, z, inner);   // the column on its rails
  [-0.16, 0.16].forEach((dz) => B.vis(Assets.boxGeo(0.9, 0.03, 0.04), m.alu, x, F + 0.015, z + dz, inner));
  B.vis(slab(0.56, 0.52, 0.15, 0.1, 'y', 0.045), m.seat, x + 0.03, F + 0.48, z, leather);
  B.vis(slab(0.5, 0.82, 0.14, 0.1, 'x', 0.045), m.seat, x - 0.27, F + 0.94, z, { rz: 0.16, ...leather });
  B.vis(slab(0.3, 0.2, 0.12, 0.07, 'x', 0.04), m.seat, x - 0.36, F + 1.45, z, { rz: 0.16, ...leather });
  [-1, 1].forEach((e) => B.vis(Assets.chamferBox(0.4, 0.05, 0.07, 0.02), m.dark, x - 0.02, F + 0.76, z + e * 0.27, inner));
  // Sheepskin over the back
  B.vis(Assets.boxGeo(0.02, 0.6, 0.42), m.fabric, x - 0.19, F + 0.95, z, { rz: 0.16, tint: 0xc9bca4, ...inner });
  B.collider(x - 0.08, F + 0.7, z, 0.66, 1.4, 0.56, 0, { surface: 'fabric', map: false });
}

function sideConsole(B, m, s) {
  // (lower ahead of the sidestick, so the pilot sees the whole outer display over it)
  const x0 = 25.0, x1 = 26.22, x2 = P - 0.05, z0 = 0.98, z1 = 1.58, h = F + 0.68, low = F + 0.46, zc = s * (z0 + z1) / 2;
  B.box((x0 + x1) / 2, (F + h) / 2, zc, x1 - x0, h - F, z1 - z0, m.panel, { tint: 0x3b3e43, ...inner, ...metal });
  B.box((x1 + x2) / 2, (F + low) / 2, zc, x2 - x1, low - F, z1 - z0 - 0.01, m.panel, { tint: 0x3b3e43, ...inner, ...metal });
  B.vis(slab(+(x1 - x0 - 0.05).toFixed(3), 0.54, 0.02, 0.06, 'y', 0.006), m.panel, (x0 + x1) / 2, h + 0.004, zc, { tint: 0x565b62, ...inner });
  // Sidestick (outboard of each seat): its boot and the grip, raked forward
  const sx = 26.05, sz = s * 1.2;
  B.vis(Assets.cylGeo(0.05, 0.06, 0.05, 10), m.rubber, sx, h + 0.035, sz, inner);
  B.vis(Assets.cylGeo(0.022, 0.026, 0.14, 8), m.dark, sx + 0.02, h + 0.11, sz, { rz: -0.2, ...inner });
  B.vis(Assets.chamferBox(0.06, 0.11, 0.05, 0.02), m.dark, sx + 0.04, h + 0.2, sz, { rz: -0.25, ...inner });
  // Tiller, a flight bag (ahead of AC.cabin.seats: behind it, it shoved players into the wall) and the oxygen mask box against the wall
  B.vis(Assets.cylGeo(0.07, 0.07, 0.02, 12), m.dark, 25.45, h + 0.024, s * 1.3, inner);
  B.box(25.4, F + 0.25, s * 1.9, 0.5, 0.5, 0.25, m.dark, { ...inner, surface: 'fabric' });
  B.vis(Assets.boxGeo(0.2, 0.12, 0.14), m.caution, 25.25, h + 0.06, s * 1.5, { cast: false });
}

function overheadPanel(B, m) {
  // Sloping from the flat ceiling down toward the windscreen, over the pilots' heads
  const x0 = 25.3, x1 = 26.6, y0 = ROOF, y1 = F + 2.12, slope = Math.atan2(y0 - y1, x1 - x0), len = Math.hypot(x1 - x0, y0 - y1);
  B.vis(Assets.boxGeo(len, 0.1, 1.3), m.panel, (x0 + x1) / 2, (y0 + y1) / 2 + 0.05, 0, { rz: -slope, tint: 0x55595e, ...inner });
  B.vis(Assets.boxGeo(len - 0.04, 0.012, 1.24), m.overhead, (x0 + x1) / 2, (y0 + y1) / 2 - 0.006, 0, { rz: -slope, ry: 0, ...inner, keepUV: true });
}

/** The observer's seat folded against the bulkhead behind the captain, an extinguisher, a crash axe. */
function observer(B, m) {
  B.vis(Assets.chamferBox(0.1, 0.5, 0.46, 0.03), m.seat, C + 0.1, F + 0.75, -1.4, { tint: 0x2b2c30, ...inner });
  B.vis(Assets.chamferBox(0.08, 0.45, 0.46, 0.03), m.seat, C + 0.18, F + 1.25, -1.4, { tint: 0x2b2c30, ...inner });
  B.vis(Assets.cylGeo(0.06, 0.06, 0.4, 10), m.lamp, C + 0.12, F + 0.35, 1.3, { cast: false });
  B.vis(Assets.boxGeo(0.04, 0.5, 0.12), m.dark, C + 0.04, F + 1.3, 1.0, inner);
}

/** Windscreen wipers parked along the bottom of each windscreen, outside, pivoting by the centre post. */
function wipers(B, m) {
  [2, 5].forEach((k) => {
    const o = COCKPIT_OUTLINES[k];
    // Along the pane's bottom edge (its outline's points within 6 cm of the lowest), from the centre post outboard
    const pts = o.map(([x, t]) => loftPoint(HULL, x, t, -0.03)), lowest = Math.min(...pts.map((p) => p.y));
    const edge = pts.filter((p) => p.y < lowest + 0.06).sort((p, q) => q.x - p.x);
    const lift = new THREE.Vector3(0, 0.04, 0), a = edge[0].clone().add(lift), b = a.clone().lerp(edge[edge.length - 1].clone().add(lift), 0.7);
    const d = b.clone().sub(a), L = d.length(), c = a.clone().add(b).multiplyScalar(0.5);
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    B.vis(Assets.boxGeo(0.025, 1, 0.025), m.dark, c.x, c.y, c.z, { rx: e.x, ry: e.y, rz: e.z, sy: L });
  });
}

// ---------------------------------------------------------------------------
// Display and panel textures
// ---------------------------------------------------------------------------
const tex = (w, h, draw) => Assets.canvasTex(w, draw, { height: h });

function pfdTex() {
  return tex(256, 192, (ctx, w, h) => {
    ctx.fillStyle = '#05070a'; ctx.fillRect(0, 0, w, h);
    // Attitude: sky over ground, the horizon a little nose-up, the yellow aircraft symbol
    ctx.save(); ctx.beginPath(); ctx.rect(62, 30, 132, 120); ctx.clip();
    ctx.fillStyle = '#2f8bd8'; ctx.fillRect(40, 0, 180, 100); ctx.fillStyle = '#8a5a2b'; ctx.fillRect(40, 100, 180, 120);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(40, 100); ctx.lineTo(220, 100); ctx.stroke();
    ctx.lineWidth = 1; for (let k = -2; k <= 2; k++) if (k) { ctx.beginPath(); ctx.moveTo(110, 100 - k * 16); ctx.lineTo(146, 100 - k * 16); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = '#f5d000'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(90, 92); ctx.lineTo(116, 92); ctx.moveTo(140, 92); ctx.lineTo(166, 92); ctx.stroke();
    // Speed and altitude tapes, heading, the mode annunciators
    ctx.fillStyle = '#3d4248'; ctx.fillRect(10, 30, 44, 120); ctx.fillRect(202, 30, 44, 120); ctx.fillRect(70, 160, 116, 22);
    ctx.fillStyle = '#fff'; ctx.font = '12px monospace';
    [160, 140, 120].forEach((v, i) => ctx.fillText(String(v), 18, 54 + i * 40));
    ['2000', '1500', '1000'].forEach((v, i) => ctx.fillText(v, 208, 54 + i * 40));
    ctx.fillText('03  04  05', 92, 176);
    ctx.fillStyle = '#29d65b'; ctx.fillText('SPEED   ALT*   NAV', 60, 18);
    ctx.strokeStyle = '#f5d000'; ctx.lineWidth = 2; ctx.strokeRect(8, 86, 48, 20); ctx.strokeRect(200, 86, 48, 20);
  });
}

function ndTex() {
  return tex(256, 192, (ctx, w, h) => {
    ctx.fillStyle = '#05070a'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = 1.5;
    [150, 100, 50].forEach((r) => { ctx.beginPath(); ctx.arc(w / 2, h - 18, r, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); });
    ctx.strokeStyle = '#e040fb'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(w / 2, h - 18); ctx.lineTo(w / 2 + 20, 90); ctx.lineTo(w / 2 + 70, 40); ctx.stroke();
    ctx.fillStyle = '#29d65b'; ctx.font = '11px monospace'; ctx.fillText('GS 0   TAS 0', 8, 14); ctx.fillText('LPPT', w / 2 + 74, 40);
    ctx.fillStyle = '#4fc3f7'; ctx.fillText('CI 45', 200, 14);
    ctx.fillStyle = '#f5d000'; ctx.beginPath(); ctx.moveTo(w / 2, h - 30); ctx.lineTo(w / 2 - 10, h - 8); ctx.lineTo(w / 2 + 10, h - 8); ctx.fill();
  });
}

function ewdTex() {
  return tex(256, 192, (ctx, w) => {
    ctx.fillStyle = '#05070a'; ctx.fillRect(0, 0, w, 192);
    [64, 192].forEach((x) => {
      ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, 64, 38, Math.PI * 0.8, Math.PI * 2.05); ctx.stroke();
      ctx.strokeStyle = '#29d65b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, 64); ctx.lineTo(x - 30, 76); ctx.stroke();
      ctx.fillStyle = '#29d65b'; ctx.font = 'bold 14px monospace'; ctx.fillText('19.5', x - 14, 98);
    });
    ctx.fillStyle = '#4fc3f7'; ctx.font = '11px monospace'; ctx.fillText('N1 %', 112, 70);
    ctx.fillStyle = '#29d65b'; ctx.fillText('FOB: 41200 KG', 70, 128);
    ctx.fillText('SEAT BELTS', 16, 160); ctx.fillText('NO SMOKING', 16, 176);
    ctx.fillStyle = '#ffa21a'; ctx.fillText('ENG 2 FIRE DET FAULT', 120, 160);
  });
}

function sdTex() {
  return tex(256, 192, (ctx, w) => {
    ctx.fillStyle = '#05070a'; ctx.fillRect(0, 0, w, 192);
    ctx.strokeStyle = '#29d65b'; ctx.lineWidth = 2;
    [50, 128, 206].forEach((x) => { ctx.strokeRect(x - 20, 40, 40, 50); ctx.beginPath(); ctx.moveTo(x, 90); ctx.lineTo(x, 150); ctx.stroke(); });
    ctx.beginPath(); ctx.moveTo(50, 150); ctx.lineTo(206, 150); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '12px monospace'; ctx.fillText('HYD', 112, 22);
    ctx.fillStyle = '#29d65b'; ctx.fillText('GREEN', 30, 112); ctx.fillText('YELLOW', 152, 112);
    ctx.fillStyle = '#ffa21a'; ctx.fillText('3000', 112, 72);
  });
}

function fcuTex() {
  return tex(1024, 48, (ctx, w, h) => {
    ctx.fillStyle = '#2b2e33'; ctx.fillRect(0, 0, w, h);
    // EFIS panels at the ends, the FCU in the middle with its windows and knobs
    ctx.fillStyle = '#383c42'; ctx.fillRect(w * 0.3, 0, w * 0.4, h); ctx.fillRect(0, 0, w * 0.16, h); ctx.fillRect(w * 0.84, 0, w * 0.16, h);
    const win = (x, text) => { ctx.fillStyle = '#0a0b0c'; ctx.fillRect(x, 8, 64, 20); ctx.fillStyle = '#ffb02e'; ctx.font = 'bold 15px monospace'; ctx.fillText(text, x + 4, 24); };
    win(w * 0.32, '250'); win(w * 0.42, '045'); win(w * 0.53, '12000'); win(w * 0.63, '-----');
    ctx.fillStyle = '#9aa0a6';
    [0.355, 0.455, 0.565, 0.665].forEach((u) => { ctx.beginPath(); ctx.arc(w * u, 38, 7, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#dfe3e7'; ctx.font = '9px sans-serif';
    ['SPD', 'HDG', 'ALT', 'V/S'].forEach((t, i) => ctx.fillText(t, w * (0.32 + i * 0.105), 6));
    for (let i = 0; i < 6; i++) { ctx.fillStyle = '#16181b'; ctx.fillRect(w * 0.02 + i * 26, 12, 20, 14); ctx.fillRect(w * 0.86 + i * 26, 12, 20, 14); }
  });
}

function overheadTex() {
  return tex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#4a4e54'; ctx.fillRect(0, 0, w, h);
    // Panels of pushbuttons and knobs, white legends, a few lights
    for (let py = 0; py < 6; py++) {
      for (let px = 0; px < 4; px++) {
        const x0 = 8 + px * 126, y0 = 8 + py * 84;
        ctx.strokeStyle = '#2c2f33'; ctx.lineWidth = 2; ctx.strokeRect(x0, y0, 118, 78);
        for (let k = 0; k < 4; k++) {
          const bx = x0 + 10 + k * 27, by = y0 + 26, hsh = Assets.hash(px + k * 5, py, 31);
          ctx.fillStyle = '#16181b'; ctx.fillRect(bx, by, 20, 20);
          ctx.fillStyle = hsh < 0.12 ? '#ffa21a' : hsh < 0.3 ? '#4fc3f7' : hsh < 0.45 ? '#ffffff' : '#2a2d31';
          ctx.fillRect(bx + 3, by + 12, 14, 5);
        }
        ctx.fillStyle = '#e8e8e8'; ctx.font = '8px sans-serif';
        ctx.fillText(['ELEC', 'HYD', 'FUEL', 'AIR', 'ANTI ICE', 'FIRE'][py], x0 + 6, y0 + 14);
        ctx.fillStyle = '#9aa0a6'; ctx.beginPath(); ctx.arc(x0 + 100, y0 + 62, 6, 0, Math.PI * 2); ctx.fill();
      }
    }
  });
}

function pedestalTex() {
  return tex(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#3b3e43'; ctx.fillRect(0, 0, w, h);
    // Two keyboards (KCCUs) at the back, the radio panels, the engine masters
    [[8, 'L'], [132, 'R']].forEach(([x]) => {
      ctx.fillStyle = '#26292d'; ctx.fillRect(x, 300, 116, 200);
      for (let r = 0; r < 8; r++) for (let c = 0; c < 6; c++) { ctx.fillStyle = '#5b6067'; ctx.fillRect(x + 6 + c * 18, 308 + r * 22, 14, 16); }
      ctx.fillStyle = '#1b1d20'; ctx.beginPath(); ctx.arc(x + 58, 480, 10, 0, Math.PI * 2); ctx.fill();
    });
    for (let r = 0; r < 3; r++) { ctx.fillStyle = '#2a2d31'; ctx.fillRect(10, 20 + r * 80, w - 20, 66); ctx.fillStyle = '#ffb02e'; ctx.font = 'bold 14px monospace'; ctx.fillText('118.105   121.800', 24, 50 + r * 80); }
    ctx.fillStyle = '#c62828'; ctx.fillRect(w / 2 - 40, 262, 24, 24); ctx.fillRect(w / 2 + 16, 262, 24, 24);
  });
}
