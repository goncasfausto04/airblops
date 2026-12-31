/**
 * The menu's 3D backdrop: what stands on the live map behind each menu screen,
 * and the camera that glides between them.
 *
 *   'home'  a squad in the menu's own room, the hangar (start, mode and server screens);
 *           the camera stands in front of it and drifts (the hangar's HOME)
 *   'mp'    the loadout screen: an operator carrying the loadout's primary, framed
 *           close with a narrow lens, on the map the match will be played on
 *           (setBackdropMap; on the bridge in the wreck lane, or the map's MENU_SPOT)
 *   'zm'    the zombies briefing: a few zombies swaying in the dark (the
 *           exposure dims), on the map the game will be played on (in front
 *           of the bridge's Bravo post, or the map's ZM_MENU)
 *   'ar'    the arena briefing: as 'mp', in the office, with the first of the arena's guns
 *   'gg'    the gun game briefing: as 'mp', on the chosen map, with the knife the list of guns ends with
 *   'edit'  the Edit loadout screen: a gun (or none, only the dark sheet, behind a perk or reward) as in the Armoury, but where the loadout screen's operator stands, on the same
 *           map (a match's too, while dead)
 *   'gun'   the Armoury: one gun in the hangar (without the squad), side on and swaying; the player can turn it
 *
 * In a match none of it shows, and the match's own field of view and exposure
 * apply at once (syncBackdrop, called by Main when a match starts or ends).
 * The start, mode and server screens and the Armoury stand in the hangar (MENU_MAP), which is
 * no map to play: no name shows beside the logo. The results orbit the map just
 * played. The loadout screen and the briefings stand on the chosen map (round 40: the briefing
 * stayed on the bridge whatever the map, and so did the map name beside the logo), as soon as it is
 * ready: until then they stay in the hangar, so no screen ever waits for a map. Another map fades in.
 *
 * API
 *   placeMenuOperators(scene)   once at boot: the hangar's squad;  squadGuns() -> the guns it carries
 *   setBackdrop(kind)           'home' | 'mp' | 'zm' | 'ar' | 'gg' | 'gun'
 *   setBackdropGun(gun, look)   the gun the Armoury shows, and its look ({ skin, sight, muzzle, mag, grip }; null: as it came); gun null: none
 *   turnGun(radians)            the player turns it; it swings back slowly
 *   onEmptyMap(id, fn)          run fn with that map showing and nothing of the menu's on it, then put all back (photos.js)
 *   setBackdropMap(id)          the map the loadout screen and the briefings show (the chosen map; null: not known yet)
 *   syncBackdrop()              show what the current backdrop needs (nothing in a match, but for the loadout screen
 *                               opened while dead, S.game.lobby)
 *   cutCamera()                 the next menuCamera starts at its place instead of gliding there
 *   menuCamera(ms)              per frame while a menu screen shows: move the camera, animate the subjects
 */
import * as THREE from 'three';
import { Characters } from '../characters/characters.js';
import { Config } from '../core/config.js';
import { MAPS, MENU_MAP, mapFor } from '../maps/index.js';
import { ARENA } from '../match/arena-rules.js';
import { Armoury } from '../match/armoury.js';
import { Loadouts } from '../match/my-loadouts.js';
import { S } from '../core/state.js';
import { Weapons } from '../weapons/index.js';
import { World } from '../world/index.js';
import { Zombies } from '../zombies/index.js';
import { inMatch } from './controls.js';

let kind = 'home', backdropMap = null;
let onSite = false;                  // the loadout screen or a briefing stands on its own map (not in the hangar, waiting for it)
const menuOperators = [];
let model = null, modelGun = '';     // the loadout screen's operator, and the gun it carries with its skin
let shownGun = null, gunId = 'm4a1', gunLook = null, turned = 0;   // the Armoury's gun
const guns = new Map();              // the Armoury's guns built so far, by gun and look
const frames = new Map();            // keep long guns steady as attachments change
let veil = null;                     // the dark sheet between that gun and the room, so the gun stands out
let lastMs = 0, camReady = false, camFov = 0, wantFov = 0;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), _pos = new THREE.Vector3(), _look = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), _turn = new THREE.Quaternion();

