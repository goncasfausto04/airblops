/* ==========================================================================
 * Player — the local player: movement, camera and gunplay
 * --------------------------------------------------------------------------
 * State lives in S.player (see createState for every field). Each frame:
 *   updateMovement   WASD, sprint, crouch/slide, prone, jump, collisions, step smoothing
 *   updateWeapon     cooldowns, ADS blend, auto-fire, reloads, bolt/pump cycles,
 *                    knife timing, grenade throw, breath hold
 *   updateCamera     eye height, bob, recoil, scope sway, shake, FOV
 *   updateFeedback   crosshair, scope overlay, reload progress, viewmodel
 *
 * Zombies mode (zombies/index.js drives it): guns carry a reserve
 * (slot.reserve; multiplayer slots have none and reload forever), may be
 * overhauled (slot.up: double damage, a bigger magazine in slot.size), perks
 * live in P.perks, and P.down is the downed state (crawl, pistol only). Bullets
 * and the knife also hit zombies (Zombies.raycast / meleeTarget).
 *
 * Gun game: one gun in slot 1 (none on the last step) and the knife; match/gungame.js says which.
 *
 * API
 *   reset(), loadout(l), chooseLoadout(l) (in a match: equipped at the next spawn; core/loadouts.js),
 *   switchSlot(n), cycleSlot(dir), toggleProne(), spawnAt(spawn), update(dt)
 *   startReload(), throwGrenade() (the lethal one), throwTactical(), blind(seconds) (a flash grenade; 0 clears it), stun(seconds) (a stun grenade; the same), inspect(), quickKnife(), ninja() (free-for-all cheat: shuriken in slot 4)
 *   setGod(on), setNoclip(on), setInfiniteAmmo(on), adminGive(id, up)
 *                               admin panel (testing); each marks the match P.cheated
 *   Lean: Q / E held (read here through Input); P.leanAmt is what the walls allowed
 *   look(dx, dy), setAds(on), setFiring(on), stopActions()
 *   setDriving(on)              at the bomb car's controls (match/bomb-car.js): P.driving, the soldier stands
 *                               still in the stance he had, and the camera and HUD are the car's
 *   currentWeapon(), currentSlot(), slotSize(slot)
 *   perkOf(what)                a number a perk changes, for the perk we have (PERK_NUMBERS)
 *   hasPerk(id)                 the loadout's perk (free-for-all only: elsewhere P.loadout is null, so there is none)
 *   Zombies: setupZombies(), giveWeapon(id, up), removeWeapon(n), findWeapon(id), ownedWeapons(),
 *            ammoFull(slot), fillAmmo(slot), refillAmmo(), setDowned(on), fullSize(id, up),
 *            dropWeapon() -> the slot let go | null, slotFor(id) -> where a gun would go,
 *            takeWeapon(slot) -> the slot it replaced | null
 *   Gun game: setupGunGame(gunId), setStepGun(gunId) (does nothing if it is the gun already there)
 *   pickSlot(pos)              the weapon under number `pos`: P.order says which slot each number holds
 *   placeWeapon(pos)           puts the weapon in hand under it, swapping the two (zombies only)
 * ========================================================================== */
import * as THREE from 'three';
import { Sfx } from '../audio/sfx.js';
import { Bots } from '../bots/bots.js';
import { BotSync } from '../bots/sync.js';
import { Config } from '../core/config.js';
import { Input } from '../core/input.js';
import { Keybinds } from '../core/keybinds.js';
import { GRENADES, bodyOf, copyLoadout, countOf, perkNumber, sameLoadout } from '../core/loadouts.js';
import { S, isLive } from '../core/state.js';
import { U } from '../core/utils.js';
import { Effects } from '../effects/effects.js';
import { ARENA } from '../match/arena-rules.js';
import { Armoury } from '../match/armoury.js';
import { BombCar } from '../match/bomb-car.js';
import { whiteness } from '../match/flash-rules.js';
import { STUN, daze, slowed } from '../match/stun-rules.js';
import { GUNGAME } from '../match/gungame-rules.js';
import { Match } from '../match/match.js';
import { Net } from '../net/net.js';
import { UI } from '../ui/index.js';
import { World } from '../world/index.js';
import { Zombies } from '../zombies/index.js';
import { placesFor } from '../zombies/places/index.js';
import { Spectate } from '../zombies/spectate.js';
import { OVERHAUL, ZM, maxReserve, zombieDamage } from '../zombies/rules.js';
import { Weapons } from '../weapons/index.js';
import { Viewmodel } from './viewmodel.js';

const PH = Config.PHYS;
/** How far the upper body tips when leaning fully (radians); the camera rolls 60% of it. */
const LEAN_ANGLE = 0.42;
const raycaster = new THREE.Raycaster();
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _mz = new THREE.Vector3();
const _fwd = new THREE.Vector3(), _right = new THREE.Vector3(), _wish = new THREE.Vector3(), _dir = new THREE.Vector3();
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _up = new THREE.Vector3(0, 1, 0);
const THROW_TIME = 0.52;
/** The deepest drop taken as a step, not a fall (the maps' stairs are about 26 cm a step, the A350's wing up to 23). */
const MK2_GLOW = 0xc59bff;   // an overhauled gun's tracers and the light of its shots
const STEP_DOWN = 0.3;
const slide = { vel: null, dt: 0, rails: new Map() };   // for World.resolveMovement: the thin rails we just came down on

function createState() {
  return {
    // identity
    name: Config.profile.name, team: 'A',
    // free-for-all: the loadout in use and the one the next spawn brings, copies of our own (core/loadouts.js); null in the other modes
    loadout: null, nextLoadout: null,
    // body
    pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, smoothY: 0,
    hp: 100, maxHp: 100, lastDamageAt: -10, dead: false, respawnTimer: 0, killer: null,
    grounded: true, crouching: false, crouchAmt: 0, prone: false, wantProne: false, proneAmt: 0, sprinting: false,
    sliding: false, slideTimer: 0, slideDir: new THREE.Vector3(), slideSpeed: 0, crouchHeld: false, sprintHeld: false, jumpHeld: false,
    // inventory
    slots: { 1: null, 2: null, 3: null, 4: null }, order: [1, 2, 3, 4], activeSlot: 1, lastSlot: 2,
    lethal: 'frag', grenades: 2, maxGrenades: 2, tactical: 'flash', tacticals: 0, maxTacticals: 0,   // the two grenades (ids of GRENADES) and how many are left
    // weapon state (read by Viewmodel)
    ads: false, adsProgress: 0, firing: false, fireCooldown: 0, lastShotT: -9,
    reloading: false, reloadTimer: 0, reloadDuration: 1, reloadEmpty: false, reloadFlags: {},
    shellPhase: null, shellTimer: 0, shellDur: 0.5, shellWasEmpty: false,
    action: null, actionT: 0, actionDur: 1, actionFlags: {},
    drawTimer: 0, drawDur: 0.38, inspectTimer: 0, meleeTimer: 0, meleeDur: 0.42, meleeHeavy: false, meleePending: -1,
    knifeBack: null,   // quick knife (F): { slot, swung, wait } — swing, then back to that gun
    throwT: 0, throwKind: 'frag', nadeSpawned: false, starT: 0, slideKick: 0, slideLocked: false, breath: 4, breathOut: 0,
    blindT: 0,   // seconds of a flash grenade's blinding left
    stunT: 0, dazed: 0,   // seconds of a stun grenade's daze left, and how strong it is now (0..1)
    // camera feel
    recoilPitch: 0, recoilYaw: 0, punchPitch: 0, punchYaw: 0, roll: 0, bobPhase: 0, stepCount: 0, landDip: 0, swayX: 0, swayY: 0,
    // scoring & streak rewards
    kills: 0, deaths: 0, streak: 0, bestStreak: 0, score: 0, shotsFired: 0, shotsHit: 0, headshots: 0,
    uavUntil: 0, overdriveUntil: 0, airstrikeReady: false, carReady: false, carUntil: 0, driving: false,
    // zombies mode
    perks: new Set(), down: false,
    // gun game: { place, kills } on the list of guns (match/gungame.js); null in the other modes
    gg: null,
    // arena 1v1: the countdown (no moving) and whenever a round isn't on (no shooting)
    frozen: false, ceasefire: false,
    // lean (Q / E): input -1..1 smoothed, and the part the walls allow (sent to the other players)
    lean: 0, leanAmt: 0,
    // admin panel (testing): god mode, noclip, infinite ammo; `cheated` keeps a zombies run out of the records
    god: false, noclip: false, infAmmo: false, cheated: false
  };
}
const P = Object.assign(S.player, createState());

const hasPerk = (id) => P.loadout?.perk === id;
const perkOf = (what) => perkNumber(P.loadout?.perk, what);
const currentSlot = () => P.slots[P.activeSlot];
const currentWeapon = () => { const s = currentSlot(); return s ? s.wep || Config.WEAPONS[s.id] : Config.WEAPONS.m4a1; };
const overdrive = () => S.game.clock < P.overdriveUntil;
/** Magazine size of a slot (an overhauled gun holds more). */
const slotSize = (slot) => slot.size || (slot.wep || Config.WEAPONS[slot.id]).magSize;
const zombies = () => S.game.mode === 'ZM' && Zombies.active();
const camera = () => S.three.camera;

