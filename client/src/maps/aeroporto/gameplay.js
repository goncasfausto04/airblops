/**
 * Spawns, patrol points and the bots' elevated routes on the airport map.
 *
 * Routes:
 *   JETBRIDGE  up the rotunda's service stairs, through the jet bridge, into the
 *              cabin at door 1 left, down the aisle to door 3 left and down the
 *              slide (a through route)
 *   CABIN      up the stairs truck at door 4 right, along the other aisle to the
 *              cockpit (a dead end)
 */
import * as THREE from 'three';
import { SLIDE } from './a350.js';
import { AC, JET } from './layout.js';

export function gameplayData(B) {
  const F = AC.floor;
  // Spawns all round the apron, in the hangar, along the terminal and the south edge
  [
    [-44, 0], [-44, -14.2], [-45, 18], [-36.5, -4], [-10, -30.5], [5, -30], [29.5, -30], [43.5, -2],
    [44, 21], [-20, 31], [0, 31], [20, 31], [2, 16], [-24, 16], [-16, -12], [12, -12]
  ].forEach(([x, z]) => B.spawns.push({ x, z, team: x < 0 ? 'A' : 'B' }));
  // Patrol points (ground level)
  [
    [-44, 0], [-44, -18], [-44, 20], [-36, -14], [-36, 14], [-26, 0], [-20, -8], [-20, 12], [-12, -20], [-12, 24],
    [0, -20], [0, 22], [0, -7], [12, 0], [12, -14], [12, 8], [12, 18], [26, -14], [27, 10], [36, -8], [38, 28],
    [42, -24], [28, -30], [10, -30], [-20, -30], [-34, -20], [-30, 28], [22, 28], [-6, 30], [10, 20]
  ].forEach(([x, z]) => B.pois.push(new THREE.Vector3(x, 0, z)));

  // Through the jet bridge and down the slide
  const slideFoot = -(3.06 + SLIDE.steps * SLIDE.run), xd3 = AC.doors[2];
  B.routes.push({
    name: 'JETBRIDGE', deadEnd: false,
    pts: [[28.9, 0, JET.rotunda], [23.2, F, JET.rotunda], [JET.x, F, JET.rotunda + 1.4], [JET.x, F, -6], [JET.x, F, -4], [JET.x, F, -2.3],
      [JET.x - 0.2, F, -AC.aisle], [xd3, F, -AC.aisle], [xd3, F, -2.5], [xd3, F - 0.3, -3.4], [xd3, 0.1, slideFoot - 0.2], [xd3, 0, slideFoot - 2]]
  });
  // Up the stairs truck and along the cabin to the cockpit
  const xd4 = AC.doors[3];
  B.routes.push({
    name: 'CABIN', deadEnd: true,
    pts: [[xd4, 0, 9.6], [xd4, F, 4.3], [xd4, F, 3.0], [xd4, F, AC.aisle], [21.5, F, AC.aisle], [21.5, F, 0], [AC.cabin.cockpit + 0.6, F, 0]]
  });
}
