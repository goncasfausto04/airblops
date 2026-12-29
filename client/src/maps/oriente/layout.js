/**
 * Oriente — the agreed plan of the Estação do Oriente map, as numbers in metres. greybox.js draws it as plain shapes
 * until the real art replaces them, one step of todo.md (section 7) at a time.
 *
 * The fight is on the platforms, under the glass trees; the hall below is only seen, down the escalators. The rails
 * are at y = 0 and the platforms PLAT above them: a step that low still counts as one floor for navigation, and so do
 * the trains' floors, level with the platforms. Only the footbridge (DECK) needs a route of its own.
 *
 *        z = -25.5   low wall; beyond it the Vasco da Gama mall, the twin towers and the Tagus (the real east)
 *     ┌──────────────────────────────────────────────┐
 *     │  works wagons on the outer track             │
 *     │  NORTH PLATFORM        ┌stair     café       │   x = -34: a blast wall a train broke through
 *     │  track lane            │                     │   x = 34: a LOW wall with mesh above it, so the real
 *     │  suburban train ═══════│══   goods wagons    │           Airbus office stays in view (AIRBUS below)
 *     │  CENTRE PLATFORM  escalators │ escalators    │
 *     │  containers    ════════│══ burnt intercity   │
 *     │  track lane            │                     │
 *     │  command post     stair┘      SOUTH PLATFORM │
 *     └──────────── evacuation train, shut ──────────┘
 *        z = 25.5    beyond it the fourth platform and the bus station (the real west)
 *
 * The south half is the north half turned round the middle (x, z -> -x, -z), so neither side is the better one; only
 * the edges differ. +X is the real south, along the tracks. The three platforms are the real tracks 8/7, 6/5 and 4/3.
 */
export const NAME = 'Estação do Oriente';
export const HX = 34, HZ = 25.5;        // half the playable area: x and z
export const PLAT = 0.42;               // the platforms' and the trains' floor
export const ROOF = 3.9;                // the shut train's roof, and the high wall's top
export const DECK = 4.3;                // the footbridge's floor
export const TREES = 17;                // the real grid of the steel trees, both ways
/**
 * The glass roof's height over a trunk, at the middle of a tree's side and at its corners. 23 m is the published height
 * (detail.de, "Station in Lisbon"); the other two are read off a photo of the station from the side.
 */
export const TREE = { low: 14.2, mid: 18.6, top: 23 };
/** The whole station: 14 trees along the tracks by four rows, one down the middle of each platform. */
export const STATION = { x: TREES * 7, rows: [-TREES, 0, TREES, TREES * 2], wide: 8.5 };

/**
 * A car of the two trains to run through, in its own axes: u along it (the nose at -len / 2, the join with the other car
 * at +len / 2), v across, heights from the rails. Its openings: two doors a side (their middles, half their width) and
 * windows `win` wide with posts between, from sill to head. The sill hides who crouches; a broken window is too low to
 * climb through.
 */
export const CAR = {
  len: 17, half: 1.6, wall: 0.12, cab: 1.6, doors: [-4, 4], door: 0.8, sill: 1.4, head: 2.5, ceil: 2.75, eaves: 3.25, top: 3.5,
  win: 1.3, post: 0.2, end: 8.3,          // (end: where the sides stop and the bellows between the cars begin)
  seats: [[-2.4, 2.4], [5.6, 7.5]], seat: 0.55, seatTop: 1.3, gangway: 0.7,
  gear: [[-2, 0.6, 0.8, 0.36], [1.6, 3.4, 0.7, 0.3], [4.4, 6.8, 0.75, 0.4]],   // on the roof: u from, to, half the width, height
};
export const TRAIN_Z = -5.9;
/** The two cars of a train: the middle's x and which way u runs, so that both noses point outwards. */
export const CARS = [[-21.5, 1], [-4.5, -1]];
/** The stretches of a car's side between its openings, each with its windows: { a, b, windows: [[a, b], ...] }. */
export const BAYS = /* @__PURE__ */ bays();
function bays() {
  const { len, cab, doors: [d, e], door, win, post, end } = CAR;
  return [[cab - len / 2, d - door], [d + door, e - door], [e + door, end]].map(([a, b]) => {
    const n = Math.floor((b - a - 0.3 + post) / (win + post)), first = (a + b - n * (win + post) + post) / 2;
    return { a, b, windows: Array.from({ length: n }, (_, i) => [first + i * (win + post), first + i * (win + post) + win]) };
  });
}

