/**
 * Ground equipment round the A350, left where the crews dropped it, and the
 * army's positions on the apron.
 *
 * Two pieces are part of the routes:
 *   - the stairs truck at door 4 right (x -20.6): stairs from the apron up to a
 *     platform level with the sill, its cab under the platform
 *   - the catering truck at door 2 right (x 9.2): its box raised on the scissor
 *     lift to the sill, open toward the door, a dead end with trolleys inside
 * The rest is cover: the cargo loader and the belt loader at the hold doors, the
 * pushback tug at the nose, the hydrant truck under the left wing, baggage
 * trains and ULDs, the fire tender, the apron bus, sandbag nests and trucks.
 * Doorways, stair feet and the slide's foot are kept clear.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { armyTruck, car, rampTruck } from '../ponte/vehicles.js';
import { doorSeal } from './doors.js';
import { halfAt } from './hull.js';
import { AC } from './layout.js';

const F = AC.floor;
const metal = { surface: 'metal' };
const YELLOW = 0xe9b422, WHITE = 0xe9ebee;

export function groundEquipment(B, M) {
  stairsTruck(B, M, AC.doors[3]);
  cateringTruck(B, M, AC.doors[1]);
  cargoLoader(B, M, 15.6, 7.6);
  rampTruck(B, M, -14.8, 6.9, 0);
  pushbackTug(B, M, 32.6, 0);
  gpu(B, M, 26.2, 4.6);
  hydrantTruck(B, M, -2.2, -14.6);
  fireTender(B, M, 39.8, 9.5);
  apronBus(B, M, 29, 23.2);

  // Baggage trains: a tractor pulling carts and ULD dollies
  baggageTrain(B, M, -6, 20.5, 0, ['cart', 'cart', 'uld']);
  baggageTrain(B, M, -26, -19.6, Math.PI, ['uld', 'uld', 'cart']);
  baggageTrain(B, M, 6, -24.6, 0.12, ['cart', 'uld']);
  // Loose ULDs and dollies by the hold doors, a pallet row behind the terminal lane
  [[12.4, 13.6, 0.1], [14.8, 14.2, -0.05], [-31.6, 13.4, 0.3]].forEach(([x, z, ry]) => uldOnDolly(B, M, x, z, ry));
  [[12.4, -18.4], [-14.4, -27.4], [40.5, -29.6]].forEach(([x, z], i) => B.props.pallet(x, z, 0.2 * i - 0.2, 1.1 + 0.2 * i));
  [[-37.2, 22.2], [-36, 24], [-36.9, -10.4], [33.5, -16.8], [3.2, 27.4]].forEach(([x, z], i) => B.props.crate(x, z, 1.1 + (i % 2) * 0.2, 0, i * 0.4));
  [[2.4, 13], [-4.2, 9.5], [27, -3], [-26, 6], [-12, -18.6], [16.2, 23.4]].forEach(([x, z]) => B.props.cone(x, z));

  // The army on the apron: sandbag nests, trucks, a follow-me car and an airport police car
  sandbagNest(B, 37.6, 17.6, 0.3);
  sandbagNest(B, -30.4, -26.2, 0);
  sandbagNest(B, 34.5, -26, -0.4);
  B.props.sandbags(-24.6, 27.2, 0.15, 5.4);
  B.props.sandbags(10.6, -28.6, 0, 4.4);
  B.props.sandbags(-5.2, -6.2, 0.25, 3.8, 4);
  armyTruck(B, M, 40.6, -18.6, 0.05);
  armyTruck(B, M, -34.4, 6.2, Math.PI + 0.1);
  car(B, M, 13.6, 25.2, 1.35, 0xf2c200, { saloon: true });
  car(B, M, -16, 26.6, -1.5, 0xf0f0f0);
  car(B, M, 42.2, 27.6, 0.4, 0x3a5f9a, { burnt: true });
  B.props.scorch(-20.6, -12.4, 4.5, 0.6);
  B.props.scorch(23.4, 19.2, 3.8, 1.2);
}

// ---------------------------------------------------------------------------
// Stairs truck at door 4 right
// ---------------------------------------------------------------------------
function stairsTruck(B, M, x) {
  const steps = 16, run = 0.3, width = 1.3, top = 4.3, foot = top + steps * run, frontZ = 2.5;
  const white = { tint: WHITE, surface: 'metal' };
  // Stairs climbing toward the door (-Z), the platform at the sill with a rail on its open sides
  B.stairs(x, foot, 0, -1, width, F, steps, run, 0xb9bec4, [1, 1]);
  B.box(x, F - 0.12, (frontZ + top) / 2, width + 0.3, 0.24, top - frontZ, M.grating, { tint: 0xb4bac0, surface: 'metal', uv: 0.5 });
  const railZ = halfAt(x, F + 0.5) - 0.04;   // (the rails end in the skin: longer, they stood in the cabin)
  [-1, 1].forEach((s) => {
    const rx = x + s * (width / 2 + 0.17);
    B.vis(Assets.boxGeo(0.05, 0.05, top - railZ), M.steel, rx, F + 1.0, (railZ + top) / 2, { tint: 0xb9bec4 });
    B.vis(Assets.boxGeo(0.02, 0.8, top - railZ - 0.02), M.grating, rx, F + 0.55, (railZ + top) / 2, { tint: 0x8d939a, uv: 0.25 });
    B.collider(rx, F + 0.6, (railZ + top) / 2, 0.06, 1.2, top - railZ, 0, { ...metal, shot: false, map: false });
    // Legs from the chassis to the platform
    B.vis(Assets.boxGeo(0.12, F - 1.0, 0.12), M.steel, x + s * 0.7, (F + 0.9) / 2, frontZ + 0.3, { tint: 0x8d939a });
  });
  // The truck: cab under the platform (front at the hull), chassis under the stairs
  B.box(x, 1.45, 3.6, 2.3, 2.1, 1.9, M.paint, { ...white, bevel: 0.08 });
  B.vis(Assets.boxGeo(2.1, 0.7, 0.04), M.dark, x, 1.95, 2.64, c0);
  [-1, 1].forEach((s) => B.vis(Assets.boxGeo(0.04, 0.6, 1.0), M.dark, x + s * 1.16, 1.9, 3.5, c0));
  // (the chassis ends where the stairs are higher than it: nothing pokes through the steps)
  B.box(x, 0.62, 5.95, 2.3, 0.5, 3.3, M.paint, { tint: 0x6b7178, surface: 'metal' });
  B.vis(Assets.boxGeo(2.32, 0.14, 3.1), M.hazard, x, 0.62, 5.95, { uv: 0.8, cast: false });
  [3.6, 7.0].forEach((z) => [-1, 1].forEach((s) => B.vis(Assets.cylGeo(0.42, 0.42, 0.3, 14), M.rubber, x + s * 1.1, 0.42, z, { rz: Math.PI / 2 })));
}
const c0 = { cast: false };

// ---------------------------------------------------------------------------
// Catering truck at door 2 right: the box up at the sill on its scissor lift
// ---------------------------------------------------------------------------
function cateringTruck(B, M, x) {
  const z0 = 3.2, z1 = 9.2, hw = 1.15, h = 2.3, cz = (z0 + z1) / 2, len = z1 - z0;
  const box = { tint: 0xf1f2f4, surface: 'metal' };
  // Box: floor, walls, roof, the back wall; open toward the door, with a bridge plate to the sill
  B.box(x, F - 0.15, cz, hw * 2 + 0.2, 0.3, len, M.steel, { tint: 0xb9bec4, surface: 'metal' });
  B.box(x, F + h + 0.1, cz, hw * 2 + 0.2, 0.2, len, M.paint, box);
  // Each side has a window near the aircraft: glass that breaks, in an opening too low to climb through
  // (50 cm, less a body crouched with its step up: the cabin stays sealed in zombies)
  const wz0 = 3.75, wz1 = 5.35, wy0 = 1.15, wy1 = 1.65, frame = { tint: 0x2b2f34, cast: false };
  [-1, 1].forEach((s) => {
    const wx = x + s * (hw + 0.05), wc = (wz0 + wz1) / 2, wl = wz1 - wz0;
    B.box(wx, F + h / 2, (z0 + wz0) / 2, 0.1, h, wz0 - z0, M.paint, box);
    B.box(wx, F + h / 2, (wz1 + z1) / 2, 0.1, h, z1 - wz1, M.paint, box);
    B.box(wx, F + wy0 / 2, wc, 0.1, wy0, wl, M.paint, box);
    B.box(wx, F + (wy1 + h) / 2, wc, 0.1, h - wy1, wl, M.paint, box);
    B.pane(wx, F + (wy0 + wy1) / 2, wc, 0.03, wy1 - wy0, wl);
    [wy0, wy1].forEach((y) => B.vis(Assets.boxGeo(0.14, 0.05, wl + 0.1), M.paint, wx, F + y, wc, frame));
    [wz0, wz1].forEach((z) => B.vis(Assets.boxGeo(0.14, wy1 - wy0 + 0.05, 0.05), M.paint, wx, F + (wy0 + wy1) / 2, z, frame));
  });
  B.box(x, F + h / 2, z1 - 0.05, hw * 2, h, 0.1, M.paint, box);
  B.box(x, F - 0.04, 2.95, 1.6, 0.08, 0.6, M.grating, { tint: 0xa9adb1, surface: 'metal', uv: 0.5 });
  [-1, 1].forEach((s) => B.vis(Assets.boxGeo(0.05, 1.0, 0.05), M.paint, x + s * 0.8, F + 0.5, 3.06, { tint: YELLOW }));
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
  B.vis(Assets.boxGeo(hw * 2 - 0.2, 0.02, 0.8), M.lightPanel, x, F + h - 0.01, cz, c0);
  // Trolleys and stacked drawers inside (cover)
  [[-0.75, 8.4, 0.32], [0.75, 8.4, 0.32], [-0.75, 7.5, 0.32], [0.62, 5.4, 0.62]].forEach(([dx, z, w]) => {
    B.box(x + dx, F + 0.52, z, w, 1.03, 0.8, M.alu, { tint: 0xd5d8dc, surface: 'metal' });
  });
  // Scissor lift: crossed arms on both sides (the collider between them lets shots through the gaps)
  const liftTop = F - 0.3, liftBot = 1.35, lh = liftTop - liftBot, ang = Math.atan2(lh, len - 1.2);
  [-1, 1].forEach((s) => [ang, -ang].forEach((a) => B.vis(Assets.boxGeo(0.12, 0.16, Math.hypot(lh, len - 1.2)), M.paint, x + s * 0.95, (liftTop + liftBot) / 2, cz, { rx: a, tint: YELLOW })));
  B.collider(x, (liftTop + liftBot) / 2, cz, 2.0, lh, len - 1.2, 0, { ...metal, shot: false });
  // A safety net round the lift: you see the arms through it, and it shows where the lift blocks
  [-1, 1].forEach((s) => {
    B.vis(Assets.boxGeo(0.02, lh, len - 1.2), M.net, x + s * 1.01, (liftTop + liftBot) / 2, cz, { cast: false, uv: 0.5 });
    B.vis(Assets.boxGeo(2.0, lh, 0.02), M.net, x, (liftTop + liftBot) / 2, cz + s * (len - 1.2) / 2, { cast: false, uv: 0.5 });
  });
  // Chassis and the cab, facing away from the aircraft
  B.box(x, 0.85, cz + 1.2, 2.4, 1.0, len + 2.0, M.paint, { tint: 0x5b6168, surface: 'metal' });
  B.box(x, 1.55, z1 + 2.3, 2.4, 2.4, 2.0, M.paint, { tint: WHITE, surface: 'metal', bevel: 0.1 });
  // The cab's windscreen in its frame, a window and a door seam each side, lamps, wipers and mirrors
  const cabZ = z1 + 2.3, front = z1 + 3.3, glass = { tint: 0x26323d, ...c0 }, rim = { tint: 0x16181b, ...c0 };
  B.vis(Assets.boxGeo(2.14, 0.9, 0.03), M.dark, x, 2.12, front + 0.005, rim);
  B.vis(Assets.boxGeo(2.0, 0.76, 0.03), M.chrome, x, 2.12, front + 0.02, glass);
  B.vis(Assets.boxGeo(0.04, 0.76, 0.02), M.dark, x, 2.12, front + 0.035, rim);
  [-1, 1].forEach((s) => {
    const sx = x + s * 1.2;
    B.vis(Assets.boxGeo(0.03, 0.82, 1.16), M.dark, sx + s * 0.003, 2.14, cabZ + 0.2, rim);
    B.vis(Assets.boxGeo(0.03, 0.68, 1.02), M.chrome, sx + s * 0.016, 2.14, cabZ + 0.2, glass);
    [-0.42, 0.82].forEach((dz) => B.vis(Assets.boxGeo(0.012, 1.95, 0.02), M.dark, sx + s * 0.002, 1.6, cabZ + dz, rim));
    B.vis(Assets.boxGeo(0.03, 0.05, 0.2), M.dark, sx + s * 0.015, 1.55, cabZ - 0.22, rim);
    B.vis(Assets.boxGeo(0.5, 0.05, 0.03), M.dark, x + s * 0.5, 1.76, front + 0.045, { ...rim, rz: s * 0.08 });
    B.vis(Assets.boxGeo(0.36, 0.2, 0.04), M.chrome, x + s * 0.85, 0.95, front + 0.01, { tint: 0xe8ecef, ...c0 });
    B.vis(Assets.boxGeo(0.05, 0.4, 0.2), M.dark, sx + s * 0.22, 2.1, front + 0.02, rim);
    B.vis(Assets.boxGeo(0.24, 0.03, 0.03), M.steel, sx + s * 0.1, 2.28, front + 0.02, c0);
  });
  [z0 + 1.0, z1 - 0.6, z1 + 2.3].forEach((z) => [-1, 1].forEach((s) => B.vis(Assets.cylGeo(0.45, 0.45, 0.32, 14), M.rubber, x + s * 1.15, 0.45, z, { rz: Math.PI / 2 })));
}

let sideMat = null;
function cateringSide(B) {
  if (!sideMat) sideMat = B.decalMat(B.signTex([{ text: 'CATERING · LIS', y: 0.55, size: 0.5 }], { bg: '#f1f2f4', fg: '#1d4f91', w: 1024, h: 128 }));
  sideMat.transparent = false; sideMat.depthWrite = true;
  return sideMat;
}

// ---------------------------------------------------------------------------
// Cover pieces
// ---------------------------------------------------------------------------
/** Cargo loader at the forward hold door: deck lowered, a ULD on it, the bridge raised to the hold. */
function cargoLoader(B, M, x, z) {
  const f = B.frame(x, z, 0), yel = { tint: YELLOW, surface: 'metal' };
  f.box(0, 0.55, 0, 3.4, 0.7, 7.2, M.paint, { ...yel, bevel: 0.06 });
  f.vis(Assets.boxGeo(3.3, 0.05, 6.8), M.grating, 0, 0.92, 0, { tint: 0x8d939a, uv: 0.4 });
  f.box(0, 2.75, -4.7, 3.0, 0.3, 1.6, M.paint, yel);   // bridge platform raised to the hold door
  [-1, 1].forEach((s) => f.vis(Assets.boxGeo(0.14, 1.7, 0.14), M.steel, s * 1.3, 1.75, -4.3, { tint: 0x6b7178 }));
  f.vis(Assets.boxGeo(2.6, 0.1, 0.1), M.steel, 0, 1.4, -4.3, { tint: 0x6b7178 });
  [-1, 1].forEach((s) => f.box(s * 1.3, 0.78, -3.97, 0.2, 0.26, 0.82, M.paint, yel));   // arms carrying the posts ahead of the deck
  [-1, 1].forEach((s) => f.col(s * 1.3, 1.75, -4.3, 0.2, 1.7, 0.2, metal));
  [-2.6, 2.6].forEach((lz) => [-1, 1].forEach((s) => f.vis(Assets.cylGeo(0.32, 0.32, 0.26, 12), M.rubber, s * 1.6, 0.32, lz, { rz: Math.PI / 2 })));
  f.box(-1.2, 1.55, 2.6, 0.9, 1.3, 1.6, M.paint, { ...yel, bevel: 0.05 });   // operator cabin
  f.vis(Assets.boxGeo(0.9, 0.7, 0.04), M.dark, -1.2, 1.8, 1.78, c0);
  uld(B, M, x + 0.3, 0.95, z - 0.4, 0);
}

