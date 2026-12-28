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
 *     │  NORTH PLATFORM        ┌stair     café       │   x = -34: a blast wall and a derailed engine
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
export const ROOF = 3.9;                // the trains' roof
export const DECK = 4.3;                // the footbridge's floor
export const TREES = 17;                // the real grid of the steel trees, both ways
/**
 * The glass roof's height over a trunk, at the middle of a tree's side and at its corners. 23 m is the published height
 * (detail.de, "Station in Lisbon"); the other two are read off a photo of the station from the side.
 */
export const TREE = { low: 14.2, mid: 18.6, top: 23 };
/** The whole station: 14 trees along the tracks by four rows, one down the middle of each platform. */
export const STATION = { x: TREES * 7, rows: [-TREES, 0, TREES, TREES * 2], wide: 8.5 };

const list = [];
const add = (x0, z0, x1, z1, y0, y1, kind, more = {}) => list.push({
  x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0, y1, kind, ...more,
});

/** Half the map; s = 1 the north half, s = -1 the same turned round the middle. */
function half(s) {
  const b = (x0, z0, x1, z1, y0, y1, kind, more) => add(s * x0, s * z0, s * x1, s * z1, y0, y1, kind, more);
  const low = (x0, z0, x1, z1, y0 = PLAT, y1 = 1.5) => b(x0, z0, x1, z1, y0, y1, 'low');
  const board = (x0, z0, x1, z1, y0 = PLAT, y1 = 2.8) => b(x0, z0, x1, z1, y0, y1, 'board');

  // the train beside the centre platform: two cars, four doors a side
  const T = { x0: -30, x1: 4, z0: -7.5, z1: -4.3 }, doors = [-25.5, -17.5, -8.5, -0.5], door = 0.8, wall = 0.12;
  b(T.x0, T.z0, T.x1, T.z1, 0, PLAT, 'trainfloor', { s });
  const cab = 1.6, top = ROOF - 0.1;   // (everything ends under the roof, never level with it)
  for (const [z0, z1] of [[T.z0, T.z0 + wall], [T.z1 - wall, T.z1]]) {
    let x = T.x0 + cab;
    for (const d of doors) { b(x, z0, d - door, z1, PLAT, top, 'trainwall'); x = d + door; }
    b(x, z0, T.x1 - cab, z1, PLAT, top, 'trainwall');
  }
  b(T.x0, T.z0, T.x0 + cab, T.z1, PLAT, top, 'cab');
  b(T.x1 - cab, T.z0, T.x1, T.z1, PLAT, top, 'cab');
  for (const [x0, x1] of [[-23.9, -19.1], [-15.9, -14], [-12, -10.1], [-6.9, -2.1]]) {
    b(x0, T.z0 + wall, x1, T.z0 + 0.67, PLAT, 1.3, 'seat');
    b(x0, T.z1 - 0.67, x1, T.z1 - wall, PLAT, 1.3, 'seat');
  }
  for (const z of [T.z0 + 0.5, T.z1 - 0.5]) b(-13.1, z - 0.4, -12.9, z + 0.4, PLAT, top, 'cab');   // the gangway
  b(T.x0, T.z0, T.x1, T.z1, top, ROOF, 'roof');
  // the wagons that carry the row on: goods wagons (north), containers on wagons (south)
  for (const x of [8, 20]) b(x, -7.4, x + 10, -4.4, 0, s > 0 ? 2.6 : 3.5, 'wagon');

  // the track lane behind the train
  low(-24, -12.55, -14, -9.75, 0, 1.1); low(-6, -9.7, -3.4, -8.4, 0, 1.1); low(25, -9.7, 28, -8.7, 0, 1.1);
  b(12, -12.4, 17, -9.8, 0, 2.6, 'wagon');
  board(-0.6, -12.5, 0.6, -10.4, 0, 2.4); board(20.6, -11, 21.8, -8.6, 0, 2.4); board(-28.6, -9.9, -27.4, -7.8, 0, 2.4);

  // the outer platform: the room (café, command post) with two doors, the lift, the footbridge's stair, cover
  b(-HX, -21.25, HX, -12.75, 0, PLAT, 'platform');
  b(14, -19.6, 22, -19.45, PLAT, 3.4, 'room');
  b(14, -15.25, 16.6, -15.1, PLAT, 3.4, 'room'); b(18.2, -15.25, 22, -15.1, PLAT, 3.4, 'room');
  b(14, -19.6, 14.15, -18.2, PLAT, 3.4, 'room'); b(14, -16.6, 14.15, -15.1, PLAT, 3.4, 'room');
  b(21.85, -19.6, 22, -15.1, PLAT, 3.4, 'room');
  b(16.6, -15.25, 18.2, -15.1, 2.6, 3.4, 'room'); b(14, -18.2, 14.15, -16.6, 2.6, 3.4, 'room');     // over the doors
  b(13.8, -19.8, 22.2, -14.9, 3.4, 3.6, 'roof');
  low(18.6, -18.4, 20.9, -17.8);                                                                   // its counter
  b(-18, -18.2, -15.6, -15.8, PLAT, 4, 'lift');
  b(0.9, -15.4, 6.6, -14.2, PLAT, DECK, 'stair');
  low(-6.2, -19.6, -3.2, -18.7); low(-31.5, -15.2, -28.8, -14.3); low(28.6, -15.4, 31.2, -14.5);
  board(-12.4, -20.9, -12, -18.6); board(10.4, -15.4, 10.8, -13); board(-22.6, -15.3, -22.2, -13); board(25.6, -20.9, 26, -18.6);

  // this half of the centre platform: the escalators' well, cover, timetable boards across the long view
  b(13, -1.5, 21, 1.5, 0, 1.5, 'well');
  low(4.6, 2, 7.2, 2.9); low(28.4, -2.9, 31, -2);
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
  for (const x of [-22, 4, 28]) add(x - 1.4, -24.2, x + 1.4, -23.2, 0, 1.1, 'low');
  add(-HX - 0.4, -HZ, -HX, HZ, 0, ROOF, 'edge');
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
    [-27, -5.9], [17, -18.5], [29, -9.5], [15, -2.6],      // a train's end, the room, the lane's end, beside the escalators
    [-32, -1], [-25, -19.5], [-10, -16.5], [32, -17],      // the platforms' ends, behind the lift
  ].flatMap(([x, z]) => [[x, z], [-x, -z]]),
  [25, -23.5], [-17, -23.4],
];

