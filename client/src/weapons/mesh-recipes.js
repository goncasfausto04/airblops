/**
 * How to make each of the heavy meshes, by its key: used by the workers (mesh-worker.js) and, when one is needed before
 * they get to it, by the page itself (meshes.js). Pure geometry only: nothing here may touch the page, a texture or `S`.
 *
 *   hand|side|pose[|h]    a glove (h: the grid's step, when it isn't the first-person one)
 *   cuff|side|watch[|h]   its cuff
 *   body|level            the soldiers' body and gear, near (0) or far (1)
 *   lens|level            their goggles' lens
 *   zombie|tier|level     a kind of zombie, near (0) or far (1)
 */
import { bodyGeometry, lensGeometry } from '../characters/soldier-shape.js';
import { zombieGeometry } from '../zombies/shape.js';
import { cuffSteps, gloveSteps } from './glove-shape.js';

function run(it) {
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
}
const RECIPES = {
  hand: (side, pose, h) => run(gloveSteps(+side, pose, h && +h)),
  cuff: (side, watch, h) => run(cuffSteps(+side, watch === 'true', h && +h)),
  body: (level) => bodyGeometry(+level),
  lens: (level) => lensGeometry(+level),
  zombie: (tier, level) => zombieGeometry(+tier, +level)
};
export function makeMesh(key) {
  const [kind, ...args] = key.split('|');
  return RECIPES[kind](...args);
}