/** An LD3 container at (x, y, z): the slanted base corner on the -X side. */
function uld(B, M, x, y, z, ry) {
  const geo = Assets.getGeo('ld3', () => {
    const s = new THREE.Shape();
    s.moveTo(-0.78, 0.55); s.lineTo(-0.35, 0); s.lineTo(0.78, 0); s.lineTo(0.78, 1.63); s.lineTo(-0.78, 1.63); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 1.53, bevelEnabled: false });
    g.translate(0, 0, -0.765);
    return g;
  });
  const k = Assets.hash(Math.round(x * 10), Math.round(z * 10), 2);
  B.vis(geo, M.alu, x, y, z, { ry, tint: k > 0.6 ? 0xd0d4d8 : 0xb9bec4, uv: 0.8 });
  B.collider(x, y + 0.82, z, 1.56, 1.63, 1.53, ry, metal);
  // The curtain on its open face: the offset turns with the container (unturned, a turned container's
  // curtain stood off its face and cut through it)
  const ox = 0.05, oz = 0.785;
  B.vis(Assets.boxGeo(1.4, 1.3, 0.02), M.fabric, x + ox * Math.cos(ry) + oz * Math.sin(ry), y + 0.78, z - ox * Math.sin(ry) + oz * Math.cos(ry), { tint: k > 0.4 ? 0x1d4f91 : 0x6b7178, ry, cast: false });
}

