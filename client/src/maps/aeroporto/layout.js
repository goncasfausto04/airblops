/* ==========================================================================
 * MapAeroporto — Lisbon airport, a gate on the apron of Terminal 1
 * --------------------------------------------------------------------------
 * The same war as the bridge map, a few days on: the army holds Lisbon's
 * airport for the evacuation airlift. Airliners still taxi out and take off
 * beyond the perimeter, but at gate 21 the boarding of an Airbus A350 was cut
 * short by the fighting: the jet bridge is still docked at the front door, a
 * slide hangs from a door over the wing, the stairs truck and the catering
 * truck are still at the doors on the other side, and the ground equipment
 * stands where the crews left it.
 *
 * Top-down (north = -Z; the A350 points east, +X, its left side faces the terminal):
 *
 *   z=-34  ════════════════ terminal facade (gate lounges above) ═══════════════
 *                                                    ┃ fixed link
 *          ┌──────┐    baggage, ULDs, hydrant truck  ◯ rotunda ─ service stairs
 *   TAP    │      │                                  ┃ jet bridge
 *   hangar │ open │           ╲ left wing            ┃
 *   (line  │ bay  │   tail ════════ A350 ═══════════════ nose   pushback tug
 *   bay)   │      │           ╱ right wing    ▼slide door 3 (other side)
 *          └──────┘  stairs truck    catering truck   cargo loader
 *   z=+34  ═════ jersey barriers and wire; the taxiway, the runway and the city beyond ═════
 *
 *   x=-48 (hangar back wall) ... x=+46 (jersey barriers; the next stands beyond)
 *
 * Routes and sightlines:
 *   - the cabin: in by the jet bridge (stairs at the rotunda) at door 1 left, by the
 *     slide at door 3 left, or by the stairs truck at door 4 right. Two aisles run the
 *     length of the cabin between rows of seats (seat backs are crouch cover); the
 *     door zones are cross-aisles; the cockpit is a dead end at the front, the raised
 *     catering truck box at door 2 right another
 *   - under the aircraft: walk under the nose and the rear fuselage; the belly fairing,
 *     the main gear and the engines block the middle
 *   - the jet bridge tunnel has glass sides: anyone inside is exposed to the apron
 *   - the hangar's open bay is the indoor fight at the west end
 * ========================================================================== */

export const NAME = 'Aeroporto de Lisboa';
export const HALF_X = 46, HALF_Z = 34;
/** The hangar's line bay extends the play area west of the apron. */
export const BOUNDS = { minX: -48, maxX: HALF_X, minZ: -HALF_Z, maxZ: HALF_Z };

/**
 * The A350, nose toward +X, left side toward -Z. Cabin floor, ceiling, and the cabin's
 * length (aft pressure bulkhead to the cockpit's instrument panel). Doors: x of each pair.
 */
export const AC = {
  nose: 29, tail: -31, floor: 4.15, ceil: 6.5,
  cabin: { aft: -24.2, fwd: 26.85, cockpit: 23.9 },   // aft bulkhead, the instrument panel's face, the cockpit door
  doors: [21.2, 9.2, -9.4, -20.6], doorW: 1.3, doorH: 2.0,
  aisle: 1.1                        // |z| of the two aisles' centre lines (every class leaves |z| 0.69..1.55 free)
};
/** Open doors: [door index, side (-1 left / terminal side, +1 right)]. */
export const OPEN_DOORS = [[0, -1], [2, -1], [3, 1], [1, 1]];

/** Monotone cubic interpolation through points [[x, y]] sorted by x (Fritsch–Carlson: no overshoot). */
function monotone(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  if (x >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  const n = pts.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], h = Math.hypot(a, b);
    if (h > 3) { m[i] = (3 * a / h) * d[i]; m[i + 1] = (3 * b / h) * d[i]; }
  }
  let i = 0; while (pts[i + 1][0] < x) i++;
  const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], hh = x1 - x0, t = (x - x0) / hh;
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * hh * m[i] + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * hh * m[i + 1];
}