/** Reset per-match statistics and transient state. */
function reset() {
  Object.assign(P, {
    kills: 0, deaths: 0, streak: 0, bestStreak: 0, score: 0, shotsFired: 0, shotsHit: 0, headshots: 0,
    uavUntil: 0, overdriveUntil: 0, airstrikeReady: false, carReady: false, carUntil: 0, driving: false, dead: false, firing: false, ads: false, adsProgress: 0,
    crouching: false, prone: false, wantProne: false, sliding: false, team: 'A', nextLoadout: null, down: false,
    lean: 0, leanAmt: 0, god: false, noclip: false, infAmmo: false, cheated: false, frozen: false, ceasefire: false
  });
  blind(0); stun(0);
  P.perks.clear();
  P.slots[4] = null;
  P.order = [1, 2, 3, 4];
  P.vel.set(0, 0, 0);
}

/**
 * A loadout's gun for its slot. In free-for-all it carries the Armoury's attachments: `wep` is the numbers they give
 * (Weapons.stats; currentWeapon() reads it) and `look` how it is built. Elsewhere guns are as they came.
 */
function armed(id) {
  const look = S.game.mode === 'FFA' ? Armoury.look(id, true) : null;
  const wep = look ? Weapons.stats(id, look) : Config.WEAPONS[id];
  return look ? { id, mag: wep.magSize, wep, look } : { id, mag: wep.magSize };
}

/** The grenades taken along: ids of GRENADES, and how many of each. */
function carry(lethal, n, tactical = 'flash', m = 0) {
  P.lethal = lethal; P.maxGrenades = P.grenades = n;
  P.tactical = tactical; P.maxTacticals = P.tacticals = m;
}

/** Equip a loadout: health, weapons, grenades, viewmodel. */
function loadout(l) {
  P.loadout = copyLoadout(l);
  P.maxHp = bodyOf(l).hp; P.hp = P.maxHp;
  P.slots[1] = armed(l.primary);
  P.slots[2] = armed(l.secondary);
  P.slots[3] = { id: 'm9', mag: 0 };
  P.activeSlot = 1; P.lastSlot = 2;
  carry(l.lethal, countOf(l, l.lethal), l.tactical, countOf(l, l.tactical));
  equipCurrent();
}

/** Pick a loadout during a match. It is not equipped on the spot: the next spawn brings it (spawnAt), the one in use too if it was edited. */
function chooseLoadout(l) {
  P.nextLoadout = sameLoadout(l, P.loadout) ? null : copyLoadout(l);
}

function equipCurrent() {
  stopActions();
  const slot = currentSlot();
  // (an overhauled gun keeps the skin it had, with the Mk II engraving over it)
  Viewmodel.equip(slot.id, slot.look || (slot.up ? { ...Armoury.look(slot.id), mk2: true } : undefined));
  P.drawDur = perkOf('draw');
  P.drawTimer = P.drawDur;
  P.adsProgress = 0;
  P.slideLocked = !!((currentWeapon().pistol || currentWeapon().boltTravel) && slot.mag === 0);
}

function switchSlot(n) {
  if (!P.slots[n] || P.activeSlot === n || P.dead || P.down) return;
  P.knifeBack = null;
  P.lastSlot = P.activeSlot;
  P.activeSlot = n;
  Sfx.play('switch');
  equipCurrent();
}

/** Next (dir 1) or previous (dir -1) weapon that is there (mouse wheel). */
function cycleSlot(dir) {
  const order = P.order.filter((n) => P.slots[n]);
  const i = order.indexOf(P.activeSlot);
  if (order.length > 1) switchSlot(order[(i + dir + order.length) % order.length]);
}

const pickSlot = (pos) => switchSlot(P.order[pos - 1]);

/** Put the weapon in hand under number `pos`; what was there takes its old number. */
function placeWeapon(pos) {
  const to = pos - 1, from = P.order.indexOf(P.activeSlot);
  if (P.knifeBack || (pos === 4 && !P.slots[4])) return false;   // (a quick stab: the knife is only passing through)
  [P.order[from], P.order[to]] = [P.order[to], P.order[from]];
  return true;
}

/** Cancel reloads, bolt/pump cycles, knife swings and inspects. */
function stopActions() {
  P.reloading = false; P.shellPhase = null; P.reloadFlags = {};
  P.action = null; P.inspectTimer = 0; P.meleeTimer = 0; P.meleePending = -1;
}

/** The bomb car's controls taken or put down: no shot, aim or stab goes on meanwhile (a reload does). */
function setDriving(on) {
  P.driving = on; P.firing = false; P.ads = false;
  if (!on) return;
  P.adsProgress = 0; P.sliding = false; P.inspectTimer = 0; P.meleeTimer = 0; P.meleePending = -1;
  if (P.knifeBack) P.knifeBack.swung = true;   // (back to the gun without the stab)
}

/** Place the player at a spawn with full health and ammo. */
function spawnAt(sp) {
  if (P.nextLoadout) { const next = P.nextLoadout; P.nextLoadout = null; loadout(next); }
  else if (S.game.mode === 'FFA') [1, 2].forEach((n) => { if (P.slots[n]) P.slots[n] = armed(P.slots[n].id); });   // the Armoury may have changed
  P.pos.set(sp.x, sp.y ?? 0.05, sp.z); P.vel.set(0, 0, 0); P.smoothY = P.pos.y;
  P.yaw = sp.yaw ?? 0; P.pitch = 0;
  P.hp = P.maxHp; P.dead = false; P.grenades = P.maxGrenades; P.tacticals = P.maxTacticals;
  blind(0); stun(0);
  P.recoilPitch = P.recoilYaw = P.punchPitch = P.punchYaw = 0;
  // Nothing in progress at the moment of death carries over: no grenade leaving the hand at the
  // spawn, no slide in the old direction, no crouch or lean, no pending return from a quick knife
  Object.assign(P, {
    throwT: 0, nadeSpawned: false, sliding: false, slideTimer: 0, crouching: false, crouchAmt: 0, prone: false, wantProne: false, proneAmt: 0,
    grounded: true, sprinting: false, sprintHeld: false, crouchHeld: false, bobPhase: 0, stepCount: 0, swayX: 0, swayY: 0, roll: 0,
    lean: 0, leanAmt: 0, landDip: 0, knifeBack: null
  });
  [1, 2].forEach((s) => { if (P.slots[s]) P.slots[s].mag = slotSize(P.slots[s]); });
  P.activeSlot = [4, 1, 2, 3].find((n) => P.slots[n]);   // (gun game's last step has only the knife)
  P.killer = null;
  equipCurrent();
  Viewmodel.setVisible(true);
}

// ------------------------------------------------------------------
// Zombies inventory
// ------------------------------------------------------------------
const fullSize = (id, up) => Math.round(Config.WEAPONS[id].magSize * (up ? OVERHAUL.mag : 1));
function zombieSlot(id, up = false) {
  const wep = Config.WEAPONS[id], size = fullSize(id, up);
  return { id, mag: size, size, reserve: maxReserve(wep, up), up };
}

/** Start of a zombies game (or back after bleeding out): a pistol and the knife, no perks. */
function setupZombies() {
  P.loadout = P.nextLoadout = null;
  P.perks.clear(); P.down = false;
  P.maxHp = ZM.playerHp; P.hp = P.maxHp;
  P.slots[1] = zombieSlot('usp'); P.slots[2] = null; P.slots[3] = { id: 'm9', mag: 0 };
  P.activeSlot = 1; P.lastSlot = 3;
  carry('frag', ZM.maxGrenades); P.grenades = ZM.grenades;
  equipCurrent();
}

/** Arena 1v1: the round's gun, the knife and the grenades, the same for both players; no loadout, so no perk. */
function setupArena(gunId) {
  P.loadout = P.nextLoadout = null;
  P.maxHp = ARENA.hp; P.hp = P.maxHp;
  P.slots[1] = { id: gunId, mag: Config.WEAPONS[gunId].magSize }; P.slots[2] = null; P.slots[3] = { id: 'm9', mag: 0 }; P.slots[4] = null;
  P.activeSlot = 1; P.lastSlot = 3;
  carry('frag', ARENA.grenades, 'flash', ARENA.flashes);
  equipCurrent();
}

/** Gun game: the step's gun and the knife (only the knife on the last step); no loadout, no grenades. */
function setupGunGame(gunId) {
  P.loadout = P.nextLoadout = null;
  P.maxHp = GUNGAME.hp; P.hp = P.maxHp;
  carry('frag', 0);
  P.slots[4] = null;
  putStepGun(gunId);
  equipCurrent();
}

/** Pistols go in slot 1 too: there is never another gun. */
function putStepGun(id) {
  const knife = Config.WEAPONS[id].isMelee;
  P.slots[1] = knife ? null : { id, mag: Config.WEAPONS[id].magSize };
  P.slots[2] = null; P.slots[3] = { id: 'm9', mag: 0 };
  P.activeSlot = knife ? 3 : 1; P.lastSlot = 3;
}

/**
 * Gun game, every frame: this is the gun to have. A new one is in hand at once, full, whatever the
 * old one was doing. A held trigger or aim carries on with it, as with any switch. Never call
 * it from inside a shot (fire() goes on using its gun after the kill).
 */
function setStepGun(id) {
  if ((P.slots[1]?.id ?? 'm9') === id) return;
  putStepGun(id);
  P.knifeBack = null;
  P.fireCooldown = 0;
  if (P.dead) return;   // (spawnAt takes it out)
  if (currentWeapon().isMelee) P.ads = false;
  Sfx.play('switch');
  equipCurrent();
}

