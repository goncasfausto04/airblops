/**
 * The airport's trucks: the stairs truck and the catering truck at the A350's right-hand doors (both are
 * ways into the cabin: their stairs, platform, box and bridge meet the sills), the hydrant dispenser,
 * the fire tender, the apron bus, the water truck and the follow-me car.
 *
 * Looks come from the vehicle kit, each from photographs of such machines; the colliders (`f.col`, `B.box`)
 * are cover and routes and stay where they are whatever the looks do.
 *
 * API: stairsTruck(B, M, x), cateringTruck(B, M, x), hydrantTruck(B, M, x, z), fireTender(B, M, x, z),
 *      apronBus(B, M, x, z), waterTruck(B, M, x, z, ry), followMe(B, M, x, z, ry)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { latheX } from '../../world/aircraft.js';
import { bar, beacon, bodyGeo, cab, kitMats, lamp, louvres, mirror, plate, rails, screen, seam, shutter, skirts, slab } from '../../world/vehicle-kit.js';
import { axle, baseShade } from './ground-shadows.js';
import { doorSeal } from './doors.js';
import { halfAt } from './hull.js';
import { label } from './labels.js';
import { AC } from './layout.js';

const F = AC.floor;
const metal = { surface: 'metal' };
const c0 = { cast: false };
const YELLOW = 0xe0a51c, WHITE = 0xd2d5d9, CHASSIS = 0x3b4046, BLUE = 0x1d4f91;

/** The rear bumper bar with its lamps and plate. */
function tail(f, M, w, y, z) {
  f.vis(Assets.boxGeo(w, 0.16, 0.1), kitMats().paint, 0, y, z - 0.04, { tint: CHASSIS });
  [-1, 1].forEach((s) => { lamp(f, M, s * (w / 2 - 0.18), y, z + 0.005, 0.22, 0.1, 'red', { dir: 1 }); lamp(f, M, s * (w / 2 - 0.42), y, z + 0.005, 0.14, 0.1, 'amber', { dir: 1 }); });
  plate(f, M, y, z + 0.01, 1);
}

// ---------------------------------------------------------------------------
// Stairs truck at door 4 right
// ---------------------------------------------------------------------------
export function stairsTruck(B, M, x) {
  const steps = 16, run = 0.3, width = 1.3, top = 4.3, foot = top + steps * run, frontZ = 2.5, P = kitMats().paint;
  // Stairs climbing toward the door (-Z), the platform at the sill with a rail on its open sides
  B.stairs(x, foot, 0, -1, width, F, steps, run, 0xb9bec4, [1, 1]);
  B.box(x, F - 0.12, (frontZ + top) / 2, width + 0.3, 0.24, top - frontZ, M.grating, { tint: 0xb4bac0, surface: 'metal', uv: 0.5 });
  const railZ = halfAt(x, F + 0.5) - 0.04;   // (the rails end in the skin: longer, they stood in the cabin)
  [-1, 1].forEach((s) => {
    const rx = x + s * (width / 2 + 0.17);
    B.vis(Assets.boxGeo(0.05, 0.05, top - railZ), P, rx, F + 1.0, (railZ + top) / 2, { tint: YELLOW });
    B.vis(Assets.boxGeo(0.02, 0.8, top - railZ - 0.02), M.grating, rx, F + 0.55, (railZ + top) / 2, { tint: 0x8d939a, uv: 0.25 });
    B.collider(rx, F + 0.6, (railZ + top) / 2, 0.06, 1.2, top - railZ, 0, { ...metal, shot: false, map: false });
    // The platform's yellow edge, its legs from the chassis
    B.vis(Assets.boxGeo(0.03, 0.2, top - frontZ - 0.02), P, x + s * (width / 2 + 0.165), F - 0.13, (frontZ + top) / 2, { ...c0, tint: YELLOW });
    B.vis(Assets.boxGeo(0.12, F - 1.0, 0.12), P, x + s * 0.7, (F + 0.9) / 2, frontZ + 0.3, { tint: CHASSIS });
  });
  // The truck: cab under the platform (front at the hull), chassis under the stairs
  const f = B.frame(x, 0, 0);
  baseShade(f, 0, 5.2, 3.7, 7.1);
  f.col(0, 1.45, 3.6, 2.3, 2.1, 1.9, metal);
  // (the chassis ends where the stairs are higher than it: nothing pokes through the steps)
  f.col(0, 0.62, 5.95, 2.3, 0.5, 3.3, metal);
  const r = 0.42, R = 0.5;
  cab(f, M, { key: 'stairs', z0: 2.7, z1: 4.52, y0: 0.42, y1: 2.47, w: 2.28, tint: WHITE, belt: 1.5, rake: 0.14, arches: [[3.75, R, r]], sill: 0.98, lampY: 0.34, beacon: false });
  f.vis(bodyGeo('stairsBed', 2.28, [[4.56, 0.42], [4.56, 0.82], [7.56, 0.82], [7.56, 0.42]], 0.42, [[6.9, R - 0.02, r]], { bevel: 0.02 }), P, 0, 0, 0, { tint: CHASSIS });
  [-1, 1].forEach((s) => f.vis(Assets.boxGeo(0.02, 0.13, 1.7), M.hazard, s * 1.145, 0.66, 5.45, { ...c0, uv: 0.8 }));
  axle(f, M, 3.75, { x: 1.17, r, w: 0.3, arch: R, yb: 0.42 });
  axle(f, M, 6.9, { x: 1.17, r, w: 0.3, arch: 0.36, yb: 0.42 });
  [-1, 1].forEach((s) => {
    // The rams that raise the stairs, and the stabilisers down on their feet
    bar(f, [s * 0.5, 0.8, 4.75], [s * 0.5, 3.35, 5.15], 0.11, P, { tint: YELLOW });
    bar(f, [s * 0.5, 1.9, 4.92], [s * 0.5, 3.6, 5.19], 0.07, M.chrome, {});
    f.vis(Assets.boxGeo(0.1, 0.5, 0.1), P, s * 1.0, 0.27, 7.42, { tint: YELLOW });
    f.vis(Assets.boxGeo(0.26, 0.04, 0.26), P, s * 1.0, 0.03, 7.42, { tint: 0x6b7178 });
    label(B, f, 'LIS 12', s * 1.158, 1.2, 4.0, 0.9, { ry: s * Math.PI / 2 });
  });
  tail(f, M, 2.1, 0.62, 7.64);
}