/** The loadout screen's operator stands in the wreck lane; the camera faces it with the bus and the mushroom cloud behind. */
const MODEL_SPOT = { x: -7.2, z: 16.4, yaw: Math.PI - 0.62 };
/**
 * Where the loadout screen's operator stands on the active map. A map's MENU_SPOT may add the floor's height (`y`) and
 * `turn`: how far round the operator the camera goes, in radians (0: it looks along -Z).
 */
const spot = () => World.map()?.MENU_SPOT || MODEL_SPOT;
/**
 * The zombies screen on the bridge: a loose group in front of the Bravo post, swaying where they stand
 * (right of the briefing). Poses are [x, z, tier, the floor's height (0)]. A map can set its own
 * ZM_MENU { cam, look, poses }.
 */
const ZM_SPOT = { cam: [6.4, 1.5, 21.6], look: [10.9, 1.25, 14.7], poses: [[11.2, 17.4, 0], [12.8, 16.9, 1], [13.1, 14.6, 0], [14.6, 16.0, 0], [10.6, 15.2, 2], [15.6, 14.2, 0]] };
const zmSpot = () => World.map()?.ZM_MENU || ZM_SPOT;
const ZM_EXPOSURE = 0.55;
/** Default orbit over a map: radii along X and Z, height, sway up and down (1.2 m; a map can set its own ORBIT). */
const ORBIT = { rx: 31, rz: 23, h: 17 };

/** Where the camera and the squad stand on the start, mode and server screens. */
const HOME = MAPS[MENU_MAP].HOME;

/** The guns the squad carries. */
export const squadGuns = () => HOME.squad.map(([, gun]) => gun);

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

/** Where the Armoury's camera stands and looks, and how much of the window's width the gun takes (between the columns). */
const GUN_SPOT = { cam: [0.3, 1.5, 6.4], look: [0.12, 1.62, 0], fov: 30, width: 0.4 };

/** The dark sheet behind the gun, made when it is first needed. */
function makeVeil() {
  if (veil) return;
  veil = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), new THREE.MeshBasicMaterial({ color: 0x07080a, transparent: true, opacity: 0, depthWrite: false, fog: false }));
  veil.visible = false;
  S.three.scene.add(veil);
}

/** The Armoury's gun, hung before the camera by its middle, as far away as its length needs. */
function showGun() {
  const key = `${gunId}|${Weapons.lookKey(gunLook)}`;
  let g = guns.get(key);
  if (!g) {
    const gun = Weapons.display(gunId, gunLook);
    // On a pistol a suppressor nearly doubles the length. Frame the actual
    // build so the muzzle and extended magazine stay clear of the panels.
    const pistol = Config.WEAPONS[gunId].pistol;
    let frame = pistol ? null : frames.get(gunId);
    if (!frame) {
      const box = new THREE.Box3().setFromObject(pistol ? gun : Weapons.display(gunId));
      frame = { centre: box.getCenter(new THREE.Vector3()), length: box.max.z - box.min.z, height: box.max.y - box.min.y };
      if (!pistol) frames.set(gunId, frame);
    }
    g = new THREE.Group();
    g.userData.frame = frame;
    gun.position.copy(frame.centre).negate();
    g.add(gun);
    S.three.scene.add(g);
    guns.set(key, g);
  }
  if (shownGun && shownGun !== g) shownGun.visible = false;
  shownGun = g;
}

/** The loadout screen's operator, carrying `id` in the skin it wears (rebuilt when either changes). */
function showModel(id) {
  const look = Armoury.look(id, kind === 'mp'), key = `${id}|${Weapons.lookKey(look)}`;
  if (model && modelGun === key) return;
  if (model) Characters.dispose(model);
  model = Characters.create('A', id, 0, look);
  modelGun = key;
  S.three.scene.add(model);
}

/** Screens with one operator in the middle. */
const posed = () => kind === 'mp' || kind === 'ar' || kind === 'gg';
/** Screens in the menu's own room. */
const inHangar = () => kind === 'home' || kind === 'gun';