const findWeapon = (id) => [1, 2].map((n) => P.slots[n]).find((s) => s && s.id === id) || null;
const ownedWeapons = () => [1, 2].map((n) => P.slots[n]?.id).filter(Boolean);
const ammoFull = (slot) => slot.reserve >= maxReserve(Config.WEAPONS[slot.id], slot.up) && slot.mag >= slotSize(slot);
function fillAmmo(slot) { slot.reserve = maxReserve(Config.WEAPONS[slot.id], slot.up); slot.mag = slotSize(slot); }

/** Max Ammo: every gun's reserve full, and the grenades. */
function refillAmmo() {
  [1, 2].forEach((n) => { const s = P.slots[n]; if (s && s.reserve !== undefined) s.reserve = maxReserve(Config.WEAPONS[s.id], s.up); });
  P.grenades = P.maxGrenades;
}

/** Where a gun goes: the same gun's slot if carried, else a free one, else the gun in hand's. */
const slotFor = (id) => [1, 2].find((k) => P.slots[k]?.id === id)
  || (!P.slots[1] ? 1 : !P.slots[2] ? 2 : P.activeSlot <= 2 ? P.activeSlot : P.lastSlot <= 2 ? P.lastSlot : 1);

/** A bought gun: full, in its slot (slotFor) and in hand. */
function giveWeapon(id, up = false) { takeWeapon(zombieSlot(id, up)); }

/** A gun as it is (`slot`: its rounds, reserve and overhaul), in hand at once. Returns the one it replaced. */
function takeWeapon(slot) {
  const n = slotFor(slot.id), old = P.slots[n];
  P.knifeBack = null;
  P.slots[n] = slot;
  if (P.activeSlot !== n) P.lastSlot = P.activeSlot;
  P.activeSlot = n;
  Sfx.play('switch');
  equipCurrent();
  return old;
}

/** Let go of the gun in hand; null when there is none, or the hands are busy. */
function dropWeapon() {
  const slot = currentSlot(), wep = currentWeapon();
  if (P.dead || P.down || P.throwT > 0 || P.knifeBack || !slot || wep.isMelee || wep.thrown) return null;
  P.firing = P.ads = false;
  removeWeapon(P.activeSlot);
  return slot;
}

/** Hand a gun over (to the overhaul bench). */
function removeWeapon(n) {
  P.slots[n] = null;
  const next = [1, 2, 3, 4].find((k) => P.slots[k]);
  P.activeSlot = next; P.lastSlot = next;
  equipCurrent();
}

/** Downed: crawl with a pistol (or whatever gun there is). */
function setDowned(on) {
  P.down = on;
  P.wantProne = false;
  stopActions();
  Object.assign(P, { ads: false, sprinting: false, sliding: false, throwT: 0, meleeTimer: 0, firing: false });
  if (!on) return;
  const pistol = [1, 2].find((n) => P.slots[n] && Config.WEAPONS[P.slots[n].id].pistol);
  const gun = pistol || [1, 2].find((n) => P.slots[n]);
  if (gun && gun !== P.activeSlot) { P.lastSlot = P.activeSlot; P.activeSlot = gun; equipCurrent(); }
}

// ------------------------------------------------------------------
// Input actions
// ------------------------------------------------------------------
function look(dx, dy) {
  const fovK = camera().fov / Math.max(40, Config.settings.fov);   // slower when zoomed in
  const sens = 0.0021 * Config.settings.sensitivity * fovK * slowed(P.dazed, STUN.turn);
  P.yaw -= dx * sens;
  P.pitch = U.clamp(P.pitch - dy * sens * (Config.settings.invertY ? -1 : 1), -1.45, 1.45);
  P.swayX = U.clamp(P.swayX - dx * sens * 0.13, -0.035, 0.035);
  P.swayY = U.clamp(P.swayY + dy * sens * 0.13, -0.035, 0.035);
}
/** Right mouse button: aim, or a heavy stab when holding the knife. */
function setAds(on) {
  if (currentWeapon().isMelee) { if (on) melee(true); P.ads = false; return; }
  if (currentWeapon().thrown) { P.ads = false; return; }
  P.ads = on;
}
function setFiring(on) { P.firing = on; if (on) fire(); }
function inspect() {
  if (currentWeapon().isMelee && P.meleeTimer <= 0) { P.inspectTimer = 1.2; Sfx.play('knife_inspect'); }
}
/** F: a quick stab, then straight back to the gun (as in the genre). */
function quickKnife() {
  if (P.down || P.dead || P.ceasefire || P.throwT > 0) return;
  if (currentWeapon().isMelee) { melee(false); return; }
  const prev = P.activeSlot;
  switchSlot(3);
  if (P.activeSlot !== 3) return;
  P.lastSlot = prev;
  P.fireCooldown = 0;   // the gun's cooldown (an AWP bolt, a shotgun pump) must not swallow the stab
  P.knifeBack = { slot: prev, swung: false, wait: 0.06 };   // updateWeapon swings once the knife is up
}

function startReload() {
  if (P.dead || P.reloading || P.action) return;
  const slot = currentSlot(), wep = currentWeapon();
  if (wep.isMelee || wep.thrown || slot.mag >= slotSize(slot) || slot.reserve === 0) return;
  P.inspectTimer = 0;
  const mult = perkOf('reload') * (overdrive() ? 0.78 : 1) * (P.perks.has('hands') ? 0.5 : 1);
  P.reloading = true; P.reloadFlags = {}; P.reloadEmpty = slot.mag === 0;
  if (wep.shellReload) {
    P.shellPhase = 'start'; P.shellTimer = 0.24; P.shellDur = wep.reloadTime * mult; P.shellWasEmpty = slot.mag === 0;
  } else {
    P.reloadDuration = (P.reloadEmpty ? wep.reloadEmptyTime : wep.reloadTime) * mult;
    P.reloadTimer = P.reloadDuration;
  }
}

/** Hitboxes of everything the player may shoot (enemy bots, remote players, their bomb cars). */
function hitTargets() {
  const list = [];
  Bots.list.forEach((b) => { if (!b.dead) list.push(...b.hitMeshes); });
  if (S.game.mode !== 'ZM') Net.peers.forEach((p) => { if (!p.dead && p.group.visible) list.push(...p.hitMeshes); });
  BombCar.others().forEach((c) => list.push(...c.hitMeshes));
  return list;
}

/** Current bullet spread (radians) from weapon, ADS, movement and stance. */
function currentSpread(wep) {
  const speed = Math.hypot(P.vel.x, P.vel.z);
  let spread = U.lerp(wep.spreadHip, wep.spreadAds, P.adsProgress);
  spread += wep.spreadMove * Math.min(1, speed / 6.5) * (1 - P.adsProgress * 0.6);
  if (!P.grounded) spread += 0.035;
  if (P.crouching) spread *= 0.8;
  if ((wep.isSniper || wep.sniperHip) && P.adsProgress < 0.9) spread = Math.max(spread, wep.spreadHip * (1 - P.adsProgress * 0.5));
  return spread;
}

/** One shot (or knife swing / star). `carry`: seconds the shot is late by (auto fire), taken off the cooldown. */
function fire(carry = 0) {
  if (P.dead || P.ceasefire || !isLive() || P.drawTimer > 0.1 || P.throwT > 0) return;
  const slot = currentSlot(), wep = currentWeapon();
  if (wep.thrown) { throwStar(wep); return; }
  if (wep.isMelee) { melee(false); return; }
  if (P.reloading) {
    // Shotguns can interrupt a shell reload to fire
    if (wep.shellReload && slot.mag > 0) { P.shellPhase = 'end'; P.shellTimer = 0.18; P.shellWasEmpty = false; }
    return;
  }
  if (P.action || P.fireCooldown > 0) return;
  if (slot.mag <= 0) { Sfx.play('dry', { kind: wep.audio }); P.fireCooldown = 0.25; startReload(); return; }

  if (!P.infAmmo) slot.mag--;
  P.shotsFired++;
  P.lastShotT = U.now();
  P.fireCooldown = Math.max(0, wep.fireRate * (overdrive() ? 0.86 : 1) * (P.perks.has('twin') ? 0.75 : 1) - carry);
  P.inspectTimer = 0;
  P.sprinting = false;

  const cam = camera();
  cam.updateMatrixWorld();
  const muzzle = Viewmodel.muzzleWorld(cam, _mz);
  const hits = traceShots(wep, cam, muzzle, slot);
  if (hits.size) P.shotsHit++;
  applyHits(wep, hits);

  // Sound, alerting bots, flash and recoil
  Sfx.play('shot', { ...World.shotSpace(cam.position), kind: wep.audio, suppressed: !!wep.suppressed, important: true });
  if (wep.energy) Effects.lightFlash(muzzle, 2.4, slot.up ? MK2_GLOW : 0x74ff7c);
  else if (!wep.suppressed) {
    Effects.lightFlash(muzzle, wep.pellets ? 3 : 2.2, slot.up ? MK2_GLOW : undefined);
    Bots.hearNoise(P.pos, wep.isSniper || wep.sniperHip || wep.pellets ? 55 : 42);
  }
  if (wep.suppressed) Bots.hearNoise(P.pos, 9);
  const kick = wep.recoilKick * (1 - P.adsProgress * 0.28) * (P.crouching ? 0.85 : 1);
  P.recoilPitch += kick * 0.7;                                 // recovers by itself
  P.pitch = U.clamp(P.pitch + kick * 0.38, -1.45, 1.45);       // permanent climb the player pulls down
  P.recoilYaw += (Math.random() - 0.45) * wep.recoilSide * 2;
  Viewmodel.fire(wep);
  if (wep.pistol || wep.boltTravel) { P.slideKick = 1; if (slot.mag === 0) P.slideLocked = true; }

  // Bolt / pump cycle after the shot; auto-reload when empty
  if (wep.boltAction) startAction('bolt', perkOf('bolt'));
  else if (wep.pumpAction) startAction('pump', 0.56);
  if (slot.mag === 0 && !wep.boltAction && !wep.pumpAction) {
    setTimeout(() => { if (isLive() && currentSlot() === slot && slot.mag === 0) startReload(); }, 260);
  }
}