// ---------------------------------------------------------------------------
// Catering truck at door 2 right: the box up at the sill on its scissor lift
// ---------------------------------------------------------------------------
export function cateringTruck(B, M, x) {
  const z0 = 3.2, z1 = 9.2, hw = 1.15, h = 2.3, cz = (z0 + z1) / 2, len = z1 - z0, P = kitMats().paint;
  const box = { tint: WHITE, surface: 'metal' };
  // Box: floor, walls, roof, the back wall; open toward the door, with a bridge plate to the sill
  B.box(x, F - 0.15, cz, hw * 2 + 0.2, 0.3, len, P, { tint: 0x8d939a, surface: 'metal' });
  B.box(x, F + h + 0.1, cz, hw * 2 + 0.2, 0.2, len, P, box);
  // Each side has a window near the aircraft: glass that breaks, in an opening too low to climb through
  // (50 cm, less a body crouched with its step up: the cabin stays sealed in zombies)
  const wz0 = 3.75, wz1 = 5.35, wy0 = 1.15, wy1 = 1.65, frame = { tint: 0x2b2f34, cast: false };
  [-1, 1].forEach((s) => {
    const wx = x + s * (hw + 0.05), wc = (wz0 + wz1) / 2, wl = wz1 - wz0;
    B.box(wx, F + h / 2, (z0 + wz0) / 2, 0.1, h, wz0 - z0, P, box);
    B.box(wx, F + h / 2, (wz1 + z1) / 2, 0.1, h, z1 - wz1, P, box);
    B.box(wx, F + wy0 / 2, wc, 0.1, wy0, wl, P, box);
    B.box(wx, F + (wy1 + h) / 2, wc, 0.1, h - wy1, wl, P, box);
    B.pane(wx, F + (wy0 + wy1) / 2, wc, 0.03, wy1 - wy0, wl);
    [wy0, wy1].forEach((y) => B.vis(Assets.boxGeo(0.14, 0.05, wl + 0.1), P, wx, F + y, wc, frame));
    [wz0, wz1].forEach((z) => B.vis(Assets.boxGeo(0.14, wy1 - wy0 + 0.05, 0.05), P, wx, F + (wy0 + wy1) / 2, z, frame));
    // Aluminium rails along the box's edges, posts at its corners, rivet lines between the panels
    const ex = x + s * (hw + 0.1);
    [F + 0.03, F + h + 0.03].forEach((y) => B.vis(Assets.boxGeo(0.03, 0.12, len + 0.02), P, ex, y, cz, { ...c0, tint: 0x8f959c }));
    [z0 + 0.05, z1 - 0.05].forEach((z) => B.vis(Assets.boxGeo(0.034, h, 0.11), P, ex, F + h / 2, z, { ...c0, tint: 0x8f959c }));
    [6.3, 7.35, 8.3].forEach((z) => B.vis(Assets.boxGeo(0.012, h - 0.15, 0.012), P, ex, F + h / 2, z, { ...c0, tint: 0x9ea4aa }));
    B.vis(Assets.boxGeo(0.016, 0.34, len - 0.24), P, ex, F + 0.42, cz, { ...c0, tint: BLUE });
  });
  B.box(x, F + h / 2, z1 - 0.05, hw * 2, h, 0.1, P, box);
  B.box(x, F - 0.04, 2.925, 1.6, 0.08, 0.55, M.grating, { tint: 0xa9adb1, surface: 'metal', uv: 0.5 });
  [-1, 1].forEach((s) => B.vis(Assets.boxGeo(0.05, 1.0, 0.05), P, x + s * 0.8, F + 0.5, 3.06, { tint: YELLOW }));
  // The cooling unit over the cab end, with its fan grille
  B.vis(Assets.chamferBox(1.5, 0.6, 0.42, 0.05), P, x, F + h - 0.4, z1 + 0.2, { tint: 0xb9bec4 });
  B.vis(Assets.boxGeo(1.2, 0.4, 0.02), M.dark, x, F + h - 0.4, z1 + 0.415, c0);
  // Rubber bellows from the box's mouth to the skin (a canopy and a curtain each side): the door
  // and the box are one tunnel, with no gap to squeeze up through onto the roof and the crown
  const seal = { tint: 0x2b2d30, surface: 'metal' }, zs = 2.62, ds = z0 - zs;
  B.box(x, F + h + 0.1, zs + ds / 2, hw * 2 + 0.2, 0.2, ds, M.rubber, seal);
  // (the curtains follow the skin: straight ones showed in the cabin either side of the door)
  const sealIn = halfAt(x, F + 0.1) - 0.03;
  [-1, 1].forEach((s) => {
    B.vis(doorSeal('cateringSeal', x, 1, z0, F, F + h), M.rubber, x + s * (hw + 0.05), 0, 0, { sx: 0.1, tint: seal.tint });
    B.collider(x + s * (hw + 0.05), F + h / 2, (sealIn + z0) / 2, 0.1, h, z0 - sealIn, 0, metal);
  });
  [1, -1].forEach((s) => B.vis(Assets.boxGeo(0.03, 0.46, 3.5), cateringSide(B), x + s * (hw + 0.115), F + 1.45, 7.35, { keepUV: true, cast: false, ry: s > 0 ? 0 : Math.PI }));
  B.vis(Assets.boxGeo(hw * 2 - 0.2, 0.02, 0.8), M.lightPanel, x, F + h - 0.01, cz, { ...c0, lamp: 1.2 });
  // Trolleys and stacked drawers inside (cover)
  [[-0.75, 8.4, 0.32], [0.75, 8.4, 0.32], [-0.75, 7.5, 0.32], [0.62, 5.4, 0.62]].forEach(([dx, z, w]) => {
    B.box(x + dx, F + 0.52, z, w, 1.03, 0.8, M.alu, { tint: 0xd5d8dc, surface: 'metal' });
  });
  // Scissor lift: crossed arms on both sides (the collider between them lets shots through the gaps)
  const liftTop = F - 0.3, liftBot = 1.35, lh = liftTop - liftBot, run = len - 1.2, ang = Math.atan2(lh, run);
  [-1, 1].forEach((s) => {
    [ang, -ang].forEach((a, i) => B.vis(Assets.boxGeo(0.09, 0.2, Math.hypot(lh, run)), P, x + s * (0.95 - i * 0.1), (liftTop + liftBot) / 2, cz, { rx: a, tint: YELLOW }));
    B.vis(Assets.cylGeo(0.1, 0.1, 0.3, 12), M.steel, x + s * 0.9, (liftTop + liftBot) / 2, cz, { rz: Math.PI / 2, tint: 0x6b7178 });
    bar(B.frame(x, 0, 0), [s * 0.45, liftBot, cz + 1.4], [s * 0.45, liftTop - 0.5, cz - 1.3], 0.12, M.chrome, {});
  });
  B.collider(x, (liftTop + liftBot) / 2, cz, 2.0, lh, len - 1.2, 0, { ...metal, shot: false });
  // A safety net round the lift: you see the arms through it, and it shows where the lift blocks
  [-1, 1].forEach((s) => {
    B.vis(Assets.boxGeo(0.02, lh, len - 1.2), M.net, x + s * 1.01, (liftTop + liftBot) / 2, cz, { cast: false, uv: 0.5 });
    B.vis(Assets.boxGeo(2.0, lh, 0.02), M.net, x, (liftTop + liftBot) / 2, cz + s * (len - 1.2) / 2, { cast: false, uv: 0.5 });
  });
  // The truck, its cab facing away from the aircraft (from here in its own frame: the cab at -Z)
  B.collider(x, 0.85, cz + 1.2, 2.4, 1.0, len + 2.0, 0, metal);
  B.collider(x, 1.55, z1 + 2.3, 2.4, 2.4, 2.0, 0, metal);
  const f = B.frame(x, cz, Math.PI), r = 0.45, R = 0.56, half = len / 2;
  baseShade(f, 0, -1.5, 3.9, len + 5.4);
  const cabin = { z0: -half - 3.24, z1: -half - 1.32 };
  cab(f, M, { key: 'catering', ...cabin, y0: 0.4, y1: 2.74, w: 2.38, tint: WHITE, belt: 1.66, rake: 0.2, arches: [[-half - 2.15, R, r]], sill: 1.08, lampY: 0.42 });
  axle(f, M, -half - 2.15, { x: 1.2, r, w: 0.32, arch: R, yb: 0.4 });
  // The subframe the lift stands on, with lockers, an air tank and the stabilisers along it
  const rear = half - 0.2, arches = [[1.9, R, r], [0.72, R, r]];
  f.vis(bodyGeo('cateringBed', 2.36, [[-half - 1.28, 0.4], [-half - 1.28, 1.31], [rear, 1.31], [rear, 0.4]], 0.4, arches, { bevel: 0.02 }), P, 0, 0, 0, { tint: CHASSIS });
  arches.forEach(([z]) => axle(f, M, z, { x: 1.2, r, w: 0.32, arch: R, yb: 0.4 }));
  [-1, 1].forEach((s) => {
    const sx = s * 1.18;
    f.vis(Assets.boxGeo(0.03, 0.12, rear + half + 1.1), M.hazard, sx, 1.22, (rear - half - 1.2) / 2, { ...c0, uv: 0.8 });
    shutter(f, M, sx, 0.8, -1.6, 1.3, 0.58, 0x9ba1a8);
    seam(f, sx, 0.8, -0.7, 0.02, 0.6, 0.02);
    f.vis(Assets.cylGeo(0.2, 0.2, 1.0, 14), P, s * 1.0, 0.72, -3.1, { rx: Math.PI / 2, tint: 0x8d939a });
    [-3.95, 2.65].forEach((z) => {
      f.vis(Assets.boxGeo(0.12, 0.9, 0.16), P, s * 1.14, 0.5, z, { tint: YELLOW });
      f.vis(Assets.boxGeo(0.28, 0.04, 0.3), P, s * 1.12, 0.03, z, { tint: 0x6b7178 });
    });
  });
  tail(f, M, 2.2, 0.62, rear + 0.09);
}

