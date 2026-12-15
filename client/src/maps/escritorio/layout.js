/**
 * Escritório — where everything stands in the office. The floor is at y = 0 (navigation needs that) and the
 * street STREET metres below: the fifth floor of a building whose ground floor is 0. The hall is two storeys high:
 * a gallery at each end at LOFT, a bridge between them over the meeting room.
 *
 *              z = -16   no windows
 *     ┌───────────────┬───┐   ┌──────────────┐        B │
 *     │ kitchen       │   │   │  lifts  "5"  │  desks   │   ░ the galleries: x -24..-14, z -16..6 (west)
 *     │ (office above)│   │   └──────────────┘    ┌─────┤                and x 14..24, z -6..16 (east)
 *     │░░░░░░░░░░░░░░░│desks       plinth         │stair│   ═ the bridge, z -1.5..1.5
 *     │░ desks ░░░░░░░╞═stair                     │░░░░░│
 *     │░ focus ░░░░░░░│     ┌────────────┐        │░░░░░│
 *  x -24 room ════════╪═════│  meeting   │════════╪═════ x 24
 *     │░░░░░░░░░░░░░░░│     └────────────┘        │░░░░░│
 *     │░░░░░┌─────────┘                     stair═╡░░░░░│
 *     ├─────┤stair                 plinth         │░░░░░│
 *     │     └─┘      desks  ┌──────────────┐      │░archive
 *     │ A    ▌              │ stepped seats│      │░░░░░│
 *     └─────────────── windows, Lisbon ───────────┴─────┘
 *              z = 16
 *
 * The east half is the west half turned round the middle (x, z -> -x, -z; placed.js), furniture included, so neither
 * end is the better one: whatever goes on one side goes into a "half" function. Only the middle (lifts, stepped seats)
 * and what fills the two end rooms (kitchen, archive) differ. A and B: the corners furthest apart; a round starts anywhere in SPAWNS.
 */
export const NAME = 'Escritório, 5.º piso';
export const HX = 24, HZ = 16;          // half the floor: x and z
export const CEILING = 6.4;
export const LOFT = 3.2;                // the galleries' and the bridge's floor
export const SLAB = 0.25;               // how thick it is
export const STREET = -20;              // five storeys of 4 m
export const CORE = { x: 6, z: -10.5 }; // the lifts' block: from -x to x, from the north wall to z
export const ROOM = { x: 5, z: 4, h: 2.5 };   // the meeting room's half size, and where its roof starts
export const GALLERY = { x: -14, z: 6 };      // the west gallery's edges: from the west wall to x, from the north wall to z
export const BRIDGE = 1.5;              // half its width
/** The two stairs up to the west gallery: foot, direction up (16 steps of 20 cm, 30 cm deep). */
export const STAIRS = { width: 1.8, steps: 16, run: 0.3, side: { x: -9.2, z: -5.5 }, end: { x: -18, z: 10.8 } };
export const SEATS = { x: 4.5, z0: 11.5, depth: 1.1, rise: 0.45, n: 4 };   // the stepped seats under the windows

/** Airbus's colours, as the office uses them. */
export const C = {
  navy: 0x00205b, blue: 0x1f6fb5, sky: 0x8fc7e8, white: 0xf4f6f8, pale: 0xdfe5ea, grey: 0x8b949d, dark: 0x2a3038,
  oak: 0xd2ab78, green: 0x4f7d46
};

/**
 * Where a round can start, on the west side (the east's are the same ones turned round). No place here may see any of
 * the other side's: each player's is drawn without knowing the other's. tools/match/arena.mjs checks every pair.
 */
export const SPAWNS = [
  [-14.6, -5.4], [-21.8, 0], [-14.6, 0], [-18.8, 3.6], [-23, 4.8], [-15.8, 7.2], [-22.4, 10.2], [-14, 10.8], [-18.8, 12], [-23, 14.4]
];

export const LABELS = [
  { x: 0, z: -13.2, text: 'Lifts' }, { x: 0, z: 0.3, text: 'Meeting' }, { x: -19, z: -12.8, text: 'Kitchen' },
  { x: 19, z: 12.8, text: 'Archive' }, { x: 0, z: 13.8, text: 'Seats' }
];