function dolly(B, M, x, z, ry) {
  const f = B.frame(x, z, ry);
  f.box(0, 0.42, 0, 1.75, 0.12, 1.75, M.paint, { tint: 0x5f656c, surface: 'metal', noCol: true });
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => f.vis(Assets.cylGeo(0.18, 0.18, 0.12, 10), M.rubber, sx * 0.7, 0.18, sz * 0.7, { rz: Math.PI / 2 }));
  f.vis(Assets.boxGeo(0.06, 0.06, 1.2), M.steel, 0, 0.3, -1.4, { tint: 0x5f656c });
  f.col(0, 0.42, 0, 1.75, 0.12, 1.75, metal);
  return f;
}
function uldOnDolly(B, M, x, z, ry) {
  dolly(B, M, x, z, ry);
  uld(B, M, x, 0.48, z, ry);
}

/** Open baggage cart with suitcases and a canvas roof. */
function bagCart(B, M, x, z, ry) {
  const f = B.frame(x, z, ry), grey = { tint: 0x5f656c, surface: 'metal' };
  f.box(0, 0.55, 0, 1.5, 0.1, 2.6, M.paint, grey);
  // The frame under the deck: a rail down the middle and an axle beam over each pair of wheels
  f.vis(Assets.boxGeo(0.14, 0.12, 2.5), M.steel, 0, 0.45, 0, { tint: 0x4a4e54 });
  [-0.9, 0.9].forEach((lz) => {
    f.vis(Assets.boxGeo(1.2, 0.06, 0.06), M.steel, 0, 0.2, lz, { tint: 0x4a4e54 });
    [-0.5, 0.5].forEach((lx) => f.vis(Assets.boxGeo(0.08, 0.34, 0.16), M.steel, lx, 0.35, lz, { tint: 0x4a4e54 }));
  });
  [-1, 1].forEach((s) => f.vis(Assets.boxGeo(0.05, 1.2, 0.05), M.steel, s * 0.72, 1.2, 1.25, { tint: 0x5f656c }));
  [-1, 1].forEach((s) => f.vis(Assets.boxGeo(0.05, 1.2, 0.05), M.steel, s * 0.72, 1.2, -1.25, { tint: 0x5f656c }));
  f.box(0, 1.85, 0, 1.6, 0.08, 2.7, M.fabric, { tint: 0x1d4f91, surface: 'fabric' });
  // Canvas side curtains and net ends (the cart blocks up to 1.2 m all round)
  [-1, 1].forEach((s) => {
    f.vis(Assets.boxGeo(0.03, 0.75, 2.5), M.fabric, s * 0.76, 1.0, 0, { tint: 0x1d4f91, cast: false });
    f.vis(Assets.boxGeo(1.45, 0.6, 0.02), M.net, 0, 0.92, s * 1.3, { cast: false, uv: 0.5 });
  });
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => f.vis(Assets.cylGeo(0.2, 0.2, 0.12, 10), M.rubber, sx * 0.62, 0.2, sz * 0.9, { rz: Math.PI / 2 }));
  const bags = [0x2b2d31, 0x8b2a22, 0x1d4f91, 0x46505a, 0x7a5a34, 0x2f5d3a];
  for (let i = 0; i < 7; i++) {
    const h = Assets.hash(i, Math.round(x), Math.round(z));
    f.vis(Assets.chamferBox(0.45, 0.62, 0.26, 0.04), M.fabric, -0.45 + (i % 3) * 0.45, 0.92 + Math.floor(i / 6) * 0.4, -1.0 + Math.floor(i / 3) * 0.75, { ry: (h - 0.5) * 0.5, rz: Math.floor(i / 6) ? Math.PI / 2 : 0, tint: bags[i % bags.length] });
  }
  f.col(0, 0.6, 0, 1.6, 1.2, 2.7, metal);
}