let sideMat = null;
function cateringSide(B) {
  if (!sideMat) sideMat = B.decalMat(B.signTex([{ text: 'CATERING · LIS', y: 0.55, size: 0.5 }], { bg: '#d2d5d9', fg: '#1d4f91', w: 1024, h: 128 }));
  sideMat.transparent = false; sideMat.depthWrite = true;
  return sideMat;
}

// ---------------------------------------------------------------------------
// Hydrant dispenser under the left wing
// ---------------------------------------------------------------------------
/** A dispenser: cab, filter vessel, hose reel and meters on an open bed, a platform up to the wing's coupling. */
export function hydrantTruck(B, M, x, z) {
  const f = B.frame(x, z, Math.PI / 2), P = kitMats().paint, r = 0.42, R = 0.52;
  baseShade(f, 0, 0, 3.9, 8.2);
  f.col(0, 1.05, 0, 2.4, 1.4, 6.0, metal);
  f.col(0, 2.3, -2.1, 2.3, 1.1, 1.6, metal);
  f.col(0.3, 2.35, 1.2, 1.8, 0.2, 2.6, metal);
  cab(f, M, { key: 'hydrant', z0: -2.94, z1: -1.3, y0: 0.4, y1: 2.82, w: 2.34, tint: WHITE, belt: 1.72, rake: 0.2, arches: [[-2.0, R, r]], sill: 1.02, lampY: 0.4 });
  axle(f, M, -2.0, { x: 1.19, r, w: 0.3, arch: R, yb: 0.4 });
  // The bed and its skirts
  f.vis(bodyGeo('hydrantBed', 2.34, [[-1.24, 0.4], [-1.24, 0.98], [2.96, 0.98], [2.96, 0.4]], 0.4, [[1.9, R, r]], { bevel: 0.02 }), P, 0, 0, 0, { tint: CHASSIS });
  axle(f, M, 1.9, { x: 1.19, r, w: 0.3, arch: R, yb: 0.4 });
  [-1, 1].forEach((s) => f.vis(Assets.boxGeo(0.03, 0.1, 4.1), P, s * 1.165, 0.9, 0.86, { ...c0, tint: 0xc43a26 }));
  // Behind the cab: a locker with shutters, then the hose reel, then the meters' cabinet at the back
  f.vis(Assets.chamferBox(2.3, 0.78, 1.5, 0.04), P, 0, 1.36, -0.46, { tint: WHITE });
  [-1, 1].forEach((s) => { shutter(f, M, s * 1.155, 1.36, -0.46, 1.2, 0.58); });
  const reel = (px) => {
    [-0.46, 0.46].forEach((dx) => f.vis(Assets.cylGeo(0.4, 0.4, 0.05, 18), P, px + dx, 1.38, 0.82, { rz: Math.PI / 2, tint: 0xc43a26 }));
    f.vis(Assets.cylGeo(0.31, 0.31, 0.86, 16), M.rubber, px, 1.38, 0.82, { rz: Math.PI / 2 });
    for (let i = -2; i <= 2; i++) f.vis(Assets.getGeo('reelTurn', () => new THREE.TorusGeometry(0.31, 0.085, 4, 14)), M.rubber, px + i * 0.17, 1.38, 0.82, { ...c0, ry: Math.PI / 2, tint: 0x202225 });
    f.vis(Assets.cylGeo(0.09, 0.09, 1.04, 10), M.steel, px, 1.38, 0.82, { rz: Math.PI / 2, tint: 0x8d939a });
    [-0.52, 0.52].forEach((dx) => bar(f, [px + dx, 0.98, 0.82], [px + dx, 1.4, 0.82], 0.08, P, { tint: CHASSIS }));
  };
  reel(-0.58); reel(0.58);
  f.vis(Assets.chamferBox(2.26, 0.74, 1.5, 0.04), P, 0, 1.34, 2.16, { tint: WHITE });
  // The panel: dials, valves and the red stop button, on the hose's side
  f.vis(Assets.boxGeo(0.03, 0.56, 1.1), P, 1.135, 1.36, 2.3, { ...c0, tint: 0x2a2d31 });
  [[1.95, 1.48, 0.1], [2.2, 1.48, 0.1], [2.45, 1.48, 0.1], [2.68, 1.5, 0.07]].forEach(([pz, py, pr], i) => {
    f.vis(Assets.cylGeo(pr, pr, 0.03, 14), P, 1.155, py, pz, { ...c0, rz: Math.PI / 2, tint: i === 3 ? 0xc4241c : 0xe4e6e4 });
    if (i < 3) f.vis(Assets.boxGeo(0.01, 0.07, 0.012), M.dark, 1.174, py + 0.02, pz, { ...c0, rx: i * 0.7 - 0.5 });
  });
  [2.0, 2.3, 2.6].forEach((pz) => f.vis(Assets.getGeo('valveWheel', () => new THREE.TorusGeometry(0.075, 0.014, 5, 12)), P, 1.18, 1.2, pz, { ...c0, ry: Math.PI / 2, tint: 0xc43a26 }));
  shutter(f, M, -1.135, 1.34, 2.16, 1.2, 0.5);
  label(B, f, 'JET A-1', 0, 1.52, 2.925, 1.6); label(B, f, 'NÃO FUMAR', 0, 1.22, 2.925, 1.4);
  // The platform on its legs, a rail round it, the ladder up and the hose to the wing
  f.vis(Assets.boxGeo(1.8, 0.2, 2.6), M.grating, 0.3, 2.35, 1.2, { tint: 0x8d939a });
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => f.vis(Assets.boxGeo(0.08, 0.58, 0.08), P, 0.3 + sx * 0.8, 2.0, 1.2 + sz * 1.2, { tint: CHASSIS }));
  rails(f, M, [[-0.56, 3.4, -0.06], [1.16, 3.4, -0.06], [1.16, 3.4, 2.46], [-0.56, 3.4, 2.46]], { y0: 2.45 });
  [-0.18, 0.18].forEach((dx) => bar(f, [-0.85 + dx, 1.72, 2.0], [-0.85 + dx, 3.2, 2.0], 0.035, P, { tint: YELLOW }));
  for (let y = 1.9; y < 2.5; y += 0.25) f.vis(Assets.boxGeo(0.36, 0.03, 0.03), P, -0.85, y, 2.0, { ...c0, tint: YELLOW });
  tail(f, M, 2.2, 0.6, 3.04);
  // The hose: out of the truck's side, down onto the apron and along it to the hydrant pit
  const hose = new THREE.CatmullRomCurve3([[1.15, 1.2, 2.0], [1.4, 1.1, 1.95], [1.62, 0.12, 2.3], [1.85, 0.06, 3.2], [1.45, 0.06, 4.1], [1.6, 0.06, 4.75], [1.6, 0.16, 5.0]].map((p) => new THREE.Vector3(...p)));
  f.vis(Assets.getGeo('hydrantHose', () => new THREE.TubeGeometry(hose, 48, 0.055, 8)), M.rubber, 0, 0, 0);
  f.vis(Assets.cylGeo(0.36, 0.36, 0.03, 18), M.steel, 1.6, 0.015, 5.0, { tint: 0x7c828a, cast: false });   // pit lid
  f.vis(Assets.cylGeo(0.09, 0.11, 0.18, 10), M.chrome, 1.6, 0.11, 5.0);                                    // coupling
}

