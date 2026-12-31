/**
 * Zombies on the Estação do Oriente map: start on the south platform, pay to go through the burnt intercity to the
 * centre one, then through the suburban train to the north one, where the overhaul machine is in the café. The
 * footbridge opens a piece at a time with them: zombies walk the ground, and use it only to reach someone who is up there.
 * What each list means is in index.js; the plan of the map is in maps/oriente/layout.js. Checked with
 * tools/match/zones.mjs (nobody gets into a shut area).
 */
import { BAYS, CAR, CARS, DECK, HX, HZ, PLAT } from '../../maps/oriente/layout.js';

const y = PLAT;
const brief = { bench: 'in the café on the north platform', climb: 'The trains, the wagons, the footbridge' };
const intro = 'Hold the south platform';

/** Which door opens each area (the south platform is open from the start). */
const zones = { centre: 'centro', north: 'norte' };
const centre = { zone: 'centre' }, north = { zone: 'north' };

const start = [[-3, 18], [2, 17.5], [-6, 19.5], [6, 19], [-1, 20], [9.5, 17], [-10, 18], [4, 20]].map(([x, z]) => ({ x, z }));

/** Over the wall at an end of the station (s = 1: x = 34, low with mesh on it; -1: x = -34, high). */
const end = (s, z, more) => ({ kind: 'climb', x0: s * (HX + 3), z0: z, x1: s * (HX - 1.8), z1: z, top: s > 0 ? 3.7 : 4.3, y, ...more });
const entries = [
  // the south platform: the walls at both ends, over the shut train from behind it, out of the ballast
  end(1, 14.6), end(1, 19), end(-1, 16.4), end(-1, 19.8),
  ...[-26, -6, 12, 25].map((x) => ({ kind: 'climb', x0: x, y0: 2, z0: 24.5, x1: x, z1: 18.8, top: 3.8, y })),
  ...[[-11, 10.6], [9.5, 9], [20, 8.7]].map(([x, z]) => ({ kind: 'rise', x, z })),
  // the centre: the walls, and up out of the escalators
  end(1, -3.3, centre), end(1, 2.6, centre), end(-1, -2.6, centre), end(-1, 3, centre),
  ...[[-17, 1], [-15, -1], [15, 1], [18, -1]].map(([x, s]) => ({ kind: 'climb', x0: x, y0: -2, z0: s * 0.3, x1: x, z1: s * 2.8, top: 3.4, y, ...centre })),
  // the north platform: the walls, over the low wall behind the works wagons, out of the ballast
  end(1, -14.4, north), end(1, -19.6, north), end(-1, -14.6, north), end(-1, -20, north),
  ...[-29, -17.5, -1, 8, 25].map((x) => ({ kind: 'climb', x0: x, z0: -HZ - 3, x1: x, z1: -22.6, top: 3.9, ...north })),
  ...[[-10, -10.5], [9.5, -9.5]].map(([x, z]) => ({ kind: 'rise', x, z, ...north })),
];

/** Weapons on wall racks: on a wall face at (x, z) facing direction (nx, nz). */
const wallBuys = [
  { id: 'm870', price: 600, x: -13.96, y, z: 15.85, nx: 1, nz: 0 },                  // the command post, beside its side door
  { id: 'deagle', price: 800, x: 16.8, y, z: 15.76, nx: 0, nz: -1 },                 // the south lift
  { id: 'mp5k', price: 1000, x: -13, y, z: 4.44, nx: 0, nz: -1, ...centre },         // a container
  { id: 'ump45', price: 1200, x: -27.5, y, z: 4.44, nx: 0, nz: -1, ...centre },        // the container west of it
  { id: 'm4a1', price: 1300, x: 25, y, z: -4.44, nx: 0, nz: 1, ...centre },          // a goods wagon
  { id: 'aug', price: 1500, x: 13.96, y, z: -15.85, nx: -1, nz: 0, ...north },       // the café, beside its side door
  { id: 'awp', price: 1750, x: -16.8, y, z: -15.76, nx: 0, nz: 1, ...north },        // the north lift
];