function baggageTrain(B, M, x, z, ry, loads) {
  const f = B.frame(x, z, ry);
  // The tractor heads toward local +X (its cab in front), the cars trail behind it
  B.props.vehicle(...f.pt(0, 0), ry - Math.PI / 2, 2.8, 1.4, 0.7, 0x1d4f91, { cab: 0.9, wheel: 0.32 });
  loads.forEach((kind, i) => {
    const [px, pz] = f.pt(-3.4 - i * 3.0, 0);
    if (kind === 'cart') bagCart(B, M, px, pz, ry + Math.PI / 2);
    else uldOnDolly(B, M, px, pz, ry + Math.PI / 2);
  });
}

function pushbackTug(B, M, x, z) {
  const f = B.frame(x, z, Math.PI / 2), tug = { tint: 0x3f4a55, surface: 'metal' };
  f.box(0, 0.75, 0, 3.0, 1.1, 6.2, M.paint, { ...tug, bevel: 0.1 });
  f.box(0.7, 1.75, 1.6, 1.3, 0.9, 1.6, M.paint, { ...tug, bevel: 0.08 });
  f.vis(Assets.boxGeo(1.2, 0.5, 0.04), M.dark, 0.7, 1.85, 0.79, c0);
  f.vis(Assets.boxGeo(3.02, 0.16, 6.22), M.hazard, 0, 1.0, 0, { uv: 0.8, cast: false });
  [-2, 2].forEach((lz) => [-1, 1].forEach((s) => f.vis(Assets.cylGeo(0.55, 0.55, 0.45, 16), M.rubber, s * 1.35, 0.55, lz, { rz: Math.PI / 2 })));
  // Towbar to the nose gear (low: step over it)
  const bx0 = 23.9, bx1 = x - 3.1;
  B.vis(Assets.boxGeo(bx1 - bx0, 0.14, 0.14), M.paint, (bx0 + bx1) / 2, 0.45, 0, { tint: YELLOW });
  B.collider((bx0 + bx1) / 2, 0.25, 0, bx1 - bx0, 0.5, 0.3, 0, { ...metal, map: false });
}

