/**
 * The apron past the edge walls, kept sparse on purpose (the user found it cluttered): one of the army's transports, a
 * service vehicle at each of the next stands, the road markings and a few floodlight masts.
 *
 * Scenery only: nothing moves, casts a shadow or has a collider, and the models are the cheap ones (far-props.js,
 * transport.js). The transport's place is in the site plan (site.js TRANSPORTS).
 *
 * API: airlift(B, M)
 */
import { STANDS_X } from './a321.js';
import { fuelLorry, mast, uldTrain } from './far-props.js';
import { patch } from './ground-shadows.js';
import { LANE, TRANSPORTS } from './site.js';
import { transport } from './transport.js';

export function airlift(B, M) {
  TRANSPORTS.forEach(({ x, z, ry, number }) => {
    const g = transport(number);
    g.position.set(x, 0, z); g.rotation.y = ry;
    B.group(g, { cast: false });
    patch(B, x, z, 36, 6.4, ry); patch(B, x, z, 6, 35, ry);
  });
  STANDS_X.forEach((x, i) => { if (i % 2) fuelLorry(B, x + 11.5, -4, 0.06); else uldTrain(B, x + 7.2, -13, Math.PI, 3); });
  markings(B, M);
  [[-22, 76.2], [106, 76.2], [138, 22], [222, 30]].forEach(([x, z], i) => mast(B, x, z, i < 2 ? 0 : 0.5));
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
