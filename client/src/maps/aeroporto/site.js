/**
 * The airport's site plan: where Lisbon airport's runway, taxiways, aprons and buildings stand round gate 21.
 * Pure data and arithmetic (no imports), checked by tools/world/site.test.mjs.
 *
 * Surveyed from OpenStreetMap (© OpenStreetMap contributors) on 2026-12-12, turned so that the runway runs
 * along X: +X is the real south (the city centre), -X north, -Z east-south-east (behind Terminal 1), +Z the
 * runway side. Distances from the middle of Terminal 1's west face shrink by SCALE, so bearings stay true. The
 * runway and its parallel taxiway keep their real lengths (a take-off needs them; their ends are in the haze).
 * Rectangles are [x0, x1, z0, z1]. The paved ones never overlap (they would flicker): they meet edge to edge.
 *
 * API: SCALE, RUNWAY, TAXIWAY, LANE, LINKS, APRONS, FIELDS, BUILDINGS, TOWER, RADAR, REMOTES, TRANSPORTS, PIER, DEPARTURES, LANDSIDE, paved(), movement(t), CYCLE
 */
export const SCALE = 0.43;
/** Runway 02/20 (45 m wide, 60 with its shoulders) and the taxiway beside it: centre line z, ends, width. */
export const RUNWAY = { z: 331, x0: -2110, x1: 1009, w: 45, paved: 60 };
export const TAXIWAY = { z: 253, x0: -1800, x1: 1009, w: 23 };
/** The taxi lane along the aprons' edge. */
export const LANE = [-430, 395, 78, 101];
const T0 = TAXIWAY.z - TAXIWAY.w / 2, T1 = TAXIWAY.z + TAXIWAY.w / 2, R0 = RUNWAY.z - RUNWAY.paved / 2;
/** Taxiways across: from the lane and the remote apron to the taxiway, and from it to the runway (the last is the turn onto it). */
export const LINKS = [
  [-186, -158, LANE[3], T0], [230, 258, 215, T0], [106, 134, 215, T0],
  [-514, -486, T1, R0], [-14, 14, T1, R0], [326, 354, T1, R0], [945, 1003, T1, R0]
];
/** Concrete: the terminal's stands (the play area is in the first), the TAP hangars', Terminal 2's, the remote stands (the real aprons 30 to 60), the workshops', the pier's, the fire station's way out. */
export const APRONS = [
  [-70, 540, -41, 78], [-430, -70, -90, 78], [395, 540, 78, 130], [36, 345, 101, 215], [-345, -290, 101, 165],
  [216, 336, -64, -41], [-362, -334, 186, TAXIWAY.z - TAXIWAY.w / 2]
];
/** The flat lawn everything above stands on (scenery.js); round it the land rises and falls (city.js, scripts/bake-airport.js). */
export const FIELDS = [[-460, 580, -120, 215], [-2300, 1450, 215, 430]];
/** Buildings besides Terminal 1 and the hangar you fight in (which stands for the real Hangar 4). h: height. */
export const BUILDINGS = [
  { id: 't2', x0: 407, x1: 472, z0: -8, z1: 85, h: 10 },
  { id: 'hangar5', x0: -210, x1: -169, z0: -50, z1: -11, h: 22 },
  { id: 'hangarNorth', x0: -401, x1: -249, z0: -30, z1: 53, h: 25 },
  { id: 'tapMaintenance', x0: -331, x1: -301, z0: 130, z1: 160, h: 12 },
  { id: 'fireStation', x0: -362, x1: -334, z0: 171, z1: 186, h: 9 },
  { id: 'stairsHangar', x0: 157, x1: 179, z0: 153, z1: 174, h: 9, arched: true },
  { id: 'southHangar', x0: 300, x1: 338, z0: 110, z1: 147, h: 14, arched: true }
];
export const TOWER = { x: -375, z: 191, h: 33 };
/** The airport's radar. */
export const RADAR = { x: 472, z: 114, h: 24 };
/** The remote stands with an airliner on them (ry: a half turn apart), two rows. */
export const REMOTES = [
  [62, 180, 1, 'tap'], [104, 180, -1, 'iberia'], [206, 180, 1, 'easyjet'], [248, 180, 1, 'tap'], [290, 182, -1, 'lufthansa'],
  [84, 131, -1, 'tap'], [128, 131, -1, 'azul'], [222, 131, -1, 'tap'], [264, 131, 1, 'iberia']
].map(([x, z, s, livery]) => ({ x, z, ry: s * Math.PI / 2, livery }));
/** The airlift's two transports on the open concrete south of gate 21, their ramps toward each other (nose to +X at ry 0). */
export const TRANSPORTS = [{ x: 4, z: 57, ry: Math.PI, number: '16805' }, { x: 78, z: 57, ry: 0, number: '16802' }];