/** Screens with one gun hanging in the middle. */
const hung = () => kind === 'gun' || kind === 'edit';

/**
 * Where the hanging gun's camera is, how far it is turned, and how dark the sheet behind the gun gets. On the Edit screen
 * it is the operator's camera, standing still: nothing of the map is between it and the operator.
 */
function gunSpot() {
  if (kind !== 'edit') return { ...GUN_SPOT, yaw: 0, dark: 0.58 };
  const p = spot(), turn = p.turn || 0, y = (p.y || 0) + 1.3;
  const cam = _pos.set(0, 0, 4.8).applyAxisAngle(UP, turn), look = _look.set(0, 0, 0);
  return { cam: [p.x + cam.x, y, p.z + cam.z], look: [p.x + look.x, y - 0.12, p.z + look.z], fov: GUN_SPOT.fov, width: 0.42, yaw: turn, dark: 0.88 };
}

/** Pick the backdrop ('home' | 'mp' | 'zm' | 'ar' | 'gg' | 'gun'); the camera glides there. */
export function setBackdrop(next) {
  kind = next;
  syncBackdrop();
}

/** The gun the Armoury shows, and its look. */
export function setBackdropGun(gun, look) {
  if (gun !== gunId) turned = 0;
  gunId = gun; gunLook = look;
  syncBackdrop();
}
/** The next menuCamera starts at its place instead of gliding there. */
export function cutCamera() { camReady = false; }
export function turnGun(radians) { turned += radians; }

/** The map the loadout screen and the zombies briefing show. */
export function setBackdropMap(id) {
  if (id === backdropMap) return;
  backdropMap = id;
  syncBackdrop();
}

/** Run fn with map `id` showing and nothing of the menu's on it (a picture is taken), then put everything back. */
export function onEmptyMap(id, fn) {
  menuOperators.forEach((o) => { o.visible = false; });
  if (model) model.visible = false;
  if (shownGun) shownGun.visible = false;
  if (veil) veil.visible = false;
  World.useMap(id);
  try { return fn(); } finally { syncBackdrop(); }
}

/** The menu's screens show, the loadout screen over a running match too (menu.js setRespawnLobby). */
const onMenu = () => S.game.phase === 'menu' || S.game.lobby;

/** Another map stands behind the menu: the camera cuts there, and the picture fades in. */
function changeMap(id) {
  World.useMap(id);
  cutCamera();
  S.three.renderer.domElement.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease-out' });
}

/** Whether the loadout screen's or the briefing's own map can show (a match keeps its map). */
const mapReady = () => S.game.lobby || (!!backdropMap && World.built(backdropMap));

/** Show what the current backdrop needs (nothing of it in a match). */
export function syncBackdrop() {
  const menu = onMenu();
  onSite = !inHangar() && mapReady();
  if (menu && !S.game.lobby) {
    const id = onSite ? backdropMap : MENU_MAP;
    if (id !== World.mapId()) changeMap(id);
    const sub = document.getElementById('brand-map');
    if (sub) sub.textContent = inHangar() || !backdropMap ? '' : mapFor(backdropMap).NAME;
  }
  menuOperators.forEach((o) => { o.visible = menu && (kind === 'home' || (kind === 'zm' && !onSite)); });
  const hanging = menu && hung();
  if (hanging) { makeVeil(); if (gunId) showGun(); }
  if (shownGun) shownGun.visible = hanging && !!gunId;
  if (veil && veil.visible !== hanging) { veil.visible = hanging; veil.material.opacity = 0; }
  if (menu && posed()) showModel(kind === 'ar' ? ARENA.guns[0] : kind === 'gg' ? 'm9' : Loadouts.current().primary);
  if (model) {
    model.visible = menu && posed();
    const p = spot();
    model.position.set(p.x, p.y || 0, p.z);
  }
  if (!(menu && kind === 'zm' && onSite) && !Zombies.active()) Zombies.showcase(null);
  if (inMatch() && !S.game.lobby) {
    // Straight to the match's exposure and field of view (the menu's lens is narrower)
    const camera = S.three.camera;
    S.three.renderer.toneMappingExposure = 1;
    camera.fov = Config.settings.fov; camera.updateProjectionMatrix();
  }
}

