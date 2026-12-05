/* ==========================================================================
 * World — static scene construction, physics queries, navigation, sky
 * --------------------------------------------------------------------------
 * Map modules describe geometry through the builder API below. Every static
 * mesh is queued in a batch (one per material) and merged in finish(), so a
 * whole map costs a few dozen draw calls. Collision uses oriented boxes that
 * are independent from the visuals; bullets and line-of-sight are analytic
 * ray/box tests (fast and exact for boxes).
 *
 * Lifecycle
 *   World.init(scene, renderer)   lights, sky, image-based lighting, fog, falling ash
 *   <Map>.build(World.B)          the map adds ground, meshes, colliders, spawns, POIs, routes
 *   World.finish(scene)           merge batches, build the nav grid & minimap footprints
 *
 * Builder (World.B)
 *   mats                          shared world materials (most are vertex-coloured)
 *   vis(geo, mat, x,y,z, o)       visual only. o: rx,ry,rz, sx,sy,sz, tint, uv (world-UV scale),
 *                                 keepUV, cast, ao, order
 *   group(object3D, o)            batch every mesh of a posed three.js group (options per mesh
 *                                 in mesh.userData) — for large scenery pieces
 *   mesh(mesh)                    add a ready-made mesh as is (own vertex colours, e.g. terrain)
 *   box(cx,cy,cz, sx,sy,sz, mat, o)   visual + collider. o: rotY, bevel, noCol, move, shot, surface
 *   boxMM(x0,y0,z0, x1,y1,z1, mat, o) same with min/max corners
 *   wall(o)                       wall with door/window openings (see wall())
 *   collider(cx,cy,cz, sx,sy,sz, rotY, o)
 *   frame(x, z, rotY)             local coordinate frame for rotated props
 *   stairs(...), line(...), plane(w,h), signTex(...), decalTex(...), decalMat(tex), markMat(hex)
 *   props.{vehicle, uld, dolly, pallet, crate, toolChest, cone, jersey, floodlight,
 *          sandbags, rubble, sign, wire, scorch, farHangar, wreckedJet, hills}
 *   aircraft.{fuselageShell, airfoilLoft, latheX}
 *   setBounds(minX, maxX, minZ, maxZ)
 *
 * Per frame
 *   update(dt, camera)            animate the sky and the falling ash around the camera
 *
 * Queries
 *   resolveMovement(pos, radius, height, velY) -> { velY, grounded, floorY }   (mutates pos)
 *   raycast(origin, dir, maxDist, shotOnly) -> { dist, point, normal, surface } | null
 *   lineClear(a, b), sunVisible(p), collideSphere(pos, r, vel, bounce)
 *   findPath(sx, sz, tx, tz) -> Vector3[] | null, randomFreePoint()
 *   navFree(x, z), nearestFreePoint(x, z), setBlocked(minX, minZ, maxX, maxZ, on)   (zombies-mode blockers)
 *   flowField(tx, tz, field?), flowStep(field, x, z, out)     (one distance map per chased player)
 *   addCollider(cx, cy, cz, sx, sy, sz, rotY, o)              collider added after the map was built
 *
 * Breakable windows (world/glass.js; Effects.shatterAlong/shatterNear add shards and sound)
 *   glassAlong(a, b), glassNear(p, r) -> panes broken;  resetGlass()  (new match)
 *
 * Data filled by the map: spawns [{x,z,team}], pois [Vector3], routes [{name, deadEnd, pts}]
 * Collider surfaces ('concrete', 'metal', 'wood', 'glass', 'fabric') pick impact effects.
 * ========================================================================== */
import * as THREE from 'three';
import { airfoilLoft, fuselageShell, latheX } from './aircraft.js';
import { addMesh, flush, vis } from './batching.js';
import { box, boxMM, collider, decalMat, frame, group, line, markMat, plane, stairs, wall } from './builders.js';
import { getEnv, initEnvironment, setShadows, update } from './environment.js';
import { buildPanes, panesAlong, panesNear, resetPanes } from './glass.js';
import { initMaterials, mats } from './materials.js';
import { buildNav, findPath, flowField, flowStep, navFree, nearestFreePoint, randomFreePoint, setBlocked } from './navigation.js';
import { collideSphere, lineClear, raycast, resolveMovement, sunVisible } from './physics.js';
import { props } from './props.js';
import { SUN_DIR, bounds, colliders, footprints, pois, routes, setBounds, spawns } from './state.js';
import { decalTex, signTex } from './textures.js';

/** Lights, sky, environment, fog and materials. Call before building a map. */
function init(scene, renderer) {
  initMaterials();
  initEnvironment(scene, renderer);
}

/** Merge batches, then derive navigation and minimap data from the colliders. */
function finish(scene) {
  colliders.forEach((c) => {
    if (!c.map || !c.move || c.maxY < 0.9 || c.minY > 1.5 || c.hx * c.hz < 0.04) return;
    footprints.push({ cx: c.cx, cz: c.cz, hx: c.hx, hz: c.hz, rotY: c.rotY, h: c.maxY });
  });
  flush(scene);
  buildPanes(scene);
  buildNav();
  routes.forEach((r) => { r.vec = r.pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])); });
}

/** Builder API handed to map modules. */
const B = {
  get mats() { return mats; },
  vis, group, mesh: addMesh, box, boxMM, collider, frame, wall, stairs, line, plane, signTex, decalTex, decalMat, markMat, props, setBounds,
  aircraft: { fuselageShell, airfoilLoft, latheX },
  spawns, pois, routes
};

export const World = {
  init, finish, update, setShadows, B,
  resolveMovement, raycast, lineClear, sunVisible, collideSphere,
  findPath, randomFreePoint, navFree, nearestFreePoint, setBlocked, flowField, flowStep, addCollider: collider,
  glassAlong: panesAlong, glassNear: panesNear, resetGlass: resetPanes,
  spawns, pois, routes, footprints, bounds, SUN_DIR,
  getEnv
};