// ---------------------------------------------------------------------------
// Fire tender
// ---------------------------------------------------------------------------
/** Airport fire tender: a six-wheeler with a glass nose, lockers along its sides and a monitor on the cab. */
export function fireTender(B, M, x, z) {
  const f = B.frame(x, z, 0), P = kitMats().paint, G = kitMats().glass, red = { tint: 0xb81f18 }, w = 2.98, r = 0.66, R = 0.79, yb = 0.62;
  baseShade(f, 0, -0.15, 4.8, 13.4);
  f.col(0, 1.85, 0.6, 3.0, 2.6, 8.6, metal);
  f.col(0, 1.6, -4.4, 3.0, 2.1, 1.6, metal);
  const arches = [[-3.0, R, r], [1.75, R, r], [3.4, R, r]];
  f.vis(bodyGeo('fire', w, [[-4.8, yb], [-5.1, 0.95], [-5.16, 1.36], [-4.42, 2.6], [-4.2, 2.7], [-3.75, 2.76], [-3.45, 3.08], [4.5, 3.1], [4.82, 2.78], [4.86, yb + 0.2], [4.7, yb]], yb, arches, { bevel: 0.07, taper: [1.6, 3.1, 0.05] }), P, 0, 0, 0, red);
  arches.forEach(([az]) => axle(f, M, az, { x: 1.49, r, w: 0.5, arch: R, yb }));
  skirts(f, w, yb + 0.06, 1.2, -2.15, 4.7, arches.slice(1), 0x34393f);
  // Glass nose: the windscreen down to the bumper, the cab's side windows sweeping back
  screen(f, M, [-5.13, 1.42], [-4.46, 2.56], 2.62, { split: true, wipers: true, out: 0.055 });
  const win = (d) => [[-4.86 - d, 1.5 - d], [-4.28 - d, 2.5 + d], [-2.42 + d, 2.5 + d], [-2.42 + d, 1.5 - d]], taper = [1.6, 3.1, 0.05];
  slab(f, 'fireWf', win(0.05), w + 0.014, P, { tint: 0x17191c, taper });
  slab(f, 'fireWg', win(0), w + 0.028, G, { taper });
  const sideX = (y) => w / 2 * (1 - 0.05 * Math.max(0, (y - 1.6) / 1.5));
  [-1, 1].forEach((s) => {
    f.vis(Assets.boxGeo(0.03, 1.0, 0.1), P, s * (sideX(2.0) + 0.012), 2.0, -3.62, { ...c0, rz: s * 0.05, ...red });
    // Lockers with roller shutters, the yellow line under them, the name over the rear wheels
    [[-1.35, 1.1], [0.02, 1.1]].forEach(([lz, lw]) => shutter(f, M, s * 1.488, 1.82, lz, lw, 0.94));
    f.vis(Assets.boxGeo(0.02, 0.12, 6.9), P, s * 1.487, 1.27, 1.3, { ...c0, tint: 0xe3c21f });
    label(B, f, 'BOMBEIROS', s * (sideX(2.1) + 0.02), 2.12, 2.75, 3.3, { ry: s * Math.PI / 2 });
    label(B, f, 'LIS 19', s * (sideX(1.7) + 0.02), 1.72, 2.75, 1.7, { ry: s * Math.PI / 2 });
    mirror(f, M, s * 1.46, 2.1, -4.5, s, 0.5);
    lamp(f, M, s * 1.08, 1.12, -5.21, 0.42, 0.2, 'head');
    lamp(f, M, s * 1.38, 1.12, -5.2, 0.1, 0.2, 'amber');
    lamp(f, M, s * 1.2, 1.25, 4.93, 0.3, 0.16, 'red', { dir: 1 });
    lamp(f, M, s * 1.2, 1.02, 4.93, 0.3, 0.12, 'amber', { dir: 1 });
    beacon(f, M, s * 1.1, 2.77, -3.95, 0x2a5fd0);
    rails(f, M, [-3.2, -1.2, 0.8, 2.8, 4.4].map((rz) => [s * 1.3, 3.42, rz]), { y0: 3.1, tint: 0xb9bec4, t: 0.04 });
  });
  // Bumper with its striped ends and its own small monitor
  f.vis(Assets.chamferBox(2.9, 0.3, 0.26, 0.06), P, 0, 0.8, -5.02, { tint: 0x2e3338 });
  [-1, 1].forEach((s) => f.vis(Assets.boxGeo(0.6, 0.2, 0.02), M.hazard, s * 1.08, 0.82, -5.155, { ...c0, uv: 0.6 }));
  f.vis(Assets.cylGeo(0.1, 0.12, 0.14, 10), M.dark, 0, 1.02, -5.2, c0);
  f.vis(Assets.cylGeo(0.05, 0.07, 0.46, 10), P, 0, 1.12, -5.36, { rx: -1.35, tint: 0xb81f18 });
  plate(f, M, 0.8, -5.16);
  // The roof: the monitor on its turret over the cab, the pump's hatches, a light bar; the engine's grille behind
  f.vis(Assets.cylGeo(0.3, 0.36, 0.22, 14), P, 0, 2.86, -4.0, { tint: 0x2e3338 });
  f.vis(Assets.chamferBox(0.4, 0.34, 0.46, 0.06), P, 0, 3.1, -4.0, red);
  f.vis(Assets.cylGeo(0.1, 0.13, 1.2, 12), P, 0, 3.26, -4.7, { rx: -1.42, tint: 0x2e3338 });
  f.vis(Assets.cylGeo(0.15, 0.11, 0.2, 12), M.chrome, 0, 3.36, -5.33, { rx: -1.42 });
  [-1.6, 0.4].forEach((lz) => f.vis(Assets.cylGeo(0.34, 0.34, 0.08, 14), P, 0, 3.15, lz, { tint: 0x7c828a }));
  f.vis(Assets.chamferBox(1.7, 0.12, 1.6, 0.04), P, 0, 3.15, 3.0, { tint: 0x34393f });
  louvres(f, M, 0, 2.15, 4.915, 2.2, 1.2, 9);
  plate(f, M, 0.9, 4.93, 1);
  [-0.2, 0.2].forEach((dx) => bar(f, [1.1 + dx, 0.9, 4.98], [1.1 + dx, 3.2, 4.98], 0.035, M.chrome, {}));
  for (let y = 1.5; y < 3.1; y += 0.3) f.vis(Assets.boxGeo(0.4, 0.03, 0.03), M.chrome, 1.1, y, 4.98, c0);
}

