/**
 * The menu's 3D backdrop: what stands on the live map behind each menu screen,
 * and the camera that glides between them.
 *
 *   'home'  a squad in the menu's own room, the hangar (start, mode and server screens);
 *           the camera stands in front of it and drifts (the hangar's HOME)
 *   'mp'    the class screen: an operator carrying the class's primary, framed
 *           close with a narrow lens, on the map the match will be played on
 *           (setBackdropMap; on the bridge in the wreck lane, or the map's MENU_SPOT)
 *   'zm'    the zombies briefing: a few zombies swaying in the dark (the
 *           exposure dims), on the map the game will be played on (in front
 *           of the bridge's Bravo post, or the map's ZM_MENU)
 *   'ar'    the arena briefing: as 'mp', in the office, with the first of the arena's guns
 *
 * In a match none of it shows, and the match's own field of view and exposure
 * apply at once (syncBackdrop, called by Main when a match starts or ends).
 * The start, mode and server screens stand in the hangar (MENU_MAP), which is
 * no map to play: no name shows beside the logo. The results orbit the map just
 * played. The class screen and the briefings stand on the chosen map (round 40: the briefing
 * stayed on the bridge whatever the map, and so did the map name beside the logo).
 *
 * API
 *   placeMenuOperators(scene)   once at boot: the hangar's squad
 *   setBackdrop(kind)           'home' | 'mp' | 'zm' | 'ar'
 *   onEmptyMap(id, fn)          run fn with that map showing and nothing of the menu's on it, then put all back
 *   setBackdropMap(id)          the map the class screen and the zombies briefing show (the chosen map)
 *   syncBackdrop()              show what the current backdrop needs (nothing in a match)
 *   menuCamera(ms)              per frame outside matches: move the camera, animate the subjects
 */
import * as THREE from 'three';
import { Characters } from '../characters/characters.js';
import { Config } from '../core/config.js';
import { MAPS, MENU_MAP } from '../maps/index.js';
import { ARENA } from '../match/arena-rules.js';
import { S } from '../core/state.js';
import { World } from '../world/index.js';
import { Zombies } from '../zombies/index.js';
import { inMatch } from './controls.js';

let kind = 'home', backdropMap = MENU_MAP;
const menuOperators = [];
let model = null, modelGun = '';     // the class screen's operator and the gun it carries
let lastMs = 0, camReady = false, camFov = 0, wantFov = 0;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), _pos = new THREE.Vector3(), _look = new THREE.Vector3();

/** The class screen's operator stands in the wreck lane; the camera faces it with the bus and the mushroom cloud behind. */
const MODEL_SPOT = { x: -7.2, z: 16.4, yaw: Math.PI - 0.62 };
/** Where the class screen's operator stands on the active map. */
const spot = () => World.map()?.MENU_SPOT || MODEL_SPOT;
/**
 * The zombies screen on the bridge: a loose group in front of the Bravo post, swaying where they stand
 * (right of the briefing). Poses are [x, z, tier]. A map can set its own ZM_MENU { cam, look, poses }.
 */
const ZM_SPOT = { cam: [6.4, 1.5, 21.6], look: [10.9, 1.25, 14.7], poses: [[11.2, 17.4, 0], [12.8, 16.9, 1], [13.1, 14.6, 0], [14.6, 16.0, 0], [10.6, 15.2, 2], [15.6, 14.2, 0]] };
const zmSpot = () => World.map()?.ZM_MENU || ZM_SPOT;
const ZM_EXPOSURE = 0.55;
/** Default orbit over a map: radii along X and Z, height, sway up and down (1.2 m; a map can set its own ORBIT). */
const ORBIT = { rx: 31, rz: 23, h: 17 };

/** Where the camera and the squad stand on the start, mode and server screens. */
const HOME = MAPS[MENU_MAP].HOME;

/** The hangar's squad, idle, shown behind the start, mode and server screens. */
export function placeMenuOperators(scene) {
  HOME.squad.forEach(([skin, w, x, z, yaw, pose], i) => {
    const o = Characters.create(skin, w, i);
    o.position.set(x, 0, z); o.rotation.y = yaw;
    scene.add(o);
    Characters.animate(o.userData.rig, 0.016, { speed: 0, ...pose });
    menuOperators.push(o);
  });
}

/** The class screen's operator, carrying `gunId` (rebuilt when the gun changes). */
function showModel(gunId) {
  if (model && modelGun === gunId) return;
  if (model) Characters.dispose(model);
  model = Characters.create('A', gunId, 0);
  modelGun = gunId;
  S.three.scene.add(model);
}

/** Screens with one operator in the middle. */
const posed = () => kind === 'mp' || kind === 'ar';

/** Pick the backdrop ('home' | 'mp' | 'zm' | 'ar'); the camera glides there. */
export function setBackdrop(next) {
  kind = next;
  syncBackdrop();
}

/** The map the class screen and the zombies briefing show. */
export function setBackdropMap(id) {
  if (id === backdropMap) return;
  backdropMap = id;
  syncBackdrop();
}