/** The burnt train's windows with a steel plate over them, in a car's own axes: they close the longest view through both trains. */
export const SHUT = [{ car: 1, side: -1, bay: 1, window: 2 }, { car: 0, side: 1, bay: 1, window: 0 }];

/**
 * The Regional through the west wall: where its middle crosses the wall (z), how far it is turned, the hole in the wall
 * (`gap`, where the wall is whole again; `torn`, about where its edges are), and the concrete that fell.
 */
export const WRECK = {
  z: 10.98, turn: 0.06, gap: [8.6, 13.5], torn: [9.25, 12.85],
  heaps: [{ x0: -HX, x1: -32.5, z0: 8.45, z1: 9.4, y0: 0, y1: 0.55 }, { x0: -HX, x1: -32.6, z0: 12.8, z1: 13.8, y0: PLAT, y1: 0.85 }],
  slab: { x0: -31.55, x1: -30.75, z0: 10.3, z1: 11.5, y0: 0, y1: 0.32 },
};

const list = [];
const add = (x0, z0, x1, z1, y0, y1, kind, more = {}) => list.push({
  x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0, y1, kind, ...more,
});

/** Half the map; s = 1 the north half, s = -1 the same turned round the middle. */
function half(s) {
  const b = (x0, z0, x1, z1, y0, y1, kind, more) => add(s * x0, s * z0, s * x1, s * z1, y0, y1, kind, more);
  // cover to crouch behind, and to stand behind: what it is made of is its look (cover.js; the thin boards: boards.js)
  const low = (look, x0, z0, x1, z1, y0 = PLAT, y1 = 1.5) => b(x0, z0, x1, z1, y0, y1, 'low', { look });
  const high = (look, x0, z0, x1, z1) => b(x0, z0, x1, z1, 0, 2.4, 'high', { look });
  const board = (x0, z0, x1, z1) => b(x0, z0, x1, z1, PLAT, 2.8, 'board');

  // the train beside the centre platform: two cars, two doors a side each
  const C = CAR, end = C.len / 2;
  for (const [i, [x, way]] of CARS.entries()) {
    const car = (u0, v0, u1, v1, y0, y1, kind) => b(x + way * u0, TRAIN_Z + way * v0, x + way * u1, TRAIN_Z + way * v1, y0, y1, kind, { train: s });
    const both = (u0, v0, u1, v1, y0, y1, kind) => { car(u0, v0, u1, v1, y0, y1, kind); car(u0, -v1, u1, -v0, y0, y1, kind); };
    const inner = C.half - C.wall, mid = C.half - C.wall / 2;
    car(-end, -C.half, end, C.half, 0, PLAT, 'trainfloor');
    for (const { a, b: z, windows } of BAYS) {
      both(a, inner, z, C.half, PLAT, C.sill, 'trainwall');
      let u = a;
      for (const [p, q] of windows) {
        both(u, inner, p, C.half, C.sill, C.head, 'trainwall');
        if (s > 0) both(p, mid - 0.02, q, mid + 0.02, C.sill, C.head, 'pane');      // (the burnt train has no glass left)
        u = q;
      }
      both(u, inner, z, C.half, C.sill, C.head, 'trainwall');
    }
    both(C.cab - end, inner, C.end, C.half, C.head, C.ceil, 'trainwall');
    if (s < 0) for (const t of SHUT) if (t.car === i) { const [p, q] = BAYS[t.bay].windows[t.window]; car(p, t.side * inner, q, t.side * C.half, C.sill, C.head, 'trainwall'); }
    // the cab, its nose a little narrower (the burnt train ends in a coach's flat end instead); the roof
    const nose = s < 0 && i ? 0 : 0.3;
    car(nose - end, -C.half, C.cab - end, C.half, PLAT, C.ceil, 'cab');
    if (nose) car(-end, -1.3, nose - end, 1.3, PLAT, C.ceil, 'cab');
    car(0.25 - end, -C.half, end, C.half, C.ceil, C.eaves, 'roof');
    car(0.5 - end, 0.3 - C.half, end, C.half - 0.3, C.eaves, C.top, 'roof');
    for (const [u0, u1, w, h] of C.gear) car(u0, -w, u1, w, C.top, C.top + h, 'gear');
    // the way through to the other car, and the bellows round it
    both(end - 0.1, C.gangway, end, inner, PLAT, C.ceil, 'cab');
    car(end - 0.1, -C.gangway, end, C.gangway, C.head, C.ceil, 'cab');
    both(C.end, 1.36, end, 1.52, PLAT, C.ceil, 'cab');
    for (const [u0, u1] of C.seats) both(u0, inner - C.seat, u1, inner, PLAT, C.seatTop, 'seat');
  }
  // the wagons that carry the row on: goods wagons (north), containers on wagons (south)
  for (const x of [8, 20]) b(x, -7.3, x + 10, -4.5, 0, s > 0 ? 2.6 : 3.5, 'wagon');

  // the track lane behind the train
  low('flat', -24, -12.55, -14, -9.75, 0, 1.1); low('sleepers', -6, -9.7, -3.4, -8.4, 0, 1.1); low('bigbags', 25, -9.7, 28, -8.7, 0, 1.1);
  b(12, -12.4, 17, -9.8, 0, 2.6, 'wagon');
  high('tower', -0.6, -12.5, 0.6, -10.4); high('power', 20.6, -11, 21.8, -8.6); high('stack', -28.6, -9.9, -27.4, -7.8);

  // the outer platform: the room (café, command post) with two doors, the lift, the footbridge's stair, cover
  b(-HX, -21.25, HX, -12.75, 0, PLAT, 'platform');
  b(14, -19.6, 22, -19.45, PLAT, 3.4, 'room');
  b(14, -15.25, 16.6, -15.1, PLAT, 3.4, 'room'); b(18.2, -15.25, 22, -15.1, PLAT, 3.4, 'room');
  b(14, -19.6, 14.15, -18.2, PLAT, 3.4, 'room'); b(14, -16.6, 14.15, -15.1, PLAT, 3.4, 'room');
  b(21.85, -19.6, 22, -15.1, PLAT, 3.4, 'room');
  b(16.6, -15.25, 18.2, -15.1, 2.6, 3.4, 'room'); b(14, -18.2, 14.15, -16.6, 2.6, 3.4, 'room');     // over the doors
  b(13.8, -19.8, 22.2, -14.9, 3.4, 3.6, 'roof');
  // in it: a counter with a machine on it, a bench and a table in the corner; on its roof, the air conditioning
  b(18.6, -18.4, 20.9, -17.8, PLAT, 1.5, 'counter'); b(20.15, -18.33, 20.85, -17.87, 1.5, 1.98, 'machine');
  b(19.2, -15.7, 21.85, -15.25, PLAT, 0.87, 'bench'); b(20.95, -16.4, 21.55, -15.8, PLAT, 1.17, 'table');
  b(15.4, -18.9, 16.8, -18.1, 3.6, 4.25, 'aircon');
  b(-18, -18.2, -15.6, -15.8, PLAT, 4, 'lift');
  b(0.9, -15.4, 6.6, -14.2, PLAT, DECK, 'stair');
  low('planter', -6.2, -19.6, -3.2, -18.7); low('sandbags', -31.5, -15.2, -28.8, -14.3); low('crates', 28.6, -15.4, 31.2, -14.5);
  board(-12.4, -20.9, -12, -18.6); board(10.4, -15.4, 10.8, -13); board(-22.6, -15.3, -22.2, -13); board(25.6, -20.9, 26, -18.6);

  // this half of the centre platform: the escalators' well, cover, timetable boards across the long view
  b(13, -1.5, 21, 1.5, 0, 1.5, 'well');
  low('trolley', 4.6, 2, 7.2, 2.9); low('sandbags', 28.4, -2.9, 31, -2);
  board(-10.6, -3.9, -10.2, -1.5); board(10.6, -3.4, 11, -1); board(24, 1.2, 24.4, 3.9);
}
function plan() {
  half(1);
  half(-1);
  for (const z of [-TREES, 0, TREES]) for (const x of [-1.5, -0.5, 0.5, 1.5]) {
    add(x * TREES - 0.6, z - 0.6, x * TREES + 0.6, z + 0.6, PLAT, 10, 'tree');
  }
  add(-HX, -4.25, HX, 4.25, 0, PLAT, 'platform');
  add(-1.4, -1.2, 1.4, 1.2, PLAT, 2.6, 'kiosk');
  add(-0.9, -15.4, 0.9, 15.4, DECK - 0.2, DECK, 'bridge');
  // the edges, the only part that isn't the same on both sides
  add(-HX, 21.35, HX, 24.55, 0, ROOF, 'evac');
  add(-14, -24.4, -4, -21.6, 0, 3.2, 'wagon'); add(12, -24.4, 22, -21.6, 0, 3.2, 'wagon');
  for (const [x, look] of [[-22, 'sleepers'], [4, 'bigbags'], [28, 'concrete']]) add(x - 1.4, -24.2, x + 1.4, -23.2, 0, 1.1, 'low', { look });
  const { gap, torn, heaps, slab } = WRECK;
  add(-HX - 0.4, -HZ, -HX, gap[0], 0, ROOF, 'edge'); add(-HX - 0.4, gap[1], -HX, HZ, 0, ROOF, 'edge');
  add(-HX - 0.4, gap[0], -HX, torn[0], 0, ROOF, 'broken'); add(-HX - 0.4, torn[1], -HX, gap[1], 0, ROOF, 'broken');
  add(-HX - 0.4, 9.5, -31.5, 12.65, 0, 3.45, 'wreck');
  for (const h of [...heaps, slab]) add(h.x0, h.z0, h.x1, h.z1, h.y0, h.y1, 'rubble');
  add(HX, -HZ, HX + 0.4, HZ, 0, 1.2, 'edge');
  add(-HX, -HZ - 0.4, HX, -HZ, 0, 1.2, 'edge');
  return list;
}
/** Every solid of the plan: x0..x1, z0..z1, y0..y1 and what it is. (PURE: a build that doesn't use the map drops it.) */
export const boxes = /* @__PURE__ */ plan();