// ---------------------------------------------------------------------------
// Apron bus
// ---------------------------------------------------------------------------
/** Apron bus (low floor, glass all round), along X. */
export function apronBus(B, M, x, z) {
  const f = B.frame(x, z, Math.PI / 2), len = 13, wid = 3, h = 2.9, P = kitMats().paint, r = 0.46, R = 0.56, hl = len / 2;
  baseShade(f, 0, 0, wid + 1.8, len + 4);
  f.col(0, 0.25 + h / 2, 0, wid, h, len, metal);
  const arches = [[-4.5, R, r], [4.5, R, r]], w = wid - 0.02;
  f.vis(bodyGeo('bus', w, [[-hl + 0.1, 0.28], [-hl + 0.02, 0.5], [-hl + 0.04, 1.2], [-hl + 0.2, 2.75], [-hl + 0.5, 3.1], [hl - 0.5, 3.1], [hl - 0.2, 2.8], [hl - 0.04, 1.2], [hl - 0.06, 0.28]], 0.28, arches, { bevel: 0.08 }), P, 0, 0, 0, { tint: WHITE });
  arches.forEach(([az]) => axle(f, M, az, { x: 1.49, r, w: 0.3, arch: R, yb: 0.28 }));
  // Glazing: panes between pillars and two double doors down each side, a windscreen at each end
  const side = new THREE.MeshStandardMaterial({ map: busSideTex(), roughness: 0.18, metalness: 0.35 });
  [-1, 1].forEach((s) => {
    f.vis(Assets.boxGeo(0.03, 1.7, len - 1.2), side, s * (wid / 2 - 0.008), 1.94, 0, { keepUV: true, ...c0 });
    // The doors' lower halves, under the painted glass
    [-0.25, 0.25].forEach((u) => {
      const dz = u * (len - 1.2);
      f.vis(Assets.boxGeo(0.03, 0.72, 1.28), P, s * (wid / 2 - 0.008), 0.72, dz, { ...c0, tint: 0x8a9198 });
      [-1, 1].forEach((k) => f.vis(Assets.boxGeo(0.034, 0.62, 0.52), kitMats().glass, s * (wid / 2 - 0.008), 0.74, dz + k * 0.3, c0));
    });
    [[-3.77, 0.3], [0, 4.2], [3.77, 0.3]].forEach(([bz, bl]) => f.vis(Assets.boxGeo(0.026, 0.2, bl), P, s * (wid / 2 - 0.007), 0.86, bz, { ...c0, tint: BLUE }));
    f.vis(Assets.boxGeo(0.02, 0.14, len - 1.4), P, s * (wid / 2 - 0.004), 2.92, 0, { ...c0, tint: BLUE });
    label(B, f, 'AEROPORTO DE LISBOA', s * (wid / 2 + 0.004), 0.58, 0, 2.6, { ry: s * Math.PI / 2 });
    mirror(f, M, s * 1.46, 2.2, -hl + 0.1, s, 0.5);
    lamp(f, M, s * 1.12, 0.72, -hl - 0.05, 0.44, 0.18, 'head');
    lamp(f, M, s * 1.12, 0.95, hl + 0.03, 0.4, 0.14, 'red', { dir: 1 });
    lamp(f, M, s * 1.12, 1.12, hl + 0.025, 0.4, 0.1, 'amber', { dir: 1 });
  });
  screen(f, M, [-hl + 0.05, 1.22], [-hl + 0.2, 2.62], 2.66, { split: true, wipers: true, out: 0.07 });
  screen(f, M, [hl - 0.05, 1.5], [hl - 0.17, 2.6], 2.5, { dir: 1, out: 0.07 });
  // Destination board over the windscreen, bumpers, plates, roof pods
  f.vis(Assets.boxGeo(1.7, 0.24, 0.04), M.dark, 0, 2.86, -hl + 0.2, { ...c0, rx: 0.6 });
  [-1, 1].forEach((e) => { f.vis(Assets.chamferBox(2.94, 0.28, 0.2, 0.05), P, 0, 0.45, e * (hl - 0.04), { tint: 0x34393f }); plate(f, M, 0.45, e * (hl + 0.065), e); });
  [-3.4, 2.6].forEach((lz) => { f.vis(Assets.chamferBox(1.9, 0.24, 2.4, 0.08), P, 0, 3.27, lz, { tint: 0xbfc4c9 }); louvres(f, M, 0, 3.26, lz - 1.2, 1.4, 0.14, 2); });
  [-1, 1].forEach((s) => beacon(f, M, s * 1.1, 3.16, -hl + 0.9));
}