/** Run fn with map `id` showing and nothing of the menu's on it (a tile's picture), then put everything back. */
export function onEmptyMap(id, fn) {
  menuOperators.forEach((o) => { o.visible = false; });
  if (model) model.visible = false;
  World.useMap(id);
  try { return fn(); } finally { syncBackdrop(); }
}

/** Show what the current backdrop needs (nothing of it in a match). */
export function syncBackdrop() {
  const menu = S.game.phase === 'menu';
  if (menu) {
    World.useMap(kind === 'home' ? MENU_MAP : backdropMap);
    const sub = document.getElementById('brand-map');
    if (sub) sub.textContent = kind === 'home' ? '' : World.map().NAME;
  }
  menuOperators.forEach((o) => { o.visible = menu && kind === 'home'; });
  if (menu && posed()) showModel(kind === 'ar' ? ARENA.guns[0] : Config.classById(Config.profile.classId).primary);
  if (model) {
    model.visible = menu && posed();
    const p = spot();
    model.position.set(p.x, 0, p.z);
  }
  if (!(menu && kind === 'zm') && !Zombies.active()) Zombies.showcase(null);
  if (inMatch()) {
    // Straight to the match's exposure and field of view (the menu's lens is narrower)
    const camera = S.three.camera;
    S.three.renderer.toneMappingExposure = 1;
    camera.fov = Config.settings.fov; camera.updateProjectionMatrix();
  }
}

/** Where the camera wants to be for the current backdrop at time t (seconds). */
function cameraTarget(t) {
  const menu = S.game.phase === 'menu';
  if (menu && posed()) {
    // In front of the operator, a little to its left, drifting slowly
    const s = Math.sin(t * 0.25), p = spot();
    _pos.set(p.x - 0.6 + s * 0.2, 1.3 + Math.sin(t * 0.19) * 0.03, p.z + 4.8);
    _look.set(p.x - 0.1, 0.95, p.z - 0.4);
    wantFov = 38;
  } else if (menu && kind === 'zm') {
    const z = zmSpot();
    _pos.set(z.cam[0] + Math.sin(t * 0.2) * 0.3, z.cam[1], z.cam[2] + Math.sin(t * 0.2) * 0.3);
    _look.set(...z.look);
    wantFov = 42;
  } else if (menu) {
    // In front of the squad, drifting slowly from side to side
    const s = Math.sin(t * 0.16);
    _pos.set(HOME.cam[0] + s * 0.55, HOME.cam[1] + Math.sin(t * 0.11) * 0.08, HOME.cam[2] + Math.cos(t * 0.13) * 0.2);
    _look.set(HOME.look[0] + s * 0.15, HOME.look[1], HOME.look[2]);
    wantFov = HOME.fov * Math.max(1, 1.6 / S.three.camera.aspect);   // (a narrow window still holds the whole squad)
  } else {
    // The results: a slow orbit high above the map just played
    const a = t * 0.11, o = World.map()?.ORBIT || ORBIT;
    _pos.set(Math.cos(a) * o.rx, o.h + Math.sin(a * 1.7) * (o.sway ?? 1.2), Math.sin(a) * o.rz);
    _look.set(0, 1.2, 0);
    wantFov = Config.settings.fov;
  }
}

/** Per frame on the menu and results screens: move the camera and animate the backdrop. */
export function menuCamera(ms) {
  const dt = Math.min(0.1, Math.max(0, (ms - lastMs) / 1000));
  lastMs = ms;
  const t = ms / 1000;
  const camera = S.three.camera, renderer = S.three.renderer;
  cameraTarget(t);
  if (!camReady) { camPos.copy(_pos); camLook.copy(_look); camFov = wantFov; camReady = true; }
  const k = 1 - Math.exp(-dt * 2.4);
  camPos.lerp(_pos, k); camLook.lerp(_look, k);
  camFov += (wantFov - camFov) * k;
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  if (Math.abs(camera.fov - camFov) > 0.01) { camera.fov = camFov; camera.updateProjectionMatrix(); }

  const zm = S.game.phase === 'menu' && kind === 'zm';
  const exposure = zm ? ZM_EXPOSURE : 1;
  renderer.toneMappingExposure += (exposure - renderer.toneMappingExposure) * Math.min(1, dt * 2.5);

  menuOperators.forEach((o, i) => {
    if (!o.visible) return;
    const rig = o.userData.rig;
    rig.spine.rotation.x = Math.sin(t * 1.1 + i) * 0.03 - 0.06;
    rig.head.rotation.y = Math.sin(t * 0.5 + i * 2) * 0.4;
  });
  if (model && model.visible) {
    Characters.animate(model.userData.rig, dt, { speed: 0, pitch: -0.12 + Math.sin(t * 0.7) * 0.015 });
    model.userData.rig.head.rotation.y = Math.sin(t * 0.37) * 0.25;
    model.rotation.y = spot().yaw + Math.sin(t * 0.21) * 0.06;
  }
  if (zm) {
    Zombies.showcase(zmSpot().poses.map(([x, z, tier], i) => ({
      x, z, tier, speed: 0.15, phase: t * (1.3 + i * 0.17) + i * 1.7,
      yaw: Math.atan2(-(camPos.x - x), -(camPos.z - z)) + Math.sin(t * 0.3 + i) * 0.3
    })));
  }
}
