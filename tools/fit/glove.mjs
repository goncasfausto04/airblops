/**
 * The first-person glove's distance shape, in Node, straight from the game's code: client/src/weapons/glove-shape.js
 * and sdf.js are copied into fit/.gen/ each run (with three's path put in), so a change in the game is picked up
 * without copying anything by hand.
 *
 *   import { THREE, glove, skeleton, POSES } from './glove.mjs';
 *   const g = glove(1, POSES.m4R);        // side +1 right, -1 left
 *   g.dist(x, y, z)                         // metres, negative inside, in the hand's frame
 *   skeleton(1, pose)                       // per finger (index..little, then the thumb) its segments { a, b, r0, r1, frame, palm }
 *
 * The hand's frame: wrist at the origin, palm toward -X, fingers along -Z, thumb on +Y (right hand).
 * Place a hand in a weapon with handFrame(spec) (the same basis addHands/orientHand build).
 */
import fs from 'fs';

const root = new URL('../../client/', import.meta.url).pathname;
const gen = new URL('./.gen/', import.meta.url).pathname;
const three = `${root}node_modules/three/build/three.module.js`;
fs.mkdirSync(gen, { recursive: true });
// written to a temporary file and renamed, so fits running side by side never import a half-written module
const put = (name, text) => { const tmp = `${gen}${name}.${process.pid}`; fs.writeFileSync(tmp, text); fs.renameSync(tmp, gen + name); };
const source = (file) => fs.readFileSync(`${root}src/weapons/${file}`, 'utf8').replace("from 'three'", `from '${three}'`)
  .replace("from './sdf.js'", "from './sdf.mjs'").replace("from './poses.js'", `from '${root}src/weapons/poses.js'`);
put('sdf.mjs', source('sdf.js'));
put('glove.mjs', source('glove-shape.js'));
const G = await import(`${gen}glove.mjs`);
const { POSES } = await import(`${root}src/weapons/poses.js`);

export const THREE = await import(three);
export const { skeleton, CMC, gloveFields } = G;
export { POSES };
export const glove = (side, pose) => G.gloveDist(G.gloveShape(side, pose));

/** A hands spec's hand frame as a Matrix4 (hand coordinates -> weapon coordinates), as orientHand builds it. */
export function handFrame(spec) {
  const V = (a) => new THREE.Vector3(...a);
  const bx = V(spec.palm).negate().normalize(), bz = V(spec.fingers).negate();
  bz.addScaledVector(bx, -bz.dot(bx)).normalize();
  return new THREE.Matrix4().makeBasis(bx, new THREE.Vector3().crossVectors(bz, bx), bz).setPosition(V(spec.pos));
}