/** Apron bus side: tinted panes between white pillars, two glazed double doors (u along the bus). */
function busSideTex() {
  return Assets.canvasTex(1024, (ctx, w, h) => {
    ctx.fillStyle = '#d2d5d9'; ctx.fillRect(0, 0, w, h);
    const pane = (x0, x1, y0, y1) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, '#1d2733'); g.addColorStop(0.55, '#2e3c4c'); g.addColorStop(1, '#18202a');
      ctx.fillStyle = g; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      // The far windows and the grab rails, dimly
      ctx.fillStyle = 'rgba(150,172,190,0.16)'; ctx.fillRect(x0 + 6, y0 + (y1 - y0) * 0.2, (x1 - x0) * 0.7, (y1 - y0) * 0.32);
      ctx.fillStyle = 'rgba(214,180,40,0.35)'; ctx.fillRect((x0 + x1) / 2, y0, 3, y1 - y0);
    };
    const doors = [[0.2, 0.3], [0.7, 0.8]].map(([a, b]) => [a * w, b * w]);
    // Windows above the waist rail, between pillars
    ctx.fillStyle = '#14181d'; ctx.fillRect(0, h * 0.04, w, h * 0.68);
    for (let x = 0; x < w; x += w / 9) pane(x + 3, x + w / 9 - 3, h * 0.06, h * 0.7);
    doors.forEach(([a, b]) => {
      ctx.fillStyle = '#8a9198'; ctx.fillRect(a - 6, 0, b - a + 12, h);
      pane(a, (a + b) / 2 - 3, h * 0.05, h); pane((a + b) / 2 + 3, b, h * 0.05, h);
      ctx.fillStyle = '#c9ced3'; ctx.fillRect(a + 10, h * 0.6, (b - a) / 2 - 20, 5); ctx.fillRect((a + b) / 2 + 10, h * 0.6, (b - a) / 2 - 20, 5);
    });
  }, { height: 256 });
}