function gpu(B, M, x, z) {
  const f = B.props.vehicle(x, z, 0.3, 2.2, 1.3, 1.0, 0x9aa0a6, { wheel: 0.25 });
  f.vis(Assets.cylGeo(0.05, 0.05, 3.2, 6), M.rubber, -0.4, 0.06, -2.4, { rx: Math.PI / 2 });
}

function hydrantTruck(B, M, x, z) {
  const f = B.props.vehicle(x, z, Math.PI / 2, 6.0, 2.4, 1.4, 0xe0e2e4, { cab: 1.6, wheel: 0.42 });
  f.box(0.3, 2.35, 1.2, 1.8, 0.2, 2.6, M.grating, { tint: 0x8d939a, surface: 'metal' });
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => f.vis(Assets.boxGeo(0.08, 0.56, 0.08), M.steel, 0.3 + sx * 0.8, 2.0, 1.2 + sz * 1.2, { tint: 0x6b7178 }));   // the platform's legs
  f.vis(Assets.boxGeo(2.42, 0.18, 4.0), M.paint, 0, 1.3, 0.8, { tint: 0xd04a2a });
  // The hose: out of the truck's side, down onto the apron and along it to the hydrant pit
  const hose = new THREE.CatmullRomCurve3([[1.2, 1.0, 1.9], [1.5, 0.75, 1.95], [1.62, 0.12, 2.3], [1.85, 0.06, 3.2], [1.45, 0.06, 4.1], [1.6, 0.06, 4.75], [1.6, 0.16, 5.0]].map((p) => new THREE.Vector3(...p)));
  f.vis(Assets.getGeo('hydrantHose', () => new THREE.TubeGeometry(hose, 48, 0.055, 8)), M.rubber, 0, 0, 0);
  f.vis(Assets.cylGeo(0.36, 0.36, 0.03, 18), M.steel, 1.6, 0.015, 5.0, { tint: 0x7c828a, cast: false });   // pit lid
  f.vis(Assets.cylGeo(0.09, 0.11, 0.18, 10), M.chrome, 1.6, 0.11, 5.0);                                    // coupling
}

