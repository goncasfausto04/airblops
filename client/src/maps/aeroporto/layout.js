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

/** Fuselage stations [x, half width, half height, centre height] from the tail cone to the nose. */
export const STATIONS = (() => {
  const s = [
    [-31, 0.35, 0.35, 7.1], [-30.2, 0.85, 0.8, 6.95], [-28.5, 1.55, 1.45, 6.6], [-26.5, 2.1, 2.0, 6.25],
    [-24, 2.55, 2.5, 5.85], [-21, 2.82, 2.85, 5.5], [-18, 2.95, 2.97, 5.3], [-15, 3.0, 3.0, 5.2]
  ];
  // Constant section, with stations every 0.5 m so door holes are cut cleanly
  for (let x = -14.5; x <= 21.5; x += 0.5) s.push([x, 3.0, 3.0, 5.2]);
  // The nose: the crown drops over the flight deck to the windscreen, the radome's tip at floor height
  s.push([22.5, 3, 3, 5.2], [23.5, 2.97, 2.955, 5.195], [24.5, 2.9, 2.845, 5.175], [25.3, 2.78, 2.665, 5.135],
    [26, 2.6, 2.4, 5.05], [26.6, 2.38, 2.09, 4.95], [27.2, 2.08, 1.71, 4.81], [27.7, 1.75, 1.31, 4.67],
    [28.2, 1.3, 0.88, 4.54], [28.6, 0.84, 0.51, 4.47], [28.9, 0.4, 0.25, 4.45], [29.05, 0.05, 0.02, 4.45]);
  return s;
})();

/** Jet bridge: along Z at the front left door, floor at cabin height; rotunda and its service stairs. */
/**
 * Flight deck windows in loft coordinates (x range, angle from the crown on the +Z side; the
 * -Z side mirrors them): the windscreen, the sliding side window and the aft side window.
 */
export const COCKPIT_WINDOWS = [
  { x0: 27.08, x1: 27.94, t0: 0.07, t1: 0.6 },
  { x0: 26.32, x1: 26.92, t0: 0.74, t1: 1.28 },
  { x0: 25.62, x1: 26.18, t0: 0.82, t1: 1.28 }
];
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