// ---------------------------------------------------------------------------
// Water truck, follow-me car
// ---------------------------------------------------------------------------
export function waterTruck(B, M, x, z, ry) {
  const f = B.frame(x, z, ry), P = kitMats().paint, r = 0.43, R = 0.52, yb = 0.4;
  baseShade(f, 0, 0, 3.7, 8.6);
  f.col(0, 0.65, 0, 2.3, 0.6, 6.4, metal);
  f.col(0, 1.5, -2.3, 2.2, 1.1, 1.6, metal);
  f.col(0, 1.95, 0.7, 1.9, 1.9, 4.0, metal);
  cab(f, M, { key: 'water', z0: -3.14, z1: -1.48, y0: yb, y1: 2.04, w: 2.24, tint: WHITE, belt: 1.24, rake: 0.2, arches: [[-2.2, R, r]], sill: 0.98, lampY: 0.3, mirror: 0.28 });
  f.vis(bodyGeo('waterBed', 2.26, [[-1.42, yb], [-1.42, 0.92], [3.16, 0.92], [3.16, yb]], yb, [[2.1, R, r]], { bevel: 0.02 }), P, 0, 0, 0, { tint: CHASSIS });
  [-2.2, 2.1].forEach((az) => axle(f, M, az, { x: 1.15, r, w: 0.3, arch: R, yb }));
  [-1, 1].forEach((s) => {
    f.vis(Assets.boxGeo(0.03, 0.1, 4.4), P, s * 1.125, 0.86, 0.87, { ...c0, tint: BLUE });
    shutter(f, M, s * 1.13, 0.6, 0.2, 1.4, 0.3, 0x9ba1a8);
  });
  // The tank on its cradles: hoops, a walkway with the filler hatch, the name on its sides
  const tank = Assets.getGeo('waterTank', () => latheX([[0.01, 0], [0.55, 0.03], [0.85, 0.14], [0.95, 0.34], [0.95, 3.66], [0.85, 3.86], [0.55, 3.97], [0.01, 4.0]], 24, 1));
  f.vis(tank, P, 0, 1.95, -1.3, { ry: -Math.PI / 2, tint: 0x2f6fb0 });
  [-0.7, 0.7, 2.1].forEach((lz) => {
    f.vis(Assets.getGeo('tankHoop', () => new THREE.TorusGeometry(0.955, 0.025, 5, 24)), M.chrome, 0, 1.95, lz, c0);
    f.vis(Assets.boxGeo(1.6, 0.36, 0.14), P, 0, 1.08, lz, { tint: CHASSIS });
  });
  f.vis(Assets.boxGeo(0.5, 0.05, 3.2), M.grating, 0, 2.93, 0.7, { tint: 0xa9adb1, uv: 0.4 });
  f.vis(Assets.cylGeo(0.24, 0.24, 0.12, 14), M.chrome, 0, 3.0, 0.2);
  [-1, 1].forEach((s) => label(B, f, 'ÁGUA POTÁVEL', s * 0.965, 1.98, 0.0, 1.35, { ry: s * Math.PI / 2 }));
  // Pump and hose reel at the back
  f.vis(Assets.chamferBox(1.5, 0.7, 0.36, 0.04), P, 0, 1.27, 2.92, { tint: WHITE });
  f.vis(Assets.getGeo('waterHose', () => new THREE.TorusGeometry(0.22, 0.06, 6, 16)), P, 0.35, 1.3, 3.14, { ...c0, tint: 0x2f6fb0 });
  [-1, 1].forEach((k) => bar(f, [-0.5 + k * 0.17, 0.9, 3.06], [-0.5 + k * 0.17, 2.75, 2.78], 0.035, P, { tint: YELLOW }));
  for (let i = 0; i < 6; i++) f.vis(Assets.boxGeo(0.34, 0.03, 0.03), P, -0.5, 1.05 + i * 0.29, 3.04 - i * 0.044, { ...c0, tint: YELLOW });
  tail(f, M, 2.1, 0.62, 3.25);
}

