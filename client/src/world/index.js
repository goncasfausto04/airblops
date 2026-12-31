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
 *   World.register(id, map)       a map to build later, in turns or when something needs it
 *   World.build(id, until)        build it (map.build(World.B) adds ground, meshes, colliders, spawns, POIs, routes;
 *                                 finish() merges its batches into its own group and makes its nav grid & minimap
 *                                 footprints) until performance.now() reads `until`, or all of it now; true once it
 *                                 is whole. It stays hidden and the active map stays active. useMap and mapInfo
 *                                 finish whatever is left
 *   World.built(id, mood?)        whether prepare() has nothing left to do for it: it can show at once
 *   World.stands(id)              whether its geometry is whole: mapInfo costs nothing (it may not be ready to be drawn)
 *   World.progress(id, mood?)     how much of prepare() is done, 0 to 1 (a loading bar's: about right, never backwards)
 *   World.useMap(id)              switch the active map: its group shows, the others hide, and
 *                                 the shared data (colliders, spawns, nav grid, glass) is swapped
 *   World.mapId(), World.map()    the active map's id and module
 *   World.mapInfo(id)             { map, footprints, bounds } of any built map (menu previews)
 * A map module: { ID, NAME, *build(B) (a generator: `yield` after each part, none over about 20 ms), LABELS, DESC, SHADOW?: [halfW, halfH], ORBIT?: {...},
 *                 VIEW?: [x0, x1, y0, y1, z0, z1] (the space its cameras stay in: faces turned away from all of it
 *                 are left out), DECK?: the camera height under which what was queued below o.deck is hidden,
 *                 LIGHT?: an indoor map's light, MIST?: its low mist by day and at night (mist.js), AIR?: [x0, x1, y0, y1, z0, z1], the space its soft light is worked
 *                 out for (VIEW up to 12 m; an indoor map's reaches 3 m past its walls and ceiling), update?(dt) }
 *                 (see maps/index.js).
 *
 * Builder (World.B)
 *   mats                          shared world materials (most are vertex-coloured)
 *   vis(geo, mat, x,y,z, o)       visual only. o: rx,ry,rz, sx,sy,sz, tint, uv (world-UV scale),
 *                                 keepUV, cast, ao, order, deck (a height: what lies below it can be hidden, see DECK),
 *                                 lamp, lampTo, lampColor, lampGap, lampDrop, lampSize (a lamp that lights the map, see
 *                                 batching.js), night (lit only then), halo, haloColor, haloDay (the glow round it, halos.js)
 *   light(x, y, z, strength, hex, size, { to, night, halo, haloDay })   a light with no part of its own (a fire, a headlight)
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
 * Soft light (world/light-volume.js): worked out on the graphics card, a little per frame, once a map is built;
 * the day's and the night's each on their own, the night's when it is first asked for
 *   prepare(id, mood = 'day', ms, next)   a short turn (TURN, or `ms`) of building a map, getting it ready to be drawn, then its
 *                                 light (and building the map `next` meanwhile); true once all are done
 *   warm(root, until)             a turn of getting anything else ready for its first draw (warm.js); true once it is
 *   finishLight()                 all that is left of the active map's in the current mood, at once (before a match)
 *   lightFrom(camera, near, open) in the onBeforeRender of any other scene that is drawn: the world's camera it is
 *                                 seen from, or a light of its own
 *
 * Graphics
 *   staleShadows()                    something that stands still with `userData.still` came, went or moved: its
 *                                     shadow is drawn once and kept (sun-shadows.js)
 *   sun()                             the sun (or moon): colour, intensity
 *   setGraphics({ shadows, people, air, sky, ash, flashlight })   sun shadows (map size, 0 = off; people's too), how many
 *                                     points a map's soft light may have, 'full' or 'lite' sky, dust,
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
 *   lineClear(a, b), sunVisible(p), collideSphere(pos, r, vel, bounce, contact?)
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
import { addLight, addMesh, flush, queueState, setQueueState, vis } from './batching.js';
import { box, boxMM, collider, decalMat, frame, group, line, markMat, plane, stairs, wall } from './builders.js';
import { getEnv, getMood, getSun, initEnvironment, lightOf, setGraphics, setLight, setMood as setEnvMood, setShadowBox, update as updateEnvironment } from './environment.js';
import { addPane, buildPanes, glassState, panesAlong, panesNear, resetPanes, setGlassState } from './glass.js';
import { buildHalos, haloMood } from './halos.js';
import { mistFrom } from './mist.js';
import { lightDone, lightFrom, lightJob, readVolume, stepLight } from './light-volume.js';
import { initMaterials, lampMood, mats } from './materials.js';
import { buildNav, findPath, flowField, flowStep, navFree, navState, nearestFreePoint, randomFreePoint, setBlocked, setNavState } from './navigation.js';
import { canRise, collideSphere, floorSurface, lineClear, raycast, resolveMovement, shotSpace, sunVisible } from './physics.js';
import { props } from './props.js';
import { SUN_DIR, bounds, colliders, footprints, pois, restoreState, routes, setBounds, snapshotState, spawns } from './state.js';
import { drawSunShadows, staleShadows } from './sun-shadows.js';
import { decalTex, signTex } from './textures.js';
import { warm as warmSteps } from './warm.js';

let renderer = null, scene = null;
/** Lights, sky, environment, fog and materials. Call before building a map. */
function init(into, r) {
  renderer = r; scene = into;
  // (on the scene, not in the frame loop: the menu's pictures are drawn on their own)
  scene.onBeforeRender = (r128, _, camera) => { lightFrom(camera); mistFrom(camera); drawSunShadows(r128, scene, camera, getSun()); cullBatches(r128, scene, camera); };
  scene.onAfterRender = restoreBatches;
  initMaterials();
  initEnvironment(scene, r);
}

/** Merge batches, then derive navigation and minimap data from the colliders. In turns. */
function* finish(parent, map) {
  colliders.forEach((c) => {
    if (!c.map || !c.move || c.maxY < 0.9 || c.minY > 1.5 || c.hx * c.hz < 0.04) return;
    footprints.push({ cx: c.cx, cz: c.cz, hx: c.hx, hz: c.hz, rotY: c.rotY, h: c.maxY });
  });
  const batches = yield* flush(parent, map.VIEW);
  map.bake?.(parent, colliders);  // static lighting on the merged, world-space vertices
  yield;
  buildPanes(parent);
  buildHalos(parent);
  yield;
  buildNav();
  routes.forEach((r) => { r.vec = r.pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])); });
  return batches;
}

// ---- Maps: each built map keeps its group and a snapshot of its data ----
const slots = new Map();   // id -> { map, group, state, nav, glass, lamps, lights: { day, night } }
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

/** A map's soft light at a time of day, begun when it is first asked for (a map with a light of its own has just that one). */
function lightIn(s, name = getMood()) {
  if (!renderer.capabilities.isWebGL2) return null;
  const key = s.map.LIGHT ? 'day' : name;
  return (s.lights[key] ||= lightJob(s.group, s.map, lightOf(s.map, key), s.lamps));
}
/** Have the shaders read the active map's soft light: this mood's, or the day's in the colours of the moon until it is ready (they stand in the same place). */
function readLight(fade = false) {
  const s = slots.get(active), own = s && lightIn(s);
  if (!own) return;
  const job = lightDone(renderer, own) && !own.failed ? own : lightIn(s, 'day'), { sun } = lightOf(s.map, getMood());
  readVolume(renderer, job, sun.map((v, i) => v / job.light.sun[i]), fade);
}
/** Make the active slot's look current: shadow box size, an indoor map's light, its soft light. */
function applyLook() {
  const { map } = slots.get(active), [w, h] = map.SHADOW || [48, 44];
  setShadowBox(w, h);
  setLight(map.LIGHT || null, map.MIST || null);
  readLight();
}

let graphics = { air: 2e6 };
/** Apply a preset's world side (environment.js), and tell every built map (its own effects). */
function setWorldGraphics(q) {
  graphics = q;
  setGraphics(q);
  slots.forEach((s) => s.map.setGraphics?.(q));
  readLight();   // (a night without the flashlight is lighter)
}

/** Day or night, for the sky and lights and for every built map (its own lights). */
function setMood(name) {
  setEnvMood(name);
  lampMood(getMood()); haloMood(getMood());
  slots.forEach((s) => s.map.setMood?.(name));
  readLight();
}

// ---- Building: in turns, the active map staying as it is ----
const pending = new Map();   // id -> { map, half: { steps, group, data } once it is begun }

function register(id, map) { if (!slots.has(id)) pending.set(id, { map }); }

/** What the world's modules share between them, the queues of a map being built included; putShared(null) empties it all. */
const shared = () => ({ state: snapshotState(), nav: navState(), glass: glassState(), queue: queueState() });
function putShared(s) { restoreState(s && s.state); setNavState(s && s.nav); setGlassState(s && s.glass); setQueueState(s && s.queue); }

function* steps(map, group) {
  yield* map.build(B);
  return yield* finish(group, map);
}

/** Whether a turn has room for another step. One that takes long by itself says so before it starts, with `yield 'long'`: it gets a turn of its own. */
const more = ({ done, value }, until) => !done && (until === Infinity || (value !== 'long' && performance.now() < until));

/**
 * Build a registered map until the clock reads `until` (performance.now(); nothing: all of it now); true once it is built.
 * It takes the shared data over for the turn and gives it back, so the active map never notices; its own group joins the
 * scene, hidden, when it is whole.
 */
function build(id, until = Infinity) {
  const p = pending.get(id);
  if (!p) return true;
  if (!p.half) {
    const group = new THREE.Group();
    group.name = `map-${id}`;
    group.visible = false;
    group.userData.stillGroup = true;   // (nothing in it moves and casts a shadow: sun-shadows.js)
    p.half = { group, steps: steps(p.map, group), taken: 0, data: null };
  }
  const { map, half } = p, was = shared();
  let turn;
  putShared(half.data);
  try {
    do { turn = half.steps.next(); half.taken++; } while (more(turn, until));
    half.data = shared();
  } finally { putShared(was); }
  if (!turn.done) return false;
  pending.delete(id);
  scene.add(half.group);
  const { state, nav, glass } = half.data;
  slots.set(id, { map, group: half.group, ...turn.value, state, nav, glass, lights: {} });
  Assets.applyAnisotropy(renderer);
  map.setMood?.(getMood());
  map.setGraphics?.(graphics);
  return true;
}

/** Switch to a map (built first if it was only registered; unknown ids are ignored). */
function useMap(id) {
  build(id);
  if (id === active || !slots.has(id)) return;
  if (active) { stash(); slots.get(active).group.visible = false; }
  const s = slots.get(id);
  restoreState(s.state); setNavState(s.nav); setGlassState(s.glass);
  s.group.visible = true;
  active = id;
  applyLook();
}

/** Work on a map's soft light: a few directions (more on a preset that draws more anyway); true once it is done. */
const moreLight = (light, n) => { const points = graphics.air || 2e6; return stepLight(renderer, light, n ?? Math.max(1, Math.round(points / 6e5)), points); };
const warming = new Map();   // root -> what is left to do of it, and how much is done
/** Get what stands under `root` ready to be drawn (warm.js) until the clock reads `until`; true once it is. */
function warm(root, until = Infinity) {
  if (!warming.has(root)) {
    const job = { part: 0 };
    job.steps = warmSteps(renderer, scene, root, (part) => { job.part = part; });
    warming.set(root, job);
  }
  const { steps } = warming.get(root);
  let step;
  do step = steps.next(); while (more(step, until));
  if (step.done) warming.delete(root);
  return step.done;
}
let fence = null;
/** Whether the graphics card is still at the light it was last given: anything asked of it now would wait for that. */
function cardBusy() {
  if (!fence) return false;
  const gl = renderer.getContext();
  if (!gl.isContextLost() && gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.UNSIGNALED) return true;
  gl.deleteSync(fence);
  fence = null;
  return false;
}
/** A turn of the light in prepare(): true once it is done and the card has finished with it too. */
function lightTurn(light, n) {
  if (!lightDone(renderer, light)) {
    moreLight(light, n);
    const gl = renderer.getContext();
    if (gl.fenceSync) { if (fence) gl.deleteSync(fence); fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); }
  }
  return lightDone(renderer, light) && !cardBusy();
}
/** How long a turn of prepare() works for, in milliseconds: with one part's overrun, well inside two frames. */
const TURN = 8;
let pace = 2, turn = 0;   // directions a turn of the light, and when the last one began
/**
 * Build a map if it isn't yet, get it ready to be drawn, and work on its soft light in one mood, for `ms`; true once there
 * is nothing left to do. The light is the graphics card's work: meanwhile the turn goes on building the map `next`.
 * (A longer turn than a frame has room for is for a loading screen: the light goes at full speed.)
 */
