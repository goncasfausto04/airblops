/**
 * Zombies places on the bridge (north = -Z). Show house depth d -> world x = s * (OPS.front + d).
 *
 * Zombies climb in over the torn bays of the north and south railings (up the girders, along the
 * walkway outside). The upper floors of both houses and the bus stay closed until someone pays.
 * Each staircase has debris at the foot
 * of each staircase (where you pay) and a lid of debris filling the stairwell at the top, so
 * jumping past the foot pile onto the steps leads nowhere.
 */
import { BUS, HALF_X, HALF_Z, OPS } from '../../maps/ponte/layout.js';
import { FENCE, FULL } from '../../maps/ponte/site.js';

const X = (s, d) => s * (OPS.front + d);

/** Where the players start (co-op players spread around it). */
const start = [{ x: 0, z: 14 }, { x: -2.2, z: 14.6 }, { x: 2.2, z: 14.6 }, { x: 0, z: 16 }, { x: -3.5, z: 13 }, { x: 3.5, z: 13 }, { x: -1.2, z: 12.5 }, { x: 1.2, z: 12.5 }];

const entries = [-1, 1].flatMap((sz) => FENCE[sz]
  .map((h, i) => ({ x: -HALF_X + i * 4 + 2, h }))
  .filter((b) => b.h < FULL && Math.abs(b.x) < HALF_X - 3)
  .map((b) => ({ kind: 'climb', x0: b.x, z0: sz * (HALF_Z + 3), x1: b.x, z1: sz * (HALF_Z - 2.6), top: b.h + 0.45 })));

/** Weapons on wall racks: on a wall face at (x, z) facing direction (nx, nz). */
const wallBuys = [
  { id: 'm870', price: 600, x: -25, z: -OPS.halfZ - 0.04, nx: 0, nz: -1 },     // Alpha post, north wall (convoy lane side)
  { id: 'mp5k', price: 1000, x: 25, z: -OPS.halfZ - 0.04, nx: 0, nz: -1 },     // Bravo post, north wall
  { id: 'ump45', price: 1200, x: X(-1, 7.5), z: OPS.halfZ + 0.04, nx: 0, nz: 1 },     // Alpha post, south wall, between the window and the door
  { id: 'm4a1', price: 1300, x: 6, z: -HALF_Z - 0.17, nx: 0, nz: 1 },          // north railing (steel plate)
  { id: 'deagle', price: 800, x: -6.4, z: HALF_Z + 0.17, nx: 0, nz: -1 },      // south railing (steel plate)
  { id: 'aug', price: 1500, x: -HALF_X + 0.15, z: -5, nx: 1, nz: 0 },        // Lisbon end, container wall
  { id: 'awp', price: 1750, x: HALF_X - 0.15, z: -5, nx: -1, nz: 0 }           // Almada end, container barricade
];

/** Loot crate spots (one is used at a time; the crate moves after a few rolls). */
const crateSpots = [
  { x: -9, z: 15, ry: 0 },
  { x: 0, z: -15.6, ry: 0 },
  { x: -31.5, z: 2.5, ry: Math.PI / 2 },
  { x: 31.5, z: -2.5, ry: Math.PI / 2 }
];

/** Perk machines: position on the floor (y) and facing (ry = 0 faces -Z, ry = PI/2 faces -X). */
const perkSpots = [
  { id: 'armour', x: X(-1, 10.3), y: OPS.floor, z: -2.7, ry: -Math.PI / 2 },  // Alpha upper floor, back wall, facing the room
  { id: 'hands', x: X(1, 10.3), y: OPS.floor, z: -2.7, ry: Math.PI / 2 },     // Bravo upper floor, back wall
  { id: 'twin', x: -14, y: 0, z: -HALF_Z + 0.55, ry: Math.PI },              // north railing, convoy lane
  { id: 'wind', x: 12.8, y: 0, z: HALF_Z - 0.6, ry: 0 }                      // south railing, wreck lane
];

/** The overhaul machine, on the bus's upper deck against the front wall, facing down the deck beside the stairwell. */
const bench = { x: 0.5, y: BUS.upper, z: -BUS.halfLen + 0.47, ry: Math.PI };

/**
 * Debris that keeps players off the upper floors and the bus's upper deck until someone pays. Each
 * door is one purchase. piles: { box: [minX, maxX, minZ, maxZ], face } at the foot of the stairs,
 * 2.3 m high (pay there; face is the side the price board is on, away from the stairs);
 * lids: { box: [minX, maxX, minZ, maxZ], y0, y1 }, debris filling the stairwell from
 * under the upper floor to above its railing.
 */
const ST = BUS.stair, I = BUS.inner, busFoot = ST.foot, busStair = [I - ST.width + 0.02, I - 0.02], len = ST.steps * ST.run;
const postLid = (s) => {
  const [x0, x1] = [X(s, 2.95), X(s, 9.05)].sort((a, b) => a - b);
  return { box: [x0, x1, -OPS.halfZ + 0.3, -OPS.halfZ + 1.8], y0: OPS.floor - 0.2, y1: OPS.floor + 1.1 };
};
const doors = [
  { id: 'alpha', name: 'Alpha upper floor', price: 750, piles: [{ box: [X(-1, 3.02), X(-1, 2.62), -OPS.halfZ + 0.28, -OPS.halfZ + 1.72], face: 1 }], lids: [postLid(-1)] },
  { id: 'bravo', name: 'Bravo upper floor', price: 750, piles: [{ box: [X(1, 2.62), X(1, 3.02), -OPS.halfZ + 0.28, -OPS.halfZ + 1.72], face: -1 }], lids: [postLid(1)] },
  {
    id: 'bus', name: 'the upper deck', price: 1000,
    piles: [
      { box: [-busStair[1], -busStair[0], -busFoot - 0.44, -busFoot - 0.02], face: -1 },
      { box: [busStair[0], busStair[1], busFoot + 0.02, busFoot + 0.44], face: 1 }
    ],
    lids: [
      { box: [-I, -I + ST.width, -busFoot - 0.75, -busFoot + len], y0: BUS.slab, y1: BUS.upper + 1.0 },
      { box: [I - ST.width, I, busFoot - len, busFoot + 0.75], y0: BUS.slab, y1: BUS.upper + 1.0 }
    ]
  }
];

/** Upstairs in both houses, round the console at the window to the players behind it (the bots' route stops in front). */
const F = OPS.floor;
const routes = [-1, 1].map((s) => ({
  name: s < 0 ? 'ALPHA_DESK' : 'BRAVO_DESK', deadEnd: true,
  pts: [[X(s, 2.4), 0, -5.55], [X(s, 9.9), F, -5.55], [X(s, 9.9), F, -3.9], [X(s, 8.6), F, -3.2], [X(s, 3), F, -0.6], [X(s, 3), F, 4.3], [X(s, 0.85), F, 4.3], [X(s, 0.85), F, -4]]
}));

const intro = 'They are climbing over the railings';   // the round 1 banner

/** The briefing's lines for this map (menu): where the overhaul bench is, what zombies climb. */
const brief = { bench: "on the bus's top deck", climb: 'Trucks, containers, the bus' };

export const PONTE = { brief, intro, start, entries, wallBuys, crateSpots, perkSpots, bench, doors, routes };
