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
 *   World.buildMap(id, map, scene)   build a map (map.build(World.B) adds ground, meshes,
 *                                 colliders, spawns, POIs, routes), merge its batches into its
 *                                 own group, build its nav grid & minimap footprints; it
 *                                 becomes the active map
 *   World.register(id, map, scene)   a map to build later: in the background (buildPending), or
 *                                 at once when useMap or mapInfo first needs it (the active map
 *                                 stays active)
 *   World.buildPending()          build every registered map that isn't built yet
 *   World.useMap(id)              switch the active map: its group shows, the others hide, and
 *                                 the shared data (colliders, spawns, nav grid, glass) is swapped
 *   World.mapId(), World.map()    the active map's id and module
 *   World.mapInfo(id)             { map, footprints, bounds } of any built map (menu previews)
 * A map module: { ID, NAME, build(B), LABELS, DESC, SHADOW?: [halfW, halfH], ORBIT?: {...},
 *                 VIEW?: [x0, x1, y0, y1, z0, z1] (the space its cameras stay in: faces turned away from all of it
 *                 are left out), DECK?: the camera height under which what was queued below o.deck is hidden,
 *                 LIGHT?: an indoor map's light, update?(dt) } (see maps/index.js).
 *
 * Builder (World.B)
 *   mats                          shared world materials (most are vertex-coloured)
 *   vis(geo, mat, x,y,z, o)       visual only. o: rx,ry,rz, sx,sy,sz, tint, uv (world-UV scale),
 *                                 keepUV, cast, ao, order, deck (a height: what lies below it can be hidden, see DECK)
 *   group(object3D, o)            batch every mesh of a posed three.js group (options per mesh
 *                                 in mesh.userData) — for large scenery pieces
 *   mesh(object3D)                add a ready-made mesh (own vertex colours, e.g. terrain) or a
 *                                 moving object to the map's group as is
 *   pane(cx, cy, cz, sx, sy, sz)  breakable glass pane (axis-aligned; give it a frame yourself)
 *   box(cx,cy,cz, sx,sy,sz, mat, o)   visual + collider. o: rotY, bevel, noCol, move, shot, surface
 *   boxMM(x0,y0,z0, x1,y1,z1, mat, o) same with min/max corners
 *   wall(o)                       wall with door/window openings (see wall())
 *   collider(cx,cy,cz, sx,sy,sz, rotY, o)
 *   frame(x, z, rotY)             local coordinate frame for rotated props
 *   stairs(...), line(...), plane(w,h), signTex(...), decalTex(...), decalMat(tex), markMat(hex)
 *   props.{vehicle, pallet, crate, toolChest, cone, sandbags, rubble, sign, wire, scorch}
 *   aircraft.{airfoilLoft, latheX}
 *   setBounds(minX, maxX, minZ, maxZ)
 *
 * Per frame
 *   update(dt, camera)            animate the sky and the falling ash around the camera, and the
 *                                 active map's moving scenery (map.update)
 *
 * Graphics
 *   setGraphics({ shadows, sky, ash, flashlight })   sun shadows (map size, 0 = off), 'full' or 'lite' sky, dust,
 *                                     the flashlight (zombies' nights; off on the low preset); each built
 *                                     map's own setGraphics(preset) is called too
 *   setMood('day' | 'night'), mood()     zombies plays at night: sky, lights, fog, image-based lighting
 *                                        (and each built map's own setMood, e.g. the A350's cabin lights)
 *                                        on/off (app/renderer.js applyQuality passes a preset)
 *
 * Queries
 *   canRise(pos, radius, height) checks the space to uncrouch or get up
 *   floorSurface(pos) supporting material at the feet, null when airborne
 *   shotSpace(source, listener?) -> { indoor, muffled }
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
import { Assets } from '../assets/index.js';
import { airfoilLoft, latheX } from './aircraft.js';
import { addMesh, flush, vis } from './batching.js';
import { box, boxMM, collider, decalMat, frame, group, line, markMat, plane, stairs, wall } from './builders.js';
import { getEnv, getMood, initEnvironment, setGraphics, setLight, setMood as setEnvMood, setShadowBox, update as updateEnvironment } from './environment.js';
import { addPane, buildPanes, glassState, panesAlong, panesNear, resetPanes, setGlassState } from './glass.js';
import { initMaterials, mats } from './materials.js';
import { buildNav, findPath, flowField, flowStep, navFree, navState, nearestFreePoint, randomFreePoint, setBlocked, setNavState } from './navigation.js';
import { canRise, collideSphere, floorSurface, lineClear, raycast, resolveMovement, shotSpace, sunVisible } from './physics.js';
import { props } from './props.js';
import { SUN_DIR, bounds, colliders, footprints, pois, restoreState, routes, setBounds, snapshotState, spawns } from './state.js';
import { decalTex, signTex } from './textures.js';

let renderer = null;
/** Lights, sky, environment, fog and materials. Call before building a map. */
function init(scene, r) {
  renderer = r;
  scene.onBeforeRender = cullBatches;
  scene.onAfterRender = restoreBatches;
  initMaterials();
  initEnvironment(scene, r);
}

/** Merge batches, then derive navigation and minimap data from the colliders. */
function finish(parent, map) {
  colliders.forEach((c) => {
    if (!c.map || !c.move || c.maxY < 0.9 || c.minY > 1.5 || c.hx * c.hz < 0.04) return;
    footprints.push({ cx: c.cx, cz: c.cz, hx: c.hx, hz: c.hz, rotY: c.rotY, h: c.maxY });
  });
  const batches = flush(parent, map.VIEW);
  map.bake?.(parent, colliders);  // static lighting on the merged, world-space vertices
  buildPanes(parent);
  buildNav();
  routes.forEach((r) => { r.vec = r.pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])); });
  return batches;
}