/** Airport fire tender: a long red six-wheeler with a roof monitor. */
function fireTender(B, M, x, z) {
  const f = B.frame(x, z, 0), red = { tint: 0xc8261c, surface: 'metal' };
  f.box(0, 1.85, 0.6, 3.0, 2.6, 8.6, M.paint, { ...red, bevel: 0.12 });
  f.box(0, 1.6, -4.4, 3.0, 2.1, 1.6, M.paint, { ...red, bevel: 0.12 });
  f.vis(Assets.boxGeo(2.8, 0.8, 0.04), M.dark, 0, 2.25, -5.21, c0);
  f.vis(Assets.boxGeo(3.04, 0.22, 10.0), M.white, 0, 1.25, -0.1, { tint: 0xf2f2ee, cast: false });
  f.vis(Assets.cylGeo(0.15, 0.2, 1.0, 10), M.chrome, 0, 3.6, -3.6, { rx: -1.0 });
  [-3.6, 1.4, 3.6].forEach((lz) => [-1, 1].forEach((s) => f.vis(Assets.cylGeo(0.6, 0.6, 0.5, 16), M.rubber, s * 1.35, 0.6, lz, { rz: Math.PI / 2 })));
}

/** Apron bus (low floor, glass all round), along X. */
function apronBus(B, M, x, z) {
  const f = B.frame(x, z, Math.PI / 2), len = 13, wid = 3, h = 2.9;
  f.box(0, 0.25 + h / 2, 0, wid, h, len, M.paint, { tint: 0xe9ebee, surface: 'metal', bevel: 0.15 });
  // Glazing: panes between white pillars and two double doors down each side, a windscreen at each end
  const side = new THREE.MeshStandardMaterial({ map: busSideTex(), roughness: 0.25, metalness: 0.2 });
  [-1, 1].forEach((s) => f.vis(Assets.boxGeo(0.04, 1.7, len - 1.2), side, s * (wid / 2 + 0.005), 1.8, 0, { keepUV: true, ...c0 }));
  [-1, 1].forEach((e) => f.vis(Assets.boxGeo(wid - 0.4, 1.25, 0.04), M.dark, 0, 2.2, e * (len / 2 + 0.005), c0));
  f.vis(Assets.boxGeo(wid + 0.02, 0.3, len + 0.02), M.paint, 0, 0.75, 0, { tint: 0x1d4f91, cast: false });
  [-4.6, 4.6].forEach((lz) => [-1, 1].forEach((s) => f.vis(Assets.cylGeo(0.45, 0.45, 0.3, 14), M.rubber, s * (wid / 2 - 0.1), 0.45, lz, { rz: Math.PI / 2 })));
}

