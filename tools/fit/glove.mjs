/**
 * The first-person glove's distance shape, in Node, straight from the game's code: the shape and
 * skeleton functions are cut out of client/src/weapons/hands.js (and sdf.js) into fit/.gen/ each run,
 * so a change in the game is picked up without copying anything by hand.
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
const hands = fs.readFileSync(`${root}src/weapons/hands.js`, 'utf8');
const cut = (a, b) => {
  const i = hands.indexOf(a), j = hands.indexOf(b, i);
  if (i < 0 || j < 0) throw new Error(`fit/glove.mjs: "${a}" or "${b}" not found in hands.js; update the markers`);
  return hands.slice(i, j);
};
put('sdf.mjs', fs.readFileSync(`${root}src/weapons/sdf.js`, 'utf8').replace("from 'three'", `from '${three}'`));
put('glove.mjs', `import * as THREE from '${three}';
import { SDF } from './sdf.mjs';
${cut('const FINGERS =', 'const lin =')}
${cut('/** Joint chains of a pose', '/** Meshing a glove, as steps')}
export { THREE, skeleton, gloveShape, gloveDist, gloveFields, CMC };
`);
const G = await import(`${gen}glove.mjs`);
const { POSES } = await import(`${root}src/weapons/poses.js`);

export const { THREE, skeleton, CMC, gloveFields } = G;
export { POSES };
export const glove = (side, pose) => G.gloveDist(G.gloveShape(side, pose));

/** A hands spec's hand frame as a Matrix4 (hand coordinates -> weapon coordinates), as orientHand builds it. */
export function handFrame(spec) {
  const V = (a) => new THREE.Vector3(...a);
  const bx = V(spec.palm).negate().normalize(), bz = V(spec.fingers).negate();
  bz.addScaledVector(bx, -bz.dot(bx)).normalize();
  return new THREE.Matrix4().makeBasis(bx, new THREE.Vector3().crossVectors(bz, bx), bz).setPosition(V(spec.pos));
}