/**
 * Ray-trace every pellet. Returns Map(owner -> { dmg, head, peer, zombie, zone }) of characters hit.
 * An energy weapon (the Zephyr) draws an ion bolt instead of a tracer, and its burst where the bolt
 * lands hurts the zombies round it (Zombies.blast, not the one hit directly).
 */
function traceShots(wep, cam, muzzle, slot) {
  const targets = hitTargets();
  const hits = new Map();
  const zm = zombies(), dmgMult = slot.up ? OVERHAUL.damage : 1;
  const spread = currentSpread(wep);
  const pellets = wep.pellets || 1;
  let struck = false;   // the first actual strike, even if pellet zero missed
  for (let i = 0; i < pellets; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * spread;
    _dir.set(Math.cos(a) * r, Math.sin(a) * r, -1).normalize().applyQuaternion(cam.quaternion);
    const wall = World.raycast(cam.position, _dir, 220, true);
    const wallDist = wall ? wall.dist : 220;
    const wallPoint = wall ? wall.point.clone() : null, wallNormal = wall ? wall.normal.clone() : null, surface = wall ? wall.surface : null;
    raycaster.set(cam.position, _dir); raycaster.far = wallDist;
    const struckAll = targets.length ? raycaster.intersectObjects(targets, false) : [], hit = struckAll[0] || null;
    const zh = zm ? Zombies.raycast(cam.position, _dir, hit ? hit.distance : wallDist) : null;
    let end, strike;
    if (zh && wep.energy) end = zh.point;   // a bolt hurts when it gets there (boltLands)
    else if (zh) {
      const e = hits.get(zh.zombie) || { dmg: 0, head: false, zombie: true, zone: zh.zone };
      e.dmg += Config.damageAt(wep, zh.dist) * zombieDamage(wep, zh.zone) * dmgMult;
      if (zh.zone === 'head') { e.head = true; e.zone = 'head'; }
      hits.set(zh.zombie, e);
      end = zh.point;
      Effects.bodyHit(zh.point, _dir, zh.zone === 'head');
    } else if (hit?.object.userData.ownerCar) {
      const car = hit.object.userData.ownerCar, e = hits.get(car) || { dmg: 0, car: true };
      e.dmg += Config.damageAt(wep, hit.distance);
      hits.set(car, e);
      end = hit.point;
      strike = 'metal';
      Effects.impact(end, _v3.copy(_dir).negate(), 'metal', { decal: false });
    } else if (hit) {
      const owner = hit.object.userData.ownerBot || hit.object.userData.ownerPeer;
      let zone = hit.object.userData.hitZone;
      // a full-power round (limbMult) goes through an arm held in front of the chest: what lies behind it counts
      if (zone === 'limb' && wep.limbMult) {
        const own = (o) => (o.userData.ownerBot || o.userData.ownerPeer) === owner && o.userData.hitZone === 'body';
        if (struckAll.some((h) => own(h.object))) zone = 'body';
      }
      const mult = zone === 'head' ? wep.headMult : zone === 'limb' ? wep.limbMult ?? 0.8 : 1;
      const e = hits.get(owner) || { dmg: 0, head: false, peer: !!hit.object.userData.ownerPeer };
      e.dmg += Config.damageAt(wep, hit.distance) * mult;
      e.head = e.head || zone === 'head';
      hits.set(owner, e);
      end = hit.point;
      Effects.bodyHit(hit.point, _dir, zone === 'head');
    } else if (wallPoint) {
      end = wallPoint;
      if (!wep.energy) {
        strike = surface || 'concrete';
        Effects.impact(wallPoint, wallNormal, surface);
      }
    } else end = _v3.copy(cam.position).addScaledVector(_dir, 120);
    if (!struck && strike) {
      Sfx.play('impact', { pos: end, surface: strike, volume: 0.16, ricochet: strike === 'metal' });
      struck = true;
    }
    Effects.shatterAlong(cam.position, end);
    if (wep.energy) {
      // the burst a hand's breadth back along the shot, off the wall or out of the zombie
      const bolt = zm && (zh || wallPoint) ? {
        zombie: zh ? zh.zombie : null, zone: zh ? zh.zone : null, at: end.clone().addScaledVector(_dir, -0.15),
        dmg: zh ? Config.damageAt(wep, zh.dist) * zombieDamage(wep, zh.zone) * dmgMult : 0, mult: dmgMult
      } : null;
      Effects.ionBolt(muzzle, end, { up: slot.up, speed: wep.boltSpeed, onLand: bolt ? () => boltLands(wep, bolt) : null });
    } else if (i === 0 || (pellets > 1 && i % 3 === 0)) {
      Effects.tracer(muzzle, end, slot.up ? MK2_GLOW : wep.suppressed ? 0xc8d6e5 : 0xffd27a, { opacity: wep.suppressed && !slot.up ? 0.35 : 0.85, offset: 1.2 });
    }
    if (i === 0) Net.send({ type: 'shoot', fx: muzzle.x, fy: muzzle.y, fz: muzzle.z, tx: end.x, ty: end.y, tz: end.z, kind: wep.audio, sup: !!wep.suppressed });
  }
  return hits;
}

/**
 * A Zephyr bolt gets there: it hurts the zombie it was fired at (if that one's still standing), then
 * bursts, hurting the zombies round it, and the shooter too if they fired it too close.
 */
function boltLands(wep, b) {
  if (!zombies()) return;
  if (b.zombie && !b.zombie.dead) Zombies.damage(b.zombie, Math.round(b.dmg), b.zone);
  const s = wep.splash;
  if (!s) return;
  Zombies.blast(b.at, s.radius, s.damage * b.mult, b.zombie);
  const d = b.at.distanceTo(_v1.set(P.pos.x, P.pos.y + (P.prone ? PH.chestProne : 1), P.pos.z));
  if (s.selfDamage && d < s.selfRadius && !P.dead) Zombies.hurt(Math.round(s.selfDamage * (1 - d / s.selfRadius)), b.at);
}

function applyHits(wep, hits) {
  hits.forEach((e, owner) => {
    const dmg = Math.round(e.dmg);
    if (e.zombie) { Zombies.damage(owner, dmg, e.zone); return; }
    if (e.car) { BombCar.hit(owner, dmg); return; }
    if (e.peer) {
      UI.hitmarker(e.head, false); Sfx.play(e.head ? 'headshot' : 'hit');
      Net.send({ type: 'hit', to: owner.id, dmg, weaponName: wep.name, head: e.head });
      return;
    }
    // In a room the bots may run on another player's machine: then the kill is confirmed later (Match.onPlayerKill)
    const killed = BotSync.hit(owner, dmg, _dir.clone(), e.head ? 'head' : 'body', wep.name, P.pos);
    if (killed) Match.onPlayerKill(owner, wep.name, e.head);
    else { UI.hitmarker(e.head, false); Sfx.play(e.head ? 'headshot' : 'hit'); }
  });
}

/** Throw a shuriken toward the crosshair; it flies as a projectile and kills whatever it hits. */
function throwStar(wep) {
  if (P.fireCooldown > 0 || P.meleeTimer > 0) return;
  P.fireCooldown = wep.fireRate; P.starT = wep.fireRate;
  P.lastShotT = U.now(); P.shotsFired++; P.inspectTimer = 0; P.sprinting = false;
  const cam = camera();
  cam.updateMatrixWorld();
  _fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
  _right.set(1, 0, 0).applyQuaternion(cam.quaternion);
  const from = cam.position.clone().addScaledVector(_fwd, 0.4).addScaledVector(_right, 0.1).addScaledVector(_up, -0.06);
  const wall = World.raycast(cam.position, _fwd, 200, true);
  const aim = wall ? wall.point.clone() : cam.position.clone().addScaledVector(_fwd, 200);
  const dir = aim.clone().sub(from).normalize();
  const seg = new THREE.Vector3();
  Effects.shuriken(from, dir.clone().multiplyScalar(wep.speed), (a, b) => {
    Effects.shatterAlong(a, b);
    seg.subVectors(b, a);
    const len = seg.length();
    if (len < 1e-5) return null;
    seg.multiplyScalar(1 / len);
    const targets = isLive() ? hitTargets() : [];
    raycaster.set(a, seg); raycaster.far = len;
    const body = targets.length ? raycaster.intersectObjects(targets, false)[0] : null;
    const w = World.raycast(a, seg, len, true);
    if (body && (!w || body.distance < w.dist)) { starHit(body, wep, seg); return { point: body.point.clone(), body: true }; }
    if (w) {
      const point = w.point.clone(), normal = w.normal.clone();
      Effects.impact(point, normal, w.surface, { decal: false });
      Sfx.play('shuriken_hit', { pos: point, surface: w.surface });
      return { point, normal };
    }
    return null;
  });
  Net.send({ type: 'shoot', fx: from.x, fy: from.y, fz: from.z, tx: aim.x, ty: aim.y, tz: aim.z, kind: 'knife', sup: true });
  Sfx.play('shuriken');
  Bots.hearNoise(P.pos, 8);
}

