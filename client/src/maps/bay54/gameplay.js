/**
 * Spawns, patrol points and elevated bot routes.
 */
import * as THREE from 'three';
import { FUSE, FUSE_STAIRS, OPS } from './layout.js';

export function gameplayData(B) {
  // Spawns: service alley + rear corners of each building
  [-1, 1].forEach((s) => {
    const team = s < 0 ? 'A' : 'B';
    [[28.5, -8], [28.5, 0], [28.5, 8], [23.5, 3.5], [21.5, -12.5], [21.5, 12.5]].forEach(([x, z]) => B.spawns.push({ x: s * x, z, team }));
  });
  // Patrol points (ground level)
  [
    [0, 0], [0, -6], [0, 6], [-6, 2], [6, -2], [-9, 0], [9, 0], [-12, 8], [12, -8], [-12, -8], [12, 8],
    [-20, 0], [20, 0], [-24, 4], [24, -4], [-18, -4], [18, 4],
    [-6, -13.5], [6, -13.5], [0, -14.5], [-11, -18.5], [11, -18.5], [-18, -14], [18, -14],
    [-5, 13], [5, 13], [0, 18.6], [-13, 14], [13, 14], [-20, 18], [20, 18], [-28.5, -15], [28.5, 15]
  ].forEach(([x, z]) => B.pois.push(new THREE.Vector3(x, 0, z)));
  // Elevated routes (bots follow them as straight polylines)
  const F = OPS.floor;
  [-1, 1].forEach((s) => {
    B.routes.push({
      name: s < 0 ? 'ALPHA_UP' : 'BRAVO_UP', deadEnd: true,
      // stair foot -> stair top -> past the stairwell rail -> behind the console desk at the window
      pts: [[s * 18.4, 0, -5.55], [s * 25.4, F, -5.55], [s * 24.6, F, -3.2], [s * 18.9, F, -0.6]]
    });
  });
  const fl = FUSE.floor, end = FUSE.halfLen + FUSE_STAIRS.steps * FUSE_STAIRS.run;
  B.routes.push({
    name: 'CABIN', deadEnd: false,
    pts: [[0, 0, end + 0.8], [0, 0.3, end - 0.6], [0, fl, FUSE.halfLen + 0.4], [0, fl, 0.8], [0, fl, -0.8], [0, fl, -FUSE.halfLen - 0.4], [0, 0.3, -end + 0.6], [0, 0, -end - 0.8]]
  });
}