function prepare(id, name = 'day', ms = TURN, next = null) {
  const until = performance.now() + ms;
  if (!build(id, until)) return false;
  const s = slots.get(id);
  if (!s) return true;
  if (!s.warm && !warm(s.group, until)) return false;
  s.warm = true;
  const light = lightIn(s, name);
  if (!light) return true;
  const done = lightPart(light, ms);
  if (!done && next && performance.now() < until) build(next, until);
  return done;
}
/** prepare()'s part for the light. */
function lightPart(light, ms) {
  if (cardBusy()) return false;
  if (ms > TURN) return lightTurn(light, 24);
  // (the turns come one a frame: while they do, take more on; a late one means the card or the scripts are busy)
  const now = performance.now();
  pace = now - turn < 24 ? Math.min(24, pace * 1.25) : Math.max(1, pace / 2);
  turn = now;
  return lightTurn(light, Math.round(pace));
}
/** All that is left of the active map's soft light. */
function finishLight() {
  const light = lightIn(slots.get(active));
  if (!light || lightDone(renderer, light)) return;
  moreLight(light, Infinity);
  readLight();
}

/** A built map's preview data (the active one's live data). */
function mapInfo(id) {
  build(id);
  const s = slots.get(id);
  if (!s) return null;
  if (id === active) return { map: s.map, footprints, bounds };
  return { map: s.map, footprints: s.state.footprints, bounds: s.state.bounds };
}