/** The follow-me car: a pickup with a tall cab, its board on the roof. */
export function followMe(B, M, x, z, ry) {
  const f = B.frame(x, z, ry), P = kitMats().paint, yel = { tint: 0xdfae10 }, r = 0.34, R = 0.42, yb = 0.34, w = 1.78;
  baseShade(f, 0, 0, 2.8, 6.1);
  f.col(0, 0.725, 0, 1.8, 0.75, 4.4, metal);
  f.col(0, 1.65, -1.0, 1.7, 1.1, 2.2, metal);
  const arches = [[-1.42, R, r], [1.38, R, r]], taper = [1.1, 2.2, 0.1];
  f.vis(bodyGeo('follow', w, [[-2.12, yb], [-2.17, 0.5], [-2.15, 0.98], [-1.98, 1.1], [-1.5, 2.08], [-1.3, 2.17], [0.0, 2.17], [0.1, 2.08], [0.16, 1.08], [2.16, 1.06], [2.16, yb + 0.12], [2.12, yb]], yb, arches, { taper, ends: [1.5, 0.05] }), P, 0, 0, 0, yel);
  arches.forEach(([az]) => axle(f, M, az, { x: 0.885, r, w: 0.24, arch: R, yb }));
  screen(f, M, [-1.96, 1.14], [-1.53, 2.04], 1.48, { wipers: true });
  screen(f, M, [0.12, 1.2], [0.09, 2.0], 1.4, { dir: 1 });
  const win = (a, b, d) => [[a - d, 1.16 - d], [a + (a < -1.2 ? 0.38 : 0) - d, 1.98 + d], [b + d, 1.98 + d], [b + d, 1.16 - d]];
  [['A', -1.72, -0.76], ['B', -0.66, -0.06]].forEach(([k, a, b]) => {
    slab(f, `fmF${k}`, win(a, b, 0.03), w + 0.012, P, { tint: 0x17191c, taper });
    slab(f, `fmG${k}`, win(a, b, 0), w + 0.024, kitMats().glass, { taper });
  });
  // The bed behind the cab: its floor sunk between the sides, a roll bar, the tailgate's seam
  f.vis(Assets.boxGeo(1.4, 0.012, 1.7), M.dark, 0, 1.098, 1.2, c0);
  [-1, 1].forEach((s) => {
    [-1.02, -0.1].forEach((sz) => seam(f, s * 0.892, 0.74, sz, 0.012, 0.62, 0.014));
    [-0.28, 0.02].forEach((sz) => f.vis(Assets.boxGeo(0.03, 0.03, 0.13), M.dark, s * 0.9, 0.98, sz - 0.52, c0));
    f.vis(Assets.boxGeo(0.016, 0.16, 1.5), checkers(), s * 0.893, 0.72, 0.12, { ...c0, uv: 0.32 });
    mirror(f, M, s * 0.86, 1.3, -1.55, s, 0.2);
    lamp(f, M, s * 0.62, 0.78, -2.2, 0.34, 0.16, 'head'); lamp(f, M, s * 0.72, 0.8, 2.2, 0.14, 0.3, 'red', { dir: 1 });
    bar(f, [s * 0.7, 1.08, 0.34], [s * 0.66, 2.0, 0.34], 0.06, M.dark, {});
  });
  bar(f, [-0.68, 2.0, 0.34], [0.68, 2.0, 0.34], 0.06, M.dark, {});
  louvres(f, M, 0, 0.78, -2.195, 0.8, 0.18, 3, { tint: 0x34393f });
  [-1, 1].forEach((e) => { f.vis(Assets.chamferBox(1.74, 0.2, 0.14, 0.04), P, 0, 0.47, e * 2.14, { tint: 0x2e3338 }); plate(f, M, 0.47, e * 2.215, e); });
  seam(f, 0, 0.64, 2.195, 1.3, 0.014, 0.012);
  // The checkered "FOLLOW ME" board on the roof, the beacons
  f.vis(Assets.boxGeo(1.4, 0.5, 0.08), boardMat(B), 0, 2.56, -0.6, { keepUV: true, ...c0 });
  [-0.5, 0.5].forEach((dx) => f.vis(Assets.boxGeo(0.05, 0.16, 0.05), M.dark, dx, 2.26, -0.6, c0));
  [-1, 1].forEach((s) => beacon(f, M, s * 0.55, 2.2, -0.9));
}

let checker = null;
function checkers() {
  if (!checker) {
    checker = new THREE.MeshStandardMaterial({ roughness: 0.6, vertexColors: true, map: Assets.canvasTex(32, (ctx, w) => { ctx.fillStyle = '#16181b'; ctx.fillRect(0, 0, w, w); ctx.fillStyle = '#e0e0da'; ctx.fillRect(0, 0, w / 2, w / 2); ctx.fillRect(w / 2, w / 2, w / 2, w / 2); }) });
    checker.userData.uv = 0.32;
  }
  return checker;
}
let board = null;
function boardMat(B) {
  if (!board) {
    board = B.decalMat(B.signTex([{ text: 'FOLLOW ME', y: 0.52, size: 0.42 }], { bg: '#f2c200', fg: '#111', w: 512, h: 160 }));
    board.transparent = false; board.depthWrite = true;
  }
  return board;
}
