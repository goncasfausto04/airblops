/* ==========================================================================
 * MapBay54 — compact symmetric arena (60 x 42 m), after a nuclear war
 * --------------------------------------------------------------------------
 * An airbase maintenance bay on the Tagus estuary, abandoned after the bombs:
 * ash in the air, scorched concrete, a torn blast fence. Outside the play
 * area: a derelict A380 with a collapsed nose gear (north), ruined hangars,
 * and across the river the 25 de Abril bridge with a fallen deck section,
 * the burning ruins of Lisbon and a mushroom cloud on the horizon (south).
 *
 * Top-down (north = -Z):
 *
 *   z=-21  ─────────────── north blast fence ────────────────
 *          cargo yard: containers on dollies, pallets, a container stack
 *   z=-11  ┌────────┐    stairs ┌──────┐            ┌────────┐
 *          │ ALPHA  │  apron    │ FUSE-│   apron    │ BRAVO  │
 *          │  OPS   │  cover    │ LAGE │   cover    │  OPS   │
 *          │2 floors│           │on cradle          │2 floors│
 *   z=+11  └────────┘    stairs └──────┘            └────────┘
 *          tug lane: pushback tug, baggage carts, belt loaders
 *   z=+21  ─────────────── south blast fence ────────────────
 *   West/east edges (x = ±30) are hangar walls; a service alley runs behind
 *   each ops building (team spawns).
 *
 * The layout is mirrored across x = 0 so both teams get identical routes:
 *   - mid: under the fuselage (between its cradles), or up the end stairs and
 *     through the cabin (side doors overlook both aprons)
 *   - north: cargo yard;  south: tug lane
 *   - each ops building: roll-up door, side doors, internal stairs to an upper
 *     floor whose long window overlooks mid
 * Every doorway and stair foot keeps a clear lane: cover sits beside entries,
 * never in front of them.
 * ========================================================================== */

export const NAME = 'Bay 54';
export const HALF_X = 30, HALF_Z = 21;
export const OPS = { front: 16, floor: 3.4, height: 6.6, halfZ: 6.5 };               // ops building: |x| of the front facade, floors
export const FUSE = { R: 2.0, cy: 3.9, floor: 3.1, halfLen: 5.0, door: 0.6 };        // fuselage section, axis along Z
export const FUSE_STAIRS = { steps: 11, run: 0.5 };
/** The river shore (z) and water level, south of the map. */
export const SHORE = { z: 105, water: -1.6 };
/** Ponte 25 de Abril (scaled down): axis z, centre x, main span, side spans, tower height, deck level. */
export const BRIDGE = { z: 290, cx: -20, span: 380, side: 140, towerH: 105, deckY: 40 };

/** Labels for the menu preview (world coordinates). */
export const LABELS = [
  { text: 'Alpha ops', x: -21.5, z: -8.2 }, { text: 'Bravo ops', x: 21.5, z: -8.2 },
  { text: 'Fuselage', x: 0, z: 0 }, { text: 'Cargo yard', x: 0, z: -16 }, { text: 'Tug lane', x: 0, z: 17.5 }
];