/** Loot crate spots (one is used at a time). */
const crateSpots = [
  { x: 28.5, y, z: 18.6, ry: 0 },
  { x: -30.5, y, z: 14.6, ry: Math.PI },
  { x: 22.2, y, z: 0, ry: -Math.PI / 2, ...centre },
  { x: -27, y, z: -20.6, ry: Math.PI, ...north },
];

const perkSpots = [
  { id: 'hands', x: 8.2, y, z: 20.9, ry: 0 },                                        // against the shut train
  { id: 'armour', x: 0, y, z: 1.65, ry: Math.PI, ...centre },                        // the kiosk
  { id: 'wind', x: -33.55, y, z: 0, ry: -Math.PI / 2, ...centre },                   // the west wall
  { id: 'twin', x: -33.55, y, z: -17.2, ry: -Math.PI / 2, ...north },
];

const bench = { x: 16, y, z: -19.05, ry: Math.PI, ...north };                           // the café's back wall

/** A train's doorway, blocked from x - 0.8 to x + 0.8 and from z to z + 0.4: on the side it is bought from. */
const doorway = (x, z) => ({ box: [x - 0.8, x + 0.8, z, z + 0.4], y0: y, h: 2.08 });
/** The planks over a train's windows on one side: turned = 1 the suburban train, -1 the burnt one (see layout.js). */
const windows = (turned, z) => CARS.flatMap(([x, way]) => BAYS.flatMap((bay) => bay.windows).map(([a, b]) => {
  const p = turned * (x + way * a), q = turned * (x + way * b);
  return { box: [Math.min(p, q), Math.max(p, q), z - 0.03, z + 0.03], y0: CAR.sill, y1: CAR.head };
}));
/**
 * Mesh along the whole row of trains and wagons, on the edge it is bought from: their roofs can be climbed from the
 * cover and the escalators' walls. Each stretch is [x0, x1, the edge's z, the roof's height]. At the footbridge it has
 * two parts, one under the beams and one across the deck.
 */
const fence = (z, stretches) => [
  ...stretches.map(([a, b, at, foot]) => ({ box: [a, b, at - 0.02, at + 0.02], y0: foot, y1: 4.85 })),
  { box: [-0.95, 0.95, z - 0.02, z + 0.02], y0: 3.25, y1: 3.66, capped: true },
  { box: [-0.95, 0.95, z - 0.02, z + 0.02], y0: DECK, y1: DECK + 1.9 },
];
const doors = [
  { id: 'centro', name: 'the centre platform', price: 1000, piles: [
    ...[8.5, 0.5, 17.5, 25.5].map((x) => doorway(x, 7.1)),
    ...[[-8, -4], [-20, -18], [30, 34], [-34, -30]].map(([a, b]) => ({ box: [a, b, 6.4, 7], use: [(a + b) / 2, 7.4] })),
  ], boards: windows(-1, 7.53), fences: fence(7.46, [
    [-34, -30, 7, 2.2], [-30, -20, 7.3, 3.5], [-20, -18, 7, 2.2], [-18, -8, 7.3, 3.5], [-8, -4, 7, 2.2],
    [-4, -0.95, 7.46, 3.25], [0.95, 30, 7.46, 3.25], [30, 34, 7, 2.2],
  ]) },
  { id: 'norte', name: 'the north platform', price: 1250, piles: [
    ...[-0.5, -8.5, -17.5, -25.5].map((x) => doorway(x, -4.7)),
    ...[[4, 8], [18, 20], [30, 34], [-34, -30]].map(([a, b]) => ({ box: [a, b, -5.2, -4.6], use: [(a + b) / 2, -4.2] })),
  ], boards: windows(1, -4.27), fences: fence(-4.32, [
    [-34, -30, -4.6, 2.2], [-30, -0.95, -4.32, 3.25], [0.95, 4, -4.32, 3.25],
    [4, 8, -4.6, 2.2], [8, 18, -4.5, 2.6], [18, 20, -4.6, 2.2], [20, 30, -4.5, 2.6], [30, 34, -4.6, 2.2],
  ]) },
];

export const ORIENTE = { brief, intro, start, zones, entries, wallBuys, crateSpots, perkSpots, bench, doors };