/** Where the camera wants to be for the current backdrop at time t (seconds). */
function cameraTarget(t) {
  const menu = onMenu();
  if (menu && posed()) {
    // In front of the operator, a little to its left, drifting slowly
    const s = Math.sin(t * 0.25), p = spot(), y = p.y || 0;
    _pos.set(-0.6 + s * 0.2, y + 1.3 + Math.sin(t * 0.19) * 0.03, 4.8);
    _look.set(-0.1, y + 0.95, -0.4);
    for (const v of [_pos, _look]) { v.applyAxisAngle(UP, p.turn || 0); v.x += p.x; v.z += p.z; }
    wantFov = 38;
  } else if (menu && kind === 'zm' && onSite) {
    const z = zmSpot();
    _pos.set(z.cam[0] + Math.sin(t * 0.2) * 0.3, z.cam[1], z.cam[2] + Math.sin(t * 0.2) * 0.3);
    _look.set(...z.look);
    wantFov = 42;
  } else if (menu && hung()) {
    const g = gunSpot();
    _pos.set(...g.cam); _look.set(...g.look);
    wantFov = g.fov;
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
  if (S.game.phase === 'menu' && !onSite && !inHangar() && mapReady()) syncBackdrop();   // (its map got ready while it waited in the hangar)
  cameraTarget(t);
  const zm = S.game.phase === 'menu' && kind === 'zm' && onSite, exposure = zm ? ZM_EXPOSURE : 1;
  if (!camReady) { camPos.copy(_pos); camLook.copy(_look); camFov = wantFov; camReady = true; renderer.toneMappingExposure = exposure; }
  const k = 1 - Math.exp(-dt * 2.4);
  camPos.lerp(_pos, k); camLook.lerp(_look, k);
  camFov += (wantFov - camFov) * k;
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  if (Math.abs(camera.fov - camFov) > 0.01) { camera.fov = camFov; camera.updateProjectionMatrix(); }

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
    model.rotation.y = spot().yaw + (spot().turn || 0) + Math.sin(t * 0.21) * 0.06;
  }
  if (veil?.visible) {
    const { cam, look, dark } = gunSpot();
    _pos.set(...cam); _look.set(...look).sub(_pos).normalize();
    veil.position.copy(_pos).addScaledVector(_look, 4.2);   // (behind the longest gun, before everything in the room)
    veil.lookAt(_pos);
    veil.material.opacity += (dark - veil.material.opacity) * k;
  }
  if (shownGun?.visible) {
    // Side on, the muzzle to the right; where it hangs depends only on gunSpot(), so it stays put while the camera glides
    turned *= Math.exp(-dt * (Math.abs(turned) > Math.PI ? 1 : 0.35));
    const { cam, look, fov, width, yaw } = gunSpot();
    const { length, height } = shownGun.userData.frame;
    const viewHeight = Math.max(length / (width * camera.aspect), height / 0.72);
    const away = viewHeight / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)));
    _pos.set(...cam); _look.set(...look).sub(_pos).normalize();
    shownGun.position.copy(_pos).addScaledVector(_look, away);
    shownGun.rotation.set(0.1, -Math.PI / 2 + 0.2 + Math.sin(t * 0.4) * 0.3 + turned, 0);
    if (yaw) shownGun.quaternion.premultiply(_turn.setFromAxisAngle(UP, yaw));   // (side on to a camera that is turned itself)
  }
  if (zm) {
    Zombies.showcase(zmSpot().poses.map(([x, z, tier, y = 0], i) => ({
      x, y, z, tier, speed: 0.15, phase: t * (1.3 + i * 0.17) + i * 1.7,
      yaw: Math.atan2(-(camPos.x - x), -(camPos.z - z)) + Math.sin(t * 0.3 + i) * 0.3
    })));
  }
}
