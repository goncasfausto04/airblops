/* ==========================================================================
 * MapPonte — compact symmetric arena (72 x 52 m) on the 25 de Abril bridge
 * --------------------------------------------------------------------------
 * A stretch of the bridge's road deck in the middle of the main span, 35 m
 * over the Tagus, after a nuclear strike on Lisbon. Two armies have dug in
 * at either end of the stretch with the show houses of a home fair; the traffic that
 * was crossing when the war came is still there: a double-decker bus that
 * skidded across the lanes, cars, an army truck, a burnt-out tank, and an
 * oversize trailer carrying an aircraft wing. The deck is wider than the real
 * one (it is a game), and the main cables come down to the railings here, as
 * they do in the middle of the real span.
 *
 * Around it is real Lisbon geography (geo.js, from OpenStreetMap and SRTM),
 * seen from the bridge: over the north railing, up the river to downtown
 * Lisbon (Praça do Comércio, the castle, Alfama), Cacilhas and Lisnave, with
 * an A380 that ditched in the river and a mushroom cloud up the estuary; over
 * the south railing, down the river to Belém (the Jerónimos, the Padrão, the
 * Torre de Belém) and the sea. Along the deck, the towers: Lisbon behind the
 * Alpha end (a wall of containers), Almada and Cristo Rei past the Bravo end,
 * where the deck has fallen into the river right behind a low barricade.
 *
 * Top-down (north = -Z, up the river; the bridge runs along X):
 *
 *   z=-26  ──────────────── north railing (main cable above) ─────────────
 *          convoy lane: the wing on its trailer, cars, containers
 *   z=-11      ┌────────┐            ┌──────┐            ┌────────┐
 *   Lisbon     │ ALPHA  │   lanes    │ BUS  │   lanes    │ BRAVO  │     Almada
 *   end    yard│ HOUSE  │   cover    │(2 de-│   cover    │ HOUSE  │yard  end
 *   (containers│2 floors│            │ cks) │            │2 floors│ (low barricade,
 *    wall)     └────────┘            └──────┘            └────────┘  fallen deck)
 *   z=+11  wreck lane: the tank, cars, a tow truck with its bed down
 *   z=+26  ──────────────── south railing (main cable above) ─────────────
 *
 * The layout is mirrored across x = 0 so both teams get identical routes:
 *   - mid: through the bus's lower deck (a door on one side, a blast hole on
 *     the other, both at z = 0), or up either of its staircases to the upper
 *     deck (its windows overlook both lanes of cover)
 *   - north: the convoy lane;  south: the wreck lane
 *   - each house: garage door, side doors, internal stairs to an
 *     upper floor whose long window overlooks mid
 * Every doorway and stair foot keeps a clear lane: cover sits beside entries,
 * never in front of them.
 * ========================================================================== */

export const NAME = 'Ponte 25 de Abril';
export const HALF_X = 36, HALF_Z = 26;
export const OPS = { front: 18.5, depth: 11, floor: 3.4, height: 6.6, halfZ: 6.5 };   // show house: |x| of the front facade, depth, floors
/**
 * Double-decker bus across the lanes, axis along Z, front toward -Z (north). Half length and width,
 * the lower and upper floors, the slab between them, the roof, and the two staircases (one per end,
 * point-symmetric: the front one along the -X side climbing toward +Z, the rear one mirrored).
 */
export const BUS = {
  halfLen: 5.6, halfW: 1.28, inner: 1.2, floor: 0.42, slab: 2.3, upper: 2.46, roof: 4.3, top: 4.48,
  stair: { x: 0.75, foot: 3.95, width: 0.9, steps: 9, run: 0.27 }
};
/** Railing bays along the north and south edges (4 m each from x = -HALF_X); the torn ones are where zombies climb in. */
export const RAIL = 1.25;

/** Labels for the menu preview (world coordinates). */
export const LABELS = [
  { text: 'Alpha house', x: -24, z: -8.2 }, { text: 'Bravo house', x: 24, z: -8.2 },
  { text: 'Bus', x: 0, z: -7 }, { text: 'Convoy', x: 0, z: -15.2 }, { text: 'Wreck lane', x: 0, z: 23 }
];
