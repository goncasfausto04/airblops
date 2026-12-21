/**
 * Escritório — where everything stands in the office. The floor is at y = 0 (navigation needs that) and the
 * street STREET metres below: the fifth floor of a building whose ground floor is 0. The hall is two storeys high:
 * a gallery at each end at LOFT, a bridge between them over the meeting room.
 *
 *              z = -18   no windows
 *     ┌───────────────┬─────┐  ┌──────────────┐         B │
 *     │ kitchen       │desks│  │  lifts  "5"  │   desks   │   ░ the galleries: x -28..-17, z -18..6 (west)
 *     │ (office above)│     │  └──────────────┘     ┌─────┤                and x 17..28, z -6..18 (east)
 *     │░░░░░░░░░░░░░░░│ bar     plinth    shelf     │stair│   ═ the bridge, z -1.5..1.5
 *     │░ desks ░░░░░░░╞═stair              tree     │░░░░░│   tree: a round planter with a bench round it
 *     │░ focus ░░░░░░░│      ┌────────────┐         │░░░░░│
 *  x -28 room ════════╪booth═│  meeting   │═booth═══╪═════ x 28
 *     │░░░░░░░░░░░░░░░│      └────────────┘         │░░░░░│
 *     │░░░░░┌─────────┘ tree              stair═════╡░░░░░│
 *     ├─────┤stair      shelf     plinth       bar  │░░░░░│
 *     │     └─┘  desks   ┌──────────────┐           │░archive
 *     │ A    ▌           │ stepped seats│           │░░░░░│
 *     └───────────────── windows, Lisbon ───────────┴─────┘
 *              z = 18
 *
 * The east half is the west half turned round the middle (x, z -> -x, -z; placed.js), furniture included, so neither
 * end is the better one: whatever goes on one side goes into a "half" function. Only the middle (lifts, stepped seats)
 * and what fills the two end rooms (kitchen, archive) differ. A and B: the corners furthest apart; a round starts anywhere in SPAWNS.
 */
export const NAME = 'Escritório, 5.º piso';
export const HX = 28, HZ = 18;          // half the floor: x and z
export const GLASS_FROM = -10.5;        // where the end walls give way to windows
export const CEILING = 8;
export const LOFT = 3.2;                // the galleries' and the bridge's floor
export const SLAB = 0.25;               // how thick it is
export const STREET = -20;              // five storeys of 4 m
export const CORE = { x: 6, z: -12.5 }; // the lifts' block: from -x to x, from the north wall to z
export const ROOM = { x: 5, z: 4, h: 2.5 };   // the meeting room's half size, and where its roof starts
export const GALLERY = { x: -17, z: 6 };      // the west gallery's edges: from the west wall to x, from the north wall to z
export const BRIDGE = 1.5;              // half its width
/** The two stairs up to the west gallery: foot, direction up (16 steps of 20 cm, 30 cm deep). */
export const STAIRS = { width: 1.8, steps: 16, run: 0.3, side: { x: -12.2, z: -6 }, end: { x: -21, z: 10.8 } };
export const SEATS = { x: 5.5, z0: 13.6, depth: 1.1, rise: 0.45, n: 4 };   // the stepped seats under the windows

/**
 * The office's colours: warm white, pale stone, oak and soft greys, so people stand out and the windows are the brightest
 * thing in the room. Colour is an accent, one piece at a time: navy and blue (Airbus's), a terracotta from the roofs outside.
 */
export const C = {
  white: 0xf3efe8, pale: 0xe2dcd1, stone: 0xc9c1b4, greige: 0xa99f91, felt: 0x77828b, slate: 0x56616c, dark: 0x33383e,
  navy: 0x1d3557, blue: 0x34699a, clay: 0xb5694a, oak: 0xd6b083, green: 0x6f9350
};

/**
 * Where a round can start, on the west side (the east's are the same ones turned round). No place here may see any of
 * the other side's: each player's is drawn without knowing the other's. tools/match/arena.mjs checks every pair.
 */
export const SPAWNS = [
  [-18.6, -9.0], [-25.2, 0], [-19.6, -0.6], [-23.4, 3.4], [-27, 5.4], [-19.2, 8.2], [-26.2, 11.4], [-19.2, 12.6], [-22.8, 14.6], [-27, 16.6]
];

export const LABELS = [
  { x: 0, z: -15.2, text: 'Lifts' }, { x: 0, z: 0.3, text: 'Meeting' }, { x: -23, z: -14.6, text: 'Kitchen' },
  { x: 23, z: 14.6, text: 'Archive' }, { x: 0, z: 15.8, text: 'Seats' }
];
