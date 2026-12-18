/**
 * Spawns, patrol points and elevated bot routes.
 */
import * as THREE from 'three';
import { BUS, OPS } from './layout.js';

export function gameplayData(B) {
  // Spawns: the yard + the rear of each show house + the far ends of both lanes
  [-1, 1].forEach((s) => {
    const team = s < 0 ? 'A' : 'B';
    [[33.2, -6], [33.2, 0], [33.2, 6], [OPS.front + 8, 3.5], [21.5, -15.5], [23.5, 16.8]].forEach(([x, z]) => B.spawns.push({ x: s * x, z, team }));
  });
  // Patrol points (ground level)
  [
    [0, 0], [3, -7], [-3, 7], [-7, 2], [7, -2], [-10.5, 0], [10.5, 0], [-14, 9.5], [13.5, -12], [-13.5, -12], [14, 9.5],
    [-23, 0], [23, 0], [-27.5, 4], [27.5, -4], [-21.5, 1], [21.5, -1], [-33, -3], [33, 3],
    [-6, -17], [6, -17], [0, -17], [-12.5, -22.5], [12.5, -22.5], [-21, -17], [21, -17], [-32, -21], [32, -21],
    [-6, 15.5], [6, 15.5], [0, 22.5], [-15.5, 17], [15.5, 17], [-24, 22], [24, 22], [-32.5, 20], [32.5, 20]
  ].forEach(([x, z]) => B.pois.push(new THREE.Vector3(x, 0, z)));
  // Elevated routes (bots follow them as straight polylines)
  const F = OPS.floor, X = (s, d) => s * (OPS.front + d);
  [-1, 1].forEach((s) => {
    B.routes.push({
      name: s < 0 ? 'ALPHA_UP' : 'BRAVO_UP', deadEnd: true,
      // stair foot -> the landing past the stair top (the stair's guard ends at depth 9) -> round the end of
      // the stairwell rail -> behind the console desk at the window
      pts: [[X(s, 2.4), 0, -5.55], [X(s, 9.9), F, -5.55], [X(s, 9.9), F, -3.9], [X(s, 8.6), F, -3.2], [X(s, 2.9), F, -0.6]]
    });
  });
  // The bus: in at the front door (+X), up the front stairs, along the upper deck, down the rear stairs,
  // out through the blast hole at the rear (-X)
  const lo = BUS.floor, up = BUS.upper, st = BUS.stair, top = st.foot - st.steps * st.run;
  B.routes.push({
    name: 'BUS', deadEnd: false,
    pts: [[2.4, 0, -4.68], [0.6, lo, -4.62], [-st.x, lo, -st.foot - 0.4], [-st.x, up, -top + 0.25], [0.18, up, -top + 0.7], [-0.18, up, top - 0.7],
      [st.x, up, top - 0.25], [st.x, lo, st.foot + 0.4], [-0.6, lo, 4.62], [-2.4, 0, 4.68]]
  });
}
