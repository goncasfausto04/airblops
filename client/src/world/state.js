/**
 * Shared world data filled by the map and read by physics, navigation, bots and UI.
 * These arrays always hold the active map's data: World keeps one snapshot per
 * built map and swaps the contents in place (snapshotState / restoreState), so
 * every module can keep importing them directly.
 *
 * colliders   oriented boxes (see builders.collider)
 * spawns      [{ x, z, team }]
 * pois        patrol points (Vector3)
 * routes      elevated routes [{ name, deadEnd, pts, vec }] bots follow as polylines
 * footprints  collider outlines drawn on the minimap and the menu preview
 * bounds      playable rectangle (set by the map)
 * SUN_DIR     direction toward the sun (lighting, sun-visibility checks)
 */
import * as THREE from 'three';

export const colliders = [];
export const spawns = [];
export const pois = [];
export const routes = [];
export const footprints = [];
export const bounds = { minX: -30, maxX: 30, minZ: -21, maxZ: 21 };
export const SUN_DIR = new THREE.Vector3(0.42, 0.80, 0.43).normalize();

export function setBounds(minX, maxX, minZ, maxZ) { Object.assign(bounds, { minX, maxX, minZ, maxZ }); }

/** Copy of the active map's data (the arrays are copied, their items shared). */
export function snapshotState() {
  return { colliders: colliders.slice(), spawns: spawns.slice(), pois: pois.slice(), routes: routes.slice(), footprints: footprints.slice(), bounds: { ...bounds } };
}

/** Put a snapshot's data back in the shared arrays (null: empty them, before building a map). */
export function restoreState(s) {
  const put = (arr, items) => { arr.length = 0; if (items) for (const x of items) arr.push(x); };
  put(colliders, s && s.colliders); put(spawns, s && s.spawns); put(pois, s && s.pois);
  put(routes, s && s.routes); put(footprints, s && s.footprints);
  if (s) Object.assign(bounds, s.bounds);
}