/**
 * Where players appear: spots little of the map can see, well apart, with a clear way ahead (measured with
 * tools/world/spawns.mjs). In turned pairs, but for the two on the outer track, which only the north side has.
 */
export const spawns = [
  ...[
    [-27, -5.9], [16, -18.5], [29, -9.5], [15, -2.6],      // a train's end, the room, the lane's end, beside the escalators
    [-32, -1], [-25, -19.5], [-10, -16.5], [32, -17],      // the platforms' ends, behind the lift
  ].flatMap(([x, z]) => [[x, z], [-x, -z]]),
  [25, -23.5], [-17, -23.4],
];

/** The street round the station, below the rails: a guess from photos. */
export const STREET = -9;
/**
 * The real Airbus office, seen from the station over the low wall at x = 34, down the tracks and to the right: the
 * LUMNIA building, where it really stands. Outlines from OpenStreetMap (ODbL); heights over the street measured from
 * photos, good to a metre. Its corner nearest the station is (203, 90.5). A glass street floor with an open way through
 * to the courtyard; two floors of close bronze slats along the whole street side, with a planted terrace on top; on them
 * three floors of wider fins at that corner (`corner`), six at the far end (`tower`); `west` is the block behind. Cream
 * plant rooms with round corners on the roofs. `sign` is AIRBUS in white letters on the corner's side facing the station,
 * placed from a photo and made 1.7 times as big: its foot over the street, its start from the corner, its height.
 * AURA, dark red-brown slats over green glass, stands in front and hides its right-hand side, as it really does: a low
 * wing by the tracks (`wing`), and the tower behind it, whose top floor stands back from the far side by `setback`.
 */
export const AIRBUS = {
  outline: [[203.1, 90.5], [280.7, 90.4], [291.3, 159.6], [203.3, 173.1]],
  glass: 5.9, terrace: 16, sign: { foot: 17.2, from: 3.4, high: 2.4 },
  corner: { top: 28.5, outline: [[203.1, 90.5], [228.2, 90.5], [227.2, 139], [203.2, 139]] },
  west: { top: 31.7, outline: [[203.3, 148], [227.2, 144.2], [263.8, 138.5], [267, 163.4], [203.3, 173.1]] },
  tower: { top: 40.4, outline: [[259.8, 112.5], [284.1, 112.5], [291.3, 159.6], [267, 163.4], [263.8, 138.5]] },
};
export const AURA = {
  outline: [[129.1, 90.8], [153.7, 90.8], [153.9, 180.7], [138.4, 183.1], [129.2, 123]],
  foot: 4.7, wing: 23.5, main: 47.7, top: 52, setback: 2.6,
};
