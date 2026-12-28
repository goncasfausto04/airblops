/**
 * The soldiers' shared meshes as pure geometry (no materials, no page), so a worker can make them (weapons/mesh-recipes.js).
 *
 *   bodyGeometry(level), lensGeometry(level)   the dressed body, and its goggles' lens; level 0 near, 1 far
 */
import { addBody, bodyShape } from './body.js';
import { addGear, gearProxies, lensPart } from './gear.js';
import { Collector } from './parts.js';

const STEP = [0.0165, 0.03];   // the body's grid step, near and far

export function bodyGeometry(level) {
  const shape = bodyShape(), body = new Collector(gearProxies(bodyShape()));
  addBody(body, shape, STEP[level]); addGear(body, level === 1);
  return body.build();
}
export function lensGeometry(level) {
  const lens = new Collector();
  lensPart(lens, level === 1);
  return lens.build();
}