/** Apron bus side: tinted panes between white pillars, two glazed double doors (u along the bus). */
function busSideTex() {
  return Assets.canvasTex(1024, (ctx, w, h) => {
    ctx.fillStyle = '#e9ebee'; ctx.fillRect(0, 0, w, h);
    const pane = (x0, x1, y0, y1) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, '#1d2733'); g.addColorStop(0.55, '#2e3c4c'); g.addColorStop(1, '#18202a');
      ctx.fillStyle = g; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    };
    const doors = [[0.2, 0.3], [0.7, 0.8]].map(([a, b]) => [a * w, b * w]);
    // Windows above the waist rail, between pillars
    for (let x = 0; x < w; x += w / 9) pane(x + 7, x + w / 9 - 7, h * 0.08, h * 0.62);
    doors.forEach(([a, b]) => {
      ctx.fillStyle = '#9aa1a8'; ctx.fillRect(a - 6, 0, b - a + 12, h);
      pane(a, (a + b) / 2 - 3, h * 0.05, h * 0.97); pane((a + b) / 2 + 3, b, h * 0.05, h * 0.97);
      ctx.fillStyle = '#c9ced3'; ctx.fillRect(a + 10, h * 0.5, (b - a) / 2 - 20, 5); ctx.fillRect((a + b) / 2 + 10, h * 0.5, (b - a) / 2 - 20, 5);
    });
  }, { height: 192 });
}

/** A horseshoe of sandbags (open to local -Z). */
function sandbagNest(B, x, z, ry) {
  const f = B.frame(x, z, ry);
  const [ax, az] = f.pt(0, 1.6), [bx, bz] = f.pt(-1.9, 0), [cx, cz] = f.pt(1.9, 0);
  B.props.sandbags(ax, az, ry, 3.4);
  B.props.sandbags(bx, bz, ry + Math.PI / 2 + 0.25, 2.6);
  B.props.sandbags(cx, cz, ry + Math.PI / 2 - 0.25, 2.6);
}
