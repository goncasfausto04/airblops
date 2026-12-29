/**
 * Spawns, patrol points and the bots' ways over the footbridge. Everything else is one floor to them: the platforms
 * and the trains are a low step above the tracks.
 */
import * as THREE from 'three';
import { DECK, PLAT, spawns } from './layout.js';

/** Patrol points of the outer track, which only the north side has (the shut train stands on the south one). */
const TRACK = [[-24, -22.4], [-9, -20.3], [8, -23.4]];
/** Patrol points of the north half; the south half's are the same turned round the middle. */
const POIS = [
  // the outer platform and its room, the track lane
  [-30, -19], [-20.5, -16.6], [-8.6, -14.2], [3, -19.6], [11.8, -18.6], [16.6, -17], [30, -18.4],
  [-31, -11.2], [-11, -11], [3, -11.4], [10, -9.4], [23.6, -10.4],
  // through the suburban train, and the centre platform
  [-25.5, -5.9], [-17.5, -5.9], [-8.5, -5.9], [-0.5, -5.9], [6, -6],
  [-29, -2.6], [-13.5, -2.8], [-3.2, -2.6], [6.4, -2.4], [17, -2.8], [26.4, -1.2],
];

export function gameplayData(B) {
  spawns.forEach(([x, z]) => B.spawns.push({ x, z, team: x < 0 ? 'A' : 'B' }));
  const poi = (x, z) => B.pois.push(new THREE.Vector3(x, 0, z));
  TRACK.forEach(([x, z]) => poi(x, z));
  for (const s of [1, -1]) POIS.forEach(([x, z]) => poi(s * x, s * z));
  const foot = (s) => [s * 7.4, PLAT, s * -14.8], head = (s) => [s * 0.8, DECK, s * -14.8], top = (s) => [0, DECK, s * -14.8];   // (head: the last step, so the line follows the stair)
  B.routes.push({ name: 'PASSADICO', deadEnd: false, pts: [foot(1), head(1), top(1), top(-1), head(-1), foot(-1)] });
  // up to look along the platforms, and back down
  B.routes.push({ name: 'VARANDA_NORTE', deadEnd: true, pts: [foot(1), head(1), top(1), [0, DECK, -8.6]] });
  B.routes.push({ name: 'VARANDA_SUL', deadEnd: true, pts: [foot(-1), head(-1), top(-1), [0, DECK, 8.6]] });
}
