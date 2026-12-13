/**
 * The airlift on the apron beyond the barriers: what you see from gate 21 over the wire, in place of bare concrete.
 *
 *   - south: two military transports nose-out with their ramps down, the loading area between them, the army's
 *     camp and lorry park toward the hangar
 *   - east: the ground equipment of the airliners' stands, coaches waiting on the service road
 *   - the stands' road markings, floodlight masts
 *
 * Scenery only: nothing moves, casts a shadow or has a collider, and the models are the cheap ones (far-props.js,
 * transport.js). Positions of the two aircraft are in the site plan (site.js TRANSPORTS).
 *
 * API: airlift(B, M)
 */
import { STANDS_X } from './a321.js';
import { armyLorry, cartTrain, coach, cone, container, fuelLorry, gpu, jeep, loader, mast, pallet, patch, shelter, tug, van } from './far-props.js';
import { LANE, TRANSPORTS } from './site.js';
import { transport } from './transport.js';

const E = Math.PI / 2;   // ry that points a vehicle's front at -X (-E: at +X)

export function airlift(B, M) {
  TRANSPORTS.forEach(({ x, z, ry, number }) => {
    const g = transport(number);
    g.position.set(x, 0, z); g.rotation.y = ry;
    B.group(g, { cast: false });
    patch(B, x, z, 36, 6.4, ry); patch(B, x, z, 6, 35, ry);
  });
  loadingArea(B);
  camp(B);
  stands(B);
  markings(B, M);
  [[-22, 76.2], [42, 76.2], [106, 76.2], [60, 34], [98, 22], [138, 22], [178, 22], [222, 30]].forEach(([x, z], i) => mast(B, x, z, i < 3 ? 0 : 0.5));
}

/** Between the two ramps: pallets in rows, lorries backed up to them, a loader at each ramp. */
function loadingArea(B) {
  for (let i = 0; i < 12; i++) pallet(B, 33.5 + (i % 4) * 3.5, 63.5 + Math.floor(i / 4) * 4, (i % 3 - 1) * 0.04, i);
  pallet(B, 26.6, 57, E, 2); pallet(B, 53.6, 57.2, E, 5);
  loader(B, 29.8, 52.2, E + 0.2); loader(B, 50.8, 61.0, -E);
  armyLorry(B, 36.5, 53.4, -E + 0.12); armyLorry(B, 45.2, 48.6, E - 0.3, true);
  jeep(B, 35.2, 43.4, 0.7); jeep(B, 55.5, 45.4, -0.9, 0x8d8364);
  van(B, 46.4, 43.6, E + 0.25);
  fuelLorry(B, 19.5, 46.2, E + 0.06); fuelLorry(B, 93, 46, -E - 0.05);
  cartTrain(B, 60.5, 40.2, E - 0.1, 3, 'uld');
  [[25.5, 50], [25.5, 64], [54.5, 50], [54.5, 64.5]].forEach(([x, z]) => cone(B, x, z));
}

/** The army's camp west of the transports: shelters, lorries in line, containers two high. */
function camp(B) {
  [[-31, 46], [-31, 55.5], [-31, 65]].forEach(([x, z], i) => shelter(B, x, z, 0, 12, [0x8d8364, 0x737a5c, 0x8d8364][i]));
  for (let i = 0; i < 5; i++) armyLorry(B, -46.5 - i * 4.2, 49.5, Math.PI + (i % 2 ? 0.03 : -0.02), i === 3);
  for (let i = 0; i < 4; i++) jeep(B, -47 - i * 3.6, 60.5, i * 0.02, i === 2 ? 0x8d8364 : undefined);
  [[-47, 0, 0], [-49.6, 0, 1], [-52.2, 0, 3], [-54.8, 0, 2], [-48.2, 2.6, 2], [-53.4, 2.6, 0]].forEach(([x, y, i]) => container(B, x, y, 70.5, 0, i));
  coach(B, -13.5, 45.2, E + 0.05, 0x565d45, 0x3b4046);
}

/** The airliners' stands east of the gate: a service vehicle or two at each, coaches queuing on the road behind. */
function stands(B) {
  STANDS_X.forEach((x, i) => {
    if (i % 2) fuelLorry(B, x + 11.5, -4, 0.06); else cartTrain(B, x + 7.2, -13, Math.PI, 3, 'uld');
    cartTrain(B, x - 6.6, 2 + i, 0, 3, 'bags');
    gpu(B, x + 4.8, -24, 0.3);
    if (i % 2) loader(B, x - 8, -9, -E);
    [[-17.6, -2], [17.6, -2], [0, 19.6]].forEach(([dx, z]) => cone(B, x + dx, z));
  });
  [[112, 0], [126, 1], [140, 2], [206, 3]].forEach(([x, i]) => coach(B, x, 27.6, -E, i === 1 ? 0xc9b25a : undefined));
  van(B, 64, 27.4, -E); van(B, 71.5, 27.6, -E); tug(B, 168, 30, E);
  // Right behind the barrier on the east: equipment parked in its box
  cartTrain(B, 53.2, -20, 0, 3, 'bags'); container(B, 54.4, 0, 1.6, 0.04, 3); gpu(B, 51.2, 14.6, 0.2); tug(B, 55.4, 10.4, 2.6);
}

/** The service road behind the stands and the one along the taxi lane, the transports' lead-in lines. */
function markings(B, M) {
  const road = (z, x0, x1, w, skip = 0) => {
    [z - w / 2, z + w / 2].forEach((lz) => B.line(x0, lz, x1, lz, 0.16, M.whiteLine, 0.016));
    for (let x = x0 + 2 + skip; x < x1 - 4; x += 9) B.line(x, z, x + 4, z, 0.14, M.whiteLine, 0.016);
  };
  road(28.6, 50, 390, 7.2);
  B.line(LANE[0], LANE[2] - 0.8, LANE[1], LANE[2] - 0.8, 0.3, M.red, 0.016);
  TRANSPORTS.forEach(({ x, z }) => B.line(x - 24, z, x + 24, z, 0.2, M.yellow, 0.02));
}