/** A shuriken reached a character: always lethal. */
function starHit(hit, wep, dir) {
  const ud = hit.object.userData, owner = ud.ownerBot || ud.ownerPeer;
  if (ud.ownerCar && isLive()) {
    P.shotsHit++;
    Effects.impact(hit.point, _v3.copy(dir).negate(), 'metal', { decal: false });
    Sfx.play('shuriken_hit', { pos: hit.point, surface: 'metal' });
    BombCar.hit(ud.ownerCar, wep.damage);
    return;
  }
  if (!owner || owner.dead || !isLive()) return;
  const head = ud.hitZone === 'head';
  P.shotsHit++;
  Effects.bodyHit(hit.point, dir, head);
  if (ud.ownerPeer) {
    UI.hitmarker(true, true); Sfx.play('kill');
    Net.send({ type: 'hit', to: owner.id, dmg: 300, weaponName: wep.name, head });
    return;
  }
  if (BotSync.hit(owner, wep.damage, dir.clone(), head ? 'head' : 'body', wep.name, P.pos)) Match.onPlayerKill(owner, wep.name, head);
}

/** Cheat: typing "ninja" in free-for-all (no other mode) gives a shuriken in slot 4 until the match ends. */
function ninja() {
  if (P.dead || S.game.mode !== 'FFA') return;
  const fresh = !P.slots[4];
  P.slots[4] = { id: 'shuriken', mag: 0 };
  if (P.activeSlot !== 4) switchSlot(4);
  if (fresh) { UI.banner('Ninja mode', 'Shuriken in slot 4: one hit, one kill, never runs out'); Sfx.play('streak'); }
}

function startAction(kind, duration) { P.action = kind; P.actionT = 0; P.actionDur = duration; P.actionFlags = {}; }

function melee(heavy) {
  const wep = Config.WEAPONS.m9;
  if (P.dead || P.down || P.ceasefire || P.meleeTimer > 0 || P.fireCooldown > 0) return;
  P.meleeHeavy = heavy;
  // quick slashes alternate forehand and backhand; after a pause the next one is a forehand again
  if (!heavy) { const now = U.now(); P.meleeSide = now - (P.meleeLast || 0) < 0.9 && P.meleeSide === 1 ? -1 : 1; P.meleeLast = now; }
  P.meleeDur = heavy ? 0.7 : 0.42;
  P.meleeTimer = P.meleeDur;
  P.fireCooldown = heavy ? wep.heavyRate : wep.fireRate;
  P.meleePending = heavy ? 0.26 : 0.13;   // the hit lands mid-swing
  P.inspectTimer = 0;
  if (P.knifeBack) P.knifeBack.swung = true;
  Sfx.play('knife_slash', { heavy });
}

/** Knife hit check: closest enemy inside a cone in front of the camera. Backstabs kill. */
function resolveMelee() {
  const wep = Config.WEAPONS.m9, cam = camera();
  _fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
  // the blade breaks the glass in its reach (up to the first solid thing); the others see the stab, and the glass break
  const wall = World.raycast(cam.position, _fwd, wep.range, true);
  _v3.copy(cam.position).addScaledVector(_fwd, wall ? wall.dist : wep.range);
  Effects.shatterAlong(cam.position, _v3);
  Net.send({ type: 'shoot', fx: cam.position.x, fy: cam.position.y, fz: cam.position.z, tx: _v3.x, ty: _v3.y, tz: _v3.z, kind: 'slash', sup: true });
  if (zombies()) {
    const z = Zombies.meleeTarget(cam.position, _fwd, wep.range);
    if (!z) return;
    Effects.bodyHit(_v2.copy(z.hb.body[1]), _fwd, false);
    Sfx.play('knife_hit');
    Zombies.damage(z, P.meleeHeavy ? ZM.knifeDamage * 1.7 : ZM.knifeDamage, 'knife');
    return;
  }
  let best = null, bestD = wep.range;
  const consider = (o) => {
    _v1.set(o.pos.x, o.pos.y + (o.prone ? PH.chestProne : 1.1), o.pos.z).sub(cam.position);
    const d = _v1.length();
    if (d >= bestD || _fwd.dot(_v1.multiplyScalar(1 / d)) <= 0.6) return;
    // the 2.6 m reach would otherwise go through a thin wall: the chest or the head must be in the clear
    if (!World.lineClear(cam.position, _v3.set(o.pos.x, o.pos.y + (o.prone ? PH.chestProne : 1.1), o.pos.z)) &&
        !World.lineClear(cam.position, _v3.set(o.pos.x, o.pos.y + (o.prone ? PH.eyeProne : 1.5), o.pos.z))) return;
    bestD = d; best = o;
  };
  Bots.list.forEach((b) => { if (!b.dead) consider(b); });
  Net.matchPeers().forEach((p) => { if (!p.dead) consider(p); });   // the other players in the match
  if (!best) {   // nobody: a bomb car on the ground, if we look down at it
    const car = BombCar.others().find((c) => {
      _v3.copy(c.pos).y += 0.15;
      const d = _v1.subVectors(_v3, cam.position).length();
      return d < wep.range && _fwd.dot(_v1) > 0.6 * d && World.lineClear(cam.position, _v3);
    });
    if (!car) return;
    Effects.impact(_v2.copy(car.pos).setY(car.pos.y + 0.2), _v1.copy(_fwd).negate(), 'metal', { decal: false });
    Sfx.play('knife_hit', { pos: car.pos, surface: 'metal' });
    BombCar.hit(car, P.meleeHeavy ? wep.heavyDamage : wep.damage);
    return;
  }
  _right.set(-Math.sin(best.yaw), 0, -Math.cos(best.yaw));   // the victim's forward
  const backstab = _fwd.x * _right.x + _fwd.z * _right.z > 0.45;
  const dmg = backstab ? wep.backstabDamage : P.meleeHeavy ? wep.heavyDamage : wep.damage;
  const weaponName = backstab ? 'Knife (backstab)' : 'Knife';
  Effects.bodyHit(_v2.set(best.pos.x, best.pos.y + (best.prone ? PH.chestProne : 1.1), best.pos.z), _fwd, backstab);
  Sfx.play('knife_hit');
  if (Net.peers.get(best.id) === best) {
    Net.send({ type: 'hit', to: best.id, dmg: Math.min(300, dmg), weaponName, head: false });
    UI.hitmarker(backstab, false);
    return;
  }
  if (BotSync.hit(best, dmg, _fwd.clone(), backstab ? 'head' : 'body', weaponName, P.pos)) Match.onPlayerKill(best, weaponName, backstab);
  else UI.hitmarker(backstab, false);
}

/** Throw a grenade; `carried` is the count it comes out of. */
function throwOne(kind, carried) {
  if (P.dead || P.down || P.ceasefire || P[carried] <= 0 || P.throwT > 0 || !isLive()) return;
  if (!P.infAmmo) P[carried]--;
  P.throwT = THROW_TIME; P.throwKind = kind; P.nadeSpawned = false;
  stopActions();
  Sfx.play('nade_pin');
}

const throwGrenade = () => throwOne(P.lethal, 'grenades');
const throwTactical = () => throwOne(P.tactical, 'tacticals');

/** Blinded by a flash grenade for this long (a weaker one never shortens it); 0: we can see again. */
function blind(seconds) {
  if (seconds > P.blindT) Sfx.play('ears', { duration: seconds, important: true });
  P.blindT = seconds ? Math.max(P.blindT, seconds) : 0;
  UI.blind(whiteness(P.blindT));
}

/** Our sight comes back (at once, nearly, when we die). */
function updateBlind(dt) {
  if (P.blindT <= 0) return;
  P.blindT = Math.max(0, P.blindT - dt * (P.dead ? 5 : 1));
  UI.blind(whiteness(P.blindT));
}

/** Dazed by a stun grenade for this long (a weaker one never shortens it): slow legs and hands, a sway; 0: we are fine again. */
function stun(seconds) {
  if (seconds > P.stunT) { Sfx.play('dazed', { duration: seconds, important: true }); P.sliding = false; }
  P.stunT = seconds ? Math.max(P.stunT, seconds) : 0;
  P.dazed = daze(P.stunT);
  UI.stun(P.dazed);
}

function updateStun(dt) {
  if (P.stunT <= 0) return;
  P.stunT = Math.max(0, P.stunT - dt * (P.dead ? 5 : 1));
  P.dazed = daze(P.stunT);
  UI.stun(P.dazed);
}

function releaseGrenade() {
  const cam = camera();
  _dir.set(0, 0.16, -1).normalize().applyQuaternion(cam.quaternion);
  _right.set(1, 0, 0).applyQuaternion(cam.quaternion);
  _v1.copy(cam.position).addScaledVector(_dir, 0.5).addScaledVector(_right, 0.12);
  _v2.copy(_dir).multiplyScalar(15).add(_v3.set(P.vel.x * 0.6, 1.5, P.vel.z * 0.6));
  Match.launchGrenade(_v1, _v2, GRENADES[P.throwKind].fuse, P.throwKind);   // flies on the other players' screens too
  Sfx.play('nade_throw');
}

