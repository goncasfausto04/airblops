/* ==========================================================================
 * Assets — geometry kit, procedural textures, merging, shared materials
 * --------------------------------------------------------------------------
 * Geometry helpers are cached by their parameters, so calling them repeatedly
 * is cheap. All textures are generated on canvases at start-up.
 *
 * API (geometry)
 *   boxGeo/cylGeo/sphGeo      cached primitives
 *   chamferBox(w,h,d,b)       box with bevelled edges (extruded along Z)
 *   profileGeo(key,pts,t,b)   side silhouette [[z,y],...] extruded along X
 *   latheGeo(key,pts,seg)     revolved profile [[r,dist],...] running toward -Z
 *   creaseNormals(g, deg)     smooth a non-indexed geometry's normals across edges flatter than deg
 *   placeLimb(mesh,a,b)       stretch a unit Y-aligned mesh between two points
 *   mergeGeometries(items)    bake transforms and merge into one geometry
 *   bakeGroup(group)          merge every mesh under a group per material
 * API (textures)
 *   relief(tex, deep, o)      { normalMap } that raises a texture's light spots, for a material's options
 *   canvasTex / pixelTex      canvas-backed textures, painted later (paint) or when first read; fbm / vnoise / hash for noise
 *   fx.{flash, flashSide, soft, smoke, hole, scorch}   effect sprites;
 *                        fx.ionSwirl, fx.ionSide: the Zephyr's, [green, violet]
 * API (materials)
 *   gun.{steel, polymer, ...} shared weapon & glove materials
 * ========================================================================== */

// Facade: gathers the asset modules under the `Assets` namespace used by the game.
import { fx } from './effect-sprites.js';
import { bakeGroup, boxGeo, chamferBox, creaseNormals, cylGeo, getGeo, latheGeo, mergeGeometries, placeLimb, profileGeo, sphGeo } from './geometry.js';
import { gunMats } from './gun-materials.js';
import { applyAnisotropy, canvasTex, fbm, hash, paint, pixelTex, relief, sizeOf, vnoise } from './textures.js';

export const Assets = {
  getGeo, boxGeo, cylGeo, sphGeo, chamferBox, profileGeo, latheGeo, placeLimb, creaseNormals,
  mergeGeometries, bakeGroup, canvasTex, pixelTex, relief, paint, sizeOf, fbm, vnoise, hash, applyAnisotropy,
  gun: gunMats, fx
};
