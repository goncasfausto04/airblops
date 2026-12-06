/**
 * Mid-range cover: the lanes either side of the bus, the north convoy lane,
 * the south wreck lane and the yards behind the command posts. Every solid
 * part of a prop has a collider (nothing to walk or shoot through by
 * accident), and entries keep a clear lane. The pieces keep the footprints
 * of the layout's cover spots, so spawns, patrol points, bot routes and the
 * zombies stations all stay clear.
 */
import { Assets } from '../../assets/index.js';
import { HALF_X, OPS } from './layout.js';
import { ammoBoxes, armyTruck, car, rampTruck, tank, wingTrailer } from './vehicles.js';

/** Open lanes between the command posts and the bus: mirrored mid-range cover. */
export function midLanes(B, M) {
  const F = OPS.front;
  [-1, 1].forEach((s) => {
    // A car thrown on its side (tall cover), a small car stalled in the lane
    car(B, M, s * 10.5, -5.0, 0, s < 0 ? 0x9a2f2a : 0x2f5a8a, { roll: s * Math.PI / 2, burnt: true });
    car(B, M, s * 7.5, 4.2, s * Math.PI / 2, s < 0 ? 0xc9c4b6 : 0x3d6b45, { len: 3.4, wid: 1.6 });
    // Crate stack
    B.props.crate(s * 11.6, 5.0); B.props.crate(s * 12.8, 4.8); B.props.crate(s * 12.2, 4.9, 1.1, 1.2, 0.4);
    // Sandbag walls flanking each roll-up door: cover for defenders, the doorway itself stays clear
    [-4.3, 4.3].forEach((z) => B.props.sandbags(s * (F - 2.4), z, Math.PI / 2, 2.2));
    // Ammunition, a pallet of supplies and cones (clear of the bus's doors)
    ammoBoxes(B, M, s * 5.6, 8.2, 0.2 * s);
    ammoBoxes(B, M, s * 5.8, -8.4, -0.3 * s);
    B.props.pallet(s * 14.2, -9.8, 0.2 * s, 1.1);
    B.props.cone(s * 3.6, 10.6); B.props.cone(s * 3.6, -10.6);
  });
}

/** North lane: the wing on its trailer down the middle, cars and supply stacks either side. */
export function convoyLane(B, M) {
  wingTrailer(B, M, 0, -21.2);
  [-1, 1].forEach((s) => {
    car(B, M, s * 10.2, -18.4, Math.PI / 2 + s * 0.08, s < 0 ? 0x6b7a8a : 0xb8a07a);
    supplies(B, M, s * 15.0, -18.6, 2);
    car(B, M, s * 21.8, -22.6, Math.PI / 2 - s * 0.1, s < 0 ? 0x3a3f46 : 0x8c2f28, { len: 3.8, burnt: true });
    supplies(B, M, s * 29.5, -19.2, 1);
    B.props.pallet(s * 7.6, -14.8, 0, 1.3);
    B.props.crate(s * 24.5, -13.2, 1.2); B.props.crate(s * 25.6, -13.4);
  });
}

/** South lane: the burnt-out tank in the middle, cars, and a maintenance truck with its ramp down on each side. */
export function wreckLane(B, M) {
  tank(B, M, 0, 18.6, Math.PI / 2, 0.5);
  [-1, 1].forEach((s) => {
    car(B, M, s * 11.8, 21.2, Math.PI / 2, s < 0 ? 0xd8d4c8 : 0x2a2d33, { len: 4.4, saloon: true });
    rampTruck(B, M, s * 20.5, 15.2, 0);
    B.props.cone(s * 25.0, 13.4);
    car(B, M, s * 27.0, 20.2, Math.PI / 2, s < 0 ? 0xc49a2c : 0x5a6b7a, { len: 3.6, wid: 1.65 });
  });
}

/**
 * The yards behind the command posts (team spawns): an army truck and a generator along the end
 * barricade, crates by the corners. The back door lane and the spawn points stay clear.
 */
export function yards(B, M) {
  const back = OPS.front + OPS.depth;
  [-1, 1].forEach((s) => {
    const x = s * (back + (HALF_X - back) / 2);
    armyTruck(B, M, s * (HALF_X - 1.6), -16.5, 0);
    // Generator block (cover between the back door and the south lane)
    B.box(s * (HALF_X - 1.2), 0.65, 13.5, 1.4, 1.3, 2.6, M.paint, { tint: 0x5b6440, surface: 'metal', bevel: 0.05 });
    B.vis(Assets.boxGeo(1.2, 0.12, 2.3), M.steel, s * (HALF_X - 1.2), 1.36, 13.5, { tint: 0x55595d });
    // Crate stacks at the post's back corners (beside, not in front of, the side exits)
    B.props.crate(x, -10.4, 1.2); B.props.crate(x + s * 1.3, -10.6); B.props.crate(x, -10.4, 1.0, 1.2, 0.3);
    B.props.crate(s * (back + 1.1), 12.4, 1.2);   // clear of the blast hole at (±32.5, 9.5)
    ammoBoxes(B, M, s * (HALF_X - 0.6), 5.5, s < 0 ? Math.PI / 2 : -Math.PI / 2);
  });
}

/** Military supply crates strapped on a pallet, `levels` high (about 1.6 x 2.0 m). */
function supplies(B, M, x, z, levels) {
  B.box(x, 0.06, z, 1.7, 0.12, 2.1, M.wood, { noCol: true });
  for (let k = 0; k < levels; k++) B.box(x + (k ? 0.06 : 0), 0.12 + k * 1.2 + 0.6, z, 1.6, 1.2, 2.0, M.paint, { tint: k ? 0x4d5838 : 0x56603f, surface: 'wood', bevel: 0.04 });
  B.vis(Assets.boxGeo(1.62, 0.06, 2.02), M.fabric, x, 0.12 + levels * 1.2 - 0.3, z, { tint: 0xc9a227, cast: false });
}