// ------------------------------------------------------------------
// Per-frame update
// ------------------------------------------------------------------
// Keep the request separate from the stance so a low ceiling can delay rising.
function toggleProne() {
  if (!P.down && !P.noclip) P.wantProne = !P.wantProne;
}

function canStand() {
  return World.canRise(P.pos, PH.playerRadius, PH.standHeight);
}

function updateMovement(dt, wep) {
  const go = !P.frozen && !P.driving;
  const fwdIn = go ? (Input.held('forward') ? 1 : 0) - (Input.held('back') ? 1 : 0) : 0;
  const sideIn = go ? (Input.held('right') ? 1 : 0) - (Input.held('left') ? 1 : 0) : 0;
  const crouchKey = P.driving ? P.crouching && !P.prone : Input.held('crouch');   // (driving: the stance he had)
  const shiftKey = !P.driving && Input.held('sprint');
  if (P.noclip) return flyNoclip(dt, fwdIn, sideIn, crouchKey, shiftKey);
  // Only a new sprint request cancels prone. Holding steady aim or going
  // prone mid-sprint should not immediately stand the player back up.
  const sprint = shiftKey && fwdIn > 0 && !P.ads && !P.firing && P.grounded && P.meleeTimer <= 0 && P.throwT <= 0 && !P.down && P.dazed < STUN.noSprint;
  if ((sprint && !P.sprintHeld) || (crouchKey && !P.crouchHeld)) P.wantProne = false;
  P.sprintHeld = sprint;
  if (P.wantProne && P.grounded && !P.down) {
    P.prone = true;
    P.sliding = false;
  } else if (P.prone && !P.wantProne && World.canRise(P.pos, PH.playerRadius, PH.crouchHeight)) {
    P.prone = false;
  }
  const wantSprint = sprint && !P.prone;

  // Slide: press crouch while sprinting
  if (wantSprint && crouchKey && !P.sliding && P.sprinting && !P.crouchHeld) {
    const hs = Math.hypot(P.vel.x, P.vel.z) || 1;
    P.sliding = true;
    P.slideTimer = perkOf('slide');
    P.slideDir.set(P.vel.x / hs, 0, P.vel.z / hs);
    P.slideSpeed = Math.max(hs, 7 * (zombies() ? ZM.playerSpeed : 1)) * 1.35;
    Sfx.play('slide', { surface: World.floorSurface(P.pos) });
  }
  P.crouchHeld = crouchKey;
  if (P.sliding) {
    P.slideTimer -= dt;
    P.slideSpeed *= 1 - dt * 1.6;
    if (P.slideTimer <= 0 || !P.grounded || P.slideSpeed < 3) P.sliding = false;
  }
  if (P.prone || P.sliding || crouchKey || P.down) P.crouching = true;
  else if (P.crouching && canStand()) P.crouching = false;
  P.sprinting = wantSprint && !P.sliding && !P.crouching;
  // Lean: Q left, E right (not while sprinting, sliding or down)
  const leanIn = P.sprinting || P.sliding || P.down || P.prone || P.driving ? 0 : (Input.held('leanRight') ? 1 : 0) - (Input.held('leanLeft') ? 1 : 0);
  P.lean = U.lerp(P.lean, leanIn, Math.min(1, dt * 9));
  if (Math.abs(P.lean) < 1e-3) P.lean = 0;
  P.crouchAmt = U.lerp(P.crouchAmt, P.crouching ? 1 : 0, 1 - Math.exp(-12 * dt));

  P.proneAmt = U.lerp(P.proneAmt, P.prone ? 1 : 0, 1 - Math.exp(-9 * dt));

  // Target speed and acceleration
  const bodySpeed = P.loadout ? bodyOf(P.loadout).speed : 1;   // (only free-for-all has loadouts)
  const base = PH.walkSpeed * bodySpeed * (wep.moveMult || 1) * (overdrive() ? 1.2 : 1) * (zombies() ? ZM.playerSpeed : 1);
  let target = base;
  if (P.sprinting) target = base * (hasPerk('marathon') ? PH.marathonMult : PH.sprintMult);
  else if (P.crouching) target = base * (P.down ? 0.2 : P.prone ? PH.crawlMult : PH.crouchMult);
  if (P.adsProgress > 0.3) target *= U.lerp(1, 0.62, P.adsProgress);
  target *= slowed(P.dazed, STUN.move);
  _fwd.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
  _right.set(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
  if (P.sliding) { P.vel.x = P.slideDir.x * P.slideSpeed; P.vel.z = P.slideDir.z * P.slideSpeed; }
  else {
    _wish.set(0, 0, 0).addScaledVector(_fwd, fwdIn).addScaledVector(_right, sideIn);
    if (_wish.lengthSq() > 0) _wish.normalize();
    const reversing = P.vel.dot(_wish) < 0;
    const accel = 1 - Math.exp(-(P.grounded ? reversing ? 17 : 12 : 2.6) * dt);
    P.vel.x = U.lerp(P.vel.x, _wish.x * target, accel);
    P.vel.z = U.lerp(P.vel.z, _wish.z * target, accel);
  }
  if (go && Input.held('jump') && P.grounded && !P.jumpHeld && !P.down && !P.prone && P.dazed < STUN.noSprint) {
    if (P.crouching && canStand()) P.crouching = false;
    if (!P.crouching) { P.vel.y = PH.jumpSpeed; P.grounded = false; P.sliding = false; Sfx.play('jump', { surface: World.floorSurface(P.pos) }); }
  }
  P.jumpHeld = Input.held('jump');

  // Integrate and collide
  const x = P.pos.x, z = P.pos.z;
  const wasGrounded = P.grounded, prevVy = P.vel.y;
  P.vel.y -= PH.gravity * dt;
  P.pos.addScaledVector(P.vel, dt);
  slide.vel = P.vel; slide.dt = dt;
  const res = World.resolveMovement(P.pos, PH.playerRadius, P.prone ? PH.proneHeight : P.crouching ? PH.crouchHeight : PH.standHeight, P.vel.y, undefined, slide);
  if (!res.eased) slide.rails.clear();
  P.vel.y = res.velY; P.grounded = res.grounded;
  // Walking down stairs or a slope of slabs: keep the feet on the next one, or each edge is a short fall that stops a sprint
  if (wasGrounded && !P.grounded && P.vel.y <= 0 && P.pos.y - res.floorY <= STEP_DOWN) { P.pos.y = res.floorY; P.vel.y = 0; P.grounded = true; }
  const b = World.bounds;
  P.pos.x = U.clamp(P.pos.x, b.minX + 0.4, b.maxX - 0.4);
  P.pos.z = U.clamp(P.pos.z, b.minZ + 0.4, b.maxZ - 0.4);
  // Keep the resolved horizontal velocity so a wall cannot store sprint momentum.
  const dx = P.pos.x - x, dz = P.pos.z - z, travel = Math.hypot(dx, dz);
  const speed = travel / Math.max(dt, 1e-5);
  if (dt > 0 && !res.eased && speed <= Math.hypot(P.vel.x, P.vel.z) + 0.01) {
    P.vel.x = dx / dt; P.vel.z = dz / dt;
  }
  if (!P.grounded || speed < 0.6) P.sprinting = false;
  if (speed < 0.6) P.sliding = false;
  if (!wasGrounded && P.grounded && prevVy < -2.5) {
    const force = U.clamp((-prevVy - 2.5) / 8, 0, 1);
    P.landDip = force * (P.crouching ? 0.075 : 0.14);
    if (prevVy < -4) Sfx.play('land', { surface: World.floorSurface(P.pos), volume: 0.1 + force * 0.19 });
    Viewmodel.land(force * 0.6);
  }
  // Smooth the eye over steps, without adding a dip on every descending tread.
  if (P.grounded && Math.abs(P.pos.y - P.smoothY) < 1.2) P.smoothY = U.lerp(P.smoothY, P.pos.y, 1 - Math.exp(-17 * dt));
  else P.smoothY = P.pos.y;
  P.landDip *= Math.exp(-9 * dt);

  // One contact per half cycle. Air time, slides and collision corrections buy no steps.
  const walking = wasGrounded && P.grounded && !P.sliding && speed > 0.1 && speed < 16;
  if (walking) {
    const stride = P.prone ? 0.84 : P.crouching ? 1.18 : P.sprinting ? 1.74 : 1.62;
    P.bobPhase += Math.PI * travel / stride;
    const step = Math.floor(P.bobPhase / Math.PI);
    if (step !== P.stepCount) {
      P.stepCount = step;
      const volume = P.prone ? 0.038 : P.crouching ? 0.05 : P.sprinting ? 0.15 : 0.09;
      Sfx.play('footstep', { surface: World.floorSurface(P.pos), crawl: P.prone, sprint: P.sprinting, volume: volume * perkOf('steps') });
    }
  }
  const strafe = walking ? U.clamp((dx * _right.x + dz * _right.z) / (dt * base), -1, 1) : 0;
  return { sideIn: strafe, shiftKey, speed: walking ? speed : 0 };
}

/** Admin noclip: fly where you look, through everything (Space up, C down, Shift fast). */
function flyNoclip(dt, fwdIn, sideIn, downKey, fast) {
  const cp = Math.cos(P.pitch);
  _fwd.set(-Math.sin(P.yaw) * cp, Math.sin(P.pitch), -Math.cos(P.yaw) * cp);
  _right.set(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
  _wish.set(0, 0, 0).addScaledVector(_fwd, fwdIn).addScaledVector(_right, sideIn);
  _wish.y += (Input.held('jump') ? 1 : 0) - (downKey ? 1 : 0);
  if (_wish.lengthSq() > 1) _wish.normalize();
  P.vel.lerp(_wish.multiplyScalar(fast ? 24 : 9), Math.min(1, dt * 10));
  P.pos.addScaledVector(P.vel, dt);
  P.smoothY = P.pos.y; P.grounded = false; P.sprinting = false; P.sliding = false; P.crouching = false;
  P.prone = false; P.wantProne = false; P.proneAmt = 0;
  P.crouchAmt = U.lerp(P.crouchAmt, 0, 1 - Math.exp(-12 * dt));
  P.lean = 0; P.leanAmt = 0; P.landDip = 0;
  // the cheap way out of the world isn't wanted: stay within a few hundred metres
  P.pos.x = U.clamp(P.pos.x, -600, 600); P.pos.z = U.clamp(P.pos.z, -600, 600); P.pos.y = U.clamp(P.pos.y, -60, 300);
  return { sideIn, shiftKey: false, speed: 0 };
}

/**
 * Admin panel (testing): any gun, in either mode, in hand at once. In zombies it comes as if bought
 * (`up`: overhauled), with its reserve; in free-for-all it takes its own slot (rifles 1, pistols 2)
 * with a full magazine and reloads forever, and stays until the next loadout change. Not in gun game: the list says which gun.
 */
function adminGive(id, up = false) {
  const wep = Config.WEAPONS[id];
  if (!wep || wep.isMelee || wep.thrown || P.dead || P.down) return;
  if (S.game.mode === 'GG') { UI.banner('Gun game', 'Only a kill brings another gun'); return; }
  P.cheated = true;
  if (zombies()) { giveWeapon(id, up); return; }
  const n = wep.slot === 1 ? 1 : 2;
  P.slots[n] = armed(id);
  if (P.activeSlot !== n) P.lastSlot = P.activeSlot;
  P.activeSlot = n;
  Sfx.play('switch');
  equipCurrent();
}

/** Admin panel switches (testing). Either one marks the match as cheated (no zombies record). */
function setGod(on) { P.god = !!on; if (on) { P.cheated = true; P.hp = P.maxHp; } }
/** Infinite ammo: the magazine and the grenades never go down. */
function setInfiniteAmmo(on) { P.infAmmo = !!on; if (on) P.cheated = true; }
function setNoclip(on) {
  P.noclip = !!on;
  if (on) { P.cheated = true; P.vel.set(0, 0, 0); return; }
  // Back to walking: drop from where we are; if that's inside something, pop up on top of it
  P.vel.set(0, 0, 0); P.smoothY = P.pos.y;
}

function updateWeapon(dt, wep, slot, shiftKey) {
  const cooldownWas = P.fireCooldown;
  P.fireCooldown = Math.max(0, P.fireCooldown - dt);
  P.starT = Math.max(0, P.starT - dt);
  if (P.drawTimer > 0) P.drawTimer = Math.max(0, P.drawTimer - dt);
  const wantAds = P.ads && !P.sprinting && !P.reloading && P.action !== 'bolt' && !wep.isMelee && P.drawTimer <= 0.12 && P.throwT <= 0;
  const adsRate = (1 / wep.adsTime) * perkOf('aim') * (overdrive() ? 1.15 : 1);
  P.adsProgress = U.clamp(P.adsProgress + (wantAds ? 1 : -1.4) * adsRate * dt, 0, 1);
  // Full auto keeps its real rate at any frame rate: the part of the frame after the shot came due
  // is taken off the next cooldown (otherwise a 30 fps player fires an M4 ~18% slower)
  if (P.firing && wep.auto) fire(cooldownWas > 0 ? Math.max(0, dt - cooldownWas) : 0);
  P.slideKick = Math.max(0, P.slideKick - dt * 22);
  if (P.meleeTimer > 0) P.meleeTimer = Math.max(0, P.meleeTimer - dt);
  if (P.meleePending >= 0) { P.meleePending -= dt; if (P.meleePending < 0) resolveMelee(); }
  if (P.knifeBack && !P.knifeBack.swung && (P.knifeBack.wait -= dt) <= 0) melee(false);
  if (P.knifeBack?.swung && P.meleeTimer <= 0 && P.meleePending < 0) {
    const back = P.knifeBack.slot;
    P.knifeBack = null;
    if (P.slots[back] && wep.isMelee) switchSlot(back);
  }
  if (P.inspectTimer > 0) P.inspectTimer = Math.max(0, P.inspectTimer - dt);
  if (P.throwT > 0) {
    P.throwT = Math.max(0, P.throwT - dt);
    if (!P.nadeSpawned && P.throwT < 0.3) { P.nadeSpawned = true; releaseGrenade(); }
  }
  if (P.reloading) (wep.shellReload ? updateShellReload : updateMagReload)(dt, wep, slot);
  if (P.action) updateAction(dt);

  // Breath hold while scoped (Shift)
  const scoped = wep.isSniper && P.adsProgress > 0.8;
  const holding = scoped && shiftKey && P.breath > 0 && P.breathOut <= 0;
  if (holding) P.breath -= dt;
  else P.breath = Math.min(perkOf('breath'), P.breath + dt * 0.8);
  if (scoped && shiftKey && P.breath <= 0 && P.breathOut <= 0) P.breathOut = 1.6;
  P.breathOut = Math.max(0, P.breathOut - dt);
  return { scoped, holding };
}

/** Magazine reload; sounds are keyed to progress so they match the animation. */
function updateMagReload(dt, wep, slot) {
  P.reloadTimer -= dt;
  const p = 1 - P.reloadTimer / P.reloadDuration, F = P.reloadFlags;
  const belt = wep.id === 'm249' || wep.id === 'negev';
  const cue = (at, sound) => {
    if (p > at && !F[sound]) { F[sound] = true; Sfx.play(sound, { kind: wep.audio }); }
  };
  if (wep.clipReload) {
    // (where Reload.clip has them)
    cue(0.08, 'bolt_up'); cue(0.15, 'bolt_back'); cue(0.46, 'clip_in'); cue(0.72, 'bolt_fwd');
  } else {
    if (belt) cue(0.08, 'cover_up');
    cue(0.2, 'mag_out');
    cue(0.58, 'mag_in');
    if (belt) cue(0.71, 'cover_down');
  }
  if (P.reloadEmpty && !wep.clipReload) {
    const at = belt ? 0.827 : 0.74;
    if (wep.boltAction) {
      // The AWP repeats cycleBolt from reload.js over the last part of the reload.
      cue(0.716 + 0.279 * 0.12, 'bolt_up');
      cue(0.716 + 0.279 * 0.27, 'bolt_back');
      cue(0.716 + 0.279 * 0.5, 'bolt_fwd');
    } else if (!wep.energy) cue(at, wep.pistol ? 'slide_rel' : 'charge');
    if (p > at && !F.rack) { F.rack = true; Viewmodel.rack(); }
  }
  if (P.reloadTimer <= 0) {
    const want = slotSize(slot) - slot.mag;
    const got = slot.reserve === undefined ? want : Math.min(want, slot.reserve);
    slot.mag += got;
    if (slot.reserve !== undefined) slot.reserve -= got;
    P.reloading = false; P.slideLocked = false;
  }
}

/** Shotgun: start -> insert one shell per cycle -> end (pump, or let the bolt go, if it was empty). */
function updateShellReload(dt, wep, slot) {
  P.shellTimer -= dt;
  if (P.shellTimer > 0) return;
  if (P.shellPhase === 'start') {
    P.shellPhase = 'insert'; P.shellTimer = P.shellDur;
  } else if (P.shellPhase === 'insert') {
    if (slot.reserve !== 0) { slot.mag = Math.min(slotSize(slot), slot.mag + 1); if (slot.reserve) slot.reserve--; }
    Sfx.play('shell_in');
    if (slot.mag >= slotSize(slot) || slot.reserve === 0) { P.shellPhase = 'end'; P.shellTimer = 0.22; }
    else P.shellTimer = P.shellDur;
  } else {
    P.reloading = false; P.shellPhase = null;
    if (P.shellWasEmpty && wep.pumpAction) { startAction('pump', 0.56); P.actionFlags.noEject = true; }
    else if (P.slideLocked) { P.slideLocked = false; Sfx.play('bolt_fwd'); Viewmodel.rack(); }
  }
}

/** Bolt-action / pump cycling with timed sounds and shell ejection. */
function updateAction(dt) {
  P.actionT += dt;
  const t = P.actionT / P.actionDur, F = P.actionFlags;
  if (P.action === 'bolt') {
    if (t > 0.12 && !F.up) { F.up = true; Sfx.play('bolt_up'); }
    if (t > 0.27 && !F.back) { F.back = true; Sfx.play('bolt_back'); }
    if (t > 0.42 && !F.eject) { F.eject = true; Viewmodel.ejectShell('sniper'); }
    if (t > 0.5 && !F.fwd) { F.fwd = true; Sfx.play('bolt_fwd'); }
  } else if (P.action === 'pump') {
    if (t > 0.08 && !F.sound) { F.sound = true; Sfx.play('pump'); }
    if (t > 0.36 && !F.eject && !F.noEject) { F.eject = true; Viewmodel.ejectShell('shell'); }
  }
  if (t < 1) return;
  P.action = null;
  if (currentSlot().mag === 0) startReload();   // emptied: the others reload by themselves too (fire)
}

function updateCamera(dt, wep, move, aim) {
  const cam = camera(), now = U.now();
  const decay = now - P.lastShotT < 0.15 ? 5 : 10;
  P.recoilPitch *= 1 - Math.min(1, dt * decay);
  P.recoilYaw *= 1 - Math.min(1, dt * decay);
  P.punchPitch *= 1 - Math.min(1, dt * 12);
  P.punchYaw *= 1 - Math.min(1, dt * 12);

  // Scope sway (reduced by the Steady Aim perk, crouching and holding breath)
  let swayP = 0, swayY = 0;
  if (aim.scoped) {
    const amp = perkOf('sway') * (aim.holding ? 0.08 : P.breathOut > 0 ? 2.2 : 1) * (P.crouching ? 0.7 : 1);
    swayP = (Math.sin(now * 0.9) * 0.0032 + Math.sin(now * 2.3) * 0.0012) * amp;
    swayY = (Math.sin(now * 0.63 + 1) * 0.0038 + Math.cos(now * 1.7) * 0.0012) * amp;
  }
  let reel = 0;   // dazed: the view drifts and tips slowly, and the aim with it
  if (P.dazed > 0) {
    swayP += Math.sin(now * 1.9) * 0.014 * P.dazed;
    swayY += Math.sin(now * 1.3 + 0.7) * 0.02 * P.dazed;
    reel = Math.sin(now * 1.55) * 0.045 * P.dazed;
  }
  P.roll = U.lerp(P.roll, (-move.sideIn * 0.012 + P.swayX * 0.22) * (1 - P.adsProgress) + (P.sliding ? 0.07 : 0), Math.min(1, dt * 8));

  const raisedEye = U.lerp(PH.eyeStand, PH.eyeCrouch, P.crouchAmt) - (P.down ? 0.5 : 0);
  const eye = U.lerp(raisedEye, PH.eyeProne, P.proneAmt) - P.landDip;
  const bobAmt = (1 - P.adsProgress * 0.85) * Math.min(1, move.speed / 6);
  const bobY = Math.sin(P.bobPhase * 2) * 0.022 * (P.sprinting ? 1.5 : 1) * bobAmt;
  const bobX = Math.sin(P.bobPhase) * 0.016 * (P.sprinting ? 1.4 : 1) * bobAmt;
  const shake = Effects.shake();
  cam.position.set(P.pos.x, P.smoothY + eye + bobY, P.pos.z).addScaledVector(_right, bobX);
  // Lean: the upper body tips about the waist; a wall in the way limits how far
  P.leanAmt = 0;
  if (P.lean !== 0) {
    const a = P.lean * LEAN_ANGLE, arm = Math.max(0.3, eye - 0.92);
    _v2.set(_right.x * Math.sin(a) * arm, -(1 - Math.cos(a)) * arm, _right.z * Math.sin(a) * arm);
    const want = _v2.length();
    const hit = World.raycast(cam.position, _v3.copy(_v2).multiplyScalar(1 / want), want + 0.2, false);
    const k = hit ? U.clamp((hit.dist - 0.2) / want, 0, 1) : 1;
    cam.position.addScaledVector(_v2, k);
    P.leanAmt = P.lean * k;
  }
  if (shake > 0) cam.position.add(_v1.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(shake * 0.12));
  cam.rotation.set(
    U.clamp(P.pitch + P.recoilPitch + P.punchPitch + swayP + (shake > 0 ? (Math.random() - 0.5) * shake * 0.02 : 0), -1.5, 1.5),
    P.yaw + P.recoilYaw + P.punchYaw + swayY,
    P.roll + reel - P.leanAmt * LEAN_ANGLE * 0.6);

  const baseFov = Config.settings.fov + (P.sprinting ? 6 : 0) + (P.sliding ? 9 : 0);
  const adsFov = wep.isSniper ? wep.adsFov : wep.adsFov * (Config.settings.fov / 80);
  const fov = U.lerp(baseFov, adsFov, U.smooth(P.adsProgress));
  if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = U.lerp(cam.fov, fov, Math.min(1, dt * 18)); cam.updateProjectionMatrix(); }
  Sfx.setListener(cam.position, P.yaw);
}

function updateFeedback(dt, wep, slot, move, aim) {
  const cam = camera();
  const scoped = wep.isSniper && P.adsProgress > 0.88;
  UI.scope(scoped, aim.holding ? 'Holding breath' : P.breathOut > 0 ? 'Out of breath' : `Hold ${Keybinds.name('sprint')} to steady`);
  Viewmodel.setVisible(!scoped);
  const showCrosshair = !scoped && !wep.isMelee && P.adsProgress < 0.55 && P.throwT <= 0;
  if (showCrosshair) {
    // the shots' own spread (crouching tightens it, as aiming does the moving part)
    const px = (currentSpread(wep) / Math.tan((cam.fov * Math.PI / 180) / 2)) * (window.innerHeight / 2);   // spread angle -> pixels
    UI.crosshair(true, U.clamp(px + P.recoilPitch * 200, 4, 120));
  } else UI.crosshair(false);
  const size = wep.isMelee || wep.thrown ? 1 : slotSize(slot);
  if (P.reloading && !wep.shellReload) UI.progress('Reloading', 1 - P.reloadTimer / P.reloadDuration);
  else if (P.reloading) UI.progress('Loading shells', slot.mag / size);
  else UI.progress(null);
  const lowAmmo = !wep.isMelee && !wep.thrown && !P.reloading && slot.mag < size && slot.mag <= Math.ceil(size * 0.25);
  const empty = slot.reserve === 0 && slot.mag === 0;
  const racked = empty && placesFor(World.mapId()).wallBuys.some((w) => w.id === slot.id);
  UI.hint(empty ? (racked ? 'No ammo: buy more at its wall rack' : 'No ammo: grab a Max Ammo or buy another gun') : lowAmmo ? (slot.mag === 0 ? `Press ${Keybinds.name('reload')} to reload` : slot.reserve === 0 ? 'Last magazine' : 'Low ammo') : null);
  Viewmodel.update(dt, P, wep, move.speed, cam);
}

/** Death camera: drop to the floor and turn toward the killer until respawn. */
function updateDeathCam(dt) {
  if (Spectate.target()) return;   // (watching a teammate: the camera is theirs)
  const cam = camera();
  P.respawnTimer -= dt;
  if (S.game.mode === 'ZM') UI.deathTimer(null, null, 'Waiting for a teammate or the next round');
  else if (S.game.mode === 'AR') UI.deathTimer(null, null, 'The next round is a moment away');
  else if (S.game.mode === 'GG') UI.deathTimer(null, null, `Respawning in ${Math.max(0, P.respawnTimer).toFixed(1)} s`);   // (no loadout to change)
  else UI.deathTimer(P.respawnTimer, P.nextLoadout?.name);
  cam.position.lerp(_v1.set(P.pos.x, P.smoothY + 0.35, P.pos.z), Math.min(1, dt * 4));
  if (P.killer && P.killer.pos) {
    _v2.set(P.killer.pos.x, P.killer.pos.y + (P.killer.prone ? PH.eyeProne : 1.3), P.killer.pos.z);
    _q.setFromRotationMatrix(_m.lookAt(cam.position, _v2, _up));
    cam.quaternion.slerp(_q, Math.min(1, dt * 3));
  }
}

function update(dt) {
  updateBlind(dt);
  updateStun(dt);
  if (P.dead) { updateDeathCam(dt); return; }
  if (P.god) P.hp = P.maxHp;
  if (!P.down && S.game.mode !== 'AR' && P.hp < P.maxHp && S.game.clock - P.lastDamageAt > Config.MATCH.regenDelay) P.hp = Math.min(P.maxHp, P.hp + Config.MATCH.regenRate * dt);
  const slot = currentSlot(), wep = currentWeapon();
  const move = updateMovement(dt, wep);
  const aim = updateWeapon(dt, wep, slot, move.shiftKey);
  if (P.driving) {   // (the camera is match/bomb-car.js's)
    UI.scope(false); UI.crosshair(false); UI.progress(null); UI.hint(null);
    Viewmodel.setVisible(false);
    return;
  }
  updateCamera(dt, wep, move, aim);
  updateFeedback(dt, wep, slot, move, aim);
}

export const Player = {
  hitTargets, reset, loadout, chooseLoadout, switchSlot, pickSlot, placeWeapon, cycleSlot, spawnAt, update, toggleProne, startReload, throwGrenade, throwTactical, blind, stun, inspect, quickKnife, ninja,
  look, setAds, setFiring, stopActions, setDriving, currentWeapon, currentSlot, hasPerk, perkOf, slotSize,
  setupZombies, setupArena, setupGunGame, setStepGun, giveWeapon, fullSize, slotFor, takeWeapon, dropWeapon, removeWeapon, findWeapon, ownedWeapons, ammoFull, fillAmmo, refillAmmo, setDowned,
  setGod, setNoclip, setInfiniteAmmo, adminGive
};
