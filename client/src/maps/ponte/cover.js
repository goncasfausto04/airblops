/**
 * Mid-range cover: the lanes either side of the bus, the north convoy lane,
 * the south wreck lane and the yards behind the houses. Every solid
 * part of a prop has a collider (nothing to walk or shoot through by
 * accident), and entries keep a clear lane. The pieces keep the footprints
 * of the layout's cover spots, so spawns, patrol points, bot routes and the
 * zombies stations all stay clear.
 */
import { Assets } from '../../assets/index.js';
import { genset } from '../../world/vehicle-kit.js';
import { solidShade } from '../ground-shadows.js';
import { HALF_X, OPS } from './layout.js';
import { ponteMats } from './materials.js';
import { ammoBoxes, armyTruck, car, rampTruck, wingTrailer } from './vehicles.js';
import { tank } from './tank.js';
import { sandWall } from './wreckage.js';

function crate(B, x, z, size = 1.2, y = 0, ry = 0) {
  if (!y) solidShade(B, x, z, size, size, ry);
  B.props.crate(x, z, size, y, ry);
}

/** Open lanes between the houses and the bus: mirrored mid-range cover. */
export function midLanes(B, M) {
  const F = OPS.front;
  [-1, 1].forEach((s) => {
    // A car thrown on its side (tall cover), a small car stalled in the lane
    car(B, M, s * 10.5, -5.0, 0, s < 0 ? 0x9a2f2a : 0x2f5a8a, { roll: s * Math.PI / 2, burnt: true });
    car(B, M, s * 7.5, 4.2, s * Math.PI / 2, s < 0 ? 0xc9c4b6 : 0x3d6b45, { len: 3.4, wid: 1.6 });
    // Crate stack
    crate(B, s * 11.6, 5.0); crate(B, s * 12.8, 4.8); crate(B, s * 12.2, 4.9, 1.1, 1.2, 0.4);
    // Sandbag walls flanking each roll-up door: cover for defenders, the doorway itself stays clear
    [-4.3, 4.3].forEach((z) => sandWall(B, M, s * (F - 2.4), z, Math.PI / 2, 2.2));
    // Ammunition, a pallet of supplies and cones (clear of the bus's doors)
    ammoBoxes(B, M, s * 5.6, 8.2, 0.2 * s);
    ammoBoxes(B, M, s * 5.8, -8.4, -0.3 * s);
    cargo(B, M, s * 14.2, -9.8, 0.2 * s, 1.1);
    B.props.cone(s * 3.6, 10.6); B.props.cone(s * 3.6, -10.6);
  });
}

/** North lane: the wing on its trailer down the middle, cars and supply stacks either side. */
export function convoyLane(B, M) {
  wingTrailer(B, M, 0, -21.2);
  [-1, 1].forEach((s) => {
    car(B, M, s * 10.2, -18.4, Math.PI / 2 + s * 0.08, s < 0 ? 0x6b7a8a : 0xb8a07a, { lit: s > 0 });
    supplies(B, M, s * 15.0, -18.6, 2);
    car(B, M, s * 21.8, -22.6, Math.PI / 2 - s * 0.1, s < 0 ? 0x3a3f46 : 0x8c2f28, { len: 3.8, burnt: true });
    supplies(B, M, s * 29.5, -19.2, 1);
    cargo(B, M, s * 7.6, -14.8, 0, 1.3);
    crate(B, s * 24.5, -13.2, 1.2); crate(B, s * 25.7, -13.4);
  });
}

/** South lane: the burnt-out tank in the middle, cars, and a maintenance truck with its ramp down on each side. */
export function wreckLane(B, M) {
  tank(B, M, 0, 18.6, Math.PI / 2, 0.5);
  [-1, 1].forEach((s) => {
    car(B, M, s * 11.8, 21.2, Math.PI / 2, s < 0 ? 0xd8d4c8 : 0x2a2d33, { len: 4.4, saloon: true, lit: s < 0 });
    rampTruck(B, M, s * 20.5, 15.2, 0);
    B.props.cone(s * 25.0, 13.4);
    car(B, M, s * 27.0, 20.2, Math.PI / 2, s < 0 ? 0xc49a2c : 0x5a6b7a, { len: 3.6, wid: 1.65 });
  });
}

/**
 * The yards behind the houses (team spawns): an army truck and a generator along the end
 * barricade, crates by the corners. The back door lane and the spawn points stay clear.
 */
export function yards(B, M) {
  const back = OPS.front + OPS.depth;
  [-1, 1].forEach((s) => {
    const x = s * (back + (HALF_X - back) / 2);
    armyTruck(B, M, s * (HALF_X - 1.6), -16.5, 0);
    // Generator block (cover between the back door and the south lane)
    const gen = B.frame(s * (HALF_X - 1.2), 13.5, s > 0 ? Math.PI : 0);   // (its control panel toward the yard)
    solidShade(gen, 0, 0, 1.4, 2.6);
    genset(gen, M, { key: 'yard', w: 1.4, len: 2.6, y0: 0.06, y1: 1.3, tint: 0x66704a, band: s < 0 ? 0x2f7fe0 : 0xd24343 });
    gen.col(0, 0.65, 0, 1.4, 1.3, 2.6, { surface: 'metal' });
    // Crate stacks at the post's back corners (beside, not in front of, the side exits)
    crate(B, x, -9.1, 1.2); crate(B, x + s * 1.3, -9.3); crate(B, x, -9.1, 1.0, 1.2, 0.3);
    crate(B, s * (back + 1.1), 12.4, 1.2);
    ammoBoxes(B, M, s * (HALF_X - 0.6), 5.5, s < 0 ? Math.PI / 2 : -Math.PI / 2);
  });
}

/** Military supply crates on a pallet, `levels` high (about 1.6 x 2.0 m), strapped down. */
function supplies(B, M, x, z, levels) {
  solidShade(B, x, z, 1.7, 2.1);
  B.box(x, 0.06, z, 1.7, 0.12, 2.1, M.wood, { noCol: true });
  for (let k = 0; k < levels; k++) {
    B.box(x + (k ? 0.06 : 0), 0.12 + k * 1.2 + 0.6, z, 1.6, 1.2, 2.0, ponteMats().supply, { tint: k ? 0x66704f : 0x737b5a, surface: 'wood', keepUV: true });
    [-0.55, 0.55].forEach((dz) => B.vis(Assets.boxGeo(1.63, 1.215, 0.06), M.fabric, x + (k ? 0.06 : 0), 0.12 + k * 1.2 + 0.6, z + dz, { tint: 0x3c3f36, cast: false }));
  }
}

/** Relief cargo: cartons stacked on a wooden pallet under two straps, h high (2.8 x 2.2 m). */
function cargo(B, M, x, z, ry, h) {
  const f = B.frame(x, z, ry);
  solidShade(f, 0, 0, 2.9, 2.3);
  f.box(0, 0.06, 0, 2.9, 0.12, 2.3, M.wood, { noCol: true });
  f.box(0, 0.12 + h / 2, 0, 2.8, h, 2.2, ponteMats().cartons, { surface: 'wood', keepUV: true });
  [-0.7, 0.7].forEach((lx) => f.vis(Assets.boxGeo(0.07, h + 0.012, 2.224), M.fabric, lx, 0.12 + h / 2, 0, { tint: 0x2f5a8a, cast: false }));
}
