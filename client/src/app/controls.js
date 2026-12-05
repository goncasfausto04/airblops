/**
 * Player input: keyboard, mouse, pointer lock, and the in-match overlays they open
 * (pause menu, class picker, scoreboard). There is no key to change class: the
 * picker opens from the pause menu, and the class it picks is equipped at the
 * next spawn (Player.chooseClass).
 *
 * Cheat: typing "ninja" during a match gives the shuriken (Player.ninja).
 *
 * Zombies: E (or F) buys, clears debris and takes weapons (Zombies.interact);
 * holding it next to a downed teammate revives them (read by Zombies through Input).
 *
 * Pointer lock is requested when a match starts or the canvas is clicked. If the
 * page runs somewhere that refuses it (e.g. a sandboxed iframe), holding a mouse
 * button and dragging also aims.
 */
import { Sfx } from '../audio/sfx.js';
import { Input } from '../core/input.js';
import { S, isLive } from '../core/state.js';
import { Match } from '../match/match.js';
import { Player } from '../player/player.js';
import { UI } from '../ui/index.js';
import { Zombies } from '../zombies/index.js';
import { syncSettings } from './menu.js';
import { onResize } from './renderer.js';

let canvas = null;
let hadLock = false, lastUnlock = -1e9, lastMouse = null;
let typed = '';
const CHEAT = 'ninja';

export const inMatch = () => S.game.phase === 'playing' || S.game.phase === 'ending';
/** Gameplay input is accepted only while the match is live and no overlay is open. */
const canPlay = () => isLive() && !S.player.dead && !UI.isOpen('pause') && !UI.isOpen('loadout');

export function requestLock() {
  try {
    const r = canvas.requestPointerLock && canvas.requestPointerLock();
    if (r && r.catch) r.catch(() => UI.pointerHint(true));
  } catch { UI.pointerHint(true); }
}

export function releaseLock() {
  try { if (document.pointerLockElement) document.exitPointerLock(); } catch { /* ignore */ }
}

/** Stop shooting/aiming and forget held keys (used whenever an overlay opens). */
function dropInput() {
  S.player.firing = false; S.player.ads = false;
  Input.clear();
}

export function setPause(open) {
  if (!inMatch()) return;
  S.game.paused = open;
  dropInput();
  UI.overlay('pause', open);
  if (open) { syncSettings(); releaseLock(); } else requestLock();
}

export function setLoadoutPicker(open) {
  if (!inMatch()) return;
  dropInput();
  UI.overlay('loadout', open);
  UI.overlay('pause', false);
  S.game.paused = open;
  if (open) releaseLock(); else requestLock();
}

/** Keys that trigger an action once when pressed (held keys are read by Player through Input). */
const KEY_ACTIONS = {
  Digit1: () => Player.switchSlot(1),
  Digit2: () => Player.switchSlot(2),
  Digit3: () => Player.switchSlot(3),
  Digit4: () => Player.switchSlot(4),
  KeyQ: () => Player.switchSlot(S.player.lastSlot),
  KeyR: () => Player.startReload(),
  KeyG: () => Player.throwGrenade(),
  KeyX: () => Match.callAirstrike(),
  KeyV: () => Player.quickKnife(),
  KeyE: () => Zombies.interact(),
  KeyF: () => (Zombies.active() ? Zombies.interact() : Player.inspect())
};

function onKeyDown(e) {
  if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  Input.keys[e.code] = true;
  if (!inMatch()) return;
  if (e.code === 'Tab') {
    e.preventDefault();
    if (S.game.phase === 'playing') UI.scoreboard(true, Match.scoreboard());
    return;
  }
  if (e.code === 'Escape') {
    if (performance.now() - lastUnlock < 450) return;   // this Esc just released pointer lock (already paused)
    if (UI.isOpen('loadout')) setLoadoutPicker(false); else setPause(!UI.isOpen('pause'));
    return;
  }
  if (!canPlay() || e.repeat) return;
  if (e.key && /^[a-z]$/i.test(e.key)) {
    typed = (typed + e.key.toLowerCase()).slice(-CHEAT.length);
    if (typed === CHEAT) { typed = ''; Player.ninja(); return; }
  }
  KEY_ACTIONS[e.code]?.();
}

function onKeyUp(e) {
  Input.keys[e.code] = false;
  if (e.code === 'Tab') UI.scoreboard(false);
}

function onMouseMove(e) {
  let dx = 0, dy = 0;
  if (document.pointerLockElement === canvas) { dx = e.movementX || 0; dy = e.movementY || 0; }
  else if ((e.buttons & 3) && lastMouse) { dx = e.clientX - lastMouse.x; dy = e.clientY - lastMouse.y; }
  lastMouse = { x: e.clientX, y: e.clientY };
  if (!canPlay() || Math.abs(dx) > 400 || Math.abs(dy) > 400) return;   // ignore pointer-lock jump glitches
  Player.look(dx, dy);
}

function onPointerLockChange() {
  if (document.pointerLockElement === canvas) { hadLock = true; UI.pointerHint(false); return; }
  lastUnlock = performance.now();
  // Browsers release the lock on Esc without always sending the key: treat it as "pause"
  if (hadLock && S.game.phase === 'playing' && !S.game.paused) setPause(true);
}

/** Attach every input listener. `target` is the game canvas. */
export function bindInput(target) {
  canvas = target;
  addEventListener('keydown', onKeyDown);
  addEventListener('keyup', onKeyUp);
  addEventListener('blur', dropInput);

  canvas.addEventListener('mousedown', (e) => {
    if (!canPlay()) return;
    Sfx.unlock();
    if (document.pointerLockElement !== canvas) requestLock();
    if (e.button === 0) Player.setFiring(true);
    else if (e.button === 2) Player.setAds(true);
  });
  addEventListener('mouseup', (e) => {
    if (e.button === 0) Player.setFiring(false);
    if (e.button === 2) Player.setAds(false);
  });
  addEventListener('contextmenu', (e) => { if (inMatch()) e.preventDefault(); });
  addEventListener('wheel', (e) => {
    if (!canPlay()) return;
    Player.cycleSlot(e.deltaY > 0 ? 1 : -1);
  }, { passive: true });
  addEventListener('mousemove', onMouseMove);

  document.addEventListener('pointerlockchange', onPointerLockChange);
  document.addEventListener('pointerlockerror', () => { if (inMatch()) UI.pointerHint(true); });
  addEventListener('resize', onResize);
}