/** The street round the station, below the rails: a guess from photos. */
export const STREET = -9;
/**
 * The real Airbus office, seen from the station over the low wall at x = 34, down the tracks and to the right: the
 * LUMNIA building, where it really stands (outlines from OpenStreetMap, ODbL). Its corner nearest the station is
 * (203, 90.5). From there, in storeys (counted from photos, so roughly): 6 at that corner, 3 with a planted roof
 * terrace along the rest of the street side (z = 90.5), 8 or 9 at the far end, 7 behind; a white rounded plant room on
 * the tall ones. A glass ground floor with an open passage to the courtyard, bronze vertical slats 0.5 m deep, 1.5 m
 * apart, over green-blue glass. No sign on it in the photos from when it opened.
 * AURA, 11 storeys of red-brown slats, stands in front and hides its right-hand side, as it really does.
 * parts: the building cut up by height, each { storeys, outline }.
 */
export const AIRBUS = {
  storey: 3.9,
  outline: [[202.9, 90.6], [280.4, 90.4], [291.1, 159.5], [203.2, 173.1]],
  courtyard: [[227, 112.6], [259.6, 112.5], [263.6, 138.5], [227.1, 144.1]],
  parts: [
    { storeys: 6, outline: [[202.9, 90.6], [227, 90.54], [227, 112.6], [203, 112.6]] },
    { storeys: 3, outline: [[227, 90.54], [259.6, 90.45], [259.6, 112.5], [227, 112.6]] },
    { storeys: 8, outline: [[259.6, 90.45], [280.4, 90.4], [291.1, 159.5], [266.8, 163.3], [263.6, 138.5], [259.6, 112.5]] },
    { storeys: 7, outline: [[203, 112.6], [227, 112.6], [227.1, 144.1], [263.6, 138.5], [266.8, 163.3], [203.2, 173.1]] },
  ],
};
export const AURA = {
  storey: 3.3,
  parts: [{ storeys: 11, outline: [[129.1, 90.8], [153.6, 90.8], [153.9, 180.8], [138.4, 183.1], [129.2, 123]] }],
};