/** Whether prepare() has nothing left to do: the map can show at once. */
function built(id, name = getMood()) {
  const s = slots.get(id), light = s && lightIn(s, name);
  return !!s?.warm && (!light || lightDone(renderer, light));
}

const stands = (id) => slots.has(id);
/** Where a loading bar stands when a map is built and when it can be drawn (the rest is its light), and the steps that take it most of the way through building. */
const BUILT = 0.55, DRAWN = 0.9, STEPS = 60;
function progress(id, name = getMood()) {
  const s = slots.get(id);
  if (!s) return BUILT * (1 - Math.exp(-(pending.get(id)?.half?.taken || 0) / STEPS));   // (nobody knows how many steps there are)
  if (!s.warm) return BUILT + (DRAWN - BUILT) * (warming.get(s.group)?.part || 0);
  return built(id, name) ? 1 : DRAWN + (1 - DRAWN) * (lightIn(s, name).part || 0);
}

/** Per frame: the sky, the ash, and the active map's moving scenery. */
function update(dt, camera) {
  updateEnvironment(dt, camera);
  const s = slots.get(active);
  if (!s) return;
  const light = lightIn(s);
  if (light && !lightDone(renderer, light) && moreLight(light)) readLight(true);
  if (s.map.update) s.map.update(dt);
  s.lows.forEach((m) => { m.visible = camera.position.y > s.map.DECK; });
}

/** Builder API handed to map modules. */
const B = {
  get mats() { return mats; },
  vis, group, mesh: addMesh, light: addLight, pane: addPane, box, boxMM, collider, frame, wall, stairs, line, plane, signTex, decalTex, decalMat, markMat, props, setBounds,
  aircraft: { airfoilLoft, latheX },
  spawns, pois, routes
};

export const World = {
  init, register, build, built, stands, progress, useMap, mapId: () => active, map: () => slots.get(active)?.map || null, mapInfo, update, setGraphics: setWorldGraphics, setMood, mood: getMood, B,
  resolveMovement, canRise, floorSurface, shotSpace, raycast, lineClear, sunVisible, collideSphere,
  findPath, randomFreePoint, navFree, nearestFreePoint, setBlocked, flowField, flowStep, addCollider: collider,
  glassAlong: panesAlong, glassNear: panesNear, resetGlass: resetPanes, staleShadows, warm, prepare, finishLight, lightFrom, sun: getSun,
  colliders, spawns, pois, routes, footprints, bounds, SUN_DIR,
  getEnv
};
