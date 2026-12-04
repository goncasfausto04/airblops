/**
 * Shared world data filled by the map and read by physics, navigation, bots and UI.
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