// ---- Maps: each built map keeps its group and a snapshot of its data ----
const slots = new Map();   // id -> { map, group, state, nav, glass }
let active = null;

// Long, thin batches often pass three's sphere test even when the entire box is off screen.
// Only hide non-casters during the render so map inspection and deck visibility stay intact.
const frustum = new THREE.Frustum(), projectionView = new THREE.Matrix4(), hidden = [];
function cullBatches(renderer, scene, camera) {
  const slot = slots.get(active);
  if (!slot) return;
  frustum.setFromProjectionMatrix(projectionView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const mesh of slot.nonCasters) {
    if (!mesh.visible || frustum.intersectsBox(mesh.geometry.boundingBox)) continue;
    mesh.visible = false;
    hidden.push(mesh);
  }
}
function restoreBatches() {
  for (const mesh of hidden) mesh.visible = true;
  hidden.length = 0;
}

/** Save the active map's data into its slot. */
function stash() {
  const s = slots.get(active);
  if (s) Object.assign(s, { state: snapshotState(), nav: navState(), glass: glassState() });
}

/** Make the slot's look current: shadow box size, an indoor map's light. */
function applyLook(map) {
  const [w, h] = map.SHADOW || [48, 44];
  setShadowBox(w, h);
  setLight(map.LIGHT || null);
}

/** Build `map` into its own group; it becomes the active map. */
function buildMap(id, map, scene) {
  if (active) { stash(); slots.get(active).group.visible = false; }
  restoreState(null); setNavState(null); setGlassState(null);
  const group = new THREE.Group();
  group.name = `map-${id}`;
  scene.add(group);
  map.build(B);
  const batches = finish(group, map);
  slots.set(id, { map, group, ...batches, state: null, nav: null, glass: null });
  active = id;
  applyLook(map);
  map.setMood?.(getMood());
  map.setGraphics?.(graphics);
}

let graphics = {};
/** Apply a preset's world side (environment.js), and tell every built map (its own effects). */
function setWorldGraphics(q) {
  graphics = q;
  setGraphics(q);
  slots.forEach((s) => s.map.setGraphics?.(q));
}

/** Day or night, for the sky and lights and for every built map (its own lights). */
function setMood(name) {
  setEnvMood(name);
  slots.forEach((s) => s.map.setMood?.(name));
}

// ---- Maps built later (boot builds only the menu's map) ----
const pending = new Map();   // id -> { map, scene }

function register(id, map, scene) { if (!slots.has(id)) pending.set(id, { map, scene }); }

/** Build a registered map now if it isn't built yet; the active map stays active. */
function ensure(id) {
  const p = pending.get(id);
  if (!p) return;
  pending.delete(id);
  const was = active;
  buildMap(id, p.map, p.scene);
  if (renderer) Assets.applyAnisotropy(renderer);
  if (was) useMap(was);
}

function buildPending() { [...pending.keys()].forEach(ensure); }

/** Switch to a map (built first if it was only registered; unknown ids are ignored). */
function useMap(id) {
  ensure(id);
  if (id === active || !slots.has(id)) return;
  stash();
  slots.get(active).group.visible = false;
  const s = slots.get(id);
  restoreState(s.state); setNavState(s.nav); setGlassState(s.glass);
  s.group.visible = true;
  active = id;
  applyLook(s.map);
}

/** A built map's preview data (the active one's live data). */
function mapInfo(id) {
  ensure(id);
  const s = slots.get(id);
  if (!s) return null;
  if (id === active) return { map: s.map, footprints, bounds };
  return { map: s.map, footprints: s.state.footprints, bounds: s.state.bounds };
}

/** Per frame: the sky, the ash, and the active map's moving scenery. */
function update(dt, camera) {
  updateEnvironment(dt, camera);
  const s = slots.get(active);
  if (!s) return;
  if (s.map.update) s.map.update(dt);
  s.lows.forEach((m) => { m.visible = camera.position.y > s.map.DECK; });
}

/** Builder API handed to map modules. */
const B = {
  get mats() { return mats; },
  vis, group, mesh: addMesh, pane: addPane, box, boxMM, collider, frame, wall, stairs, line, plane, signTex, decalTex, decalMat, markMat, props, setBounds,
  aircraft: { airfoilLoft, latheX },
  spawns, pois, routes
};

export const World = {
  init, buildMap, register, buildPending, useMap, mapId: () => active, map: () => slots.get(active)?.map || null, mapInfo, update, setGraphics: setWorldGraphics, setMood, mood: getMood, B,
  resolveMovement, canRise, floorSurface, shotSpace, raycast, lineClear, sunVisible, collideSphere,
  findPath, randomFreePoint, navFree, nearestFreePoint, setBlocked, flowField, flowStep, addCollider: collider,
  glassAlong: panesAlong, glassNear: panesNear, resetGlass: resetPanes,
  colliders, spawns, pois, routes, footprints, bounds, SUN_DIR,
  getEnv
};