/** Terminal 1 past the parked A321s: a pier whose front (z) steps back, as the real west face does. Its back wall: back. */
export const PIER = { back: -74, steps: [{ x0: 216.5, x1: 254, z: -40 }, { x0: 254, x1: 292, z: -48 }, { x0: 292, x1: 330, z: -56 }] };
/** The departures hall behind Terminal 1, and what lies on its land side: the kerb road, the car park. */
export const DEPARTURES = { x0: -20, x1: 200, z0: -103, z1: -75, h: 19 };
export const LANDSIDE = [[-60, 400, -118, -106], [222, 400, -106, -80]];

/** Every paved rectangle (the lawn leaves them out). */
export const paved = () => [
  ...APRONS, LANE, ...LINKS, ...LANDSIDE,
  [TAXIWAY.x0, TAXIWAY.x1, T0, T1], [RUNWAY.x0, RUNWAY.x1, R0, RUNWAY.z + RUNWAY.paved / 2]
];

// ---------------------------------------------------------------------------
// The moving airliners' round: south along the taxiway, a half turn onto the runway, the take-off north
// ---------------------------------------------------------------------------
const TAXI = { v: 13, from: -1750 }, TURN = { x: 950, r: (RUNWAY.z - TAXIWAY.z) / 2, v: 6 }, HOLD = 7;
const ROLL = { a: 2.1, vr: 72, climb: 0.12, out: -2500 };
const tTaxi = (TURN.x - TAXI.from) / TAXI.v, tTurn = Math.PI * TURN.r / TURN.v, tRoll = ROLL.vr / ROLL.a, dRoll = ROLL.vr * tRoll / 2;
/** Seconds for one round. */
export const CYCLE = tTaxi + tTurn + HOLD + tRoll + (TURN.x - dRoll - ROLL.out) / ROLL.vr;

/** Where an airliner is t seconds into its round: { x, y, z, heading (about Y, 0 = nose to +X), pitch }. */
export function movement(t) {
  if (t < tTaxi) return { x: TAXI.from + TAXI.v * t, y: 0, z: TAXIWAY.z, heading: 0, pitch: 0 };
  t -= tTaxi;
  if (t < tTurn) { const a = (t / tTurn) * Math.PI; return { x: TURN.x + Math.sin(a) * TURN.r, y: 0, z: TAXIWAY.z + (1 - Math.cos(a)) * TURN.r, heading: -a, pitch: 0 }; }
  t = Math.max(0, t - tTurn - HOLD);
  const go = { x: TURN.x - 0.5 * ROLL.a * t * t, y: 0, z: RUNWAY.z, heading: -Math.PI, pitch: 0 };
  if (t < tRoll) return go;
  // Rotation over 3 s, then the climb
  const s = t - tRoll;
  return { ...go, x: TURN.x - dRoll - ROLL.vr * s, y: Math.max(0, ROLL.vr * Math.sin(ROLL.climb) * (s - 1.5)), pitch: Math.min(1, s / 3) * ROLL.climb * 1.4 };
}
