/**
 * A worker that makes heavy meshes (mesh-recipes.js) off the page's thread: a key comes in, its geometry's arrays go back.
 * Started and fed by meshes.js.
 */
import { makeMesh } from './mesh-recipes.js';

self.onmessage = ({ data: key }) => {
  const geo = makeMesh(key), attrs = Object.entries(geo.attributes).map(([name, a]) => [name, a.array, a.itemSize]), index = geo.index.array;
  self.postMessage({ key, attrs, index }, [...attrs.map(([, array]) => array.buffer), index.buffer]);
};
