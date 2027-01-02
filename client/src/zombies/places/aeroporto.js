/**
 * Zombies places at the airport (north = -Z, the terminal; the A350 points east along z = 0).
 *
 * Players start on the apron in front of the TAP hangar. Zombies climb over the blast walls
 * on the south and east edges, and stagger out of the terminal's service doors and the hangar's
 * annexes. Two paid areas: the jet bridge (debris in the rotunda's stairs door), and the A350
 * itself (debris in each of its open doors: from the jet bridge, the slide, the stairs truck and
 * the catering truck), where the overhaul bench and a perk machine are.
 */
import { AC, JET } from '../../maps/aeroporto/layout.js';

const F = AC.floor;

/** Where the players start (co-op players spread around it), facing the A350's tail. */
const start = [{ x: -32, z: 0 }, { x: -32, z: -2.2 }, { x: -32, z: 2.2 }, { x: -30.4, z: 0 }, { x: -33.6, z: -3.4 }, { x: -34.2, z: 1.6 }, { x: -30.4, z: -1.8 }, { x: -30.4, z: 1.8 }];

/**
 * Entries (see places/ponte.js): over the walls, out of service doors. Each lands on free
 * apron, clear of the parked equipment along the edges (the south annex's door opens into the
 * gap beside the container stack).
 */
const entries = [
  ...[-28, -12.5, 10.5, 24, 38].map((x) => ({ kind: 'climb', x0: x, z0: 37, x1: x, z1: 31.2, top: 2.85 })),
  ...[-24, -2, 14, 31.5].map((z) => ({ kind: 'climb', x0: 49, z0: z, x1: 43.2, z1: z, top: 2.85 })),
  ...[-31.5, -13.5, 4.5, 40.5].map((x) => ({ kind: 'walk', x0: x, z0: -34.1, x1: x, z1: -31.4 })),
  { kind: 'walk', x0: -40.6, z0: -30, x1: -37.4, z1: -30 },
  { kind: 'walk', x0: -40.6, z0: 30, x1: -39.1, z1: 30 }
];

/** Weapons on wall racks: on a wall face at (x, z) facing direction (nx, nz). */
const wallBuys = [
  { id: 'm870', price: 600, x: -22.5, z: -33.66, nx: 0, nz: 1 },     // terminal facade, between the shutters
  { id: 'deagle', price: 800, x: -39.96, z: -23.4, nx: 1, nz: 0 },   // hangar facade, outside, north of the doors
  { id: 'mp5k', price: 1000, x: 13.5, z: -33.66, nx: 0, nz: 1 },     // terminal facade, by the jet bridge
  { id: 'ump45', price: 1200, x: 36.6, z: -33.66, nx: 0, nz: 1 },    // terminal facade, under the B7 plate
  { id: 'm4a1', price: 1300, x: -39.96, z: 23.4, nx: 1, nz: 0 },     // hangar facade, outside, south of the doors
  { id: 'aug', price: 1500, x: -47.92, z: 2.0, nx: 1, nz: 0 },        // hangar, the back wall
  { id: 'awp', price: 1750, x: -40.64, z: -21, nx: -1, nz: 0 }       // hangar, inside the facade
];

/** Loot crate spots (one is used at a time). */
const crateSpots = [
  { x: -35.5, z: -8, ry: Math.PI / 2 },
  { x: 2, z: -27.5, ry: 0 },
  { x: 30, z: 29, ry: 0 },
  { x: 38, z: -19, ry: Math.PI / 2 }
];

/** Perk machines (ry = 0 faces -Z, PI faces +Z, PI/2 faces -X, -PI/2 faces +X). */
const perkSpots = [
  { id: 'armour', x: AC.doors[2], y: F, z: 2.1, ry: 0 },             // in the cabin, against door 3 right
  { id: 'hands', x: 19.4, y: F, z: JET.rotunda, ry: -Math.PI / 2 },  // in the jet bridge's rotunda
  { id: 'twin', x: -4.5, y: 0, z: -33.0, ry: Math.PI },               // terminal facade
  { id: 'wind', x: -18.6, y: 0, z: 22.8, ry: -Math.PI / 2 }          // by the field hospital
];

/** The overhaul bench: in the cabin, against door 2 left, facing the aisle. */
const bench = { x: AC.doors[1], y: F, z: -2.23, ry: Math.PI };

/**
 * Debris barricades in doorways: { box: [minX, maxX, minZ, maxZ], y0, h, use: [x, z] } (pay
 * from the use point, outside).
 */
const door = (i, side, use) => {
  const x = AC.doors[i], inner = i === 3 ? 2.32 : 2.48, outer = i === 3 ? 2.95 : 3.12;
  return { box: [x - 0.68, x + 0.68, side > 0 ? inner : -outer, side > 0 ? outer : -inner], y0: F, h: 2.05, use: [x, side * use] };
};
const rx = JET.x + 2.3;      // the rotunda's east wall, where its service stairs arrive
const doors = [
  { id: 'jetbridge', name: 'the jet bridge', price: 750, piles: [{ box: [rx - 0.11, rx + 0.23, JET.rotunda - 0.67, JET.rotunda + 0.67], y0: F, h: 2.1, use: [rx + 0.75, JET.rotunda] }] },
  { id: 'a350', name: 'the A350', price: 1250, piles: [door(0, -1, 3.75), door(2, -1, 3.75), door(3, 1, 3.6), door(1, 1, 3.75)] }
];

/** Up the stairs truck and along the cabin into the catering truck's box at door 2 right, which only the cabin leads to. */
const xs = AC.doors[3], xc = AC.doors[1];
const routes = [{ name: 'CATERING', deadEnd: true, pts: [[xs, 0, 9.6], [xs, F, 4.3], [xs, F, 3.0], [xs, F, AC.aisle], [xc, F, AC.aisle], [xc, F, 3.0], [xc, F, 5]] }];

const intro = 'They are coming over the walls';   // the round 1 banner

/** The briefing's lines for this map (menu): where the overhaul bench is, what zombies climb. */
const brief = { bench: "in the A350's cabin", climb: 'Wings, trucks, containers, the jet bridge' };

export const AEROPORTO = { brief, intro, start, entries, wallBuys, crateSpots, perkSpots, bench, doors, routes };
