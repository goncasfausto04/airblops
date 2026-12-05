/* ==========================================================================
 * MapBay54 — compact symmetric arena (72 x 52 m), after a nuclear war
 * --------------------------------------------------------------------------
 * An airbase maintenance bay on the Tagus estuary, abandoned after a nuclear
 * strike, under a clear Lisbon sky: scorch marks, sandbags, a torn blast
 * fence, radiation and fallout-shelter signs. Outside the play area: Lisbon on
 * its hills to the north (castle, domed church, cathedral) with a derelict
 * A380 kneeling on the apron in front of it; to the south the river, the
 * 25 de Abril bridge with a fallen deck section, Cristo Rei on the far bank,
 * and a distant mushroom cloud.
 *
 * Top-down (north = -Z):
 *
 *   z=-26  ──────────────────── north blast fence ─────────────────────
 *          cargo yard: containers on dollies, pallets, a container stack
 *   z=-11      ┌────────┐    stairs ┌──────┐            ┌────────┐
 *        back- │ ALPHA  │  apron    │ FUSE-│   apron    │ BRAVO  │ back-
 *        yard  │  OPS   │  cover    │ LAGE │   cover    │  OPS   │ yard
 *              │2 floors│           │on cradle          │2 floors│
 *   z=+11      └────────┘    stairs └──────┘            └────────┘
 *          tug lane: pushback tug, baggage carts, belt loaders
 *   z=+26  ──────────────────── south blast fence ─────────────────────
 *   West/east edges (x = ±36) are hangar walls; a backyard runs behind each
 *   ops building (team spawns, some cover, side exits into both lanes).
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
export const HALF_X = 36, HALF_Z = 26;
export const OPS = { front: 18.5, depth: 11, floor: 3.4, height: 6.6, halfZ: 6.5 };   // ops building: |x| of the front facade, depth, floors
export const FUSE = { R: 2.0, cy: 3.9, floor: 3.1, halfLen: 5.0, door: 0.6 };        // fuselage section, axis along Z
export const FUSE_STAIRS = { steps: 11, run: 0.5 };
/** The river shore (z) and water level, south of the map. */
export const SHORE = { z: 105, water: -1.6 };
/** Ponte 25 de Abril (scaled down): axis z, centre x, main span, side spans, tower height, deck level. */
export const BRIDGE = { z: 290, cx: -20, span: 380, side: 140, towerH: 105, deckY: 40 };

/** Labels for the menu preview (world coordinates). */
export const LABELS = [
  { text: 'Alpha ops', x: -24, z: -8.2 }, { text: 'Bravo ops', x: 24, z: -8.2 },
  { text: 'Fuselage', x: 0, z: 0 }, { text: 'Cargo yard', x: 0, z: -19.5 }, { text: 'Tug lane', x: 0, z: 21.5 }
];