/** Fuselage stations [x, half width, half height, centre height] from the tail cone to the nose. */
export const STATIONS = (() => {
  const s = [
    [-31, 0.35, 0.35, 7.1], [-30.2, 0.85, 0.8, 6.95], [-28.5, 1.55, 1.45, 6.6], [-26.5, 2.1, 2.0, 6.25],
    [-24, 2.55, 2.5, 5.85], [-21, 2.82, 2.85, 5.5], [-18, 2.95, 2.97, 5.3], [-15, 3.0, 3.0, 5.2]
  ];
  // Constant section, with stations every 0.5 m so door holes are cut cleanly
  for (let x = -14.5; x <= 21.5; x += 0.5) s.push([x, 3.0, 3.0, 5.2]);
  // The nose, after photographs of the real one: the crown runs on past door 1 and then falls in a
  // long convex curve over the flight deck to the windscreen; the keel stays flat to under the
  // instrument panel and rises only into the radome, whose blunt tip sits below the cabin floor.
  // Side profile (crown and keel heights) and plan (half width), joined by monotone cubics.
  const crown = [[21.5, 8.2], [22.4, 8.17], [23.4, 8.02], [24.5, 7.76], [25.2, 7.52], [25.9, 7.18], [26.6, 6.68],
    [27.3, 5.95], [27.75, 5.42], [28.1, 5.06], [28.5, 4.72], [28.8, 4.43], [28.96, 4.18], [29.05, 3.84]];
  const keel = [[21.5, 2.2], [24.6, 2.2], [25.6, 2.22], [26.5, 2.28], [27.3, 2.42], [28.0, 2.66], [28.5, 2.92],
    [28.8, 3.2], [28.96, 3.46], [29.05, 3.8]];
  const half = [[21.5, 3.0], [22.6, 2.995], [23.5, 2.975], [24.5, 2.92], [25.4, 2.8], [26.2, 2.59], [26.9, 2.32],
    [27.5, 1.92], [28.05, 1.48], [28.5, 1.02], [28.78, 0.7], [28.92, 0.5], [28.99, 0.33], [29.05, 0.04]];
  const xs = [];
  for (let x = 22; x < 28.4; x += 0.25) xs.push(x);
  xs.push(28.4, 28.55, 28.7, 28.8, 28.88, 28.94, 28.98, 29.01, 29.03, 29.05);
  xs.forEach((x) => {
    const top = monotone(crown, x), bot = monotone(keel, x);
    s.push([x, monotone(half, x), (top - bot) / 2, (top + bot) / 2]);
  });
  return s;
})();

/** Jet bridge: along Z at the front left door, floor at cabin height; rotunda and its service stairs. */
/**
 * Flight deck windows in loft coordinates (x range, angle from the crown on the +Z side; the
 * -Z side mirrors them): the windscreen, the sliding side window and the aft side window.
 */
/**
 * The flight deck's windows, three a side, in the skin's own metres: corners [x, height above the
 * floor or { s } (metres along the skin from the crown), corner radius]. The rounded aft window,
 * the sliding window (its front edge raked), the big windscreen reaching the centre post. They sit
 * in a black mask (the livery), and are cut through the skin as real openings (hull.js).
 */
export const COCKPIT_WINDOWS = [
  [[25.0, 1.02, 0.24], [25.58, 0.99, 0.06], [25.58, 1.62, 0.06], [25.06, 1.6, 0.24]],
  [[25.74, 0.99, 0.06], [26.5, 1.0, 0.1], [26.28, 1.66, 0.07], [25.74, 1.64, 0.06]],
  [[26.66, 1.03, 0.07], [{ centre: 1.1 }, 0.09, 0.08], [{ centre: 1.68 }, 0.09, 0.08], [26.44, 1.7, 0.07]]
];
/** The patch of skin round them (rebuilt with their shapes cut in): x0..x1, angles 0..t1 from the crown. */
export const COCKPIT_PATCH = { x0: 24.85, x1: 28.05, t1: 1.62 };
/** Cabin windows: centre heights above the floor, size, pitch (one per frame), kept off the doors. */
export const WINDOWS = { y0: 0.88, y1: 1.32, w: 0.3, pitch: 0.635, from: -23.3, to: 20.0, doorGap: 1.0 };

export const JET = { x: 21.2, cabZ: -3.15, tunnelZ: -5.6, rotunda: -22.6, terminalZ: -33.2, halfW: 1.3, stairsFootX: 28.4 };

/** Wing: root, kink and tip sections (le / te x, |z|, y, thickness); engines at |z| ENGINE.z. */
export const WING = [
  { le: 6.5, te: -7.5, z: 2.4, y: 3.25, h: 1.15 },
  { le: 0.5, te: -8.6, z: 11, y: 4.15, h: 0.75 },
  { le: -9.0, te: -11.4, z: 28.2, y: 5.95, h: 0.28 }
];
export const ENGINE = { z: 10.2, intake: 4.6, len: 6.6, r: 1.5, y: 2.0 };

/** Labels for the menu preview (world coordinates). */
export const LABELS = [
  { text: 'A350', x: 0, z: 0 }, { text: 'Jet bridge', x: 24, z: -14 }, { text: 'Terminal', x: -6, z: -30 },
  { text: 'Hangar', x: -44, z: 0 }, { text: 'Stands', x: 34, z: 22 }
];
